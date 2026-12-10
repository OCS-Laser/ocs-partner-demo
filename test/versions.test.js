import assert from "node:assert/strict"
import { once } from "node:events"
import { createHash, createHmac } from "node:crypto"
import { readFile } from "node:fs/promises"
import { createServer } from "node:http"
import { test } from "node:test"
import { createApp } from "../src/app.js"
import { items } from "../src/catalog.js"
import { loadConfig, quotationUrl } from "../src/config.js"
import { signatureMessage, signEntry } from "../src/signature.js"

export const key = "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8"
const token = "demo-download-token-exclusive-to-this-environment-2026"
const settings = { OCS_BASE_URL: "https://ocs.example", OCS_SIGNING_KEY: key, OCS_DOWNLOAD_TOKEN: token }

async function withServer(config, run) {
  const events = []
  const server = createServer(createApp({ config, logger: {
    info: (line) => events.push(line), error: (line) => events.push(line)
  } }))
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  try { await run(`http://127.0.0.1:${server.address().port}`, events) }
  finally { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)) }
}

test("HMAC reproduz o vetor OCS, com campos por posição e sem LF final", () => {
  const values = {
    v: ["2"],
    "items[0][item_id]": ["export-9d9acb5e-2b39-42a2-8c2a-ec8325062b09"],
    "items[0][thickness_value]": ["#16"],
    "items[1][item_id]": ["export-550e8400-e29b-41d4-a716-446655440000"],
    "items[1][quantity]": ["2"],
    external_reference: ["CALCULO-789"]
  }
  const message = signatureMessage("parceiro-demo", values)
  assert.equal(message.endsWith("\n"), false)
  assert.equal(signEntry(key, "parceiro-demo", values), "019a19e86ebe80ec61e0acd9340bb642f139f409d7caecab8254c8abe3d3167c")
  assert.notEqual(signEntry(key, "parceiro-demo", values), createHmac("sha256", Buffer.from(key, "base64url")).update(message).digest("hex"))
  const config = loadConfig({ ...settings, OCS_ENTRY_VERSION: "v2", OCS_EXTERNAL_REFERENCE: "CALCULO-789" })
  const url = new URL(quotationUrl(config, [items[0], items[1], items[0]]))
  const references = [0, 1, 2].map((position) => url.searchParams.get(`items[${position}][item_id]`))
  assert.deepEqual(references, [items[0].id, items[1].id, items[0].id])
  assert.equal(url.searchParams.has("item_id"), false)
  const received = Object.fromEntries([...url.searchParams].reverse().map(([name, value]) => [name, [value]]))
  assert.equal(url.searchParams.get("sig"), signEntry(key, config.slug, received))
})

test("a assinatura V2 distingue cada valor e a posição dos campos agrupados", () => {
  const slug = "parceiro-demo"
  const fields = {
    item_id: [items[0].id, items[1].id],
    material: ["aco-carbono", "inox"],
    thickness_system: ["MSG", "MM"],
    thickness_value: ["#16", "2,00"],
    quantity: ["2", "4"]
  }
  const base = { v: ["2"], ...Object.fromEntries(Object.entries(fields).map(([name, [value]]) =>
    [`items[0][${name}]`, [value]])) }
  const original = signEntry(key, slug, base)
  for (const [name, [, alternative]] of Object.entries(fields)) {
    const values = { ...base, [`items[0][${name}]`]: [alternative] }
    assert.notEqual(signEntry(key, slug, values), original, name)
  }
  const differentPosition = { v: ["2"], ...Object.fromEntries(Object.entries(fields).map(([name, [value]]) =>
    [`items[1][${name}]`, [value]])) }
  assert.notEqual(signEntry(key, slug, differentPosition), original)
})

const versions = ["v1", "v2"]
const profiles = ["authenticated", "prefill"]
const modes = profiles.flatMap((profile) =>
  versions.flatMap((entry) => versions.map((download) => ({ profile, entry, download }))))

