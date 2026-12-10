import { createHash } from "node:crypto"
import { quotationUrl, usesPrefill } from "./config.js"
import { signEntry } from "./signature.js"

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
  ["slow-dxf", "DXF com transferência lenta", "Arquivo válido enviado em partes para permitir testar a retomada."],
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
  ["duplicate", "Referências repetidas", "A OCS importa cada ocorrência como um item, mesmo quando a referência é igual."],
  ["coupon", "Cupom opcional", "Envia o cupom configurado ou CORTE10; confirme o acordo no ambiente OCS."],
  ["external-reference", "Referência externa", "Envia CALCULO-789 para suporte."],
  ["both-options", "Os dois opcionais", "Inclui cupom e referência externa no cálculo da assinatura."],
  ["partial", "Arquivo disponível e indisponível", "Acompanhe a falha no segundo arquivo e o retorno ao parceiro."],
  ["wrong-version", "Versão divergente", "400 na entrada; não deve criar importação."],
  ["invalid-reference", "Referência inválida", "A posição inválida é omitida da cotação."],
  ["unknown-field", "Campo desconhecido", "Entrada V2 rejeita com 400; V1 mantém seu contrato atual."],
  ["bad-encoding", "Codificação inválida", "400 para escape percentual inválido."],
  ["missing-signature", "Assinatura ausente", "Entrada V2 rejeita com 400."],
  ["tampered-item", "Item alterado após assinar", "Entrada V2 rejeita com 400."],
  ["tampered-option", "Opcional alterado após assinar", "Entrada V2 rejeita com 400."],
  ["removed-option", "Opcional removido após assinar", "Entrada V2 rejeita com 400."],
  ["added-option", "Opcional incluído após assinar", "Entrada V2 rejeita com 400."],
  ["foreign-signature", "Chave de outra integração", "Entrada V2 rejeita com 400."]
].map(([key, title, expected]) => ({ key, title, expected }))

export const signatureScenarios = [
  "missing-signature", "tampered-item", "tampered-option", "removed-option", "added-option", "foreign-signature"
]
const authenticatedOnly = [...signatureScenarios, "wrong-version", "unknown-field", "bad-encoding"]
const prefillExpected = {
  duplicate: "A OCS abre a cotação com três itens na ordem enviada, incluindo o primeiro arquivo duas vezes.",
  "both-options": "Cupom e referência externa seguem fora dos grupos de itens.",
  partial: "A OCS lista o arquivo ausente e oferece seguir com a cotação parcial ou voltar ao parceiro.",
  "invalid-reference": "A OCS identifica a segunda posição como inválida e oferece seguir só com o primeiro arquivo."
}

const withPrefill = (item, prefill) => ({ ...item, prefill })
const inches = (item) => withPrefill(item, {
  ...item.prefill, thickness_system: "POL", thickness_value: '1/4"', quantity: 2
})

export const prefillScenarios = [
  ["prefill-full", "Preenchimento completo · MSG, POL e MM",
    "Os campos disponíveis no catálogo ativo chegam preenchidos e podem ser editados.",
    ([first, second]) => [first, inches(first), second]],
  ["prefill-missing-thickness", "Espessura não informada",
    "O arquivo entra. Material e quantidade são preenchidos quando válidos; o cliente escolhe a espessura.",
    ([first]) => [withPrefill(first, { material: first.prefill.material, quantity: 4 })]],
  ["prefill-unavailable-thickness", "Espessura reconhecida, mas indisponível",
    "Com a bitola #30 indisponível para esse material na OCS, apenas a espessura fica pendente.",
    ([first]) => [withPrefill(first, { ...first.prefill, thickness_value: "#30" })]],
  ["prefill-quantity-only", "Material desconhecido e quantidade válida",
    "O arquivo entra com quantidade preenchida. O cliente escolhe o material e a espessura.",
    ([first]) => [withPrefill(first, { ...first.prefill, material: "material-demo-inexistente" })]],
  ["prefill-invalid-quantity", "Quantidade inválida",
    "O arquivo entra. Material e espessura são preenchidos se disponíveis; o cliente informa a quantidade.",
    ([first]) => [withPrefill(first, { ...first.prefill, quantity: 0 })]],
  ["prefill-identical", "Dois grupos idênticos",
    "A OCS mantém dois itens distintos, mesmo com referência e atributos iguais.",
    ([first]) => [first, first]],
  ["prefill-missing-reference", "Referência não informada",
    "A OCS informa que falta a referência do item 2 e oferece seguir apenas com o primeiro arquivo.",
    ([first, second]) => [first, second]]
].map(([key, title, expected, select]) => ({ key, title, expected, select }))

