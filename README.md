# OCS Partner Demo

Implementação executável do lado do parceiro para a integração de arquivos com a OCS Laser: [github.com/OCS-Laser/ocs-partner-demo](https://github.com/OCS-Laser/ocs-partner-demo).

O projeto usa Node.js e Express, sem Rails ou banco de dados. Inclui catálogo DXF/DWG, seleção de uma ou várias peças e cenários de homologação para entrada e download V1/V2, com e sem pré-preenchimento.

## Escolha as versões e o perfil

A entrada e o download são configurados separadamente. Use as mesmas versões no demo e no cadastro da OCS.

- **Entrada V1**: `item_id` repetido, sem assinatura. **Entrada V2**: itens agrupados e assinados no servidor do demo.
- **Download V1**: sem credencial. **Download V2**: exige o token Bearer do parceiro, independentemente da entrada.
- `OCS_CONTRACT_PROFILE=prefill` acrescenta material, espessura e quantidade por posição na entrada V2. `authenticated` (padrão) envia só a referência por posição na V2. Os dois perfis aceitam as quatro combinações de entrada e download.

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

| Variável | Padrão | Uso |
| --- | --- | --- |
| `PORT` | `3001` | Porta local do Express. |
| `OCS_BASE_URL` | `http://localhost:3000` | Origem OCS, sem caminho, credenciais, query ou fragmento. A entrada V2 exige HTTPS em ambos os perfis; a V1 também aceita HTTP. |
| `OCS_PARTNER_SLUG` | `parceiro-demo` | Slug fornecido pela OCS, até 64 caracteres. |
| `OCS_CONTRACT_PROFILE` | `authenticated` | Define se a entrada V2 inclui dados opcionais de pré-preenchimento. |
| `OCS_ENTRY_VERSION` | `v1` | Versão da entrada: `v1` ou `v2`, igual à configuração na OCS. |
| `OCS_DOWNLOAD_VERSION` | `v1` | Versão do download: `v1` ou `v2`, igual à configuração na OCS. |
| `OCS_SIGNING_KEY` | vazio | Chave literal de 43 caracteres exportada pela OCS; obrigatória na entrada V2 autenticada. |
| `OCS_DOWNLOAD_TOKEN` | vazio | Bearer emitido pelo parceiro e cadastrado na OCS; obrigatório no download V2. Use ao menos 32 caracteres de alta entropia. |
| `OCS_EXTERNAL_REFERENCE` | vazio | Referência opcional da operação, sem dados pessoais. |
| `DEMO_ENABLE_SCENARIOS` | `false` | `true` habilita `/homologacao` e exportações que simulam falhas. |

Opcionais aceitam de 1 a 128 caracteres ASCII: primeiro alfanumérico, demais alfanuméricos, hífen ou sublinhado. Vazios são omitidos.

No cadastro administrativo OCS, configure as versões, a URL do endpoint de download correspondente e a URL de retorno.

| Campo | Valor |
| --- | --- |
| Parceiro e integração | Ativos; confirme a ativação com a equipe OCS. |
| Slug | Mesmo `OCS_PARTNER_SLUG` do `.env`. |
| Versão da entrada | Mesmo `OCS_ENTRY_VERSION`. |
| Versão do download | Mesmo `OCS_DOWNLOAD_VERSION`. |
| Endpoint fixo, download V1 | `https://SEU-TUNEL.ngrok-free.app/integrations/ocs/v1/files` |
| Endpoint fixo, download V2 | `https://SEU-TUNEL.ngrok-free.app/integrations/ocs/v2/files` |
| Retorno fixo | `https://SEU-TUNEL.ngrok-free.app/` |

URLs cadastradas não levam query, fragmento ou credenciais. A OCS acrescenta `item_id` na consulta. O hostname/IP precisa ser alcançável pelo servidor OCS. A implementação atual admite rede local e HTTP em V1; V2 exige HTTPS no sentido autenticado.

**Salvar versões na OCS passa a valer imediatamente.** Mudar o `.env` não muda o cadastro OCS e a prévia do guia não altera as versões salvas. O demo publica somente a rota da versão de download configurada; não oferece fallback público para a outra versão.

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
3. Grave o texto exato em `OCS_SIGNING_KEY`, configure `OCS_BASE_URL` com HTTPS e reinicie o demo.

O servidor autoriza as referências do catálogo antes de emitir o link. A assinatura usa HMAC-SHA-256 com os bytes UTF-8 do texto de 43 caracteres da chave, **sem decodificar Base64url**. A mensagem tem três linhas LF, sem quebra final: `GET`, `/p/<slug>/import` e todos os pares, exceto `sig`, em ordem ASCII pelo nome decodificado. Codifique os nomes e os valores em UTF-8 com percent-encoding, preservando apenas letras ASCII, dígitos e `-._~`; use `%20` para espaços e hexadecimais maiúsculos. A assinatura é hexadecimal minúsculo de 64 caracteres, em `sig`.

[src/signature.js](src/signature.js) implementa a regra. `npm test` reproduz o vetor publicado pela OCS: chave fictícia `AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`, assinatura esperada `019a19e86ebe80ec61e0acd9340bb642f139f409d7caecab8254c8abe3d3167c`. O vetor usa os dois itens `export-9d9acb5e-2b39-42a2-8c2a-ec8325062b09`, `export-550e8400-e29b-41d4-a716-446655440000` nas posições 0 e 1, `items[0][thickness_value]=#16`, `items[1][quantity]=2` e `external_reference=CALCULO-789`; a chave fictícia não autoriza uma integração real.

### Download V2: token do parceiro

Gere um token exclusivo por integração e ambiente, por exemplo:

```bash
node -e 'console.log(require("node:crypto").randomBytes(32).toString("base64url"))'
```

Guarde-o em `OCS_DOWNLOAD_TOKEN`, cadastre o mesmo valor junto ao endpoint HTTPS no OCS e reinicie o demo. A OCS envia `Authorization: Bearer <token>` na consulta de servidor para servidor. A validação ocorre antes da busca de referência e compara hashes de tamanho fixo em tempo constante. Ausência, revogação ou token de outra integração retorna `401`; uma exportação sem permissão pode retornar `403` e uma referência não autorizada retorna `404` conforme a política de exportação.

A chave HMAC e o token são independentes. Nenhum aparece em HTML, JavaScript do navegador ou logs do demo. O cliente pode baixar as **amostras públicas** em `/samples/:id`, sem receber o token; essa rota não deve ser reaproveitada para exportações privadas em uma aplicação real. O catálogo contém apenas amostras deliberadamente públicas.

## Jornada de cotação

1. O cliente abre o catálogo e escolhe **Cotar na OCS**, **Cotar todos os arquivos** ou marca várias peças e usa **Cotar peças selecionadas**.
2. O servidor monta o link de entrada sem chamada prévia à OCS. Nos dois perfis, a entrada V2 agrupa e assina os dados no servidor. O perfil `prefill` inclui os campos opcionais de configuração de cada peça.
3. O navegador abre `GET /p/:slug/import` na OCS e segue o `302` para o acompanhamento na mesma sessão.
4. A OCS consulta o endpoint fixo com uma referência por chamada; o parceiro envia os bytes.
5. Mantenha o acompanhamento aberto durante a importação e confira a configuração de material, espessura e quantidade.

Na V1, use `item_id` repetido, sem colchetes. Na V2, use `items[posição][item_id]` e assine todos os campos dos grupos. Cada ocorrência V1 ou posição V2 gera um item, mesmo com desenho repetido. Não há upload pelo navegador, webhook de retorno ou API para emitir o link.

Exemplo V1 mínimo:

```text
https://ocslaser.com.br/p/parceiro-demo/import?v=1&item_id=EXP-b7d4b3d8-8893-4b98-b781-9c92df12d491
```

Confirme o domínio, o slug e as versões no seu ambiente. `/quote` aceita apenas IDs do catálogo e redireciona somente para a origem OCS configurada.

## Perfil de pré-preenchimento

Para testar pré-preenchimento com download V1, configure HTTPS na origem OCS e use a chave exportada da integração:

```dotenv
OCS_CONTRACT_PROFILE=prefill
OCS_BASE_URL=https://<origem-da-ocs>
OCS_SIGNING_KEY=<chave-da-integracao>
OCS_ENTRY_VERSION=v2
OCS_DOWNLOAD_VERSION=v1
OCS_PARTNER_SLUG=parceiro-demo
DEMO_ENABLE_SCENARIOS=true
```

O token de download fica vazio em V1. Para testar download V2, selecione `OCS_DOWNLOAD_VERSION=v2`, publique o endpoint via HTTPS e configure `OCS_DOWNLOAD_TOKEN` no demo e na OCS, sem alterar a chave de entrada. Se Rails e o demo estiverem na mesma máquina e a OCS puder alcançar o Express em loopback, use `http://127.0.0.1:3001/integrations/ocs/v1/files` como endpoint e `http://localhost:3001/` como retorno. Caso contrário, use endereços alcançáveis pelos respectivos ambientes.

O link envia `v=2` e os campos `item_id`, `material`, `thickness_system`, `thickness_value` e `quantity` por posição, começando em zero. O gerador usa `URLSearchParams`, inclusive para codificar os colchetes, o `#` de MSG e as aspas de POL. A referência externa opcional fica fora dos grupos e também é assinada quando presente.

```js
// No servidor do parceiro, usando a mesma implementação do demo.
import { signEntry } from "./src/signature.js"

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
const slug = process.env.OCS_PARTNER_SLUG
const values = Object.fromEntries([...params].map(([name, value]) => [name, [value]]))
params.set("sig", signEntry(process.env.OCS_SIGNING_KEY, slug, values))
const link = new URL(`/p/${slug}/import?${params}`, process.env.OCS_BASE_URL)
```

Este link cota o mesmo desenho duas vezes: a primeira posição envia uma configuração completa e a segunda envia somente a quantidade. A OCS usa o catálogo ativo para decidir quais campos pode preencher. Antes de homologar, consulte `/parceiros/documentacao-v2` **no ambiente OCS escolhido** para conferir os slugs e as tabelas. Valide nesse ambiente se os pares de material e espessura esperados estão ativos e sem ambiguidade; o demo não consulta estoque nem substitui valores indisponíveis.

Para comparar com a V1, mantenha o perfil `prefill`, altere `OCS_ENTRY_VERSION=v1`, configure a entrada na OCS como V1 e reinicie o demo. O mesmo endpoint de download atende os links novos; os orçamentos que já foram criados não mudam.

## Arquivos e contrato de download

O catálogo inclui dois DXF diferentes e um DWG real. Consulte [files/README.md](files/README.md) para geometria, origem e licença. As ilustrações são esquemáticas, não um visualizador CAD. As referências são estáveis entre consultas e reinicializações; nenhuma é consumida ao baixar.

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

Abra **Dados enviados** para inspecionar os parâmetros de um cenário. Use **Executar cenário** e compare a tela da OCS com o resultado abaixo:

| Cenário | O que conferir na OCS |
| --- | --- |
| Preenchimento completo (V2) | Aço baixo carbono `#16` (MSG), aço baixo carbono `1/4"` (POL) e inox `2,00` (MM); revise os valores selecionados e altere um deles. |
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
| Assinatura V2 (ambos os perfis) | Ausente, chave de outra integração e inclusão ou alteração da referência externa após assinar. A cobertura dos campos e posições agrupados é verificada nos testes automatizados. |
| Formatos | DXF/DWG específicos pelo catálogo; ambos como octet-stream e checksum correto. |
| Erros de arquivo | Vazio, HTML, extensão incompatível, gzip, checksum incorreto e redirect. |
| Indisponibilidade | 404, 401, 403, 503 persistente e timeout de 6 segundos. |
| Recuperação | 429 ou 503 na primeira consulta de cada handoff, seguido de arquivo válido. |

As referências dos cenários são públicas e estáveis e só funcionam com os cenários habilitados. A simulação de recuperação é isolada por `X-OCS-Handoff-Id`, com memória limitada a 1000 combinações; sem esse header usa o grupo `manual`. Uma nova importação tem seu próprio primeiro erro. Reiniciar o demo limpa a memória da simulação. O demo não altera a política de retry da OCS: atualmente ela repete uma vez falhas temporárias enquanto o cliente está presente; não repete 401/403 nem tenta V1 após uma falha V2.

Complete a homologação no OCS:

1. Execute as quatro combinações com cadastros e configurações correspondentes.
2. Confira ausência, token revogado e token de outra integração em uma integração de teste OCS com Bearer divergente; o endpoint responde 401. O cenário de permissão produz 403 mesmo com o token correto.
3. Desative a integração na OCS e confira 404 na entrada; valide o limite 429 de entradas de acordo com a configuração OCS.
4. Use **Pausa e retomada**, disponível nos dois perfis. Feche o acompanhamento durante a transferência lenta do segundo arquivo, retorne no mesmo navegador e confira que o primeiro não foi baixado novamente. O cenário **Timeout de leitura** verifica uma falha de leitura e não substitui esse teste.
5. No erro, confira o retorno fixo para a raiz do parceiro. O demo não espera webhook nem recebe um status de pagamento.
6. Confira a configuração da peça e, se fizer parte da homologação comercial, conclua carrinho, pedido, pagamento e apuração da comissão na OCS. Esses serviços e suas credenciais pertencem à OCS.
7. Compare logs pelos identificadores de correlação; não registre `Authorization`, URLs assinadas ou segredos. Desabilite a gravação da query de entrada em proxies e servidores de acesso.

## Perfil autenticado: rotação e troca de endpoint

**Chave de entrada:** combine a troca, rotacione na administração OCS, entregue a nova chave pelo canal seguro, substitua `OCS_SIGNING_KEY` e reinicie. Links antigos passam a falhar; gere novos no catálogo e confira a nova assinatura. O token de download não muda.

**Token de download:** em homologação, gere outro token, atualize `OCS_DOWNLOAD_TOKEN` e o token cadastrado na OCS, reinicie e confira 200 com o novo e 401 com o anterior. Este demo aceita um único token por instância: coordene a mudança, pois não há período de sobreposição. A chave HMAC não muda.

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
- [src/page.js](src/page.js) e [public/styles.css](public/styles.css): catálogo e homologação, sem JavaScript no navegador.

Em produção, substitua o catálogo pela autorização real por exportação, use referências aleatórias imprevisíveis e mantenha os segredos em armazenamento apropriado. Não publique a rota de amostras para arquivos privados e mantenha cenários de falha desabilitados.

Guias OCS: `/parceiros/documentacao` (V1) e `/parceiros/documentacao-v2` (referência V2). Os contratos gerais estão em `/parceiros/openapi-v1.json` e `/parceiros/openapi-v2.json`; solicite também o guia e OpenAPI individuais da combinação ativa na administração da integração.
