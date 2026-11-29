# Parceiro de exemplo — OCS Laser

Projeto independente em JavaScript e Express para demonstrar a integração de cotação com a OCS. A página apresenta uma peça, o botão **Cotar na OCS** e o download do mesmo arquivo DXF. O ngrok expõe o servidor local por HTTPS para a OCS buscar o arquivo.

Esta pasta pode ser copiada inteira para um repositório próprio. Não depende do Rails, banco de dados ou pacotes JavaScript da aplicação OCS. Os arquivos incluídos são de demonstração e ficam disponíveis publicamente pelo endpoint.

## Como funciona

1. O cliente abre a página do parceiro e clica em **Cotar na OCS**.
2. O navegador acessa `GET /p/{slug}/import?v=1&item_id={referencia}` no ambiente OCS.
3. A OCS registra a entrada e abre sua página de acompanhamento no mesmo navegador.
4. O servidor OCS consulta `GET {endpoint-cadastrado}?item_id={referencia}` no parceiro.
5. O Express devolve os bytes do DXF; a OCS recebe o arquivo e leva o cliente à configuração da cotação.

O parceiro gera as referências e fornece os arquivos. A OCS cuida da importação e da cotação. O botão envia referências; o endpoint é configurado previamente na OCS. Não há upload pelo navegador, webhook de retorno ou chamada de API OCS pelo Express neste fluxo.

## Requisitos