const resumeScenario = {
  key: "resume", title: "Pausa e retomada",
  expected: "Depois de receber o primeiro arquivo, feche o acompanhamento por cerca de 35 segundos. Reabra o mesmo endereço no mesmo navegador; confira que o primeiro arquivo não é baixado novamente."
}

export function scenariosFor(config) {
  if (config.contractProfile !== "prefill") {
    return { entry: entryScenarios, prefill: [], files: fileScenarios.filter(({ key }) => key !== "slow-dxf") }
  }
  return {
    entry: [
      ...entryScenarios.filter(({ key }) => !authenticatedOnly.includes(key)).map((scenario) => ({
        ...scenario, expected: prefillExpected[scenario.key] ?? scenario.expected
      })),
      resumeScenario
    ],
    prefill: usesPrefill(config) ? prefillScenarios : [],
    files: fileScenarios.filter(({ key }) => key !== "slow-dxf" &&
      (config.downloadVersion === "v2" || !["unauthorized", "forbidden"].includes(key)))
  }
}

export function scenarioUrl(config, key, items) {
  const [first, second] = items
  const file = fileScenarios.find((scenario) => scenario.key === key)
  if (file) return quotationUrl(config, [file])
  const groups = scenariosFor(config)
  const scenario = [...groups.prefill, ...groups.entry].find((scenario) => scenario.key === key)
  if (!scenario) throw new Error("Cenário inexistente para este perfil.")
  let selected = scenario.select?.(items) ?? [first]
  const options = { coupon_code: "", external_reference: "" }
  if (key === "multiple") selected = items
  if (key === "duplicate") selected = [first, second, first]
  if (key === "partial") selected = [first, fileScenarios.find((scenario) => scenario.key === "missing")]
  if (key === "resume") selected = [first, fileScenarios.find((scenario) => scenario.key === "slow-dxf")]
  if (key === "invalid-reference") selected = [first, second]
  if (["coupon", "both-options", "removed-option"].includes(key)) options.coupon_code = config.couponCode || "CORTE10"
  if (["external-reference", "both-options", "tampered-option"].includes(key)) options.external_reference = "CALCULO-789"
  const signingConfig = key === "foreign-signature"
    ? { ...config, signingKey: (config.signingKey === "B".repeat(43) ? "C" : "B").repeat(43) } : config
  const url = new URL(quotationUrl(signingConfig, selected, options))
  if (key === "wrong-version") url.searchParams.set("v", config.entryVersion === "v2" ? "1" : "2")
  if (key === "invalid-reference") {
    if (config.entryVersion === "v2") {
      url.searchParams.set("items[1][item_id]", "123")
    } else {
      url.searchParams.delete("item_id", second.id)
      url.searchParams.append("item_id", "123")
    }
  }
  if (key === "prefill-missing-reference") url.searchParams.delete("items[1][item_id]")
  if (config.entryVersion === "v2" && ["invalid-reference", "prefill-missing-reference"].includes(key)) {
    // Estes casos validam a importação parcial de uma entrada autenticada.
    const values = Object.fromEntries([...url.searchParams].map(([name, value]) => [name, [value]]))
    url.searchParams.set("sig", signEntry(config.signingKey, config.slug, values))
  }
  if (key === "unknown-field") url.searchParams.set("campo_desconhecido", "teste")
  if (key === "missing-signature") url.searchParams.delete("sig")
  if (key === "tampered-item") url.searchParams.set("item_id", second.id)
  if (key === "tampered-option") url.searchParams.set("external_reference", "ALTERADO-789")
  if (key === "removed-option") url.searchParams.delete("coupon_code")
  if (key === "added-option") url.searchParams.set("external_reference", "NOVO-789")
  return url.href + (key === "bad-encoding" ? "&external_reference=%GG" : "")
}
