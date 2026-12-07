@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Instale o Node.js LTS e abra este arquivo novamente.
  echo https://nodejs.org/
  pause
  exit /b 1
)
echo Instalando a ferramenta de deploy do Cloudflare...
call npm install --no-audit --no-fund
if errorlevel 1 goto falha
call npm run check
if errorlevel 1 goto falha
call npm test
if errorlevel 1 goto falha
echo.
echo Publicando no Worker furia-auth. O Wrangler pode abrir o login do Cloudflare.
echo As secrets existentes do Worker sao preservadas.
echo R3: configure GITHUB_WRITE_TOKEN no Cloudflare com Contents Read and Write no repositorio das keys.
echo Sem esse secret, KEYS_HWID_MODE=repository bloqueia a autorizacao.
call npm run deploy
if errorlevel 1 goto falha
echo.
echo Deploy concluido. Confira /health e loader_ready: true.
pause
exit /b 0
:falha
echo.
echo Nao foi possivel concluir. Leia a mensagem acima antes de tentar novamente.
pause
exit /b 1
