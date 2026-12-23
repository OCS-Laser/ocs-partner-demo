import assert from "node:assert/strict"
import { once } from "node:events"
import { createHash, createHmac } from "node:crypto"
import { readFile } from "node:fs/promises"
import { createServer } from "node:http"
import { test } from "node:test"
import { parseEnv } from "node:util"
import { createApp } from "../src/app.js"
import { items } from "../src/catalog.js"
import { contextFor, loadConfig, quotationUrl } from "../src/config.js"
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

test("o .env.example inicia apenas a entrada V1, sem credenciais", async () => {
  const env = parseEnv(await readFile(new URL("../.env.example", import.meta.url), "utf8"))
  const config = loadConfig(env)
  assert.equal(config.context, "v1")
  assert.equal(config.slug, "parceiro-demo")
  assert.equal(config.downloadPath, "/integrations/ocs/v1/files")
  assert.equal(contextFor(config, "prefill").available, false)
  assert.equal(config.scenariosEnabled, false)
})

const entryV2 = {
  OCS_BASE_URL: "https://ocs.example", OCS_ENTRY_V2_SLUG: "oficina-v2", OCS_ENTRY_V2_SIGNING_KEY: key
}

test("uma única entrada V2 oferece as duas abas e mantém o endpoint sem sufixo", () => {
  const config = loadConfig({ ...entryV2, DEMO_DEFAULT_EXAMPLE: "prefill" })
  assert.equal(contextFor(config, "v1").available, false)
  assert.equal(config.downloadPath, "/integrations/ocs/v1/files")
  for (const example of ["v2", "prefill"]) {
    const url = new URL(quotationUrl(contextFor(config, example), [items[0]]))
    assert.equal(url.pathname, "/p/oficina-v2/import")
    assert.ok(url.searchParams.has("sig"))
    assert.equal(url.searchParams.has("items[0][quantity]"), example === "prefill")
  }
})

test("a aba inicial não troca os endpoints nem as credenciais das entradas", async () => {
  const env = { ...entryV2, OCS_ENTRY_V1_SLUG: "oficina-v1",
    OCS_ENTRY_V1_DOWNLOAD_VERSION: "v2", OCS_ENTRY_V1_DOWNLOAD_TOKEN: token }
  for (const example of ["v1", "v2", "prefill"]) {
    const config = loadConfig({ ...env, DEMO_DEFAULT_EXAMPLE: example })
    assert.equal(contextFor(config).context, example)
    assert.equal(contextFor(config, "v1").downloadPath, "/integrations/ocs/v2/files")
    assert.equal(contextFor(config, "v2").downloadPath, "/integrations/ocs/v1/files/oficina-v2")
    await withServer(config, async (origin) => {
      const page = await (await fetch(origin)).text()
      assert.ok(page.includes(`href="/?context=${example}" aria-current="page"`))
      const response = await fetch(origin + "/quote?item_id=" + items[0].id, { redirect: "manual" })
      const url = new URL(response.headers.get("location"))
      assert.equal(url.pathname, example === "v1" ? "/p/oficina-v1/import" : "/p/oficina-v2/import")
      assert.equal(url.searchParams.has("sig"), example !== "v1")
      assert.equal(url.searchParams.has("items[0][quantity]"), example === "prefill")
    })
  }
})

test("erros de configuração identificam a entrada e não expõem credenciais", () => {
  assert.throws(() => loadConfig({ ...entryV2, OCS_ENTRY_V2_SIGNING_KEY: "" }), /OCS_ENTRY_V2_SIGNING_KEY/)
  assert.throws(() => loadConfig({ ...entryV2, OCS_ENTRY_V2_DOWNLOAD_VERSION: "v2" }), /OCS_ENTRY_V2_DOWNLOAD_TOKEN/)
  assert.throws(() => loadConfig({ ...entryV2, OCS_ENTRY_V1_DOWNLOAD_TOKEN: token }), /OCS_ENTRY_V1_SLUG/)
  assert.throws(() => loadConfig({ ...entryV2, OCS_ENTRY_VERSION: "v2" }), /Não misture/)
  assert.throws(() => loadConfig({ OCS_ENTRY_V1_SLUG: "", OCS_ENTRY_V2_SLUG: "" }), /SLUG/)
  assert.throws(() => loadConfig({ ...entryV2, DEMO_DEFAULT_EXAMPLE: "v1" }), /DEMO_DEFAULT_EXAMPLE/)
  assert.throws(() => loadConfig({ ...entryV2, DEMO_DEFAULT_EXAMPLE: "authenticated" }), /DEMO_DEFAULT_EXAMPLE/)
})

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
        const disposition = download.headers.get("content-disposition")
        assert.ok([`attachment; filename=${item.filename}`, `attachment; filename="${item.filename}"`].includes(disposition))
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

