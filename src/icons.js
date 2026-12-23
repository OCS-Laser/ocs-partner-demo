const paths = {
  box: "m3 7 9-5 9 5v10l-9 5-9-5ZM3 7l9 5 9-5m-9 5v10M7 5l9 5",
  book: "M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5Q17 3 12 6v15",
  list: "M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1",
  layers: "m2 7 10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5",
  out: "M6 18 18 6M7 6h11v11",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  reset: "M3 11a9 9 0 1 1 2 7M3 4v7h7",
  down: "m5 9 7 7 7-7",
  code: "m7 7-5 5 5 5m10-10 5 5-5 5m-3-14-4 18",
  copy: "M8 8h13v13H8ZM16 5V3H3v13h2",
  download: "M12 3v12m-5-5 5 5 5-5M3 16v5h18v-5",
  terminal: "M2 4h20v16H2Zm4 5 3 3-3 3m6 0h5",
  info: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6m0-10v.2"
}

export const icon = name => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`