for (const { profile, entry: entryVersion, download: downloadVersion } of modes) {
  test(`${profile}: entrada ${entryVersion} / download ${downloadVersion}`, async () => {
    const config = loadConfig({
      ...settings, OCS_CONTRACT_PROFILE: profile, OCS_ENTRY_VERSION: entryVersion, OCS_DOWNLOAD_VERSION: downloadVersion
    })
    await withServer(config, async (origin, events) => {
      const catalog = await fetch(origin)
      assert.ok(catalog.headers.get("content-security-policy").includes(`form-action 'self' ${config.ocsBaseUrl};`))
      const html = await catalog.text()
      assert.ok(!html.includes(key) && !html.includes(token))
      assert.match(html, /name="item_id"/)
      assert.equal((await fetch(`${origin}/homologacao`)).status, 404)
      const selection = new URL("/quote", origin)
      items.forEach((item) => selection.searchParams.append("item_id", item.id))
      const response = await fetch(selection, { redirect: "manual" })
      assert.equal(response.status, 302)
      const target = new URL(response.headers.get("location"))
      assert.equal(target.origin, config.ocsBaseUrl)
      assert.equal(target.searchParams.get("v"), entryVersion.slice(1))
      assert.equal(target.searchParams.has("sig"), entryVersion === "v2")
      const references = entryVersion === "v2"
        ? items.map((_, position) => target.searchParams.get(`items[${position}][item_id]`))
        : target.searchParams.getAll("item_id")
      assert.deepEqual(references, items.map((item) => item.id))
      const sendsPrefill = profile === "prefill" && entryVersion === "v2"
      assert.equal(target.searchParams.get("items[0][quantity]"), sendsPrefill ? "4" : null)
      assert.equal(target.searchParams.has("item_id"), entryVersion === "v1")
      if (entryVersion === "v2") {
        const received = Object.fromEntries([...target.searchParams].map(([name, value]) => [name, [value]]))
        assert.equal(target.searchParams.get("sig"), signEntry(key, config.slug, received))
      }
      assert.equal((await fetch(`${origin}/quote?item_id=123`)).status, 400)
      assert.equal((await fetch(`${origin}/quote`)).status, 400)
      assert.equal((await fetch(`${origin}/quote?item_id=https://evil.example`)).status, 400)
      for (const item of items) {
        const path = `${origin}${config.downloadPath}?item_id=${item.id}`
        if (downloadVersion === "v2") {
          for (const authorization of ["", `Bearer ${token}-revoked`, "Bearer other-integration-token-that-must-not-be-accepted", "Basic dGVzdA=="]) {
            const denied = await fetch(path, { headers: { Authorization: authorization } })
            assert.equal(denied.status, 401)
            assert.match(denied.headers.get("www-authenticate"), /Bearer/)
            await denied.text()
          }
        }
        const download = await fetch(path, { headers: downloadVersion === "v2" ? { Authorization: `Bearer ${token}` } : {} })
        assert.equal(download.status, 200)
        assert.equal(download.headers.get("content-type"), item.contentType)
        assert.equal(download.headers.get("content-encoding"), null)
        const bytes = Buffer.from(await download.arrayBuffer())
        assert.deepEqual(bytes, await readFile(item.path))
        if (item.filename.endsWith(".dwg")) {
          assert.match(bytes.subarray(0, 6).toString(), /^AC10\d{2}$/)
          assert.equal(createHash("sha1").update(Buffer.from(`blob ${bytes.length}\0`)).update(bytes).digest("hex"), "aacd6aeda3a21b2962624a64111056c1e79a8866")
        }
      }
      const inactive = downloadVersion === "v1" ? "v2" : "v1"
      assert.equal((await fetch(`${origin}/integrations/ocs/${inactive}/files?item_id=${items[0].id}`)).status, 404)
      assert.ok(!events.join().includes(token) && !events.join().includes(key))
    })
  })
}

