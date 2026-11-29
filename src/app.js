import express from "express"
import { fileURLToPath } from "node:url"
import { items } from "./catalog.js"
import { renderPage } from "./page.js"

export function createApp({ config, logger = console }) {
  const app = express()
  app.disable("x-powered-by")
  app.disable("etag")
  app.set("query parser", "simple")
  app.use((_req, res, next) => {
    res.set({
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
    })
    next()
  })

  app.get("/", (_req, res) => res.type("html").send(renderPage(config, items)))
  app.get("/styles.css", (_req, res, next) => {
    res.sendFile(fileURLToPath(new URL("../public/styles.css", import.meta.url)), (error) => {
      if (error) next(error)
    })
  })

  app.get("/integrations/ocs/v1/files", (req, res, next) => {
    const itemId = req.query.item_id
    const item = typeof itemId === "string" && items.find((entry) => entry.id === itemId)

    res.once("finish", () => logger.info(JSON.stringify({
      event: "file_download",
      item_id: item ? item.id : null,
      status: res.statusCode,
      handoff_id: req.get("X-OCS-Handoff-Id")?.slice(0, 128),
      request_id: req.get("X-OCS-Request-Id")?.slice(0, 128)
    })))

    if (!item) return res.status(404).type("text").send("Arquivo indisponível.")

    // Não exigir cookie, cupom ou headers OCS: o contrato de download é público.
    // Não usar compressão nem redirecionar para outra URL de armazenamento.
    res.type(item.contentType)
    res.download(fileURLToPath(item.path), item.filename, {
      acceptRanges: false,
      cacheControl: false,
      lastModified: false
    }, (error) => {
      if (error) next(error)
    })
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
