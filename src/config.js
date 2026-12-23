import { publicParameters } from "../public/quotation.js"
import { signEntry } from "./signature.js"

const optionalReference = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/

export const usesPrefill = (config) => config.context === "prefill" && config.entryVersion === "v2"

export const validItemReference = (value) => typeof value === "string" && value.trim() === value && (
  /^(?:[A-Za-z][A-Za-z0-9_-]{0,31}-)?[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value) ||
  (/^[A-Za-z0-9_-]{22,128}$/.test(value) && /[A-Za-z]/.test(value) && new Set(value).size >= 8)
)

const versions = ["v1", "v2"]
const legacyKeys = ["OCS_PARTNER_SLUG", "OCS_ENTRY_VERSION", "OCS_DOWNLOAD_VERSION", "OCS_DOWNLOAD_TOKEN",
  "OCS_SECONDARY_SLUG", "OCS_SECONDARY_DOWNLOAD_VERSION", "OCS_SECONDARY_DOWNLOAD_TOKEN", "OCS_SIGNING_KEY",
  "OCS_CONTRACT_PROFILE"]

// Mantém o cadastro principal e os caminhos já usados pelos arquivos .env anteriores.
function legacyRegistrations(env) {
  const entry = env.OCS_ENTRY_VERSION || "v1"
  if (!versions.includes(entry)) throw new Error("OCS_ENTRY_VERSION deve ser v1 ou v2.")
  if (env.OCS_CONTRACT_PROFILE && !["authenticated", "prefill"].includes(env.OCS_CONTRACT_PROFILE)) {
    throw new Error("OCS_CONTRACT_PROFILE deve ser authenticated ou prefill.")
  }
  const main = { entry, slug: "OCS_PARTNER_SLUG", download: "OCS_DOWNLOAD", key: "OCS_SIGNING_KEY" }
  if (!env.OCS_SECONDARY_SLUG) {
    if (env.OCS_SECONDARY_DOWNLOAD_VERSION || env.OCS_SECONDARY_DOWNLOAD_TOKEN) {
      throw new Error("Defina OCS_SECONDARY_SLUG para configurar o segundo cadastro.")
    }
    return [main]
  }
  return [main, { entry: entry === "v1" ? "v2" : "v1", slug: "OCS_SECONDARY_SLUG",
    download: "OCS_SECONDARY_DOWNLOAD", key: "OCS_SIGNING_KEY" }]
}

function registrations(env) {
  const blocks = versions.map((entry) => {
    const prefix = "OCS_ENTRY_" + entry.toUpperCase()
    return { entry, slug: prefix + "_SLUG", download: prefix + "_DOWNLOAD", key: prefix + "_SIGNING_KEY" }
  })
  if (!Object.keys(env).some((name) => /^OCS_ENTRY_V[12]_/.test(name))) return legacyRegistrations(env)
  const mixed = legacyKeys.find((name) => env[name])
  if (mixed) throw new Error("Não misture " + mixed + " com os blocos de entrada V1 e V2.")
  for (const block of blocks) {
    const version = env[block.download + "_VERSION"]
    if (!env[block.slug] && (env[block.key] || env[block.download + "_TOKEN"] || (version && version !== "v1"))) {
      throw new Error("Defina " + block.slug + " para configurar essa entrada.")
    }
  }
  const enabled = blocks.filter((block) => env[block.slug])
  if (!enabled.length) throw new Error("Informe OCS_ENTRY_V1_SLUG ou OCS_ENTRY_V2_SLUG.")
  return enabled
}

export function loadConfig(env = process.env) {
  const common = sharedSettings(env)
  const [main, secondary] = registrations(env).map((block) => registration(env, common, block))
  if (secondary) {
    if (secondary.slug === main.slug) throw new Error("Use slugs distintos para as duas entradas.")
    if (main.downloadVersion === "v2" && secondary.downloadVersion === "v2" &&
        main.downloadToken === secondary.downloadToken) {
      throw new Error("Use um token de download exclusivo para cada integração.")
    }
    secondary.downloadPath += "/" + secondary.slug
  }
  const initial = env.DEMO_DEFAULT_EXAMPLE ||
    (env.OCS_CONTRACT_PROFILE === "prefill" && main.entryVersion === "v2" ? "prefill" : main.entryVersion)
  const configured = { ...main, secondary }
  const selected = contextFor(configured, initial)
  if (!selected?.available) {
    throw new Error("DEMO_DEFAULT_EXAMPLE deve ser v1, v2 ou prefill e usar uma entrada configurada.")
  }
  // A aba inicial não determina o caminho do download de nenhuma entrada.
  return selected.entryVersion === main.entryVersion
    ? { ...configured, context: initial }
    : { ...secondary, secondary: main, context: initial }
}

