# FURIA Auth R3 — autorização e vínculo de máquina

O Worker mantém o OAuth que já funcionava e acrescenta a autorização do loader:

1. O loader envia a key, o identificador do PC e um desafio aleatório.
2. O Worker confere a key no arquivo `furiamenusamp.txt` do repositório configurado.
3. O navegador abre o Discord. O ID vem da resposta oficial de `/users/@me`.
4. Esse ID precisa ser exatamente o ID da linha da key.
5. O primeiro acesso confirmado vincula aquele Discord ao identificador do PC no Durable Object e grava o HWID como terceira coluna nas keys daquela conta no GitHub. Outra key para o mesmo Discord não cria outro vínculo.
6. Só o loader que iniciou a solicitação consegue obter a sessão. Uma nova sessão no mesmo PC substitui a anterior.
7. O loader renova a autorização a cada 30 segundos. A autorização local concedida pelo servidor dura no máximo 90 segundos entre renovações; a sessão inteira dura até 12 horas.

O webhook recebe apenas o registro do perfil. Nenhum cliente consulta mensagens do Discord para obter autorização. Tokens OAuth são revogados depois do uso, não são guardados e não são enviados ao loader ou ao webhook. A entrada opcional no servidor configurado continua disponível no botão explícito do Auth. Não há função de entrada futura em massa.

## Ativar o vínculo no repositório

A configuração R3 usa **`KEYS_HWID_MODE=repository`**. Esse modo exige **`GITHUB_WRITE_TOKEN` como secret somente no Worker**, com permissão **Contents: Read and Write** limitada ao repositório das keys. O loader, o Lua, o repositório e os arquivos distribuídos não recebem esse token.

Configure esse secret na conta Cloudflare antes de publicar a R3. Sem ele, ou se o GitHub recusar o registro do HWID, o servidor não libera a sessão. O modo repository faz leitura e escrita autenticadas pela API GitHub, mesmo quando `KEYS_GITHUB_ACCESS=public`, para conferir a revisão que será atualizada.

Publique **primeiro o Worker R3**. Depois, faça um login normal no PC autorizado: o servidor registra o identificador calculado por esse loader. Não preencha a terceira coluna com um valor inventado nem a acrescente antes de atualizar o Worker antigo, que só aceitava duas colunas.

`KEYS_HWID_MODE=storage` conserva o fluxo anterior de vínculo apenas no Durable Object e não escreve no GitHub. Ele continua respeitando qualquer HWID que já esteja no arquivo. É um modo de migração explícito, não uma alternativa automática em caso de falha do modo repository.

O endpoint `/health` indica `version: "7.0-r3"`, `hwid_mode` e `loader_ready`. Ele confere a presença das configurações, sem validar a permissão real do token nem ler ou listar keys. Os diagnósticos históricos da V6 estão em `DIAGNOSTICO_KEYS_V6.md`.

## Publicar sobre o Worker existente

Esta versão precisa do armazenamento nativo **Durable Objects**. Ele guarda vínculos e sessões dentro do Cloudflare; não usa MongoDB, serviço de banco externo ou bot ligado 24 horas. SQLite é o backend do Durable Object, provisionado pela configuração do projeto.

1. Confira em `wrangler.jsonc` o nome `furia-auth` e a origem `https://furia-auth.joaopedroxciptv.workers.dev`. Se o seu endereço for diferente, altere a origem no Worker e no loader.
2. Instale Node.js LTS se ainda não tiver.
3. Execute `deploy.cmd` nesta pasta. Ele instala o Wrangler, verifica o código, roda os testes e publica. Faça login na sua conta Cloudflare quando o Wrangler solicitar.
4. O deploy mantém as variáveis/secrets já configuradas. Em Cloudflare → Worker → Settings → Variables and Secrets, confira:

| Nome | Tipo | Uso |
|---|---|---|
| `DISCORD_CLIENT_SECRET` | Secret | Secret da sua aplicação Discord |
| `AUTH_LOG_WEBHOOK_URL` | Secret | Webhook privado dos registros |
| `DISCORD_BOT_TOKEN` | Secret opcional | Botão de entrada voluntária no servidor |
| `GITHUB_READ_TOKEN` | Secret opcional | Leitura do arquivo quando o repositório é privado; `Contents: Read` |
| `GITHUB_WRITE_TOKEN` | Secret obrigatório no modo repository | Token fine-grained limitado ao repositório das keys, com `Contents: Read and Write`; nunca distribuir ao cliente |
| `KEYS_HWID_MODE` | Variável | `repository` nesta R3; exige a confirmação do pin no GitHub antes da sessão. `storage` mantém o vínculo anterior sem escrita. |
| `KEYS_GITHUB_ACCESS` | Variável | No modo storage: `public` usa Raw, `private` exige API e token de leitura, `auto` permite recuperação pública sem credenciais. No modo repository a leitura usa a API com o token de escrita. |
| `ADMIN_TOKEN` | Secret opcional | Reset de PC pelo responsável; segredo separado com ao menos 32 caracteres |
| `PUBLIC_BASE_URL` | Variável | Somente a origem HTTPS do Worker, sem `/auth` |
| `DISCORD_CLIENT_ID` | Variável | `1570096548958965830` |
| `DISCORD_GUILD_ID` | Variável | `1431788944109867030` |

O callback registrado no portal Discord deve continuar exatamente:

```text
https://furia-auth.joaopedroxciptv.workers.dev/discord/callback
```

Abra `/health` depois do deploy. `ready: true` confirma que as configurações básicas existem. **`loader_ready: true` também é necessário**; `loader_missing: ["FURIA_STORE"]` indica que faltou publicar o binding do Durable Object. Esse endpoint não testa suas credenciais reais nem o acesso ao repositório.

Não basta substituir o código no editor mantendo o V3 sem binding: use o deploy desta pasta para criar o armazenamento. O arquivo de configuração usa a migração SQLite suportada pelo Wrangler 4. Não apague ou renomeie a classe `FuriaAuthStore` depois de começar a usá-la, pois ela contém os vínculos existentes.

## Arquivo de keys no GitHub

Configuração padrão:

```text
Proprietário: jpvendasstore-byte
Repositório: furia-menu-vip
Arquivo: furiamenusamp.txt
```

Uma key ainda não vinculada usa duas colunas:

```text
FURIA-SUA-KEY-VALIDA_AQUI 422901450390241280
```

Depois da autorização, o formato tem três colunas. Exemplo fictício, sem representar o PC de um cliente:

```text
FURIA-SUA-KEY-VALIDA_AQUI 422901450390241280 aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
```

O terceiro campo é o identificador SHA-256 de 64 caracteres hexadecimais enviado pelo loader que passou pelo fluxo OAuth. Hexadecimal em maiúsculas é aceito e normalizado para minúsculas. O pin vale para a conta: se uma key do Discord tiver HWID, as outras keys desse mesmo Discord herdam a restrição, mesmo que ainda tenham só duas colunas. O vínculo já salvo no Durable Object também é respeitado durante a migração.

Use as keys reais em maiúsculas, separadas do ID e HWID por espaço ou tab. Linhas vazias e comentários começando com `#` são aceitos. Keys duplicadas, colunas extras, IDs inválidos ou HWIDs conflitantes para o mesmo Discord bloqueiam a leitura até correção. O ID permanece texto, sem arredondamento numérico.

O registro só ocorre depois que o Discord confirma o dono da key. O Worker lê a versão atual do arquivo e envia seu SHA junto à atualização. Se outro processo alterar o arquivo, lê novamente e tenta até três vezes; não substitui o pin de outro PC. Comentários, linhas de outras contas, BOM e quebras de linha são preservados. Uma resposta incerta não libera o menu: uma nova autorização confere o que foi efetivamente salvo.

O Worker usa a branch padrão atual do repositório. Para outra branch, configure `KEYS_GITHUB_REF` com o **nome de uma branch gravável**, nunca um commit ou tag no modo repository. Também existem `KEYS_GITHUB_OWNER`, `KEYS_GITHUB_REPO` e `KEYS_GITHUB_PATH`. Regras de proteção da branch podem impedir a escrita; isso bloqueia a autorização até que a configuração seja corrigida.

O cache central dura 120 segundos e usa ETag. Remover uma key, mudar seu ID/HWID ou apagar o pin obrigatório passa a valer depois desse cache e da próxima renovação. As escritas e os resets feitos pelo próprio Worker atualizam esse cache imediatamente e invalidam leituras antigas em andamento. Uma falha ao consultar um cache vencido bloqueia novas renovações; o loader encerra a autorização quando a licença temporária expira. Há espera entre consultas após falha para evitar repetição contínua.

No modo storage, os transportes público, privado e automático anteriores continuam disponíveis. No modo repository, o token é enviado somente à API GitHub; falha de permissão, formato, conflito ou rede não aciona uma autorização por outra origem.

