# OCS Partner Demo

Implementação executável do lado do parceiro para a integração de arquivos com a OCS Laser: [github.com/OCS-Laser/ocs-partner-demo](https://github.com/OCS-Laser/ocs-partner-demo).

O projeto usa Node.js e Express, sem Rails ou banco de dados. Inclui catálogo DXF/DWG, seleção de uma ou várias peças e cenários de homologação para entrada e download V1/V2, com e sem pré-preenchimento.

## Compare os exemplos

Abra a **Oficina Exemplo** em [localhost:3001](http://localhost:3001) depois de [executar o projeto](#executar). As três abas demonstram o que implementar no servidor do parceiro:

| Exemplo | Parâmetros públicos | Na OCS |
| --- | --- | --- |
| [Entrada V1](http://localhost:3001/?context=v1) | `v=1` e um `item_id` por ocorrência | O cliente escolhe as opções de corte. |
| [Entrada V2](http://localhost:3001/?context=v2) | `v=2` e uma referência em cada `items[i]` | Mesma experiência, com o link assinado pelo servidor. |
| [V2 com pré-preenchimento](http://localhost:3001/?context=prefill) | Os mesmos grupos V2, com atributos opcionais também assinados | O cliente revisa as sugestões e completa o que faltar. |

**Ver código** explica a montagem. Use **Como funciona esta integração?** para uma peça, ou **Ver parâmetros da seleção** para comparar o lote entre os exemplos. A cópia contém os campos legíveis, sem assinatura. A URL real é codificada e, em V2, assinada no servidor ao cotar. A prévia funciona mesmo sem cadastro para a versão escolhida; nesse caso o envio fica desabilitado.

## Entenda as duas direções

A entrada e o download são configurados separadamente. Use as mesmas versões no demo e no cadastro da OCS.

- **Entrada V1**: `item_id` repetido, sem assinatura. **Entrada V2**: itens agrupados e assinados no servidor do demo.
- **Download V1**: sem credencial. **Download V2**: exige o token Bearer do parceiro, independentemente da entrada.
- **Pré-preenchimento**: opção da entrada V2, não uma terceira integração. A mesma chave assina o link com ou sem sugestões.

## Executar

Requer Node.js 22.9 ou superior e npm.

```bash
git clone https://github.com/OCS-Laser/ocs-partner-demo.git
cd ocs-partner-demo
npm ci
cp .env.example .env
npm start
```

Abra <http://localhost:3001>. Use `npm run dev` para reiniciar após mudanças no código. Reinicie também após alterar o `.env`. O servidor escuta somente em `127.0.0.1`, na porta 3001 para não disputar a 3000 da OCS.

Para expor o servidor local, instale e autentique o ngrok conforme seu [guia oficial](https://ngrok.com/docs/getting-started) e execute em outro terminal:

```bash
npm run tunnel
# Se PORT for diferente de 3001, use: ngrok http <porta>
```

Cadastre a URL HTTPS do túnel na OCS. Se ela mudar, atualize o endpoint e o retorno no cadastro. O Express continua em HTTP local; o ngrok termina o HTTPS público. Não adicione login ou OAuth no túnel: a rota de **download V2** valida o Bearer. Confira a entrega por curl antes de abrir o botão na OCS.

## Configuração e cadastro OCS

O arquivo [`.env.example`](.env.example) já inicia o demo com **entrada V1 e download V1**. O slug identifica o cadastro da integração na OCS. Preencha o bloco da entrada que você usa e deixe vazio o bloco que não usa. Para executar as três abas, preencha os dois blocos.

| O que configurar | Entrada V1 | Entrada V2 |
| --- | --- | --- |
| Slug do cadastro na OCS | `OCS_ENTRY_V1_SLUG` | `OCS_ENTRY_V2_SLUG` |
| Chave do link, fornecida pela OCS | Não usa assinatura | `OCS_ENTRY_V2_SIGNING_KEY` |
| Versão que a OCS usa para baixar o arquivo | `OCS_ENTRY_V1_DOWNLOAD_VERSION` | `OCS_ENTRY_V2_DOWNLOAD_VERSION` |
| Token do parceiro, só para download V2 | `OCS_ENTRY_V1_DOWNLOAD_TOKEN` | `OCS_ENTRY_V2_DOWNLOAD_TOKEN` |

O nome do bloco identifica a **entrada**, não o download. Por exemplo, `OCS_ENTRY_V1_DOWNLOAD_VERSION=v2` significa que o link não é assinado e a OCS precisa do token para baixar o arquivo. O download padrão é `v1`. Com download V2, use um token exclusivo de ao menos 32 caracteres por cadastro.

| Opções comuns | Padrão | Uso |
| --- | --- | --- |
| `PORT` | `3001` | Porta local do Express. |
| `OCS_BASE_URL` | `http://localhost:3000` | Origem OCS sem caminho, credenciais, query ou fragmento. Use HTTPS se houver entrada V2. |
| `DEMO_DEFAULT_EXAMPLE` | vazio | Aba inicial: `v1`, `v2` ou `prefill`. Em branco, abre V1 se configurada, senão V2. Não altera os endpoints nem ativa uma entrada. |
| `DEMO_ENABLE_SCENARIOS` | `false` | `true` habilita `/homologacao` e exportações que simulam falhas. |
| `OCS_EXTERNAL_REFERENCE` | vazio | Referência opcional da operação, sem dados pessoais. |

A referência externa aceita de 1 a 128 caracteres ASCII: primeiro alfanumérico, demais alfanuméricos, hífen ou sublinhado. Se vazia, é omitida.

Com **um cadastro**, use os caminhos abaixo. Com dois, confira o [exemplo com dois cadastros](#comparar-sem-reiniciar-dois-cadastros). O terminal mostra os caminhos efetivos ao iniciar o servidor.

| Campo | Valor |
| --- | --- |
| Parceiro e integração | Ativos; confirme a ativação com a equipe OCS. |
| Slug | O mesmo do bloco da entrada, com até 64 caracteres. |
| Versão da entrada | V1 ou V2, conforme o bloco. |
| Versão do download | O valor de `DOWNLOAD_VERSION` do bloco. |
| Endpoint fixo, download V1 | `https://SEU-TUNEL.ngrok-free.app/integrations/ocs/v1/files` |
| Endpoint fixo, download V2 | `https://SEU-TUNEL.ngrok-free.app/integrations/ocs/v2/files` |
| Retorno fixo | `https://SEU-TUNEL.ngrok-free.app/` |

URLs cadastradas não levam query, fragmento ou credenciais. A OCS acrescenta `item_id` na consulta. O hostname/IP precisa ser alcançável pelo servidor OCS. A implementação atual admite rede local e HTTP em V1; V2 exige HTTPS no sentido autenticado.

**Salvar versões na OCS passa a valer imediatamente.** Mudar o `.env` não muda o cadastro OCS e a prévia do guia não altera as versões salvas. Cada cadastro publica apenas a rota de download configurada; a falha de autenticação nunca desvia para uma rota pública.

### Comparar sem reiniciar: dois cadastros

Use **dois cadastros com slugs distintos na mesma origem OCS**, um por entrada. Neste exemplo, a entrada V1 usa download protegido e a entrada V2 usa download público. Substitua os marcadores:

```dotenv
OCS_BASE_URL=https://<origem-da-ocs>

OCS_ENTRY_V1_SLUG=oficina-v1
OCS_ENTRY_V1_DOWNLOAD_VERSION=v2
OCS_ENTRY_V1_DOWNLOAD_TOKEN=<token-do-download-da-oficina-v1>

OCS_ENTRY_V2_SLUG=oficina-v2
OCS_ENTRY_V2_SIGNING_KEY=<chave-da-entrada-v2>
OCS_ENTRY_V2_DOWNLOAD_VERSION=v1
```

Cadastre os caminhos abaixo na OCS, sobre a origem pública do demo. O retorno pode ser a raiz para os dois.

| Integração | Entrada | Download | Caminho do endpoint |
| --- | --- | --- | --- |
| `oficina-v1` | V1 | V2 | `/integrations/ocs/v2/files` |
| `oficina-v2` | V2 | V1 | `/integrations/ocs/v1/files/oficina-v2` |

**Ao passar de uma para duas entradas**, confira o endpoint da entrada V2: ele ganha o sufixo `/<slug-da-entrada-v2>`. A entrada V1 mantém o caminho sem sufixo. Se ambos os downloads forem V2, use HTTPS e um token exclusivo em cada bloco.

Arquivos `.env` anteriores continuam funcionando sem mudança, inclusive com V2 principal. Para migrar, substitua o conjunto antigo pelos blocos acima, sem misturar os formatos. Confira os caminhos exibidos no terminal antes de atualizar o cadastro na OCS.

Reinicie após configurar. A troca de abas não altera cadastros nem afeta downloads em andamento. As edições, a seleção e as prévias abertas acompanham a troca de exemplo e a visita à homologação na mesma aba, até recarregar. Nenhum segredo faz parte desse estado.

## Quatro combinações independentes

| Entrada | Download | Chave HMAC | Token Bearer | Transporte obrigatório |
| --- | --- | --- | --- | --- |
| V1 | V1 | Não | Não | HTTP ou HTTPS alcançável |
| V1 | V2 | Não | Sim | Endpoint do parceiro HTTPS |
| V2 | V1 | Sim | Não | Origem OCS HTTPS |
| V2 | V2 | Sim | Sim | Origem OCS e endpoint do parceiro HTTPS |

Para mudar de combinação, atualize ambas as configurações: cadastro OCS e `.env`, e reinicie o demo. Use integrações/portas distintas se quiser manter as quatro combinações ativas ao mesmo tempo. Cada instância e ambiente deve ter credenciais próprias.

### Entrada V2 autenticada: chave da OCS

1. Selecione entrada V2 no cadastro e salve. A OCS gera a chave se ainda não existir.
2. Exporte a chave na administração e entregue-a por canal seguro ao responsável do parceiro.
3. Grave o texto exato em `OCS_ENTRY_V2_SIGNING_KEY`, configure `OCS_BASE_URL` com HTTPS e reinicie o demo.

O servidor autoriza as referências do catálogo antes de emitir o link. A assinatura usa HMAC-SHA-256 com os bytes UTF-8 do texto de 43 caracteres da chave, **sem decodificar Base64url**. A mensagem tem três linhas LF, sem quebra final: `GET`, `/p/<slug>/import` e todos os pares, exceto `sig`, em ordem ASCII pelo nome decodificado. Codifique os nomes e os valores em UTF-8 com percent-encoding, preservando apenas letras ASCII, dígitos e `-._~`; use `%20` para espaços e hexadecimais maiúsculos. A assinatura é hexadecimal minúsculo de 64 caracteres, em `sig`.

[src/signature.js](src/signature.js) implementa a regra. `npm test` reproduz o vetor publicado pela OCS: chave fictícia `AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`, assinatura esperada `019a19e86ebe80ec61e0acd9340bb642f139f409d7caecab8254c8abe3d3167c`. O vetor usa os dois itens `export-9d9acb5e-2b39-42a2-8c2a-ec8325062b09`, `export-550e8400-e29b-41d4-a716-446655440000` nas posições 0 e 1, `items[0][thickness_value]=#16`, `items[1][quantity]=2` e `external_reference=CALCULO-789`; a chave fictícia não autoriza uma integração real.

### Download V2: token do parceiro

Gere um token exclusivo por integração e ambiente, por exemplo:

```bash
node -e 'console.log(require("node:crypto").randomBytes(32).toString("base64url"))'
```

Guarde-o em `OCS_ENTRY_V1_DOWNLOAD_TOKEN` (ou `OCS_ENTRY_V2_DOWNLOAD_TOKEN` no bloco de entrada V2), cadastre o mesmo valor junto ao endpoint HTTPS no OCS e reinicie o demo. A OCS envia `Authorization: Bearer <token>` na consulta de servidor para servidor. A validação ocorre antes de liberar o arquivo e compara hashes de tamanho fixo em tempo constante. Ausência, revogação ou token de outra integração retorna `401`; uma exportação sem permissão pode retornar `403` e uma referência não autorizada retorna `404` conforme a política de exportação.

A chave HMAC e o token são independentes. Nenhum aparece em HTML, JavaScript do navegador ou logs do demo. O cliente pode baixar as **amostras públicas** em `/samples/:id`, sem receber o token; essa rota não deve ser reaproveitada para exportações privadas em uma aplicação real. O catálogo contém apenas amostras deliberadamente públicas.

## Jornada de cotação

1. O cliente abre o catálogo e escolhe **Cotar na OCS**, **Cotar todas** ou marca várias peças e usa **Cotar selecionadas**.
2. O servidor monta o link de entrada sem chamada prévia à OCS. A entrada V2 agrupa e assina os dados no servidor. A aba `prefill` inclui os campos opcionais de configuração de cada peça.
3. O navegador abre `GET /p/:slug/import` na OCS e segue o `302` para o acompanhamento na mesma sessão.
4. A OCS consulta o endpoint fixo com uma referência por chamada; o parceiro envia os bytes.
5. Mantenha o acompanhamento aberto durante a importação e confira a configuração de material, espessura e quantidade.

Na V1, use `item_id` repetido, sem colchetes. Na V2, use `items[posição][item_id]` e assine todos os campos dos grupos. Cada ocorrência V1 ou posição V2 gera um item, mesmo com desenho repetido. Não há upload pelo navegador, webhook de retorno ou API para emitir o link.

Exemplo V1 mínimo:

```text
https://ocslaser.com.br/p/parceiro-demo/import?v=1&item_id=EXP-b7d4b3d8-8893-4b98-b781-9c92df12d491
```

Confirme o domínio, o slug e as versões no seu ambiente. `/quote` aceita apenas IDs do catálogo e redireciona somente para a origem OCS configurada.

## V2 com pré-preenchimento

As placas 01 e 02 usam o mesmo DXF com referências próprias: a primeira começa com aço baixo carbono, MSG `#16` e 4 unidades; a segunda, inox 304 fosco, MM `1,50` e 2 unidades. O DWG sugere só quantidade 1. Experimente trocar a primeira espessura para POL `1/4"`, alterar a quantidade e apagar a espessura da segunda placa. A disponibilidade final depende da OCS.

- Ao trocar ou remover o material, uma espessura incompatível é limpa. O valor e o sistema sempre viajam juntos.
- Quantidade aceita um inteiro de 1 a 2.147.483.647 ou vazio. Campos vazios são omitidos. **Restaurar exemplo** afeta só a peça atual.
- Selecione apenas a segunda placa: ela ocupará `items[0]`. Inclua a primeira e confira a mudança para `items[1]` sem misturar os atributos.
- Os cenários de homologação são opcionais e usam amostras fixas, não as edições do catálogo.

Para iniciar diretamente no pré-preenchimento com um cadastro V2 e download V1, configure HTTPS na origem OCS e use a chave exportada da integração:

```dotenv
DEMO_DEFAULT_EXAMPLE=prefill
OCS_BASE_URL=https://<origem-da-ocs>
OCS_ENTRY_V2_SIGNING_KEY=<chave-da-integracao>
OCS_ENTRY_V1_SLUG=
OCS_ENTRY_V2_SLUG=parceiro-demo
OCS_ENTRY_V2_DOWNLOAD_VERSION=v1
```

O token de download fica vazio em V1. Para testar download V2, selecione `OCS_ENTRY_V2_DOWNLOAD_VERSION=v2`, publique o endpoint via HTTPS e configure `OCS_ENTRY_V2_DOWNLOAD_TOKEN` no demo e na OCS, sem alterar a chave de entrada. Se Rails e o demo estiverem na mesma máquina e a OCS puder alcançar o Express em loopback, use `http://127.0.0.1:3001/integrations/ocs/v1/files` como endpoint e `http://localhost:3001/` como retorno. Caso contrário, use endereços alcançáveis pelos respectivos ambientes.

O link envia `v=2` e os campos `item_id`, `material`, `thickness_system`, `thickness_value` e `quantity` por posição, começando em zero. O gerador usa `URLSearchParams`, inclusive para codificar os colchetes, o `#` de MSG e as aspas de POL. A referência externa opcional fica fora dos grupos e também é assinada quando presente.

```js
// No servidor do parceiro, usando a mesma implementação do demo.
import { contextFor, loadConfig } from "./src/config.js"
import { signEntry } from "./src/signature.js"

const config = contextFor(loadConfig(), "prefill")
if (!config.available) throw new Error("Configure a entrada V2 para gerar este link.")
const { slug, signingKey, ocsBaseUrl } = config

const params = new URLSearchParams({
  v: "2",
  "items[0][item_id]": "EXP-b7d4b3d8-8893-4b98-b781-9c92df12d491",
  "items[0][material]": "chapa-de-aco-de-baixo-carbono",
  "items[0][thickness_system]": "MSG",
  "items[0][thickness_value]": "#16",
  "items[0][quantity]": "4",
  "items[1][item_id]": "EXP-b7d4b3d8-8893-4b98-b781-9c92df12d491",
  "items[1][quantity]": "2"
})
const values = Object.fromEntries([...params].map(([name, value]) => [name, [value]]))
params.set("sig", signEntry(signingKey, slug, values))
const link = new URL(`/p/${slug}/import?${params}`, ocsBaseUrl)
```

Este link cota o mesmo desenho duas vezes: a primeira posição envia uma configuração completa e a segunda envia somente a quantidade. A OCS usa o catálogo ativo para decidir quais campos pode preencher. Antes de homologar, consulte `/parceiros/documentacao-v2` **no ambiente OCS escolhido** para conferir os slugs e as tabelas. Valide nesse ambiente se os pares de material e espessura esperados estão ativos e sem ambiguidade; o demo não consulta estoque nem substitui valores indisponíveis.

Para comparar com a V1 executável, use [dois cadastros](#comparar-sem-reiniciar-dois-cadastros).

## Arquivos e contrato de download

O catálogo inclui duas exportações do mesmo desenho DXF de uma placa com recorte com referências distintas e um DWG real. Para testar geometrias diferentes, selecione um DXF e o DWG. Consulte [files/README.md](files/README.md) para geometria, origem e licença. Os contornos são ilustrações estáticas dos arquivos, não um visualizador CAD. As referências são estáveis entre consultas e reinicializações; nenhuma é consumida ao baixar.

```http
GET /integrations/ocs/v2/files?item_id=EXP-b7d4b3d8-8893-4b98-b781-9c92df12d491
Authorization: Bearer <token>
Accept: application/dxf, application/dwg, application/octet-stream
```

Em V1, use `/integrations/ocs/v1/files`, sem `Authorization`. Para exportações normais, a resposta é `200`, com `Content-Disposition` e extensão correta, `Content-Type` específico e os bytes originais. Não há redirect, compressão, cache condicional ou resposta parcial por Range. `Content-Length` corresponde aos bytes. Os cenários também oferecem `application/octet-stream` e `Digest: sha-256=<Base64>`.

A conexão precisa ocorrer em até 5 segundos e não pode haver pausas superiores a 5 segundos na leitura. `X-OCS-Handoff-Id` e `X-OCS-Request-Id` são apenas correlação; não autorizam o download. Não é necessário CORS, cookies ou login para a consulta de servidor para servidor.

Teste V1 (use seu domínio público):

```bash
curl --get 'https://SEU-TUNEL.ngrok-free.app/integrations/ocs/v1/files' \
  --data-urlencode 'item_id=EXP-b7d4b3d8-8893-4b98-b781-9c92df12d491' \
  --dump-header - --output /tmp/ocs-amostra.dxf
```

Para V2, use o caminho `/integrations/ocs/v2/files` e forneça o Bearer por configuração segura do cliente HTTP. Não coloque credenciais em URLs, histórico de comandos compartilhado ou screenshots. Não use `curl -L`: o teste deve identificar redirecionamentos indevidos. Compare os bytes com o arquivo do catálogo e abra-o em um visualizador CAD.

## Roteiro de homologação

Defina `DEMO_ENABLE_SCENARIOS=true`, reinicie e abra <http://localhost:3001/homologacao>. Esta página oferece links e o resultado esperado de cada caso. Os cenários não mudam o cadastro da OCS e ficam desabilitados por padrão.

### Pré-preenchimento

Na aba **V2 com pré-preenchimento**, abra um cenário e confira **Dados enviados**. Use **Executar cenário** e compare a tela da OCS com o resultado abaixo:

| Cenário | O que conferir na OCS |
| --- | --- |
| Preenchimento completo (V2) | Aço baixo carbono `#16` (MSG), aço baixo carbono `1/4"` (POL) e inox `1,50` (MM); confira a disponibilidade dessas combinações na OCS, revise os valores selecionados e altere um deles. |
| Espessura não informada ou indisponível (V2) | Material e quantidade válidos ficam preenchidos. A espessura fica pendente. Para o segundo caso, confirme antes que `#30` não está disponível para o material na OCS. |
| Material desconhecido (V2) | A quantidade é preenchida; material e espessura ficam pendentes. |
| Quantidade inválida (V2) | O arquivo entra; material e espessura disponíveis são preenchidos. O cliente informa a quantidade. |
| Referências repetidas (V1 e V2) | O primeiro desenho aparece duas vezes na ordem enviada. Na V2, teste também **Dois grupos idênticos** e o cenário completo, que usa configurações diferentes para o mesmo desenho. |
| Um arquivo válido e outro indisponível ou inválido (V1 e V2) | A OCS lista a posição omitida e oferece **Seguir com o orçamento parcial** ou **Voltar ao parceiro**. Em V2, teste também **Referência não informada**. |
| Arquivo inexistente (V1 e V2) | Nenhum arquivo é recebido. A OCS informa a falha e oferece o retorno. |
| Limite temporário ou falha temporária (V1 e V2) | No mesmo handoff, o log do demo mostra `429` ou `503`, seguido de `200`. |
| Pausa e retomada (V1 e V2) | Abra **Pausa e retomada** em **Entrada e seleção**. Quando o primeiro arquivo já tiver chegado e o segundo estiver em transferência lenta, guarde o endereço do acompanhamento, feche a aba por cerca de 35 segundos e reabra o mesmo endereço no mesmo navegador. O primeiro arquivo não deve ser baixado novamente. |

**Campo pendente não é arquivo omitido.** Se o arquivo chega, um atributo inválido não impede a entrada da peça. Se o arquivo não chega, aquela posição fica de fora. Confira separadamente as duas jornadas.

### Cenários de entrada e download

| Grupo | Cenários disponíveis |
| --- | --- |
| Seleção | Um arquivo pelo catálogo, vários arquivos, repetições e arquivo disponível + indisponível. |
| Referência externa | Links com e sem a referência externa opcional. |
| Entrada inválida | Versão divergente, referência inválida, campo desconhecido em V2 e codificação inválida. |
| Assinatura V2 (com ou sem sugestões) | Ausente, chave de outra integração e inclusão ou alteração da referência externa após assinar. A cobertura dos campos e posições agrupados é verificada nos testes automatizados. |
| Formatos | DXF/DWG específicos pelo catálogo; ambos como octet-stream e checksum correto. |
| Erros de arquivo | Vazio, HTML, extensão incompatível, gzip, checksum incorreto e redirect. |
| Indisponibilidade | 404, 401, 403, 503 persistente e timeout de 6 segundos. |
| Recuperação | 429 ou 503 na primeira consulta de cada handoff, seguido de arquivo válido. |

As referências dos cenários são públicas e estáveis e só funcionam com os cenários habilitados. A simulação de recuperação é isolada por `X-OCS-Handoff-Id`, com memória limitada a 1000 combinações; sem esse header usa o grupo `manual`. Uma nova importação tem seu próprio primeiro erro. Reiniciar o demo limpa a memória da simulação. O demo não altera a política de retry da OCS: atualmente ela repete uma vez falhas temporárias enquanto o cliente está presente; não repete 401/403 nem tenta V1 após uma falha V2.

Complete a homologação no OCS:

1. Execute as quatro combinações com cadastros e configurações correspondentes.
2. Confira ausência, token revogado e token de outra integração em uma integração de teste OCS com Bearer divergente; o endpoint responde 401. O cenário de permissão produz 403 mesmo com o token correto.
3. Desative a integração na OCS e confira 404 na entrada; valide o limite 429 de entradas de acordo com a configuração OCS.
4. Use **Pausa e retomada**, disponível em todas as abas. Feche o acompanhamento durante a transferência lenta do segundo arquivo, retorne no mesmo navegador e confira que o primeiro não foi baixado novamente. O cenário **Timeout de leitura** verifica uma falha de leitura e não substitui esse teste.
5. No erro, confira o retorno fixo para a raiz do parceiro. O demo não espera webhook.
6. Revise a configuração da peça na OCS, altere um valor e confira se a edição é mantida ao retomar.
7. Compare logs pelos identificadores de correlação; não registre `Authorization`, URLs assinadas ou segredos. Desabilite a gravação da query de entrada em proxies e servidores de acesso.

## Rotação de credenciais e troca de endpoint

**Chave de entrada:** combine a troca, rotacione na administração OCS, entregue a nova chave pelo canal seguro, substitua `OCS_ENTRY_V2_SIGNING_KEY` e reinicie. Links antigos passam a falhar; gere novos no catálogo e confira a nova assinatura. O token de download não muda.

**Token de download:** em homologação, gere outro token, atualize `OCS_ENTRY_V1_DOWNLOAD_TOKEN` ou `OCS_ENTRY_V2_DOWNLOAD_TOKEN` e o token do cadastro correspondente na OCS, reinicie e confira 200 com o novo e 401 com o anterior. Este demo aceita um único token por cadastro: coordene a mudança, pois não há período de sobreposição. A chave HMAC não muda.

**Endpoint:** qualquer troca na OCS exige informar novamente a credencial autorizada para usar V2 no novo destino, inclusive após trocar para V1 ou voltar ao endpoint anterior. Com V2 selecionada, salve endpoint HTTPS e token juntos; uma falha deve preservar os valores salvos. Trocar o endpoint na OCS não revoga um token no parceiro. Para simular dois destinos, execute uma segunda instância/porta com token distinto e outro túnel. Aplique e verifique a rotação no cadastro, não apenas na prévia do guia.

## Testes automatizados e adaptação

```bash
npm test
```

Os testes usam Node e HTTP local, sem OCS, ngrok, banco ou credenciais reais. Cobrem as quatro combinações autenticadas, o vetor HMAC oficial, a codificação dos grupos de pré-preenchimento, referências repetidas, a página de cenários e o transporte dos arquivos. A aplicação dos atributos, a retomada e a confirmação de orçamento parcial precisam ser validadas no ambiente OCS de homologação.

- [src/config.js](src/config.js): validação de ambiente e construção do link.
- [src/signature.js](src/signature.js): mensagem canônica e HMAC V2 no servidor.
- [src/catalog.js](src/catalog.js): referências e arquivos autorizados; nunca transforme o ID diretamente em caminho no disco.
- [src/app.js](src/app.js): seleção, downloads e validação de Bearer.
- [src/scenarios.js](src/scenarios.js): casos de homologação e links adulterados intencionalmente.
- [src/page.js](src/page.js) e [public/styles.css](public/styles.css): catálogo e homologação.
- [public/quotation.js](public/quotation.js): regras de seleção e parâmetros públicos, compartilhadas pela prévia e pelo servidor.
- [public/catalog.js](public/catalog.js): edição, prévia e cópia no navegador, sem dependências externas ou acesso às credenciais.

Em produção, substitua o catálogo pela autorização real por exportação, use referências aleatórias imprevisíveis e mantenha os segredos em armazenamento apropriado. Não publique a rota de amostras para arquivos privados e mantenha cenários de falha desabilitados.

Guias OCS: `/parceiros/documentacao` (V1) e `/parceiros/documentacao-v2` (referência V2). Os contratos gerais estão em `/parceiros/openapi-v1.json` e `/parceiros/openapi-v2.json`; solicite também o guia e OpenAPI individuais da combinação ativa na administração da integração.
