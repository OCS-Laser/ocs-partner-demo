import assert from "node:assert/strict"
import { once } from "node:events"
import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { createServer } from "node:http"
import { test } from "node:test"
import { createApp } from "../src/app.js"
import { items } from "../src/catalog.js"
import { loadConfig } from "../src/config.js"
import { fileScenarios, scenariosFor, scenarioUrl } from "../src/scenarios.js"
import { signEntry } from "../src/signature.js"

const key = "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8"
const token = "test-download-token-exclusive-to-ocs-demo-2026"

function matchesSignature(config, url) {
  const values = Object.fromEntries([...url.searchParams].map(([name, value]) => [name, [value]]))
  return url.searchParams.get("sig") === signEntry(config.signingKey, config.slug, values)
}

test("links de homologação preservam assinaturas válidas e adulteram os casos negativos intencionais", () => {
  const config = loadConfig({ OCS_BASE_URL: "https://ocs.example", OCS_ENTRY_VERSION: "v2", OCS_SIGNING_KEY: key })
  for (const name of ["multiple", "duplicate", "external-reference", "partial"]) {
    assert.ok(matchesSignature(config, new URL(scenarioUrl(config, name, items))), name)
  }
  const duplicate = new URL(scenarioUrl(config, "duplicate", items)).searchParams
  assert.equal(duplicate.get("items[0][item_id]"), duplicate.get("items[2][item_id]"))
  for (const name of ["missing-signature", "tampered-option", "added-option", "foreign-signature"]) {
    assert.equal(matchesSignature(config, new URL(scenarioUrl(config, name, items))), false, name)
  }
  assert.equal(new URL(scenarioUrl(config, "wrong-version", items)).searchParams.get("v"), "1")
  assert.throws(() => scenarioUrl(config, "does-not-exist", items))
})

for (const downloadVersion of ["v1", "v2"]) {
  test(`cenários HTTP ${downloadVersion}: status, retry por importação, integridade e timeout`, async () => {
    const config = loadConfig({
      OCS_BASE_URL: "https://ocs.example", OCS_ENTRY_VERSION: "v2", OCS_SIGNING_KEY: key,
      OCS_DOWNLOAD_VERSION: downloadVersion, OCS_DOWNLOAD_TOKEN: token, DEMO_ENABLE_SCENARIOS: "true"
    })
    const server = createServer(createApp({ config, logger: { info() {}, error() {} } }))
    server.listen(0, "127.0.0.1")
    await once(server, "listening")
    const origin = `http://127.0.0.1:${server.address().port}`
    const request = (key, options = {}) => fetch(`${origin}${config.downloadPath}?item_id=${fileScenarios.find((s) => s.key === key).id}`, {
      redirect: "manual", ...options,
      headers: { ...(downloadVersion === "v2" ? { Authorization: `Bearer ${token}` } : {}), ...options.headers }
    })
    try {
      const page = await fetch(`${origin}/homologacao`)
      assert.equal(page.status, 200)
      const html = await page.text()
      assert.ok(!html.includes(key) && !html.includes(token))
      for (const scenario of Object.values(scenariosFor(config)).flat()) {
        assert.ok(html.includes(`data-scenario="${scenario.key}"`), scenario.key)
      }
      for (const [name, status] of [["missing", 404], ["unauthorized", 401], ["forbidden", 403], ["unavailable", 503], ["redirect", 302]]) {
        const response = await request(name)
        assert.equal(response.status, status, name)
        await response.text()
      }
      for (const [name, status] of [["retry-429", 429], ["retry-503", 503]]) {
        for (const handoff of ["handoff-a", "handoff-b"]) {
          for (const expected of [status, 200, 200]) {
            const response = await request(name, { headers: { "X-OCS-Handoff-Id": handoff } })
            assert.equal(response.status, expected)
            await response.arrayBuffer()
          }
        }
      }
      for (const name of ["octet-dxf", "octet-dwg"]) {
        const response = await request(name)
        assert.equal(response.headers.get("content-type"), "application/octet-stream")
        assert.match(response.headers.get("content-disposition"), name.endsWith("dwg") ? /\.dwg/ : /\.dxf/)
        assert.ok((await response.arrayBuffer()).byteLength > 0)
      }
      for (const name of ["digest", "bad-digest"]) {
        const response = await request(name)
        const bytes = Buffer.from(await response.arrayBuffer())
        assert.equal(response.headers.get("digest") === `sha-256=${createHash("sha256").update(bytes).digest("base64")}`, name === "digest")
      }
      const empty = await request("empty")
      assert.equal((await empty.arrayBuffer()).byteLength, 0)
      const htmlFile = await request("html")
      assert.match(await htmlFile.text(), /<!doctype html>/)
      const mismatch = await request("wrong-extension")
      assert.match(mismatch.headers.get("content-disposition"), /\.dwg/)
      assert.match(await mismatch.text(), /SECTION/)
      const compressed = await request("compressed")
      assert.equal(compressed.headers.get("content-encoding"), "gzip")
      await compressed.arrayBuffer()
      await assert.rejects(request("timeout", { signal: AbortSignal.timeout(100) }), { name: "TimeoutError" })
    } finally { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)) }
  })
}