const dual = { ...entryV2, OCS_ENTRY_V1_SLUG: "oficina-v1" }
const secondToken = "token-do-segundo-cadastro-exclusivo-de-teste"

async function quote(origin, context, action, fields = {}, ids = []) {
  const query = new URLSearchParams({ context, action, ...fields })
  for (const id of ids) query.append("item_id", id)
  const response = await fetch(`${origin}/quote?${query}`, { redirect: "manual" })
  assert.equal(response.status, 302)
  return new URL(response.headers.get("location"))
}

test("cadastro ausente permite estudar o exemplo, não executar com outro slug", async () => {
  for (const entry of ["v1", "v2"]) {
    await withServer(loadConfig({ ...settings, OCS_ENTRY_VERSION: entry }), async (origin) => {
      const contexts = entry === "v1" ? ["v2", "prefill"] : ["v1"]
      for (const context of contexts) {
        const html = await (await fetch(`${origin}/?context=${context}`)).text()
        assert.match(html, /configure um cadastro com entrada/)
        assert.match(html, /data-preview="selected"/)
        assert.equal((html.match(/data-quote="[^"]+" disabled/g) || []).length, 5)
        const response = await fetch(`${origin}/quote?context=${context}&action=all`, { redirect: "manual" })
        assert.equal(response.status, 400)
        assert.equal(response.headers.get("location"), null)
      }
    })
  }
})

test("a mesma instância atende os três exemplos em paralelo, sem misturar destinos nem campos", async () => {
  const config = loadConfig({ ...dual, OCS_EXTERNAL_REFERENCE: "teste-123" })
  await withServer(config, async (origin) => {
    const ids = [items[1].id, items[0].id, items[1].id]
    const [v1, v2, prefill] = await Promise.all([
      quote(origin, "v1", "selected", {}, ids),
      quote(origin, "v2", "selected", {}, ids),
      quote(origin, "prefill", "selected", { quantity_1: "6" }, ids)
    ])
    assert.equal(v1.pathname, "/p/oficina-v1/import")
    assert.deepEqual(v1.searchParams.getAll("item_id"), ids)
    assert.equal(v1.searchParams.has("sig"), false)
    for (const url of [v2, prefill]) {
      assert.equal(url.pathname, "/p/oficina-v2/import")
      assert.equal(url.searchParams.get("external_reference"), "teste-123")
      assert.deepEqual(ids.map((_, i) => url.searchParams.get(`items[${i}][item_id]`)), ids)
      const values = Object.fromEntries([...url.searchParams].map(([name, value]) => [name, [value]]))
      assert.equal(url.searchParams.get("sig"), signEntry(key, config.secondary.slug, values))
    }
    assert.equal(v2.searchParams.has("items[0][quantity]"), false)
    assert.equal(prefill.searchParams.get("items[0][quantity]"), "6")
    assert.equal(prefill.searchParams.has("items[1][quantity]"), false)
    assert.equal(prefill.searchParams.get("items[2][quantity]"), "6")
  })
})

test("cada ação usa as edições da peça incluída; omissões não reintroduzem o exemplo", async () => {
  await withServer(loadConfig(dual), async (origin) => {
    const ids = [items[1].id]
    const fields = {
      material_0: items[0].prefill.material, thickness_0: "POL", quantity_0: "7",
      material_1: items[1].prefill.material, thickness_1: "", quantity_1: "6",
      material_2: "", quantity_2: ""
    }
    const [single, selected, all] = await Promise.all(["0", "selected", "all"].map(async (action) =>
      (await quote(origin, "prefill", action, fields, ids)).searchParams))
    assert.equal(single.get("items[0][item_id]"), items[0].id)
    assert.equal(single.get("items[0][quantity]"), "7")
    assert.equal(single.get("items[0][thickness_value]"), '1/4"')
    assert.equal(single.has("items[1][item_id]"), false)
    assert.equal(selected.get("items[0][item_id]"), items[1].id)
    assert.equal(selected.get("items[0][material]"), fields.material_1)
    assert.equal(selected.get("items[0][quantity]"), "6")
    assert.equal(selected.has("items[0][thickness_value]"), false)
    assert.equal(selected.has("items[0][thickness_system]"), false)
    assert.equal(all.get("items[0][thickness_system]"), "POL")
    assert.equal(all.get("items[1][quantity]"), "6")
    assert.equal(all.get("items[2][item_id]"), items[2].id)
    assert.equal(all.has("items[2][quantity]"), false)
    const blank = await quote(origin, "prefill", "1", { quantity_0: "-1", quantity_1: "", material_1: "" })
    assert.deepEqual([...blank.searchParams.keys()], ["v", "items[0][item_id]", "sig"])
    assert.equal(items[1].prefill.quantity, 2)
  })
})

test("o servidor não assina contexto, posição, campo ou atributo arbitrário", async () => {
  await withServer(loadConfig(dual), async (origin) => {
    const invalid = [
      "context=outro&action=all", "context=v1&action=0&quantity_0=9", "context=v2&action=1&material_1=inox",
      "context=prefill&action=selected", "context=prefill&action=3", "context=v2&context=v1&action=all",
      ...["slug=outro", "origin=https://example.org", "sig=dado", "external_reference=meu-id", "token=a",
        "item_id=nao-autorizado", "quantity_3=10", "quantity_0=3&quantity_0=4", "material_0=aco",
        "thickness_0=MSG", `material_0=${items[0].prefill.material}&thickness_0=MM`,
        "items[0][quantity]=1", "quantity_0=0", "quantity_0=-1", "quantity_0=1.5", "quantity_0=2147483648"
      ].map((field) => "context=prefill&action=all&" + field)
    ]
    for (const query of invalid) {
      const response = await fetch(origin + "/quote?" + query, { redirect: "manual" })
      assert.equal(response.status, 400, query)
      assert.equal(response.headers.get("location"), null)
    }
  })
})

test("dois downloads V2 expõem caminhos distintos e não aceitam token cruzado", async () => {
  const env = {
    ...dual, OCS_ENTRY_V1_DOWNLOAD_VERSION: "v2", OCS_ENTRY_V1_DOWNLOAD_TOKEN: token,
    OCS_ENTRY_V2_DOWNLOAD_VERSION: "v2", OCS_ENTRY_V2_DOWNLOAD_TOKEN: secondToken
  }
  for (const override of [
    { OCS_ENTRY_V2_SLUG: "" }, { OCS_ENTRY_V2_SLUG: dual.OCS_ENTRY_V1_SLUG },
    { OCS_ENTRY_V2_DOWNLOAD_TOKEN: token }, { OCS_ENTRY_V2_DOWNLOAD_TOKEN: "" },
    { OCS_ENTRY_V2_SIGNING_KEY: "" }, { OCS_BASE_URL: "http://localhost:3000" }
  ]) assert.throws(() => loadConfig({ ...env, ...override }))
  const config = loadConfig(env)
  assert.equal(config.downloadPath, "/integrations/ocs/v2/files")
  assert.equal(config.secondary.downloadPath, config.downloadPath + "/oficina-v2")
  await withServer(config, async (origin, events) => {
    for (const [registration, otherToken] of [[config, secondToken], [config.secondary, token]]) {
      const url = origin + registration.downloadPath + "?item_id=" + items[0].id
      for (const credential of [registration.downloadToken, otherToken, ""]) {
        const response = await fetch(url, { headers: credential ? { Authorization: `Bearer ${credential}` } : {} })
        assert.equal(response.status, credential === registration.downloadToken ? 200 : 401)
        await response.arrayBuffer()
      }
    }
    for (const path of ["/?context=prefill", "/catalog.js", "/quotation.js"]) {
      const response = await fetch(origin + path)
      assert.equal(response.status, 200)
      assert.match(response.headers.get("content-security-policy"), /script-src 'self';/)
      const output = await response.text()
      for (const secret of [key, token, secondToken]) assert.ok(!(output + events.join()).includes(secret))
      assert.doesNotMatch(output, /sig=|<script>(?!<\/script>)/)
    }
  })
})

test("o formato anterior mantém a entrada V2 principal e o download V2 na outra entrada", async () => {
  const config = loadConfig({ ...settings, OCS_ENTRY_VERSION: "v2", OCS_SECONDARY_SLUG: "oficina-v1",
    OCS_SECONDARY_DOWNLOAD_VERSION: "v2", OCS_SECONDARY_DOWNLOAD_TOKEN: secondToken })
  await withServer(config, async (origin) => {
    const request = (registration, headers) => fetch(origin + registration.downloadPath + "?item_id=" + items[0].id, { headers })
    assert.equal((await request(config)).status, 200)
    assert.equal((await request(config.secondary)).status, 401)
    assert.equal((await request(config.secondary, { Authorization: "Bearer " + secondToken })).status, 200)
    assert.equal((await quote(origin, "v1", "all")).pathname, "/p/oficina-v1/import")
    const html = await (await fetch(origin + "/?context=v1")).text()
    assert.match(html, /documentacao-v2#download-v2/)
    assert.match(html, /documentacao#referencia/)
  })
})
