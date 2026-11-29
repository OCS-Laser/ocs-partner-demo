import { quotationUrl } from "./config.js"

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
      <section class="catalog" aria-label="Peças disponíveis">
        ${items.map((item, index) => `<article class="piece-card">
          <div class="preview">
            <span class="drawing-label">DESENHO TÉCNICO / ${String(index + 1).padStart(2, "0")}</span>
            <svg viewBox="0 0 320 280" role="img" aria-label="Contorno de uma placa quadrada de 100 por 100 milímetros">
              <path class="dimension" d="M70 230v20m180-20v20M70 242h180M58 40H38m20 180H38M46 40v180" />
              <rect class="part" x="70" y="40" width="180" height="180" />
              <text x="160" y="265" text-anchor="middle">100 mm</text>
              <text x="26" y="135" text-anchor="middle" transform="rotate(-90 26 135)">100 mm</text>
            </svg>
            <span class="format-label">DXF <span>·</span> 2D</span>
          </div>
          <div class="piece-details">
            <p class="eyebrow">ARQUIVO PARA CORTE</p>
            <h2>${escapeHtml(item.name)}</h2>
            <p>${escapeHtml(item.description)}</p>
            <dl class="specs"><div><dt>Dimensões</dt><dd>100 × 100 mm</dd></div><div><dt>Geometria</dt><dd>Contorno fechado</dd></div></dl>
            <a class="button button-primary" href="${escapeHtml(quotationUrl(config, [item]))}">Cotar na OCS <span aria-hidden="true">↗</span></a>
            <a class="button button-secondary" href="/integrations/ocs/v1/files?item_id=${encodeURIComponent(item.id)}" download>Baixar arquivo DXF <span aria-hidden="true">↓</span></a>
            <p class="button-note">Na OCS, escolha material, espessura e quantidade.</p>
          </div>
        </article>`).join("\n")}
      </section>
      <section class="steps" aria-label="Como funciona">
        <div><span>01</span><h2>Escolha a peça</h2><p>O desenho já está disponível nesta página.</p></div>
        <div><span>02</span><h2>Continue na OCS</h2><p>O arquivo é transferido automaticamente.</p></div>
        <div><span>03</span><h2>Configure o corte</h2><p>Selecione as opções para sua cotação.</p></div>
      </section>
    </main>
    <footer><p>Oficina exemplo · Integração com OCS Laser</p><a href="${escapeHtml(config.ocsBaseUrl)}/parceiros/documentacao">Guia para parceiros <span aria-hidden="true">↗</span></a></footer>
  </body>
</html>`
}