test("o perfil prefill demonstra campos pendentes e arquivos omitidos com dados distintos", () => {
  const config = loadConfig({ OCS_BASE_URL: "https://ocs.example", OCS_SIGNING_KEY: key, OCS_CONTRACT_PROFILE: "prefill", OCS_ENTRY_VERSION: "v2" })
  const v1 = loadConfig({ OCS_CONTRACT_PROFILE: "prefill", OCS_ENTRY_VERSION: "v1" })
  const queryFor = (scenario, profile = config) => new URL(scenarioUrl(profile, scenario, items)).searchParams
  for (const scenario of ["prefill-full", "prefill-missing-reference", "invalid-reference"]) {
    assert.ok(matchesSignature(config, new URL(scenarioUrl(config, scenario, items))), scenario)
  }
  const full = queryFor("prefill-full")
  assert.deepEqual([0, 1, 2].map((i) => full.get(`items[${i}][thickness_system]`)), ["MSG", "POL", "MM"])
  assert.deepEqual([0, 1, 2].map((i) => full.get(`items[${i}][thickness_value]`)), ["#16", '1/4"', "1,50"])
  assert.deepEqual([0, 1, 2].map((i) => full.get(`items[${i}][quantity]`)), ["4", "2", "2"])
  assert.equal(full.get("items[0][item_id]"), full.get("items[1][item_id]"))
  const identical = queryFor("prefill-identical")
  for (const field of ["item_id", "material", "thickness_system", "thickness_value", "quantity"]) {
    assert.equal(identical.get(`items[0][${field}]`), identical.get(`items[1][${field}]`))
  }
  assert.equal(queryFor("prefill-missing-thickness").has("items[0][thickness_value]"), false)
  assert.equal(queryFor("prefill-unavailable-thickness").get("items[0][thickness_value]"), "#30")
  assert.equal(queryFor("prefill-quantity-only").get("items[0][quantity]"), "4")
  assert.equal(queryFor("prefill-invalid-quantity").get("items[0][quantity]"), "0")
  assert.equal(queryFor("prefill-missing-reference").has("items[1][item_id]"), false)
  assert.equal(queryFor("prefill-missing-reference").get("items[1][quantity]"), "2")
  assert.equal(queryFor("invalid-reference").get("items[1][item_id]"), "123")
  assert.deepEqual(queryFor("invalid-reference", v1).getAll("item_id"), [items[0].id, "123"])
  assert.deepEqual(queryFor("duplicate", v1).getAll("item_id"), [items[0].id, items[1].id, items[0].id])
  const missing = fileScenarios.find(({ key }) => key === "missing").id
  assert.equal(queryFor("partial").get("items[1][item_id]"), missing)
  assert.equal(queryFor("missing").get("items[0][item_id]"), missing)
  assert.equal(scenariosFor(v1).prefill.length, 0)
  const bearer = loadConfig({ OCS_CONTRACT_PROFILE: "prefill", OCS_DOWNLOAD_VERSION: "v2", OCS_DOWNLOAD_TOKEN: token })
  for (const name of ["unauthorized", "forbidden"]) {
    assert.equal(scenariosFor(config).files.some(({ key }) => key === name), false)
    assert.equal(scenariosFor(bearer).files.some(({ key }) => key === name), true)
  }
})

