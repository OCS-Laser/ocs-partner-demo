import { materials, thicknesses, selectedItems, publicParameters, validQuantity } from "./quotation.js"

const form = document.querySelector("form")
const cards = [...document.querySelectorAll("[data-piece]")]
const catalog = cards.map((card) => ({ id: card.querySelector("[data-pick]").value, name: card.getAttribute("aria-label") }))
const prefill = form?.elements.context.value === "prefill"
const fields = (card) => Object.fromEntries([...card.querySelectorAll("[data-field]")].map((field) => [field.dataset.field, field.value]))
const examples = cards.map(fields)

function updateOptions(card, previous) {
  const material = materials.find((option) => option.slug === fields(card).material)
  const select = card.querySelector('[data-field="thickness"]')
  select.disabled = !material
  select.replaceChildren(new Option("Escolher na OCS", ""))
  for (const system of material?.systems || []) {
    select.add(new Option(thicknesses[system].name, system, false, previous === system))
  }
}

function applyFields(card, values) {
  card.querySelector('[data-field="material"]').value = values.material
  updateOptions(card, values.thickness)
  card.querySelector('[data-field="quantity"]').value = values.quantity
}

function invalidCard(action) {
  if (!prefill) return null
  return cards.find((card) => {
    const included = action === "all" || action === card.dataset.piece ||
      (action === "selected" && card.querySelector("[data-pick]").checked)
    return included && !validQuantity(fields(card).quantity)
  })
}

function refreshPreview(preview, data, ids) {
  const action = preview.dataset.preview
  const error = invalidCard(action)
  const empty = action === "selected" && !ids.length
  const message = preview.querySelector(".message")
  const correction = preview.querySelector("[data-correct]")
  correction.hidden = !error
  message.hidden = Boolean(error)
  preview.querySelector(".result").hidden = empty || Boolean(error)
  if (empty) {
    message.textContent = "Marque uma peça para conferir os parâmetros da seleção."
    return
  }
  if (error) {
    correction.textContent = "Corrigir quantidade: " + error.getAttribute("aria-label")
    return
  }
  const chosen = selectedItems(catalog, action, ids, data, prefill)
  const { entry, download, reference } = form.dataset
  const version = download ? " · Download " + download.toUpperCase() : " · Sem cadastro"
  message.textContent = "Entrada " + entry.toUpperCase() + version + " · " + chosen.length + (chosen.length === 1 ? " peça" : " peças")
  const positions = preview.querySelector(".positions")
  positions.replaceChildren()
  if (entry === "v2") {
    chosen.forEach((item, index) => {
      const span = document.createElement("span")
      const position = document.createElement("code")
      position.textContent = `items[${index}]`
      span.append(position, " → " + item.name)
      positions.append(span)
    })
  }
  const values = publicParameters(entry, prefill, chosen, reference)
  preview.querySelector("pre code").textContent = Object.entries(values)
    .flatMap(([name, entries]) => entries.map((value) => name + "=" + value)).join("\n")
}

function refresh() {
  const data = new FormData(form)
  const ids = data.getAll("item_id")
  if (prefill) {
    for (const card of cards) {
      const field = card.querySelector('[data-field="quantity"]')
      const valid = validQuantity(field.value)
      field.setAttribute("aria-invalid", String(!valid))
      card.querySelector(".field-error").hidden = valid
    }
  }
  document.querySelector("#count").textContent = ids.length + (ids.length === 1 ? " peça selecionada" : " peças selecionadas")
  form.querySelector('[data-quote="selected"]').disabled = !ids.length || !form.dataset.download
  form.querySelectorAll("[data-preview]").forEach((preview) => refreshPreview(preview, data, ids))
}

