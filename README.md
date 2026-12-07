# FURIA — chaves e autorização por máquina

O arquivo `furiamenusamp.txt` mantém as chaves vinculadas às contas Discord. A pasta [`worker/`](worker/README.md) contém o servidor R3 que confirma o Discord por OAuth e registra o HWID calculado pelo loader.

## Estado da integração

O código e os testes da R3 estão preparados para implantação. Colocar estes arquivos no GitHub **não publica o Worker na Cloudflare nem ativa o registro de HWID**. O arquivo de chaves atual permanece com o mesmo conteúdo durante esta preparação.

## Ativar o vínculo

1. Na Cloudflare, configure o secret `GITHUB_WRITE_TOKEN` no Worker `furia-auth`. Use um token fine-grained limitado a este repositório, com **Contents: Read and Write**. Esse segredo pertence ao servidor e não deve ser colocado no GitHub ou nos arquivos do cliente.
2. Confira `worker/wrangler.jsonc`. O destino das chaves é `jpvendasstore-byte/furia-menu-vip`, arquivo `furiamenusamp.txt`, na branch padrão. A configuração usa `KEYS_HWID_MODE=repository`.
3. Com Node.js e acesso à conta Cloudflare, execute `worker/deploy.cmd` no Windows. A implantação preserva as secrets existentes e usa o binding `FURIA_STORE` e a classe `FuriaAuthStore`; preserve os vínculos já armazenados.
4. Confira `/health`: `version` deve ser `7.0-r3`, `hwid_mode` deve ser `repository` e `loader_ready` deve ser `true`. Esse diagnóstico confere configurações, mas não prova a permissão efetiva do token no GitHub.
5. Entre pelo loader no computador autorizado e conclua o OAuth do Discord. O servidor registra o HWID real depois de confirmar a conta.

**Publique o Worker R3 antes de acrescentar a terceira coluna.** O servidor antigo aceita apenas duas colunas e rejeita o arquivo no formato novo. Não use HWID fictício para antecipar a migração.

## Formato e comportamento

Uma conta ainda sem vínculo remoto usa `CHAVE DISCORD_ID`. Depois da autorização, o servidor grava `CHAVE DISCORD_ID HWID_SHA256`, com 64 caracteres hexadecimais no último campo. A restrição vale para todas as chaves do mesmo Discord e respeita vínculos já existentes no servidor.

A gravação usa o SHA da versão atual do arquivo para detectar alterações concorrentes. Falta de token, permissão, confirmação da escrita ou conflito de HWID impede liberar a sessão. Trocas autorizadas de computador usam o procedimento de reset documentado em [`worker/README.md`](worker/README.md).

O HWID é calculado pelo cliente e ajuda a restringir compartilhamento casual. Não é uma prova inviolável de hardware: um cliente modificado pode falsificar dados. As credenciais GitHub, Discord e administrativas ficam exclusivamente no servidor.

## Verificar o servidor

Com Node.js 20 ou superior, sem precisar de credenciais reais:

```sh
cd worker
npm run check
npm test
```

Os 58 testes cobrem autorização, vínculo por Discord, atualização com SHA, concorrência, bloqueio em falhas e reset. A rede e o armazenamento são simulados; a implantação e o primeiro login real precisam ser verificados na conta do responsável.

As correções da interface, o menu Lua e a compilação do loader R3 estão no pacote de desenvolvimento entregue separadamente. Esta integração do servidor não substitui a atualização do executável.
