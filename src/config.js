import { signEntry } from "./signature.js"

const optionalReference = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/
const prefillFields = ["material", "thickness_system", "thickness_value", "quantity"]

export const usesPrefill = (config) => config.contractProfile === "prefill" && config.entryVersion === "v2"

export const validItemReference = (value) => typeof value === "string" && value.trim() === value && (
  /^(?:[A-Za-z][A-Za-z0-9_-]{0,31}-)?[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value) ||
  (/^[A-Za-z0-9_-]{22,128}$/.test(value) && /[A-Za-z]/.test(value) && new Set(value).size >= 8)
)

export function loadConfig(env = process.env) {
  const port = env.PORT ?? "3001"
  if (String(port).trim() !== String(port) || !/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
    throw new Error("PORT deve ser um número inteiro entre 1 e 65535.")
  }

  let baseUrl
  try {
    baseUrl = new URL(env.OCS_BASE_URL || "http://localhost:3000")
  } catch {
    throw new Error("OCS_BASE_URL deve ser uma URL válida.")
  }
  const version = (key) => {
    const value = env[key] || "v1"
    if (!["v1", "v2"].includes(value)) throw new Error(`${key} deve ser v1 ou v2.`)
    return value
  }
  const entryVersion = version("OCS_ENTRY_VERSION")
  const downloadVersion = version("OCS_DOWNLOAD_VERSION")
  const contractProfile = env.OCS_CONTRACT_PROFILE || "authenticated"
  if (!["authenticated", "prefill"].includes(contractProfile)) {
    throw new Error("OCS_CONTRACT_PROFILE deve ser authenticated ou prefill.")
  }
  if (contractProfile === "prefill" && downloadVersion !== "v1") {
    throw new Error("O perfil prefill usa o endpoint de download V1.")
  }
  if (!["http:", "https:"].includes(baseUrl.protocol) || baseUrl.username || baseUrl.password ||
      baseUrl.pathname !== "/" || baseUrl.search || baseUrl.hash) {
    throw new Error("OCS_BASE_URL deve usar HTTP ou HTTPS, sem caminho, credenciais, query ou fragmento.")
  }
  const signedEntry = contractProfile === "authenticated" && entryVersion === "v2"
  if (signedEntry && baseUrl.protocol !== "https:") {
    throw new Error("A entrada V2 autenticada exige OCS_BASE_URL com HTTPS, inclusive em homologação.")
  }
  const signingKey = env.OCS_SIGNING_KEY || ""
  if ((signedEntry || signingKey) && (signingKey.length !== 43 || !/^[A-Za-z0-9_-]{43}$/.test(signingKey))) {
    throw new Error("OCS_SIGNING_KEY deve ser o texto de 43 caracteres fornecido pela OCS para entrada V2.")
  }
  const downloadToken = env.OCS_DOWNLOAD_TOKEN || ""
  if ((downloadVersion === "v2" || downloadToken) && (downloadToken.trim() !== downloadToken ||
      !/^[A-Za-z0-9\-._~+/]{32,2048}=*$/.test(downloadToken))) {
    throw new Error("OCS_DOWNLOAD_TOKEN deve ser um token Bearer de alta entropia, com ao menos 32 caracteres, sem espaços.")
  }

  const slug = env.OCS_PARTNER_SLUG || "parceiro-demo"
  if (slug.trim() !== slug || slug.length > 64 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new Error("OCS_PARTNER_SLUG deve conter letras minúsculas, números e hífens entre palavras, até 64 caracteres.")
  }

  const optional = (key) => {
    const value = env[key] || ""
    if (value && (value.trim() !== value || !optionalReference.test(value))) {
      throw new Error(`${key} deve ter de 1 a 128 caracteres: letras ASCII, números, hífen ou sublinhado; comece com letra ou número.`)
    }
    return value
  }

  return {
    port: Number(port),
    ocsBaseUrl: baseUrl.origin,
    slug,
    contractProfile,
    entryVersion,
    downloadVersion,
    downloadPath: `/integrations/ocs/${downloadVersion}/files`,
    signingKey,
    downloadToken,
    scenariosEnabled: env.DEMO_ENABLE_SCENARIOS === "true",
    couponCode: optional("OCS_COUPON_CODE"),
    externalReference: optional("OCS_EXTERNAL_REFERENCE")
  }
}

export function quotationUrl(config, items, options = {}) {
  if (!Array.isArray(items) || !items.length || items.some((item) => !validItemReference(item.id))) {
    throw new Error("Selecione referências válidas de arquivos autorizados.")
  }
  const values = { v: [config.entryVersion.slice(1)] }
  if (usesPrefill(config)) {
    items.forEach((item, position) => {
      values[`items[${position}][item_id]`] = [item.id]
      for (const field of prefillFields) {
        const value = item.prefill?.[field]
        if (value !== undefined && value !== null) values[`items[${position}][${field}]`] = [value]
      }
    })
  } else {
    values.item_id = items.map((item) => item.id)
  }
  for (const name of ["coupon_code", "external_reference"]) {
    const value = options[name] ?? (name === "coupon_code" ? config.couponCode : config.externalReference)
    if (value && (value.trim() !== value || !optionalReference.test(value))) throw new Error(`Referência opcional inválida: ${name}.`)
    if (value) values[name] = [value]
  }
  const url = new URL(`/p/${config.slug}/import`, config.ocsBaseUrl)
  for (const [name, entries] of Object.entries(values)) {
    for (const value of entries) url.searchParams.append(name, value)
  }
  if (config.contractProfile === "authenticated" && config.entryVersion === "v2") {
    url.searchParams.set("sig", signEntry(config.signingKey, config.slug, values))
  }
  return url.href
}
