// Duas exportações da mesma placa com recorte permitem comparar configurações sem duplicar o arquivo.
const plateDxf = new URL("../files/placa-com-recorte.dxf", import.meta.url)

// Preserve a associação entre a referência pública e o mesmo arquivo.
// O endpoint consulta este catálogo; nunca usa item_id como caminho no disco.
export const items = [
  {
    id: "EXP-b7d4b3d8-8893-4b98-b781-9c92df12d491",
    name: "Placa com recorte · 01",
    description: "Placa com abertura retangular e furos. Compare este desenho com a segunda configuração.",
    filename: "01-placa-com-recorte.dxf",
    prefill: { material: "chapa-de-aco-de-baixo-carbono", thickness_system: "MSG", thickness_value: "#16", quantity: 4 },
    contentType: "application/dxf",
    path: plateDxf
  },
  {
    id: "EXP-359708ee-8ac7-407a-8170-08d6e67ad730",
    name: "Placa com recorte · 02",
    description: "O mesmo desenho da placa 01, com outra referência para testar uma configuração diferente.",
    filename: "02-placa-com-recorte.dxf",
    prefill: { material: "chapa-inox-aisi-304-fosco", thickness_system: "MM", thickness_value: "1,50", quantity: 2 },
    contentType: "application/dxf",
    path: plateDxf
  },
  {
    id: "EXP-9d9acb5e-2b39-42a2-8c2a-ec8325062b09",
    name: "Amostra DWG",
    description: "Arquivo DWG real do conjunto de testes LibreDWG, usado para validar o transporte deste formato.",
    filename: "amostra.dwg",
    prefill: { quantity: 1 },
    contentType: "application/dwg",
    path: new URL("../files/amostra.dwg", import.meta.url)
  }
]
