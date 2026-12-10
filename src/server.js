import { createApp } from "./app.js"
import { loadConfig } from "./config.js"

try {
  const config = loadConfig()
  const server = createApp({ config }).listen(config.port, "127.0.0.1", () => {
    console.info(`Parceiro de exemplo: http://localhost:${config.port}`)
    console.info(`Integração: perfil ${config.contractProfile}; entrada ${config.entryVersion}; download ${config.downloadVersion}; endpoint ${config.downloadPath}`)
    console.info(`Túnel: ngrok http ${config.port}`)
  })
  server.on("error", (error) => {
    console.error(`Não foi possível iniciar o servidor: ${error.message}`)
    process.exitCode = 1
  })
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, () => server.close())
  }
} catch (error) {
  console.error(`Configuração inválida: ${error.message}`)
  process.exitCode = 1
}
