import { quotationUrl, usesPrefill } from "./config.js"
import { scenariosFor, scenarioUrl, signatureScenarios } from "./scenarios.js"

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[character])

export function renderPage(config, items) {
  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex, nofollow">
    <title>Oficina exemplo · Cotar na OCS</title>
    <link rel="stylesheet" href="/styles.css">
  </head>
  <body>
    <header class="site-header">
      <a class="brand" href="/" aria-label="Oficina exemplo, início"><span class="brand-mark">O</span> oficina<span class="brand-light">exemplo</span></a>
      <span class="demo-label">Demonstração de parceiro</span>
    </header>
    <main>
      <section class="intro" aria-labelledby="page-title">
        <p class="eyebrow">DO DESENHO À PEÇA</p>
        <h1 id="page-title">Seu projeto.<br>O próximo passo é o corte.</h1>
        <p class="lead">Baixe o desenho ou leve sua peça para a OCS e descubra as opções de fabricação.</p>
      </section>
      <form action="/quote" method="get"><section class="catalog" aria-label="Peças disponíveis">
        ${items.map((item, index) => `<article class="piece-card">
          <div class="preview">
            <span class="drawing-label">DESENHO TÉCNICO / ${String(index + 1).padStart(2, "0")}</span>
            <svg viewBox="0 0 320 280" role="img" aria-label="Ilustração esquemática; consulte a geometria no arquivo CAD">
              <path class="dimension" d="M70 230v20m180-20v20M70 242h180M58 40H38m20 180H38M46 40v180" />
              <rect class="part" x="70" y="40" width="180" height="180" />
              <text x="160" y="265" text-anchor="middle">100 mm</text>
              <text x="26" y="135" text-anchor="middle" transform="rotate(-90 26 135)">100 mm</text>
            </svg>
            <span class="format-label">${escapeHtml(item.filename.split(".").pop().toUpperCase())} <span>·</span> ILUSTRAÇÃO ESQUEMÁTICA</span>
          </div>
          <div class="piece-details">
            <p class="eyebrow">ARQUIVO PARA CORTE</p>
            <h2>${escapeHtml(item.name)}</h2>
            <p>${escapeHtml(item.description)}</p>
            <label class="selection"><input type="checkbox" name="item_id" value="${escapeHtml(item.id)}"> Incluir na seleção</label>
            <a class="button button-primary" href="${escapeHtml(quotationUrl(config, [item]))}">Cotar na OCS <span aria-hidden="true">↗</span></a>
            <a class="button button-secondary" href="${config.downloadVersion === "v1" ? `${config.downloadPath}?item_id=${encodeURIComponent(item.id)}` : `/samples/${encodeURIComponent(item.id)}`}" download>Baixar amostra ${escapeHtml(item.filename.split(".").pop().toUpperCase())} <span aria-hidden="true">↓</span></a>
            <p class="button-note">${usesPrefill(config)
              ? "A OCS aplica os dados disponíveis para esta peça. Revise ou complete a configuração antes de continuar."
              : "Na OCS, escolha material, espessura e quantidade."}</p>
          </div>
        </article>`).join("\n")}
      </section>
      <div class="selection-actions"><button class="button button-primary" type="submit">Cotar peças selecionadas ↗</button>
      <a class="button button-secondary" href="${escapeHtml(quotationUrl(config, items))}">Cotar todos os arquivos ↗</a></div></form>
      ${config.scenariosEnabled ? '<aside class="homologation-note"><a href="/homologacao">Abrir cenários de homologação →</a></aside>' : ''}
      <section class="steps" aria-label="Como funciona">
        <div><span>01</span><h2>Escolha a peça</h2><p>O desenho já está disponível nesta página.</p></div>
        <div><span>02</span><h2>Continue na OCS</h2><p>O arquivo é transferido automaticamente.</p></div>
        <div><span>03</span><h2>Configure o corte</h2><p>Selecione as opções para sua cotação.</p></div>
      </section>
    </main>
    <footer><p>Oficina exemplo · Integração com OCS Laser</p><a href="${escapeHtml(config.ocsBaseUrl)}/parceiros/documentacao${config.entryVersion === "v2" ? "-v2" : ""}">Guia para parceiros <span aria-hidden="true">↗</span></a></footer>
  </body>
</html>`
}

export function renderScenarios(config, items) {
  const prefillContract = config.contractProfile === "prefill"
  const scenarios = scenariosFor(config)
  const renderCase = (scenario) => {
    const heading = `<h3>${escapeHtml(scenario.title)}</h3><p>${escapeHtml(scenario.expected)}</p>`
    if (signatureScenarios.includes(scenario.key) && config.entryVersion !== "v2") {
      return `<li class="scenario-card">${heading}<span>Disponível com entrada V2 autenticada</span></li>`
    }
    const url = scenarioUrl(config, scenario.key, items)
    const preview = prefillContract
      ? `<details><summary>Dados enviados</summary><pre class="query-preview">${escapeHtml(
        [...new URL(url).searchParams].map(([name, value]) => `${name}: ${value}`).join("\n")
      )}</pre></details>` : ""
    return `<li class="scenario-card">${heading}${preview}
      <a class="button button-secondary" data-scenario="${escapeHtml(scenario.key)}" href="${escapeHtml(url)}">Executar cenário ↗</a></li>`
  }
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex, nofollow"><title>Homologação · Parceiro OCS</title><link rel="stylesheet" href="/styles.css"></head>
    <body><header class="site-header"><a href="/">← Voltar ao catálogo</a><span class="demo-label">Homologação</span></header><main>
    <section class="intro"><h1>Cenários da integração</h1><p>${prefillContract ? "Perfil de pré-preenchimento" : "Perfil autenticado"} · Entrada <strong>${escapeHtml(config.entryVersion.toUpperCase())}</strong> · Download <strong>${escapeHtml(config.downloadVersion.toUpperCase())}</strong></p>
    <p>Ambiente OCS: ${escapeHtml(config.ocsBaseUrl)} · Integração: ${escapeHtml(config.slug)}</p>
    <p>Cadastre um endpoint ${config.downloadVersion === "v2" ? "HTTPS " : ""}alcançável pela OCS com o caminho <code>${escapeHtml(config.downloadPath)}</code>. Configure o retorno para a raiz deste demo.</p>
    <p>${prefillContract
      ? "As versões devem coincidir com o cadastro salvo na OCS. Na entrada V2, confira os slugs e as espessuras ativas antes de testar o pré-preenchimento."
      : "As versões devem coincidir com o cadastro salvo na OCS. Alterá-las aqui não altera a integração na OCS."}</p></section>
    ${scenarios.prefill.length ? `<section><h2>Pré-preenchimento</h2>
      <p>Uma opção inválida deixa um campo pendente; um arquivo indisponível pode deixar um item inteiro de fora.</p>
      <ul class="scenario-grid">${scenarios.prefill.map(renderCase).join("")}</ul></section>` : ""}
    <section><h2>Entrada e seleção</h2><ul class="scenario-grid">${scenarios.entry.map(renderCase).join("")}</ul></section>
    <section><h2>Entrega dos arquivos</h2><p>${scenarios.files.some(({ key }) => key === "unauthorized") ? "Os casos 401/403 são intencionais e não prometem recuperação por uma nova tentativa. " : ""}
      As falhas temporárias são isoladas por X-OCS-Handoff-Id; sem ele, reinicie o demo para repetir o primeiro erro.</p>
    <ul class="scenario-grid">${scenarios.files.map(renderCase).join("")}</ul></section>
    <section class="homologation-note"><h2>Verificações no ambiente OCS</h2><p>Teste integração desativada e limite de entradas no OCS. Durante uma importação, feche a página de acompanhamento e retorne no mesmo navegador para testar presença e retomada.</p>
    ${prefillContract ? "" : "<p>Para testar credenciais no ambiente OCS, siga o roteiro de rotação no README; não coloque segredos na URL nem no navegador.</p>"}</section>
    </main><footer><a href="https://github.com/OCS-Laser/ocs-partner-demo#roteiro-de-homologação">Roteiro completo e matriz de cobertura</a></footer></body></html>`
}