test("cenários de assinatura dependem da versão de entrada, e retomada está disponível nos dois perfis", () => {
  const slow = fileScenarios.find(({ key }) => key === "slow-dxf").id
  for (const profile of ["authenticated", "prefill"]) {
    const v1 = loadConfig({ OCS_CONTRACT_PROFILE: profile })
    const v2 = loadConfig({
      OCS_CONTRACT_PROFILE: profile, OCS_ENTRY_VERSION: "v2", OCS_BASE_URL: "https://ocs.example", OCS_SIGNING_KEY: key
    })
    for (const scenario of ["missing-signature", "foreign-signature", "tampered-option", "added-option"]) {
      assert.equal(scenariosFor(v1).entry.some(({ key }) => key === scenario), false)
      assert.equal(scenariosFor(v2).entry.some(({ key }) => key === scenario), true)
    }
    const resumeV1 = new URL(scenarioUrl(v1, "resume", items))
    const resumeV2 = new URL(scenarioUrl(v2, "resume", items))
    assert.deepEqual(resumeV1.searchParams.getAll("item_id"), [items[0].id, slow])
    assert.equal(resumeV2.searchParams.get("items[0][item_id]"), items[0].id)
    assert.equal(resumeV2.searchParams.get("items[1][item_id]"), slow)
    assert.ok(matchesSignature(v2, resumeV2))
  }
})

test("a página prefill mostra os dados enviados e o download lento começa com o DXF original", async () => {
  const config = loadConfig({ OCS_BASE_URL: "https://ocs.example", OCS_SIGNING_KEY: key, OCS_CONTRACT_PROFILE: "prefill", OCS_ENTRY_VERSION: "v2", DEMO_ENABLE_SCENARIOS: "true" })
  const server = createServer(createApp({ config, logger: { info() {}, error() {} } }))
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  const origin = `http://127.0.0.1:${server.address().port}`
  try {
    const html = await (await fetch(`${origin}/homologacao`)).text()
    assert.match(html, /V2 com pré-preenchimento · Exemplos fixos/)
    assert.match(html, /Dados enviados/)
    assert.match(html, /items\[0\]\[thickness_value\]: #16/)
    assert.match(html, /data-scenario="resume"/)
    assert.match(html, /data-scenario="missing-signature"/)
    assert.doesNotMatch(html, /data-scenario="unauthorized"/)

    const ref = new URL(scenarioUrl(config, "resume", items)).searchParams.get("items[1][item_id]")
    const response = await fetch(`${origin}${config.downloadPath}?item_id=${ref}`, { signal: AbortSignal.timeout(4500) })
    assert.equal(response.status, 200)
    const expected = await readFile(items[0].path)
    assert.equal(response.headers.get("content-length"), String(expected.length))
    const reader = response.body.getReader()
    const { value, done } = await reader.read()
    assert.equal(done, false)
    assert.ok(value.length < expected.length)
    assert.deepEqual(Buffer.from(value), expected.subarray(0, value.length))
    await reader.cancel()
  } finally {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
  }
})

test("homologação usa o contexto solicitado e amostras fixas, sem publicar assinaturas na prévia", async () => {
  const config = loadConfig({
    OCS_BASE_URL: "https://ocs.example", OCS_ENTRY_V1_SLUG: "cadastro-v1",
    OCS_ENTRY_V2_SIGNING_KEY: key, OCS_ENTRY_V2_SLUG: "cadastro-v2",
    DEMO_ENABLE_SCENARIOS: "true"
  })
  const server = createServer(createApp({ config }))
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  const origin = `http://127.0.0.1:${server.address().port}`
  try {
    const edited = await fetch(origin + "/quote?context=prefill&action=0&quantity_0=37", { redirect: "manual" })
    assert.equal(edited.status, 302)
    for (const context of ["prefill", "v2", "v1"]) {
      const html = await (await fetch(origin + "/homologacao?context=" + context)).text()
      assert.doesNotMatch(html, /Perfil autenticado/)
      assert.equal(html.includes('data-scenario="prefill-full"'), context === "prefill")
      assert.equal(html.includes('data-scenario="missing-signature"'), context !== "v1")
      assert.ok(html.includes(`/p/${context === "v1" ? config.slug : config.secondary.slug}/import?`))
      assert.doesNotMatch(html, /quantity\]: 37|sig: [0-9a-f]+|cupom|comiss[ãa]o/i)
      if (context === "prefill") assert.match(html, /items\[0\]\[quantity\]: 4/)
    }
    assert.equal((await fetch(origin + "/homologacao?context=outro")).status, 400)
  } finally {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
  }
})
