// Preserve a associação entre a referência pública e o mesmo arquivo.
// O endpoint consulta este catálogo; nunca usa item_id como caminho no disco.
export const items = [
  {
    id: "EXP-b7d4b3d8-8893-4b98-b781-9c92df12d491",
    name: "Desenho DXF de exemplo",
    description: "Arquivo de demonstração fornecido com o projeto. Confira as dimensões no seu visualizador CAD.",
    filename: "placa-quadrada.dxf",
    prefill: { material: "chapa-de-aco-de-baixo-carbono", thickness_system: "MSG", thickness_value: "#16", quantity: 4 },
    contentType: "application/dxf",
    path: new URL("../files/placa-quadrada.dxf", import.meta.url)
  },
  {
    id: "EXP-44a78dd2-6792-48e3-950f-742b8f74815f",
    name: "Placa retangular",
    description: "Contorno fechado de 100 × 50 mm, para testar a seleção de arquivos diferentes.",
    filename: "placa-retangular.dxf",
    prefill: { material: "chapa-inox-aisi-304-fosco", thickness_system: "MM", thickness_value: "2,00", quantity: 2 },
    contentType: "application/dxf",
    path: new URL("../files/placa-retangular.dxf", import.meta.url)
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