// Uma troca de exemplo transporta apenas os campos públicos para a próxima página
// desta aba. Recarregar o catálogo volta aos exemplos originais.
const stateKey = "oficina:catalogo"
function restore() {
  try {
    const state = JSON.parse(sessionStorage.getItem(stateKey))
    sessionStorage.removeItem(stateKey)
    if (state?.destination === location.href && performance.getEntriesByType("navigation")[0]?.type !== "reload") return state
  } catch { /* O navegador pode bloquear o armazenamento local. */ }
  return {}
}

const previous = restore()
document.querySelector(".implementation").open = Boolean(previous.code)
document.querySelectorAll("[data-context]").forEach((link) => {
  link.addEventListener("click", (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    const state = {
      destination: link.href,
      code: document.querySelector(".implementation").open,
      compare: Boolean(link.closest(".compare")),
      fields: prefill ? cards.map(fields) : previous.fields,
      selected: form ? cards.map((card) => card.querySelector("[data-pick]").checked) : previous.selected,
      expanded: form ? [...form.querySelectorAll("details[open]")].map((detail) => detail.dataset.scope) : previous.expanded
    }
    try { sessionStorage.setItem(stateKey, JSON.stringify(state)) } catch { /* A navegação continua sem persistência. */ }
  })
})

if (form) {
  cards.forEach((card, index) => {
    const pick = card.querySelector("[data-pick]")
    pick.checked = previous.selected?.[index] ?? pick.defaultChecked
    if (prefill && previous.fields?.[index]) applyFields(card, previous.fields[index])
    card.querySelector("[data-reset]")?.addEventListener("click", () => {
      applyFields(card, examples[index])
      refresh()
    })
  })
  form.querySelectorAll("[data-scope]").forEach((detail) => {
    detail.open = previous.expanded?.includes(detail.dataset.scope) ?? false
  })
  form.addEventListener("input", (event) => {
    if (event.target.dataset.field === "quantity") refresh()
  })
  form.addEventListener("change", (event) => {
    if (event.target.dataset.field === "material") {
      const card = event.target.closest("[data-piece]")
      updateOptions(card, fields(card).thickness)
    }
    refresh()
  })
  // O envio implícito do navegador usaria sempre o primeiro botão do catálogo.
  form.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.isComposing || event.target.dataset.field !== "quantity") return
    event.preventDefault()
    const button = event.target.closest("[data-piece]").querySelector("[data-quote]")
    if (!event.repeat && !button.disabled) form.requestSubmit(button)
  })
  form.addEventListener("submit", (event) => {
    const error = invalidCard(event.submitter?.value)
    if (!error) return
    event.preventDefault()
    refresh()
    error.querySelector('[data-field="quantity"]').focus()
  })
  form.querySelectorAll("[data-correct]").forEach((button) => {
    button.addEventListener("click", () => invalidCard(button.closest("[data-preview]").dataset.preview)
      ?.querySelector('[data-field="quantity"]').focus())
  })
  document.querySelector("[data-jump]").addEventListener("click", () => {
    const detail = form.querySelector('[data-scope="selected"]')
    detail.open = true
    detail.querySelector("summary").focus()
    detail.closest(".batch").scrollIntoView()
  })
  refresh()
  if (previous.compare) {
    form.querySelector(".compare [aria-current]").focus()
    form.querySelector(".batch").scrollIntoView()
  }
}

let timer
function notify(text) {
  const status = document.querySelector("#aviso")
  status.textContent = text
  clearTimeout(timer)
  timer = setTimeout(() => { status.textContent = "" }, 3200)
}

document.querySelectorAll("[data-copy]").forEach((button) => {
  button.addEventListener("click", async () => {
    const code = button.closest(".snippet").querySelector("code")
    try {
      await navigator.clipboard.writeText(code.textContent)
      notify("Copiado para a área de transferência.")
    } catch {
      const range = document.createRange()
      range.selectNodeContents(code)
      const selection = window.getSelection()
      selection.removeAllRanges()
      selection.addRange(range)
      notify("Texto selecionado. Use a opção de copiar do navegador.")
    }
  })
})
