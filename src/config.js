export function loadConfig(env = process.env) {
  const port = env.PORT ?? "3001"
  if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
    throw new Error("PORT deve ser um número inteiro entre 1 e 65535.")
  }

  let baseUrl
  try {
    baseUrl = new URL(env.OCS_BASE_URL || "http://localhost:3000")
  } catch {
    throw new Error("OCS_BASE_URL deve ser uma URL válida.")
  }
  const localHttp = baseUrl.protocol === "http:" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(baseUrl.hostname)
  if ((!localHttp && baseUrl.protocol !== "https:") || baseUrl.username || baseUrl.password ||
      baseUrl.pathname !== "/" || baseUrl.search || baseUrl.hash) {
    throw new Error("OCS_BASE_URL deve usar HTTPS (ou HTTP local), sem caminho, credenciais, query ou fragmento.")
  }

  const slug = env.OCS_PARTNER_SLUG || "parceiro-demo"
  if (slug.length > 64 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new Error("OCS_PARTNER_SLUG deve conter letras minúsculas, números e hífens entre palavras, até 64 caracteres.")
  }

  const optional = (key) => {
    const value = env[key] || ""
    if (value && !/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(value)) {
      throw new Error(`${key} deve ter de 1 a 128 caracteres: letras ASCII, números, hífen ou sublinhado; comece com letra ou número.`)
    }
    return value
  }

  return {
    port: Number(port),
    ocsBaseUrl: baseUrl.origin,
    slug,
    couponCode: optional("OCS_COUPON_CODE"),
    externalReference: optional("OCS_EXTERNAL_REFERENCE")
  }
}

export function quotationUrl(config, items) {
  const url = new URL(`/p/${config.slug}/import`, config.ocsBaseUrl)
  url.searchParams.set("v", "1")
  for (const item of items) url.searchParams.append("item_id", item.id)
  if (config.couponCode) url.searchParams.set("coupon_code", config.couponCode)
  if (config.externalReference) url.searchParams.set("external_reference", config.externalReference)
  return url.href
}
