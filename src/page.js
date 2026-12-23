import { usesPrefill } from "./config.js"
import { scenariosFor, scenarioUrl } from "./scenarios.js"
import { materials, thicknesses } from "../public/quotation.js"
import { drawings } from "./drawings.js"
import { icon } from "./icons.js"

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[character])

const repo = "https://github.com/OCS-Laser/ocs-partner-demo"
const contexts = {
  v1: ["Entrada V1", "Envie apenas as referências dos desenhos. O cliente escolhe material, espessura e quantidade na OCS."],
  v2: ["Entrada V2", "Agrupe as referências por posição e assine o link no servidor. A configuração das peças continua na OCS."],
  prefill: ["V2 com pré-preenchimento", "Sugira material, espessura e quantidade por peça. O cliente revisa os valores na OCS e completa o que faltar."]
}

const docs = (config, version = config.entryVersion) =>
  config.ocsBaseUrl + "/parceiros/documentacao" + (version === "v2" ? "-v2" : "")

function tabs(config, path, compare = false) {
  return `<nav class="tabs contexts${compare ? " compare" : ""}" aria-label="${compare ? "Comparar parâmetros de entrada" : "Exemplo de entrada"}">
    ${Object.entries(contexts).map(([key, [name]]) => `<a data-context href="${path}?context=${key}"${key === config.context ? ' aria-current="page"' : ""}>${name}</a>`).join("")}</nav>`
}

function snippet(title, body, label = "Copiar") {
  return `<div class="snippet"><div class="snippet-bar"><span>${icon("terminal")}${title}</span>
    <button type="button" data-copy>${icon("copy")}${label}</button></div>
    <pre tabindex="0"><code>${escapeHtml(body)}</code></pre></div>`
}

function implementation(config) {
  const code = config.entryVersion === "v1" ? `const url = new URL("/p/parceiro-v1/import", origemOCS)
url.searchParams.set("v", "1")
for (const item of items) {
  url.searchParams.append("item_id", item.id)
}` : `const url = new URL("/p/parceiro-v2/import", origemOCS)
url.searchParams.set("v", "2")
items.forEach((item, i) => {
  url.searchParams.set("items[" + i + "][item_id]", item.id)${usesPrefill(config) ? `
  for (const campo of ["material", "thickness_system", "thickness_value", "quantity"]) {
    const valor = item.prefill?.[campo]
    if (valor != null && valor !== "") {
      url.searchParams.set("items[" + i + "][" + campo + "]", valor)
    }
  }` : ""}
})
// Assine no servidor depois de incluir todos os campos.`
  return `<details class="implementation"><summary>${icon("code")} Ver código</summary>
    ${snippet("JavaScript · trecho ilustrativo", code)}
    <a class="text" href="${repo}/blob/main/src/config.js">Ver implementação completa ${icon("out")}</a></details>`
}