- Node.js 22.9 ou superior (recomendado: Node.js 24 LTS), com npm. [Download oficial](https://nodejs.org/en/download).
- ngrok instalado e autenticado na sua conta. [Guia oficial](https://ngrok.com/docs/getting-started).
- Acesso a um ambiente OCS e a uma integração cadastrada pela equipe OCS.

O servidor usa a porta `3001` para não disputar a porta `3000` da OCS local.

## Executar

Dentro desta pasta:

```bash
npm ci
cp .env.example .env
npm start
```

Abra <http://localhost:3001>. Para reiniciar automaticamente após editar o código, use `npm run dev` no lugar de `npm start`.

O exemplo funciona sem `.env`, usando os padrões abaixo. Para concluir a cotação, o slug precisa existir no ambiente OCS escolhido.

| Variável | Padrão | Finalidade |
| --- | --- | --- |
| `PORT` | `3001` | Porta local do Express. |
| `OCS_BASE_URL` | `http://localhost:3000` | Origem do ambiente OCS, sem caminho, credenciais, query ou fragmento. Use HTTPS fora de localhost. |
| `OCS_PARTNER_SLUG` | `parceiro-demo` | Slug fornecido pela OCS. |
| `OCS_COUPON_CODE` | vazio | Cupom opcional acordado com a OCS. |
| `OCS_EXTERNAL_REFERENCE` | vazio | Referência opcional da operação para suporte, sem dados pessoais. |

Reinicie o servidor após mudar a configuração. Os opcionais aceitam de 1 a 128 caracteres ASCII: letras, números, hífen e sublinhado, começando com letra ou número. Deixe vazios para omitir do botão. O arquivo [`.env.example`](.env.example) contém o modelo; `.env` está ignorado pelo Git.

## Expor com ngrok

Mantenha o Express rodando e, em outro terminal, execute:

```bash
npm run tunnel
```

Esse comando executa `ngrok http 3001`. Caso tenha alterado `PORT`, execute `ngrok http <porta-escolhida>` diretamente. Use a URL **HTTPS** informada pelo ngrok, por exemplo `https://seu-dominio.ngrok-free.app`.

Abra essa URL no navegador. No plano gratuito, pode aparecer um aviso do ngrok antes da página; continue para visualizar a demonstração. Segundo a [documentação do ngrok](https://ngrok.com/docs/pricing-limits/free-plan-limits), o aviso se aplica a tráfego de navegador; clientes como curl não o recebem. Confira o download público com o comando abaixo antes de testar a OCS. Não proteja o túnel com login, senha ou OAuth: a OCS precisa baixar o arquivo sem credenciais.

O ngrok encaminha o HTTPS público ao HTTP local. Não é necessário configurar um certificado no Express. Se a URL pública mudar, atualize o endpoint e o retorno na OCS.

## Cadastrar na OCS

Solicite à equipe OCS ou configure no painel administrativo de parceiros/cupons:

| Campo | Exemplo |
| --- | --- |
| Nome público | `Oficina exemplo` |
| Slug | `parceiro-demo` |
| Endpoint HTTPS fixo de download | `https://seu-dominio.ngrok-free.app/integrations/ocs/v1/files` |
| URL HTTPS fixa de retorno | `https://seu-dominio.ngrok-free.app/` |
| Estado | Ativo |

As URLs cadastradas não incluem `item_id`, query, fragmento ou credenciais. A OCS acrescenta o parâmetro na consulta de download. O hostname deve resolver para endereços públicos: `localhost`, IPs privados e destinos internos são bloqueados como endpoint de download.

Na implementação atual da OCS, a ativação exige um parceiro ativo com **exatamente um cupom ativo**. Isso é necessário no cadastro mesmo quando o link omite `coupon_code`. O slug é preservado após o cadastro; use o mesmo valor na configuração do exemplo.

Confirme o ambiente em `OCS_BASE_URL`: cadastros de produção não são compartilhados automaticamente com o ambiente local. Se a OCS estiver rodando na mesma máquina, o navegador pode acessá-la em `http://localhost:3000`, enquanto o endpoint do parceiro continua usando o HTTPS público do ngrok.

## Contrato do botão

Exemplo para a peça incluída:

```text
https://ocslaser.com.br/p/parceiro-demo/import?v=1&item_id=EXP-b7d4b3d8-8893-4b98-b781-9c92df12d491
```

Confirme o domínio do ambiente com a equipe OCS. O link é montado com `URL` e `URLSearchParams` em [src/config.js](src/config.js).

- `v=1`: obrigatório, enviado uma única vez.
- `item_id`: referência de um arquivo autorizado para cotação, gerada pelo parceiro. Recomendamos UUID v4, opcionalmente prefixado com `EXP-`. IDs sequenciais como `123` ou URLs de arquivos não são válidos.
- `coupon_code`: opcional; sujeito às condições comerciais acordadas.
- `external_reference`: opcional; identificação da operação para suporte.

Para vários arquivos, repita `item_id` (sem colchetes): `...&item_id=EXP-<uuid-1>&item_id=EXP-<uuid-2>`. A função `quotationUrl(config, items)` já suporta uma lista; a página inicial oferece uma peça. Referências repetidas na entrada OCS são deduplicadas.

A entrada OCS retorna `302`, seguido pelo navegador. Versão ou parâmetros inválidos retornam `400`, integração inexistente ou indisponível retorna `404`, excesso de entradas retorna `429`. Abra o botão no navegador para acompanhar a importação; uma consulta com curl à entrada não substitui essa etapa.

## Contrato do download

Endpoint implementado pelo parceiro:

```http
GET /integrations/ocs/v1/files?item_id=EXP-b7d4b3d8-8893-4b98-b781-9c92df12d491
Accept: application/dxf, application/dwg
```

Resposta para a referência incluída:

```http
HTTP/1.1 200 OK
Content-Type: application/dxf
Content-Disposition: attachment; filename="placa-quadrada.dxf"
Content-Length: <tamanho real em bytes>

<bytes do arquivo DXF>
```

- Entregue o arquivo válido e não vazio diretamente, sem HTML, JSON, redirecionamento ou compressão.
- Para DWG, use `application/dwg` e nome com extensão `.dwg` no `Content-Disposition`.
- Retorne `404` para referência inexistente, não autorizada ou arquivo indisponível. O exemplo também usa `404` para parâmetro ausente, repetido ou malformado.
- `429` e `5xx` representam falhas temporárias para a OCS. O importador atual pode repetir uma consulta após falha temporária: preserve o vínculo entre referência e arquivo, sem consumir a referência no primeiro acesso.
- A conexão deve ocorrer em até 5 segundos; não pode haver pausas superiores a 5 segundos entre dados recebidos.
- `Content-Length` é opcional no contrato; quando enviado, precisa corresponder ao tamanho real. O Express o calcula neste exemplo.
- `Digest` é opcional, no formato `sha-256=<SHA-256 dos bytes em Base64>`. O exemplo o omite.
- `X-OCS-Handoff-Id` e `X-OCS-Request-Id` são opcionais e servem para correlação nos logs. Não são credenciais e não autorizam downloads.

Não é necessário CORS: a navegação abre a OCS e a consulta do arquivo acontece de servidor para servidor. O endpoint não depende dos cookies do cliente.

## Conferir o download público

Substitua o domínio pelo HTTPS informado pelo ngrok:

```bash
curl --get 'https://seu-dominio.ngrok-free.app/integrations/ocs/v1/files' \
  --data-urlencode 'item_id=EXP-b7d4b3d8-8893-4b98-b781-9c92df12d491' \
  -H 'Accept: application/dxf, application/dwg' \
  --dump-header - \
  --output /tmp/placa-quadrada.dxf
```

Confira `200`, nome, extensão e conteúdo. Compare o download com [files/placa-quadrada.dxf](files/placa-quadrada.dxf) e abra-o em um visualizador CAD compatível. Não use `curl -L` nesta conferência: um redirecionamento precisa ser identificado, pois a OCS espera o arquivo diretamente.

Uma referência com formato válido, mas sem arquivo associado, deve retornar `404`:

```bash
curl --include --get 'https://seu-dominio.ngrok-free.app/integrations/ocs/v1/files' \
  --data-urlencode 'item_id=EXP-44a78dd2-6792-48e3-950f-742b8f74815f'
```

## Validar a jornada completa

1. Confirme o download público acima.
2. Confira o cadastro ativo e a configuração do ambiente e slug.
3. Abra a página do parceiro e clique em **Cotar na OCS**.
4. Mantenha a página de acompanhamento aberta enquanto os arquivos são importados. A OCS usa a presença do navegador para iniciar e manter a transferência.
5. Confira o nome do parceiro e a chegada à configuração da peça, com seleção de material, espessura e quantidade.
6. Teste uma referência inexistente no formato UUID v4 e confira a falha de importação e o link de retorno ao parceiro.

Se a OCS estiver local, mantenha o servidor Rails, os jobs e o WebSocket operantes. Essas dependências pertencem à OCS. No terminal do Express, os eventos `file_download` informam referência, status e, quando enviados, os identificadores de correlação.

## Testes automatizados

```bash
npm test
```

Os testes usam o runner nativo do Node e HTTP local: conferem os links, a entrega dos bytes e headers, consultas repetidas, referências inválidas, proteção dos arquivos internos e configuração. Não precisam de OCS, ngrok ou credenciais. A homologação completa depende da jornada no navegador descrita acima.

## Adaptar para o seu sistema

- [src/catalog.js](src/catalog.js): associação estável entre referência e arquivo autorizado.
- [src/config.js](src/config.js): configuração e construção do link de cotação.
- [src/app.js](src/app.js): endpoint de download e tratamento de respostas.
- [src/page.js](src/page.js) e [public/styles.css](public/styles.css): página de demonstração.
- [files/placa-quadrada.dxf](files/placa-quadrada.dxf): quadrado fechado de 100 × 100 mm, com unidade em milímetros no cabeçalho DXF.

Ao adicionar outra peça, gere um UUID v4 uma única vez (por exemplo, com `crypto.randomUUID()` do Node), acrescente o arquivo e associe a referência no catálogo. Não gere uma referência diferente a cada consulta. Ajuste a prévia e as dimensões na página se mudar a geometria: a ilustração atual é fixa e não é um visualizador CAD.

Em produção, substitua o catálogo de exemplo pela consulta dos arquivos autorizados para cotação no seu sistema. Nunca transforme `item_id` diretamente em caminho no disco. Os headers OCS não provam identidade; disponibilize apenas arquivos que podem ser acessados pelo portador da referência. O exemplo não inclui arquivos de clientes nem credenciais.

O guia e o contrato OpenAPI da OCS ficam disponíveis em `/parceiros/documentacao` e `/parceiros/openapi-v1.json` no ambiente usado. Para detalhes do framework, consulte a [API de resposta do Express](https://expressjs.com/en/5x/api/response/).
