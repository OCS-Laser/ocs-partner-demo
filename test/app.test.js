import assert from "node:assert/strict"
import { once } from "node:events"
import { readFile } from "node:fs/promises"
import { createServer } from "node:http"
import { after, before, test } from "node:test"
import { createApp } from "../src/app.js"
import { items } from "../src/catalog.js"
import { loadConfig, quotationUrl } from "../src/config.js"

const config = loadConfig({ OCS_BASE_URL: "https://ocs.example", OCS_PARTNER_SLUG: "oficina-demo" })
const item = items[0]
const downloadPath = `/integrations/ocs/v1/files?item_id=${item.id}`
const events = []
let server
let origin

before(async () => {
  server = createServer(createApp({ config, logger: {
    info: (entry) => events.push(JSON.parse(entry)),
    error: () => {}
  } }))
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  origin = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  if (server?.listening) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
})

test("a página oferece o mesmo arquivo no botão OCS e no download", async () => {
  const response = await fetch(origin)
  assert.equal(response.status, 200)
  const html = await response.text()
  const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((match) => match[1].replaceAll("&amp;", "&"))
  assert.match(html, /<form method="get" action="\/quote"/)
  assert.match(html, /name="action" value="0"/)
  const redirect = await fetch(origin + "/quote?context=v1&action=0", { redirect: "manual" })
  assert.equal(redirect.status, 302)
  const button = new URL(redirect.headers.get("location"))
  assert.equal(button.origin, config.ocsBaseUrl)
  assert.equal(button.pathname, "/p/oficina-demo/import")
  assert.equal(button.searchParams.get("v"), "1")
  assert.deepEqual(button.searchParams.getAll("item_id"), [item.id])
  assert.deepEqual([...button.searchParams.keys()], ["v", "item_id"])
  assert.ok(hrefs.includes(downloadPath))
  const css = await fetch(new URL("/styles.css", origin))
  assert.equal(css.status, 200)
  assert.match(css.headers.get("content-type"), /text\/css/)
  await css.text()
})

test("download público responde com os bytes DXF e headers corretos, repetidamente", async () => {
  const expected = await readFile(item.path)
  assert.ok(expected.length > 0)
  assert.match(expected.toString(), /^\s*0\s*\r?\nSECTION\s*\r?\n\s*2\s*\r?\n/)
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const response = await fetch(origin + downloadPath, { redirect: "manual" })
    assert.equal(response.status, 200)
    assert.equal(response.headers.get("content-type"), "application/dxf")
    assert.match(response.headers.get("content-disposition"), /^attachment; filename=(?:"01-placa-com-recorte\.dxf"|01-placa-com-recorte\.dxf)$/)
    assert.equal(response.headers.get("content-encoding"), null)
    assert.equal(Number(response.headers.get("content-length")), expected.length)
    assert.equal(response.headers.get("location"), null)
    assert.equal(response.headers.get("set-cookie"), null)
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), expected)
  }
})

test("a segunda exportação entrega a mesma placa com recorte com referência e nome próprios", async () => {
  const second = items[1]
  assert.notEqual(second.id, item.id)
  const response = await fetch(`${origin}${config.downloadPath}?item_id=${second.id}`)
  assert.equal(response.status, 200)
  assert.match(response.headers.get("content-disposition"), /filename="?02-placa-com-recorte\.dxf"?$/)
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), await readFile(item.path))
})

test("headers de compressão, range ou cache não alteram a entrega integral", async () => {
  const response = await fetch(origin + downloadPath, { headers: {
    "Accept-Encoding": "gzip, br", Range: "bytes=0-9",
    "If-Modified-Since": "Wed, 01 Jan 2031 00:00:00 GMT"
  } })
  assert.equal(response.status, 200)
  assert.equal(response.headers.get("content-encoding"), null)
  assert.equal(response.headers.get("cache-control"), "no-store")
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), await readFile(item.path))
})