function layout(config, content, testing = false) {
  const [title, description] = contexts[config.context]
  const reference = docs(config) + (usesPrefill(config) ? "#importacao" : "#referencia")
  const path = testing ? "/homologacao" : "/"
  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex, nofollow">
    <title>${testing ? "Homologação · " : ""}${title} · Oficina Exemplo</title>
    <link rel="stylesheet" href="/styles.css">
    <script type="module" src="/catalog.js"></script>
  </head>
  <body class="demo">
    <a class="skip" href="#conteudo">Ir para o conteúdo</a>
    <header id="topo"><div class="top-inner">
      <a class="brand workshop" data-context href="/?context=${config.context}">${icon("box")}<b>oficina<span>exemplo</span></b></a>
      <div class="partner-nav"><a class="text" href="${reference}" aria-label="Documentação">Documentação ${icon("book")}</a>
        ${config.scenariosEnabled ? `<a class="btn outline" data-context href="${testing ? "/" : "/homologacao"}?context=${config.context}">${testing ? "Catálogo" : "Homologação"} ${icon(testing ? "layers" : "list")}</a>` : ""}
      </div>
    </div></header>
    <main class="workshop-main" id="conteudo" tabindex="-1">
      <span class="eyebrow">OCS Partner Demo</span>
      <h1>${testing ? "Homologação" : "Cotar peças na OCS"}</h1>
      ${tabs(config, path)}
      <div class="intro"><p>${description}</p>
        ${config.available ? `<a class="version" href="${docs(config, config.downloadVersion)}#download${config.downloadVersion === "v2" ? "-v2" : ""}">Download ${config.downloadVersion.toUpperCase()} ${icon("out")}</a>` : ""}
      </div>
      <div class="code-nav">${implementation(config)}
        <a class="text" href="${reference}">Ver documentação ${icon("out")}</a>
        ${testing ? "" : `<button type="button" class="text" data-jump>Ver parâmetros da seleção ${icon("down")}</button>`}
      </div>
      ${config.available ? "" : `<div class="note">${icon("info")}<div>Para executar este exemplo, configure um cadastro com entrada ${config.entryVersion.toUpperCase()}. <a class="inline" href="${repo}#executar">Ver requisitos</a></div></div>`}
      ${content}
      <footer><a class="text" href="${repo}">Projeto no GitHub ${icon("out")}</a>
        ${testing ? `<a class="text" href="${repo}#roteiro-de-homologação">Roteiro completo de homologação ${icon("out")}</a>` : ""}
      </footer>
    </main>
    <div id="aviso" role="status"></div>
  </body>
</html>`
}

function options(list, selected) {
  return '<option value="">Escolher na OCS</option>' + list.map(([value, label]) =>
    `<option value="${value}"${value === selected ? " selected" : ""}>${escapeHtml(label)}</option>`).join("")
}

function fields(prefill, index) {
  const material = materials.find((option) => option.slug === prefill.material)
  const systems = (material?.systems || []).map((key) => [key, thicknesses[key].name])
  return `<div class="fields">
    <label>Material<select name="material_${index}" data-field="material">
      ${options(materials.map((option) => [option.slug, option.name]), prefill.material)}</select></label>
    <div class="field-row">
      <label>Espessura<select name="thickness_${index}" data-field="thickness"${material ? "" : " disabled"}>
        ${options(systems, prefill.thickness_system)}</select></label>
      <label>Quantidade<input name="quantity_${index}" data-field="quantity" inputmode="numeric" type="text" placeholder="—"
        aria-describedby="quantity-error-${index}" value="${prefill.quantity ?? ""}"></label>
    </div>
    <p class="field-error" id="quantity-error-${index}" hidden>Use um número inteiro de 1 a 2.147.483.647 ou deixe a quantidade em branco.</p>
    <div class="field-foot"><button type="button" class="text" data-reset="${index}">${icon("reset")} Restaurar exemplo</button></div>
  </div>`
}

function preview(config, scope, label) {
  return `<details class="parameters" data-scope="${scope}"><summary>${label}</summary>
    <div data-preview="${scope}">
      <p class="message"></p>
      <button type="button" class="text" data-correct hidden></button>
      <div class="result" hidden>
        <p class="positions"></p>
        ${snippet("Parâmetros legíveis", "", "Copiar parâmetros")}
        <p>${config.entryVersion === "v1" ? "Cada item_id representa uma ocorrência, na ordem de envio." : "O servidor codifica e assina os parâmetros antes de abrir o link. A assinatura não aparece na prévia."}
        ${usesPrefill(config) ? "Campos em branco não são enviados." : ""}</p>
        <a class="text" href="${docs(config)}${usesPrefill(config) ? "#importacao" : "#referencia"}">Ver documentação ${icon("out")}</a>
      </div>
    </div></details>`
}

function quote(config, action, label) {
  return `<button class="btn ${action === "all" ? "outline" : "primary"}" type="submit" name="action" value="${action}" data-quote="${action}"${config.available ? "" : " disabled"}>${label} ${action === "all" ? "" : icon("arrow")}</button>`
}

function card(config, item, index) {
  const dwg = item.filename.endsWith(".dwg")
  const drawing = drawings[dwg ? 1 : 0]
  const sample = config.downloadVersion === "v1" ? `${config.downloadPath}?item_id=${item.id}` : `/samples/${item.id}`
  return `<article class="piece" data-piece="${index}" aria-label="${escapeHtml(item.name)}">
    <div class="blueprint"><span>${dwg ? "DWG" : "DXF"} / 0${index + 1}</span>
      <svg class="drawing" viewBox="${drawing.box}" aria-hidden="true"><path fill-rule="evenodd" vector-effect="non-scaling-stroke" d="${drawing.path}"/></svg>
      <small>${dwg ? "270 × 280" : "514,98 × 335"} mm</small>
    </div>
    <div class="piece-body">
      <label class="pick"><input type="checkbox" name="item_id" data-pick="${index}" value="${item.id}"${index < 2 ? " checked" : ""}><span>${escapeHtml(item.name)}</span></label>
      <p class="filename"><a href="${sample}" download aria-label="Baixar amostra ${item.filename}">${item.filename} ${icon("download")}</a></p>
      ${usesPrefill(config) ? fields(item.prefill, index) : '<p class="manual">Material, espessura e quantidade serão escolhidos na OCS.</p>'}
      ${preview(config, index, "Como funciona esta integração?")}
      ${quote(config, index, "Cotar na OCS")}
    </div>
  </article>`
}

export function renderPage(config, items) {
  return layout(config, `<p class="catalog-note">As placas 01 e 02 usam o mesmo DXF. Cada uma tem sua própria referência para comparar configurações.</p>
    <form method="get" action="/quote" autocomplete="off" data-entry="${config.entryVersion}" data-reference="${config.externalReference || ""}" data-download="${config.downloadVersion || ""}">
      <input type="hidden" name="context" value="${config.context}">
      <div class="pieces">${items.map((item, i) => card(config, item, i)).join("")}</div>
      <div class="batch">
        ${tabs(config, "/", true)}
        ${preview(config, "selected", "Parâmetros da seleção")}
        ${preview(config, "all", "Parâmetros de todas as peças")}
        <div class="bar"><strong id="count" aria-live="polite"></strong><div class="actions">
          ${quote(config, "all", "Cotar todas")}${quote(config, "selected", "Cotar selecionadas")}
        </div></div>
      </div>
    </form>`)
}

export function renderScenarios(config, items) {
  if (!config.available) return layout(config, "", true)
  const scenarios = scenariosFor(config)
  const renderCase = (scenario) => {
    const url = scenarioUrl(config, scenario.key, items)
    const publicValues = [...new URL(url).searchParams].filter(([name]) => name !== "sig")
    return `<li><details class="case"><summary>${escapeHtml(scenario.title)}</summary>
      ${snippet("Dados enviados", publicValues.map(([name, value]) => `${name}: ${value}`).join("\n"))}
      <h3>Resultado esperado</h3><p>${escapeHtml(scenario.expected)}</p>
      <a class="btn outline" data-scenario="${scenario.key}" href="${escapeHtml(url)}">Executar cenário ${icon("out")}</a>
    </details></li>`
  }
  const group = (title, entries) => entries.length ? `<section><h2>${title}</h2>
    <ul class="scenario-grid">${entries.map(renderCase).join("")}</ul></section>` : ""
  return layout(config, `<h2>Cenários de homologação</h2>
    <p>${contexts[config.context][0]} · Exemplos fixos, sem usar as edições do catálogo. Abra um caso para comparar o envio com o resultado esperado.</p>
    <div class="note">${icon("info")}<div>Em ${escapeHtml(config.ocsBaseUrl)}, confira se o cadastro <code>${config.slug}</code> usa o caminho <code>${config.downloadPath}</code> e o retorno para a raiz do demo.
      Confira também se os materiais e as espessuras estão ativos no destino.</div></div>
    ${group("Pré-preenchimento", scenarios.prefill)}
    ${group("Entrada e seleção", scenarios.entry)}
    ${group("Entrega dos arquivos", scenarios.files)}
    <p>As falhas temporárias são isoladas por X-OCS-Handoff-Id. Sem ele, reinicie o demo para repetir o primeiro erro. Teste integração desativada e limite de entradas na OCS.</p>`, true)
}