As mensagens distinguem falha de conexão, tempo limite, token recusado, acesso recusado, limite do GitHub e arquivo não encontrado. O leitor mantém tamanho limitado, validação UTF-8 e correspondência exata de key/ID. O cache e os ETags são separados por origem, modo, revisão e contexto de autenticação. Keys antigas de um cache vencido não são aceitas para contornar uma falha de consulta.

## Troca de PC autorizada

Configure um `ADMIN_TOKEN` próprio no Cloudflare. Depois, nesta pasta:

```powershell
.\reset-hwid.ps1 -DiscordId 422901450390241280
```

O script pede o segredo sem mostrá-lo. No modo repository, ele encerra a sessão atual, invalida aprovações antigas e remove a terceira coluna de **todas as keys daquele Discord**, usando a mesma proteção por SHA. Só depois confirma que o vínculo foi liberado. O novo PC precisa passar pelo OAuth novamente. Sair do loader **não** remove o vínculo.

Se o GitHub falhar no meio do reset, a conta fica com reset pendente e sem autorização de menu. Corrija o acesso e repita o mesmo comando; ele conclui o processo de forma idempotente. O modo storage recusa declarar um reset concluído enquanto houver pin no arquivo: remova-o administrativamente ou use o modo repository. Não apague o Durable Object para contornar um pin.

## Contrato usado pelo loader

Todas as rotas de cliente usam HTTPS, POST e JSON. IDs do Discord são strings. As falhas retornam `{ "success": false, "error": "codigo", "message": "motivo legível" }` com status HTTP de erro.

| Rota | Entrada | Saída principal |
|---|---|---|
| `/api/loader/start` | `key`, `device_id`, `challenge` | `attempt_id`, `authorize_url`, `expires_in: 600`, `interval: 3` |
| `/api/loader/poll` | `attempt_id`, `verifier`, `device_id` | `status: pending` ou `status: approved`, `session_token`, `profile`, `license`, `lease_seconds` |
| `/api/loader/session` | Bearer da sessão + `device_id` | Perfil e licença conferidos, novo `lease_seconds` |
| `/api/loader/logout` | Bearer da sessão + `device_id` | Sessão encerrada, vínculo do PC mantido |
| `/api/loader/cancel` | `attempt_id`, `verifier`, `device_id` | Tentativa cancelada e eventual sessão revogada |

`verifier` é 32 bytes aleatórios codificados em base64url, sem padding (43 caracteres). `challenge` é base64url de SHA-256 da representação ASCII do verifier. `device_id` é o hash hexadecimal em minúsculas de 64 caracteres calculado pelo loader. O Worker nunca confia em um `discord_id` enviado pelo cliente.

O polling é idempotente para recuperação de uma resposta perdida: a mesma tentativa com a prova correta recebe a mesma sessão, sem estender a autorização. Depois de logout, expiração ou substituição, a tentativa antiga não gera outra sessão.

O endpoint legado `/api/profile` continua fornecendo apenas identidade recente a partir do ticket V3. Ele não emite licença, não vincula HWID e não libera o Lua. O loader integrado usa as rotas da tabela.

## Validação e limites

Execute `npm test` ou `node tests/auth.test.mjs`. Os **58 testes** usam rede simulada e armazenamento transacional. Além do fluxo anterior, conferem HWID em terceira coluna, herança por Discord, migração de vínculos, escrita somente após OAuth, concorrência entre PCs e escritores, conflito SHA, preservação de linhas, resposta incerta, invalidação de cache, reset parcial, invalidação de autorizações abertas antes do reset e bloqueio quando falta token/permissão/pin.

O identificador do PC ajuda a evitar compartilhamento casual; um cliente modificado pode falsificar dados enviados. Ele não equivale a prova por hardware/TPM. O loader/menu também precisam validar a sessão em tempo de execução; conferir apenas o nome ou ID do Discord não basta.

Referência da operação remota: [API GitHub Contents — leitura e atualização de arquivos](https://docs.github.com/en/rest/repos/contents). A API define o conteúdo em Base64, o SHA da revisão substituída, a branch de destino e a permissão Contents para escrita.

Não foi realizado deploy neste ambiente nem teste com a sua conta real do Discord. As cotas do plano Cloudflare/GitHub continuam valendo; polling e renovação consomem requisições. O armazenamento temporário é limpo por alarmes, e vínculos de PC permanecem até o reset do responsável.