test("referência desconhecida, ausente, repetida ou usada como caminho retorna 404", async () => {
  for (const query of [
    "item_id=EXP-ea8168f4-5ddf-42a4-a0f2-e6ed12cd9542",
    "", "item_id=", `item_id=${item.id}&item_id=${item.id}`,
    "item_id=..%2F.env", `item_id%5B%5D=${item.id}`
  ]) {
    const response = await fetch(`${origin}/integrations/ocs/v1/files?${query}`)
    assert.equal(response.status, 404, query)
    assert.equal(await response.text(), "Arquivo indisponível.")
  }
})

test("arquivos internos e o diretório de desenhos não são publicados como estáticos", async () => {
  for (const path of ["/.env", "/src/config.js", "/files/placa-com-recorte.dxf", "/package.json"]) {
    const response = await fetch(origin + path)
    assert.equal(response.status, 404)
    await response.text()
  }
})

test("headers OCS são opcionais e permitem correlacionar o download nos logs", async () => {
  const response = await fetch(origin + downloadPath, { headers: {
    "X-OCS-Handoff-Id": "handoff-teste", "X-OCS-Request-Id": "request-teste"
  } })
  assert.equal(response.status, 200)
  await response.arrayBuffer()
  assert.ok(events.some((entry) => entry.status === 200 && entry.scenario === "catalog" &&
    entry.handoff_id === "handoff-teste" && entry.request_id === "request-teste"))
})

test("link aceita várias referências repetindo item_id e inclui a referência externa configurada", () => {
  const customConfig = loadConfig({
    OCS_BASE_URL: "https://ocs.example/", OCS_EXTERNAL_REFERENCE: "CALCULO-789"
  })
  const secondItem = items[1]
  const url = new URL(quotationUrl(customConfig, [item, secondItem]))
  assert.deepEqual(url.searchParams.getAll("item_id"), [item.id, secondItem.id])
  assert.deepEqual([...url.searchParams.keys()], ["v", "item_id", "item_id", "external_reference"])
  assert.equal(url.searchParams.get("external_reference"), "CALCULO-789")
})

test("configuração rejeita porta, slug, URL e referências opcionais inválidos", () => {
  for (const env of [
    { PORT: "3001abc" }, { PORT: "0" }, { PORT: "65536" },
    { OCS_PARTNER_SLUG: "Parceiro/Invalido" }, { OCS_PARTNER_SLUG: "a".repeat(65) },
    { OCS_BASE_URL: "https://ocs.example/p/slug" },
    { OCS_BASE_URL: "https://usuario:senha@ocs.example" },
    { OCS_BASE_URL: "https://ocs.example?x=1" }, { OCS_BASE_URL: "https://ocs.example#x" },
    { OCS_BASE_URL: "javascript:alert(1)" }, { OCS_BASE_URL: "invalido" },
    { OCS_EXTERNAL_REFERENCE: "-CALCULO" }
  ]) assert.throws(() => loadConfig(env), Error, JSON.stringify(env))
  assert.equal(loadConfig({}).ocsBaseUrl, "http://localhost:3000")
})

test("o README e o catálogo documentam a integração até a configuração das peças", async () => {
  const readme = await readFile(new URL("../README.md", import.meta.url), "utf8")
  assert.match(readme, /^## Executar$/m)
  assert.match(readme, /^## Roteiro de homologação$/m)
  assert.doesNotMatch(readme, /cupom|cupons|coupon_code|comiss[ãa]o/i)
  for (const context of ["v1", "v2", "prefill"]) {
    const html = await (await fetch(origin + "/?context=" + context)).text()
    assert.doesNotMatch(html, /cupom|cupons|coupon_code|comiss[ãa]o|homologacao/i)
    assert.equal(html.includes('data-field="material"'), context === "prefill")
    assert.equal(html.includes('data-field="quantity"'), context === "prefill")
    assert.match(html, /data-preview="all"/)
    assert.match(html, /data-preview="selected"/)
    assert.match(html, /data-preview="0"/)
  }
})