test("configuração V2 exige credenciais válidas e HTTPS; V1 permite HTTP em rede", () => {
  assert.equal(loadConfig({ OCS_BASE_URL: "http://192.168.1.10:3000" }).ocsBaseUrl, "http://192.168.1.10:3000")
  for (const env of [
    { OCS_ENTRY_VERSION: "v3" }, { OCS_DOWNLOAD_VERSION: "2" },
    { OCS_ENTRY_VERSION: "v2" }, { OCS_DOWNLOAD_VERSION: "v2" },
    { ...settings, OCS_ENTRY_VERSION: "v2", OCS_BASE_URL: "http://localhost:3000" },
    { ...settings, OCS_SIGNING_KEY: key + "\n" }, { ...settings, OCS_DOWNLOAD_TOKEN: token + "\n" },
    { OCS_EXTERNAL_REFERENCE: "CALCULO-789\n" }, { OCS_PARTNER_SLUG: "demo\n" }
  ]) assert.throws(() => loadConfig(env), Error)
  const config = loadConfig(settings)
  assert.throws(() => quotationUrl(config, []))
  assert.throws(() => quotationUrl(config, [{ id: items[0].id + "\n" }]))
})

test("V2 de pré-preenchimento agrupa e codifica os campos e assina o link sem alterar o download", async () => {
  const config = loadConfig({ ...settings, OCS_CONTRACT_PROFILE: "prefill", OCS_ENTRY_VERSION: "v2", OCS_EXTERNAL_REFERENCE: "CALCULO-789" })
  assert.equal(config.downloadPath, "/integrations/ocs/v1/files")
  assert.throws(() => loadConfig({ OCS_CONTRACT_PROFILE: "prefill", OCS_DOWNLOAD_VERSION: "v2" }), /OCS_DOWNLOAD_TOKEN/)
  const sample = { ...items[0], prefill: { thickness_system: "POL", thickness_value: '1/4"', quantity: 2 } }
  const url = new URL(quotationUrl(config, [items[0], sample]))
  assert.equal(url.hash, "")
  assert.match(url.search, /items%5B0%5D%5Bthickness_value%5D=%2316/)
  assert.match(url.search, /items%5B1%5D%5Bthickness_value%5D=1%2F4%22/)
  assert.equal(url.searchParams.get("items[0][item_id]"), url.searchParams.get("items[1][item_id]"))
  assert.equal(url.searchParams.get("items[1][quantity]"), "2")
  assert.equal(url.searchParams.has("items[1][material]"), false)
  assert.equal(url.searchParams.has("item_id"), false)
  const received = Object.fromEntries([...url.searchParams].map(([name, value]) => [name, [value]]))
  assert.equal(url.searchParams.get("sig"), signEntry(key, config.slug, received))
  assert.equal(url.searchParams.get("external_reference"), "CALCULO-789")

  await withServer(config, async (origin) => {
    const selection = new URL("/quote", origin)
    selection.searchParams.append("item_id", items[0].id)
    selection.searchParams.append("item_id", items[0].id)
    selection.searchParams.set("items[0][quantity]", "99")
    const response = await fetch(selection, { redirect: "manual" })
    assert.equal(response.status, 302)
    const params = new URL(response.headers.get("location")).searchParams
    assert.equal(params.get("items[0][quantity]"), "4")
    assert.equal(params.get("items[1][item_id]"), items[0].id)
    const file = await fetch(`${origin}${config.downloadPath}?item_id=${items[0].id}`)
    assert.deepEqual(Buffer.from(await file.arrayBuffer()), await readFile(items[0].path))
  })
})

test("V1 do perfil prefill mantém query plana e a ordem das ocorrências", () => {
  const config = loadConfig({ OCS_CONTRACT_PROFILE: "prefill" })
  const selected = [items[1], items[0], items[1]]
  const params = new URL(quotationUrl(config, selected)).searchParams
  assert.deepEqual([...params], [["v", "1"], ...selected.map(({ id }) => ["item_id", id])])
})
