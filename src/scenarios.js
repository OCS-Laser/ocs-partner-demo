import { createHash } from "node:crypto"
import { quotationUrl } from "./config.js"

// Stable public fixture IDs, never production access tokens.
export const demoReference = (name) => `demo_${createHash("sha256").update(name).digest("base64url")}`

const cases = [
  ["octet-dxf", "DXF como octet-stream", "Arquivo DXF aceito com nome e conteúdo correspondentes."],
  ["octet-dwg", "DWG como octet-stream", "Arquivo DWG aceito com nome e conteúdo correspondentes."],
  ["digest", "SHA-256 correto", "Digest correto em Base64; arquivo aceito."],
  ["missing", "Arquivo inexistente", "404; a OCS informa indisponibilidade e oferece o retorno."],
  ["unauthorized", "Credencial recusada", "401; falha operacional, sem repetição automática."],
  ["forbidden", "Exportação sem permissão", "403; falha operacional, sem repetição automática."],
  ["retry-429", "Limite temporário e recuperação", "429 na primeira consulta da importação; depois, arquivo válido."],
  ["retry-503", "Falha temporária e recuperação", "503 na primeira consulta da importação; depois, arquivo válido."],
  ["unavailable", "Serviço indisponível", "503 em todas as consultas; a OCS encerra após sua política de repetição."],
  ["timeout", "Timeout de leitura", "Espera de 6 segundos; supera o limite de leitura de 5 segundos da OCS."],
  ["empty", "Arquivo vazio", "200 sem bytes; deve ser rejeitado."],
  ["html", "HTML em vez do arquivo", "200 com HTML; deve ser rejeitado."],
  ["wrong-extension", "Extensão e conteúdo incompatíveis", "Nome DWG com conteúdo DXF; deve ser rejeitado."],
  ["redirect", "Redirecionamento de download", "302; a OCS não deve seguir o destino."],
  ["compressed", "Conteúdo comprimido", "Content-Encoding gzip; a OCS deve rejeitar."],
  ["bad-digest", "Checksum incorreto", "Digest incompatível com os bytes; deve ser rejeitado."]
]
export const fileScenarios = cases.map(([key, title, expected]) => ({ key, title, expected, id: demoReference(key) }))

export const entryScenarios = [
  ["multiple", "Vários arquivos", "Todos os arquivos selecionados chegam à cotação."],
  ["duplicate", "Referências repetidas", "A assinatura inclui as repetições; a OCS importa cada referência uma vez."],
  ["coupon", "Cupom opcional", "Envia o cupom configurado ou CORTE10; confirme o acordo no ambiente OCS."],
  ["external-reference", "Referência externa", "Envia CALCULO-789 para suporte."],
  ["both-options", "Os dois opcionais", "Inclui cupom e referência externa no cálculo da assinatura."],
  ["partial", "Arquivo disponível e indisponível", "Acompanhe a falha no segundo arquivo e o retorno ao parceiro."],
  ["wrong-version", "Versão divergente", "400 na entrada; não deve criar importação."],
  ["invalid-reference", "Referência inválida", "400 na entrada; não deve criar importação."],
  ["unknown-field", "Campo desconhecido", "Entrada V2 rejeita com 400; V1 mantém seu contrato atual."],
  ["bad-encoding", "Codificação inválida", "400 para escape percentual inválido."],
  ["missing-signature", "Assinatura ausente", "Entrada V2 rejeita com 400."],
  ["tampered-item", "Item alterado após assinar", "Entrada V2 rejeita com 400."],
  ["tampered-option", "Opcional alterado após assinar", "Entrada V2 rejeita com 400."],
  ["removed-option", "Opcional removido após assinar", "Entrada V2 rejeita com 400."],
  ["added-option", "Opcional incluído após assinar", "Entrada V2 rejeita com 400."],
  ["foreign-signature", "Chave de outra integração", "Entrada V2 rejeita com 400."]
].map(([key, title, expected]) => ({ key, title, expected }))

export function scenarioUrl(config, key, items) {
  const [first, second] = items
  const file = fileScenarios.find((scenario) => scenario.key === key)
  if (file) return quotationUrl(config, [file])
  if (!entryScenarios.some((scenario) => scenario.key === key)) throw new Error("Cenário inexistente.")
  let selected = [first]
  const options = { coupon_code: "", external_reference: "" }
  if (key === "multiple") selected = items
  if (key === "duplicate") selected = [first, second, first]
  if (key === "partial") selected = [first, fileScenarios.find((scenario) => scenario.key === "missing")]
  if (["coupon", "both-options", "removed-option"].includes(key)) options.coupon_code = config.couponCode || "CORTE10"
  if (["external-reference", "both-options", "tampered-option"].includes(key)) options.external_reference = "CALCULO-789"
  const signingConfig = key === "foreign-signature"
    ? { ...config, signingKey: (config.signingKey === "B".repeat(43) ? "C" : "B").repeat(43) } : config
  const url = new URL(quotationUrl(signingConfig, selected, options))
  if (key === "wrong-version") url.searchParams.set("v", config.entryVersion === "v2" ? "1" : "2")
  if (key === "invalid-reference") url.searchParams.set("item_id", "123")
  if (key === "unknown-field") url.searchParams.set("campo_desconhecido", "teste")
  if (key === "missing-signature") url.searchParams.delete("sig")
  if (key === "tampered-item") url.searchParams.set("item_id", second.id)
  if (key === "tampered-option") url.searchParams.set("external_reference", "ALTERADO-789")
  if (key === "removed-option") url.searchParams.delete("coupon_code")
  if (key === "added-option") url.searchParams.set("external_reference", "NOVO-789")
  return url.href + (key === "bad-encoding" ? "&external_reference=%GG" : "")
}
