# Consulta das keys — Auth V6

## O que foi observado

Em 7 de dezembro de 2026, a consulta pública ao arquivo configurado respondeu HTTP 200 tanto pela API Contents do GitHub quanto pelos endereços raw da branch `main` e da referência `HEAD`. Nenhuma key ou ID foi impresso no diagnóstico.

O Worker publicado ainda informou versão `4.0` em `/health`. Um diagnóstico feito pelo responsável pela atualização com uma key aleatória inexistente reproduziu HTTP 503 e `key_source_unavailable`, sem iniciar OAuth nem criar uma sessão aprovada. Isso confirma a falha no caminho de consulta do Worker publicado, mas não identifica sozinho o motivo original do GitHub. A versão anterior usava a mesma mensagem para token recusado, limite da API e falha de conexão.

## Configuração fornecida nesta versão

```text
KEYS_GITHUB_ACCESS=public
KEYS_GITHUB_OWNER=jpvendasstore-byte
KEYS_GITHUB_REPO=furia-menu-vip
KEYS_GITHUB_PATH=furiamenusamp.txt
KEYS_GITHUB_REF=
```

O modo `public` usa a leitura pública direta no GitHub e ignora `GITHUB_READ_TOKEN`. Assim, um secret antigo ou vencido não bloqueia a leitura desse repositório público. A revisão vazia usa `HEAD`, que resolveu a branch padrão na verificação realizada. O arquivo de configuração define `KEYS_GITHUB_REF` explicitamente como vazio para substituir uma eventual revisão antiga preservada pelo painel. Definir essa variável continua permitindo selecionar uma branch ou revisão específica.

Publique o Worker deste pacote com `PUBLICAR_AUTH.cmd` na raiz. Depois, abra `/health` no domínio do seu Worker. Os campos esperados para esta configuração são:

```json
{
  "version": "6.0",
  "keys_access": "public",
  "loader_ready": true,
  "checks": "configuration_only"
}
```

O endpoint retorna também outros campos. `configuration_only` significa que esse diagnóstico confere a configuração; o login confirma a consulta real das keys. Nenhum token ou conteúdo do arquivo de keys aparece nessa resposta.

## Modos disponíveis

| Modo | Comportamento |
|---|---|
| `public` | Somente URL raw pública; nenhum token GitHub é utilizado. É o modo configurado para este repositório. |
| `private` | API Contents autenticada; exige `GITHUB_READ_TOKEN` e não tenta leitura pública. O token precisa ter Contents: Read no repositório correto. |
| `auto` | Comportamento de compatibilidade: consulta a API, usando token quando fornecido. Em falhas de autenticação, limite ou rede, pode tentar a URL pública do mesmo arquivo. Um repositório privado continua inacessível sem credencial válida. |

## Mensagens específicas

| Código | O que conferir |
|---|---|
| `key_source_credentials_invalid` | Token mal formatado, expirado ou recusado pelo GitHub (401). |
| `key_source_credentials_missing` | O modo privado exige configurar o secret de leitura. |
| `key_source_forbidden` | Permissão de leitura/Contents, repositório autorizado ou bloqueio de acesso (403). |
| `key_source_rate_limited` | Limite de consultas; o código respeita Retry-After/horário de liberação da API. |
| `key_source_not_found` | Dono, repositório, caminho e revisão; um recurso privado sem permissão também pode retornar 404. |
| `key_source_timeout` / `key_source_network` | A consulta ao GitHub não terminou no prazo ou não conseguiu conectar. |
| `key_file_invalid` / `key_file_too_large` | Formato/UTF-8 ou tamanho do arquivo, sem expor a linha ou a key na mensagem. |

O formato continua sendo `KEY espaço ID_DISCORD`. O servidor compara a key inteira e confirma o Discord pelo OAuth.

## Cache e verificação

O cache permanece limitado a 120 segundos. A leitura raw usa revalidação, `cache: no-store` e uma URL de atualização para reduzir a interferência do cache intermediário. ETags só são reutilizadas para a mesma URL canônica, modo e configuração. Trocar token, repositório ou revisão invalida a reutilização do cache. Falhas após o prazo não liberam sessões com uma lista antiga.

A API do GitHub mantém espera própria quando limitada, mesmo se uma leitura pública alternativa funcionar. Os testes cobrem os modos público/privado, token expirado, limites, redirecionamentos, ETags, mudanças de origem, arquivos inválidos e revogação de key. Todas as chamadas dos testes são simuladas; o diagnóstico público separado foi somente de leitura.

## Fontes primárias

- GitHub Contents: https://docs.github.com/en/rest/repos/contents#get-repository-content
- Limites da API: https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api
- Diagnóstico de erros: https://docs.github.com/en/rest/using-the-rest-api/troubleshooting-the-rest-api
- Cloudflare Fetch/cache: https://developers.cloudflare.com/workers/runtime-apis/fetch/
