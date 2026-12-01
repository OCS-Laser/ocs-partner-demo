import assert from "node:assert/strict"
import { once } from "node:events"
import { createHash } from "node:crypto"
import { createServer } from "node:http"
import { test } from "node:test"
import { createApp } from "../src/app.js"
import { items } from "../src/catalog.js"
import { loadConfig } from "../src/config.js"
import { fileScenarios, entryScenarios, scenarioUrl } from "../src/scenarios.js"
import { signEntry } from "../src/signature.js"

const key = "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8"
const token = "test-download-token-exclusive-to-ocs-demo-2026"

function matchesSignature(config, url) {
  const values = Object.fromEntries(["v", "item_id", "coupon_code", "external_reference"].map((name) => [name, url.searchParams.getAll(name)]))
  return url.searchParams.get("sig") === signEntry(config.signingKey, config.slug, values)
}

test("links de homologação preservam assinaturas válidas e adulteram os casos negativos intencionais", () => {
  const config = loadConfig({ OCS_BASE_URL: "https://ocs.example", OCS_ENTRY_VERSION: "v2", OCS_SIGNING_KEY: key })
  for (const name of ["multiple", "duplicate", "coupon", "external-reference", "both-options", "partial"]) {
    assert.ok(matchesSignature(config, new URL(scenarioUrl(config, name, items))), name)
  }
  assert.equal(new URL(scenarioUrl(config, "duplicate", items)).searchParams.getAll("item_id").length, 3)
  for (const name of ["missing-signature", "tampered-item", "tampered-option", "removed-option", "added-option", "foreign-signature"]) {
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
      for (const scenario of [...entryScenarios, ...fileScenarios]) assert.ok(html.includes(`data-scenario="${scenario.key}"`), scenario.key)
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
