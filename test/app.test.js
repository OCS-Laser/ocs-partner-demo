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
  const button = new URL(hrefs.find((href) => href.startsWith(config.ocsBaseUrl) && href.includes("/import?")))
  assert.equal(button.pathname, "/p/oficina-demo/import")
  assert.equal(button.searchParams.get("v"), "1")
  assert.deepEqual(button.searchParams.getAll("item_id"), [item.id])
  assert.equal(button.searchParams.has("coupon_code"), false)
  assert.equal(button.searchParams.has("external_reference"), false)
  assert.ok(hrefs.includes(downloadPath))
  const css = await fetch(new URL("/styles.css", origin))
  assert.equal(css.status, 200)
  assert.match(css.headers.get("content-type"), /text\/css/)
  await css.text()
})

test("download público responde com os bytes DXF e headers corretos, repetidamente", async () => {
  const expected = await readFile(item.path)
  assert.ok(expected.length > 0)
  assert.match(expected.toString(), /^0\nSECTION\n2\n/)
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const response = await fetch(origin + downloadPath, { redirect: "manual" })
    assert.equal(response.status, 200)
    assert.equal(response.headers.get("content-type"), "application/dxf")
    assert.match(response.headers.get("content-disposition"), /^attachment; filename=(?:"placa-quadrada\.dxf"|placa-quadrada\.dxf)$/)
    assert.equal(response.headers.get("content-encoding"), null)
    assert.equal(Number(response.headers.get("content-length")), expected.length)
    assert.equal(response.headers.get("location"), null)
    assert.equal(response.headers.get("set-cookie"), null)
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), expected)
  }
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
    "item_id=EXP-44a78dd2-6792-48e3-950f-742b8f74815f",
    "", "item_id=", `item_id=${item.id}&item_id=${item.id}`,
    "item_id=..%2F.env", `item_id%5B%5D=${item.id}`
  ]) {
    const response = await fetch(`${origin}/integrations/ocs/v1/files?${query}`)
    assert.equal(response.status, 404, query)
    assert.equal(await response.text(), "Arquivo indisponível.")
  }
})

test("arquivos internos e o diretório de desenhos não são publicados como estáticos", async () => {
  for (const path of ["/.env", "/src/config.js", "/files/placa-quadrada.dxf", "/package.json"]) {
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
  assert.ok(events.some((entry) => entry.status === 200 && entry.item_id === item.id &&
    entry.handoff_id === "handoff-teste" && entry.request_id === "request-teste"))
})

test("link aceita várias referências repetindo item_id e inclui opcionais configurados", () => {
  const customConfig = loadConfig({
    OCS_BASE_URL: "https://ocs.example/", OCS_COUPON_CODE: "DEMO_10", OCS_EXTERNAL_REFERENCE: "CALCULO-789"
  })
  const secondItem = { id: "EXP-44a78dd2-6792-48e3-950f-742b8f74815f" }
  const url = new URL(quotationUrl(customConfig, [item, secondItem]))
  assert.deepEqual(url.searchParams.getAll("item_id"), [item.id, secondItem.id])
  assert.equal(url.searchParams.get("coupon_code"), "DEMO_10")
  assert.equal(url.searchParams.get("external_reference"), "CALCULO-789")
})

test("configuração rejeita porta, slug, URL e referências opcionais inválidos", () => {
  for (const env of [
    { PORT: "3001abc" }, { PORT: "0" }, { PORT: "65536" },
    { OCS_PARTNER_SLUG: "Parceiro/Invalido" }, { OCS_PARTNER_SLUG: "a".repeat(65) },
    { OCS_BASE_URL: "http://ocs.example" }, { OCS_BASE_URL: "https://ocs.example/p/slug" },
    { OCS_BASE_URL: "https://usuario:senha@ocs.example" },
    { OCS_BASE_URL: "https://ocs.example?x=1" }, { OCS_BASE_URL: "https://ocs.example#x" },
    { OCS_BASE_URL: "javascript:alert(1)" }, { OCS_BASE_URL: "invalido" },
    { OCS_COUPON_CODE: "CUPOM COM ESPACO" }, { OCS_EXTERNAL_REFERENCE: "-CALCULO" }
  ]) assert.throws(() => loadConfig(env), Error, JSON.stringify(env))
  assert.equal(loadConfig({}).ocsBaseUrl, "http://localhost:3000")
})