export function contextFor(config, context = config.context) {
  if (!["v1", "v2", "prefill"].includes(context)) return null
  const entryVersion = context === "v1" ? "v1" : "v2"
  const registration = config.entryVersion === entryVersion ? config : config.secondary
  const fallback = { ocsBaseUrl: config.ocsBaseUrl, scenariosEnabled: config.scenariosEnabled, entryVersion }
  return { ...(registration || fallback), context, available: Boolean(registration) }
}

function sharedSettings(env) {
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
  if (!["http:", "https:"].includes(baseUrl.protocol) || baseUrl.username || baseUrl.password ||
      baseUrl.pathname !== "/" || baseUrl.search || baseUrl.hash) {
    throw new Error("OCS_BASE_URL deve usar HTTP ou HTTPS, sem caminho, credenciais, query ou fragmento.")
  }
  const externalReference = env.OCS_EXTERNAL_REFERENCE || ""
  if (externalReference && (externalReference.trim() !== externalReference || !optionalReference.test(externalReference))) {
    throw new Error("OCS_EXTERNAL_REFERENCE deve ter de 1 a 128 caracteres: letras ASCII, números, hífen ou sublinhado; comece com letra ou número.")
  }

  return {
    port: Number(port), ocsBaseUrl: baseUrl.origin, externalReference,
    scenariosEnabled: env.DEMO_ENABLE_SCENARIOS === "true"
  }
}

function registration(env, common, { entry, slug: slugName, download, key }) {
  const slug = env[slugName] || "parceiro-demo"
  if (slug.trim() !== slug || slug.length > 64 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new Error(slugName + " deve conter letras minúsculas, números e hífens entre palavras, até 64 caracteres.")
  }
  if (entry === "v2" && !common.ocsBaseUrl.startsWith("https:")) {
    throw new Error("A entrada V2 exige OCS_BASE_URL com HTTPS, inclusive em homologação.")
  }
  const signingKey = env[key] || ""
  if ((entry === "v2" || signingKey) && !/^[A-Za-z0-9_-]{43}$/.test(signingKey)) {
    throw new Error(key + " deve ser o texto de 43 caracteres fornecido pela OCS para entrada V2.")
  }

  const downloadVersion = env[download + "_VERSION"] || "v1"
  if (!versions.includes(downloadVersion)) throw new Error(download + "_VERSION deve ser v1 ou v2.")
  const downloadToken = env[download + "_TOKEN"] || ""
  if ((downloadVersion === "v2" || downloadToken) && !/^[A-Za-z0-9+._~/-]{32,2048}=*$/.test(downloadToken)) {
    throw new Error(download + "_TOKEN deve ser um token Bearer de alta entropia, com ao menos 32 caracteres, sem espaços.")
  }
  return {
    ...common, slug, entryVersion: entry, context: entry, downloadVersion,
    downloadPath: `/integrations/ocs/${downloadVersion}/files`, signingKey, downloadToken
  }
}

export function quotationUrl(config, items, options = {}) {
  if (!Array.isArray(items) || !items.length || items.some((item) => !validItemReference(item.id))) {
    throw new Error("Selecione referências válidas de arquivos autorizados.")
  }
  const externalReference = options.external_reference ?? config.externalReference
  if (externalReference && (externalReference.trim() !== externalReference || !optionalReference.test(externalReference))) {
    throw new Error("Referência externa inválida.")
  }
  const values = publicParameters(config.entryVersion, usesPrefill(config), items, externalReference)
  const url = new URL(`/p/${config.slug}/import`, config.ocsBaseUrl)
  for (const [name, entries] of Object.entries(values)) {
    for (const value of entries) url.searchParams.append(name, value)
  }
  if (config.entryVersion === "v2") {
    url.searchParams.set("sig", signEntry(config.signingKey, config.slug, values))
  }
  return url.href
}
