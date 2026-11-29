// Preserve a associação entre a referência pública e o mesmo arquivo.
// O endpoint consulta este catálogo; nunca usa item_id como caminho no disco.
export const items = [
  {
    id: "EXP-b7d4b3d8-8893-4b98-b781-9c92df12d491",
    name: "Placa quadrada",
    description: "Um contorno fechado de 100 × 100 mm, pronto para experimentar a cotação de corte.",
    filename: "placa-quadrada.dxf",
    contentType: "application/dxf",
    path: new URL("../files/placa-quadrada.dxf", import.meta.url)
  }
]
