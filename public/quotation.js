// Compartilhado pela prévia e pelo servidor. A assinatura nunca é feita no navegador.
export const materials = [
  { slug: "chapa-de-aco-de-baixo-carbono", name: "Aço baixo carbono", systems: ["MSG", "POL"] },
  { slug: "chapa-inox-aisi-304-fosco", name: "Inox 304 fosco", systems: ["MM"] }
]
export const thicknesses = {
  MSG: { name: "#16 · 1,50 mm", value: "#16" },
  POL: { name: '1/4" · 6,35 mm', value: '1/4"' },
  MM: { name: "1,50 mm", value: "1,50" }
}

export function validQuantity(value) {
  return value === "" || (/^[1-9]\d{0,9}$/.test(value) && Number(value) <= 2147483647)
}

export class SelectionError extends Error {}

// O índice do formulário identifica o cartão, não a posição no link de entrada.
export function selectedItems(catalog, action, ids, fields, prefill) {
  if (ids.some((id) => !catalog.some((item) => item.id === id))) {
    throw new SelectionError("Selecione arquivos disponíveis no catálogo.")
  }
  const chosen = action === "selected" ? ids.map((id) => catalog.findIndex((item) => item.id === id))
    : action === "all" ? catalog.map((_, index) => index)
      : [catalog.findIndex((_, index) => String(index) === action)]
  if (!chosen.length || chosen.includes(-1)) throw new SelectionError("Selecione pelo menos uma peça.")

  return chosen.map((index) => {
    const { id, name } = catalog[index]
    if (!prefill) return { id, name }
    const material = fields.get("material_" + index) || ""
    const system = fields.get("thickness_" + index) || ""
    const quantity = fields.get("quantity_" + index) || ""
    const option = materials.find((item) => item.slug === material)
    if ((material && !option) || (system && !option?.systems.includes(system))) {
      throw new SelectionError("Escolha um material e uma espessura compatíveis para " + name + ".")
    }
    if (!validQuantity(quantity)) throw new SelectionError("Confira a quantidade de " + name + ".")
    const values = {}
    if (material) values.material = material
    if (system) {
      values.thickness_system = system
      values.thickness_value = thicknesses[system].value
    }
    if (quantity) values.quantity = quantity
    return { id, name, prefill: values }
  })
}

export function publicParameters(version, prefill, items, externalReference) {
  const values = { v: [version.slice(1)] }
  if (version === "v1") {
    values.item_id = items.map((item) => item.id)
  } else {
    items.forEach((item, position) => {
      values[`items[${position}][item_id]`] = [item.id]
      if (!prefill) return
      for (const field of ["material", "thickness_system", "thickness_value", "quantity"]) {
        const value = item.prefill?.[field]
        if (value != null && value !== "") values[`items[${position}][${field}]`] = [String(value)]
      }
    })
  }
  if (externalReference) values.external_reference = [externalReference]
  return values
}
