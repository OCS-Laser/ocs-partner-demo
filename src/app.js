import express from "express"
import { createHash, timingSafeEqual } from "node:crypto"
import { readFile } from "node:fs/promises"
import { gzipSync } from "node:zlib"
import { fileURLToPath } from "node:url"
import { items } from "./catalog.js"
import { renderPage, renderScenarios } from "./page.js"
import { fileScenarios } from "./scenarios.js"
import { quotationUrl } from "./config.js"

const tokenMatches = (received, expected) => timingSafeEqual(
  createHash("sha256").update(received).digest(), createHash("sha256").update(expected).digest())

function sendSlowSample(bytes, sample, res) {
  res.attachment(sample.filename).type(sample.contentType)
  res.set("Content-Length", String(bytes.length))
  const partSize = Math.ceil(bytes.length / 16)
  let offset = 0
  const sendPart = () => {
    const end = Math.min(offset + partSize, bytes.length)
    if (end === bytes.length) {
      clearInterval(timer)
      res.end(bytes.subarray(offset))
    } else {
      res.write(bytes.subarray(offset, end))
      offset = end
    }
  }
  // Arrives within the OCS read timeout, but lasts longer than its presence window.
  const timer = setInterval(sendPart, 3000)
  timer.unref()
  res.once("close", () => clearInterval(timer))
  sendPart()
}

export function createApp({ config, logger = console }) {
  const app = express()
  const attempts = new Map()
  app.disable("x-powered-by")
  app.disable("etag")
  app.set("query parser", "simple")
  app.use((_req, res, next) => {
    res.set({
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": `default-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'self' ${config.ocsBaseUrl}; frame-ancestors 'none'`
    })
    next()
  })

  app.get("/", (_req, res) => res.type("html").send(renderPage(config, items)))
  app.get("/homologacao", (_req, res) => config.scenariosEnabled
    ? res.type("html").send(renderScenarios(config, items)) : res.sendStatus(404))
  app.get("/quote", (req, res) => {
    const ids = typeof req.query.item_id === "string" ? [req.query.item_id] : req.query.item_id
    if (!Array.isArray(ids) || !ids.length || ids.some((id) => !items.some((item) => item.id === id))) {
      return res.status(400).type("text").send("Selecione arquivos disponíveis no catálogo.")
    }
    // Resolve only catalog items before generating the link, regardless of the profile.
    res.redirect(302, quotationUrl(config, ids.map((id) => items.find((item) => item.id === id))))
  })
  app.get("/styles.css", (_req, res, next) => {
    res.sendFile(fileURLToPath(new URL("../public/styles.css", import.meta.url)), (error) => {
      if (error) next(error)
    })
  })

  const sendItem = (item, res, next) => {
    res.type(item.contentType)
    res.download(fileURLToPath(item.path), item.filename, {
      acceptRanges: false, cacheControl: false, lastModified: false
    }, (error) => { if (error) next(error) })
  }

  // Deliberately public sample drawings; never a bypass for private production exports.
  app.get("/samples/:id", (req, res, next) => {
    const item = items.find((entry) => entry.id === req.params.id)
    if (!item) return res.sendStatus(404)
    sendItem(item, res, next)
  })

  app.get(config.downloadPath, async (req, res, next) => {
    const itemId = req.query.item_id
    const item = typeof itemId === "string" && items.find((entry) => entry.id === itemId)
    const scenario = config.scenariosEnabled && typeof itemId === "string" &&
      fileScenarios.find((entry) => entry.id === itemId)
    res.once("finish", () => logger.info(JSON.stringify({
      event: "file_download", status: res.statusCode, scenario: scenario ? scenario.key : "catalog",
      handoff_id: req.get("X-OCS-Handoff-Id")?.slice(0, 128),
      request_id: req.get("X-OCS-Request-Id")?.slice(0, 128)
    })))
    if (config.downloadVersion === "v2") {
      const match = /^Bearer ([A-Za-z0-9\-._~+/]+=*)$/i.exec(req.get("Authorization") || "")
      if (!match || !tokenMatches(match[1], config.downloadToken)) {
        res.set("WWW-Authenticate", 'Bearer realm="ocs-files"')
        return res.status(401).type("text").send("Credencial inválida.")
      }
    }
    if (item) return sendItem(item, res, next)
    if (!scenario || scenario.key === "missing") return res.status(404).type("text").send("Arquivo indisponível.")
    try {
      const code = scenario.key
      if (["unauthorized", "forbidden"].includes(code)) return res.sendStatus(code === "unauthorized" ? 401 : 403)
      if (code.startsWith("retry-")) {
        const correlation = req.get("X-OCS-Handoff-Id") || "manual"
        const attemptKey = `${correlation}:${code}`
        if (!attempts.has(attemptKey)) {
          if (attempts.size >= 1000) attempts.delete(attempts.keys().next().value)
          attempts.set(attemptKey, true)
          return res.status(code === "retry-429" ? 429 : 503).set("Retry-After", "1").end()
        }
      }
      if (code === "unavailable") return res.sendStatus(503)
      if (code === "timeout") {
        const timer = setTimeout(() => { if (!res.destroyed) sendItem(items[0], res, next) }, 6000)
        timer.unref()
        res.once("close", () => clearTimeout(timer))
        return
      }
      if (code === "redirect") return res.redirect(302, `/samples/${items[0].id}`)
      const sample = code === "octet-dwg" ? items[2] : items[0]
      let bytes = await readFile(sample.path)
      if (code === "slow-dxf") return sendSlowSample(bytes, sample, res)
      res.attachment(code === "wrong-extension" ? "incompativel.dwg" : sample.filename)
      res.type(code.startsWith("octet-") ? "application/octet-stream" : sample.contentType)
      if (code === "empty") bytes = Buffer.alloc(0)
      if (code === "html") bytes = Buffer.from("<!doctype html><html><body>Erro simulado</body></html>")
      if (code === "compressed") { bytes = gzipSync(bytes); res.set("Content-Encoding", "gzip") }
      if (["digest", "bad-digest"].includes(code)) {
        const checksum = code === "bad-digest" ? Buffer.alloc(32) : createHash("sha256").update(bytes).digest()
        res.set("Digest", `sha-256=${checksum.toString("base64")}`)
      }
      res.send(bytes)
    } catch (error) { next(error) }
  })

  app.use((_req, res) => res.status(404).type("text").send("Página não encontrada."))
  app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error)
    logger.error(JSON.stringify({ event: "request_error", code: error.code || "internal_error" }))
    const status = error.status === 404 ? 404 : 500
    res.status(status).type("text").send(status === 404 ? "Arquivo indisponível." : "Falha temporária. Tente novamente.")
  })
  return app
}
