// FURIA AUTH + Loader R3 - Cloudflare Worker (ES module, no npm runtime dependencies).
// Configure secrets on the server, never in this file.
const CLIENT_ID = "1570096548958965830";
const GUILD_ID = "1431788944109867030";
const API = "https://discord.com/api/v10";
const OAUTH = "https://discord.com/api/oauth2";
const STATE_COOKIE = "__Host-furia_oauth";
const RESULT_COOKIE = "__Host-furia_result";
const DISCORD_ICON = `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M20.3 4.5a19.6 19.6 0 0 0-4.9-1.5l-.6 1.2a18 18 0 0 0-5.6 0L8.6 3a19.7 19.7 0 0 0-4.9 1.5C.6 9.1-.3 13.5.2 17.8a20 20 0 0 0 6 3l1.3-2a12.6 12.6 0 0 1-1.9-.9l.5-.4a14 14 0 0 0 11.8 0l.5.4a12.6 12.6 0 0 1-1.9.9l1.3 2a20 20 0 0 0 6-3c.6-5-1-9.4-3.5-13.3ZM8 14.8c-1.2 0-2.1-1-2.1-2.3s.9-2.3 2.1-2.3 2.1 1 2.1 2.3-.9 2.3-2.1 2.3Zm8 0c-1.2 0-2.1-1-2.1-2.3s.9-2.3 2.1-2.3 2.1 1 2.1 2.3-.9 2.3-2.1 2.3Z"/></svg>`;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({
  "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
})[c]);

function b64(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function unb64(s) {
  if (!/^[A-Za-z0-9_-]+$/.test(s)) throw Error("encoding");
  return Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length/4)*4, "=")), c=>c.charCodeAt(0));
}
function random() { return b64(crypto.getRandomValues(new Uint8Array(32))); }
function now() { return Math.floor(Date.now()/1000); }
async function key(env) {
  return crypto.subtle.importKey("raw", encoder.encode("furia-auth-cookie-v1:"+String(env.DISCORD_CLIENT_SECRET || "").trim()),
    {name:"HMAC",hash:"SHA-256"}, false, ["sign","verify"]);
}
async function seal(env, value) {
  const data=b64(encoder.encode(JSON.stringify(value)));
  const sig=await crypto.subtle.sign("HMAC", await key(env), encoder.encode(data));
  return `${data}.${b64(sig)}`;
}
async function unseal(env, raw, type) {
  try {
    if (!raw || raw.length>3800) return null;
    const parts=raw.split(".");
    if(parts.length!==2) return null;
    const [data,sig]=parts;
    if(!await crypto.subtle.verify("HMAC",await key(env),unb64(sig),encoder.encode(data))) return null;
    const value=JSON.parse(decoder.decode(unb64(data)));
    return value.type===type && Number.isInteger(value.exp) && value.exp>=now() ? value : null;
  } catch { return null; }
}
function readCookie(request, name) {
  return (request.headers.get("Cookie") || "").split(";").map(s=>s.trim())
    .find(s=>s.startsWith(name+"="))?.slice(name.length+1) || "";
}
function cookie(name,value,age) {
  return `${name}=${value}; Path=/; Max-Age=${age}; Secure; HttpOnly; SameSite=Lax`;
}
function baseHeaders() {
  return new Headers({
    "Cache-Control":"no-store, max-age=0",
    "Referrer-Policy":"same-origin",
    "X-Content-Type-Options":"nosniff",
    "X-Frame-Options":"DENY",
    "Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; img-src https://cdn.discordapp.com; form-action 'self' https://discord.com; base-uri 'none'; frame-ancestors 'none'",
    "X-Robots-Tag":"noindex, nofollow"
  });
}
function redirect(location,cookies=[]) {
  const headers=baseHeaders();
  headers.set("Location",location);
  for(const c of cookies) headers.append("Set-Cookie",c);
  return new Response(null,{status:303,headers});
}
function html(body,status=200) {
  const headers=baseHeaders();
  headers.set("Content-Type","text/html; charset=utf-8");
  return new Response(`<!doctype html>
<html lang="pt-BR">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>FURIA AUTH | Discord</title><style>
:root{color-scheme:dark;--orange:#ff6a00;--ink:#f5f5f5;--muted:#a5a5ad;--line:#2b2520}
*{box-sizing:border-box}body{margin:0;background:#080808;color:var(--ink);font:15px/1.6 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;min-height:100vh;display:flex;flex-direction:column}
body:before{content:"";position:fixed;inset:0;pointer-events:none;background:radial-gradient(ellipse at 82% 0%,#51240855,transparent 52%),radial-gradient(ellipse at 0% 100%,#351b0a44,transparent 40%);z-index:-1}
a{color:inherit}header{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 22px;margin:14px 18px 0;border:1px solid #ff6a0033;background:#101010e8;border-radius:18px}
.brand{display:flex;align-items:center;gap:12px;text-decoration:none;font-size:17px;font-weight:850;letter-spacing:-.5px}.mark{display:grid;place-items:center;width:40px;height:40px;border:1px solid #ff6a0066;border-radius:12px;background:linear-gradient(145deg,#401d08,#15110e);color:var(--orange);font-size:27px;font-style:italic;font-weight:950}.brand span strong{color:var(--orange)}.nav{font-size:13px;color:#bbb;text-decoration:none}.nav:hover{color:#ff8c3a}.badge{display:inline-flex;align-items:center;gap:7px;font-size:11px;font-weight:750;letter-spacing:.8px;color:#d5a37c;background:#ff6a000e;border:1px solid #ff6a0033;border-radius:999px;padding:5px 11px}.dot{width:6px;height:6px;border-radius:50%;background:var(--orange);box-shadow:0 0 10px #ff6a0088}
.wrap{flex:1;display:grid;place-items:center;padding:54px 20px}.card{width:min(100%,490px);border:1px solid #ff6a0030;background:linear-gradient(155deg,#181411,#121212 40%);border-radius:25px;padding:36px;box-shadow:0 25px 100px #000a;position:relative;text-align:center}.card:before{content:"";position:absolute;top:-1px;left:12%;right:12%;height:1px;background:linear-gradient(90deg,transparent,#ff6a00b0,transparent)}
.discord-icon{display:grid;place-items:center;width:68px;height:68px;margin:0 auto 20px;border-radius:20px;border:1px solid #ff6a0044;background:#ff6a0018;color:var(--orange)}.discord-icon svg{width:32px;height:32px;fill:currentColor}
.eyebrow{color:var(--orange);font-weight:850;font-size:11px;letter-spacing:2px;text-transform:uppercase}h1{font-size:clamp(29px,6vw,38px);line-height:1.12;margin:8px 0 20px;font-weight:900;letter-spacing:-1.8px}h1 span{color:var(--orange)}h2{font-size:22px;line-height:1.3;letter-spacing:-.6px;margin:12px 0}p{color:var(--muted);margin:12px 0}small{font-size:12px;color:var(--muted);display:block;margin:12px 0;line-height:1.65}
.panel{margin:18px 0;padding:16px;border:1px solid #39302a;background:#0b0b0b;border-radius:13px;text-align:left}.panel p{margin:0}.label{font-size:11px;font-weight:800;letter-spacing:1px;color:#e4b28e;text-transform:uppercase}
button,.btn{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:51px;margin-top:10px;padding:13px 15px;border:1px solid transparent;border-radius:12px;background:linear-gradient(110deg,#ff852b,#ff6000);color:#1b0b00;font:inherit;font-weight:850;text-decoration:none;cursor:pointer;transition:filter .15s,transform .15s}button:hover,.btn:hover{filter:brightness(1.14);transform:translateY(-1px)}button:focus-visible,a:focus-visible,textarea:focus-visible{outline:2px solid #ffad72;outline-offset:4px}
.secondary{background:#1b1714;color:#f5f5f5;border-color:#463021}.secondary:hover{background:#261b13}.discord-btn svg{width:22px;height:22px;fill:currentColor}.back{display:inline-block;color:#aaa;font-size:13px;text-decoration:none;margin-top:18px}.back:hover{color:var(--orange)}
.avatar{width:86px;height:86px;border:2px solid var(--orange);border-radius:23px;object-fit:cover;box-shadow:0 8px 24px #ff6a0026}.ok{color:#83dfa7}.warn{color:#ffc28a}.profile{background:#0d0d0d;border:1px solid #322b25;border-radius:18px;padding:20px;margin:16px 0}.profile p{margin:4px 0}.profile small{margin:6px 0}.ticket{display:block;resize:vertical;min-height:92px;width:100%;border:1px solid #56412e;background:#080808;color:#e6dfd9;border-radius:10px;padding:12px;font:12px/1.5 ui-monospace,Consolas,monospace;overflow-wrap:anywhere}
footer{padding:18px 22px 25px;color:#777;font-size:12px;text-align:center}.card-footer{font-size:11px;color:#8f8f95;border-top:1px solid #2b2520;padding-top:18px;margin-top:24px}.card-footer a{color:#b9b9be;text-decoration:none}
@media(max-width:520px){header{margin:10px 10px 0;padding:11px 12px}.badge{display:none}.brand{font-size:15px}.nav{font-size:12px}.wrap{padding:28px 14px}.card{padding:27px 21px;border-radius:20px}}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
</style></head><body>
<header><a class="brand" href="/auth"><span class="mark">F</span><span>FURIA <strong>AUTH</strong></span></a><span class="badge"><i class="dot"></i> CONEXÃO OFICIAL</span><a class="nav" href="https://furia-cheats.sharpify.online/">Voltar à loja &#8599;</a></header>
<div class="wrap"><main class="card"><div class="discord-icon" aria-hidden="true">${DISCORD_ICON}</div><div class="eyebrow">Central de autenticação</div><h1>FURIA <span>AUTH</span></h1>${body}<div class="card-footer">Autorização oficial do Discord · FURIA</div></main></div>
<footer>FURIA &copy; ${new Date().getUTCFullYear()} · Identidade da comunidade</footer></body></html>`,{status,headers});
}
function config(env) {
  const clientId=String(env.DISCORD_CLIENT_ID || CLIENT_ID).trim();
  const guildId=String(env.DISCORD_GUILD_ID || GUILD_ID).trim();
  let origin="", webhook="";
  try {
    const u=new URL(String(env.PUBLIC_BASE_URL || "").trim());
    if(u.protocol==="https:" && u.pathname==="/" && !u.username && !u.password && !u.search && !u.hash) origin=u.origin;
  } catch {}
  try {
    const u=new URL(String(env.AUTH_LOG_WEBHOOK_URL || "").trim());
    if(u.origin==="https://discord.com" && /^\/api\/(?:v\d+\/)?webhooks\/\d{17,20}\/[A-Za-z0-9._-]+\/?$/.test(u.pathname) &&
       !u.username && !u.password && !u.search && !u.hash) webhook=u.href;
  } catch {}
  const issues=[];
  if(!/^\d{17,20}$/.test(clientId)) issues.push("DISCORD_CLIENT_ID");
  if(!/^\d{17,20}$/.test(guildId)) issues.push("DISCORD_GUILD_ID");
  if(!origin) issues.push("PUBLIC_BASE_URL");
  if(!String(env.DISCORD_CLIENT_SECRET || "").trim()) issues.push("DISCORD_CLIENT_SECRET");
  if(!webhook) issues.push("AUTH_LOG_WEBHOOK_URL");
  return {clientId,guildId,origin,webhook,issues,joinEnabled:Boolean(String(env.DISCORD_BOT_TOKEN || "").trim())};
}
function validChallenge(value) {
  return typeof value==="string" && /^[A-Za-z0-9_-]{43}$/.test(value);
}
function home(c,url) {
  const challenge=url.searchParams.get("challenge");
  if(challenge!==null && !validChallenge(challenge))
    return html('<p class="warn">Solicitação do aplicativo inválida.</p><a class="btn" href="/auth">Voltar</a>',400);
  const desktop=validChallenge(challenge);
  return html(`<p>Vincule sua conta do Discord à comunidade FURIA e confirme sua identidade.</p>
${desktop?'<span class="badge"><i class="dot"></i> VINCULAÇÃO DO APLICATIVO</span>':""}
<div class="panel"><div class="label">Dados da vinculação</div><p>Ao autorizar, seu nome, ID, avatar e horário serão registrados no canal privado da comunidade. ${desktop?"Um código temporário será exibido para o seu aplicativo.":""}</p></div>
<form method="post" action="/auth/start">
<input type="hidden" name="consent" value="yes">
${desktop?`<input type="hidden" name="challenge" value="${esc(challenge)}">`:""}
<button class="discord-btn" type="submit" name="join" value="no">${DISCORD_ICON} Autorizar Discord</button>
${c.joinEnabled?'<button class="secondary" type="submit" name="join" value="yes">Autorizar e entrar no servidor FURIA</button><small>A entrada no servidor é opcional. Destino: FURIA (ID '+esc(c.guildId)+').</small>':""}
</form><small>Você será redirecionado ao Discord para confirmar as permissões. Não pedimos senha nem guardamos tokens de acesso do Discord.</small>
<a class="back" href="https://furia-cheats.sharpify.online/">Voltar para a loja</a>`);
}
function safeAvatar(user) {
  if(typeof user.avatar==="string" && /^[a-zA-Z0-9_]+$/.test(user.avatar))
    return `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=128`;
  let i=0;
  try { i = user.discriminator && user.discriminator!=="0"
      ? Number(user.discriminator)%5 : Number((BigInt(user.id)>>22n)%6n); } catch {}
  if(!Number.isInteger(i)||i<0||i>5) i=0;
  return `https://cdn.discordapp.com/embed/avatars/${i}.png`;
}
// Use manual redirects: compatible with older Worker compatibility dates.
// Never follow an upstream redirect carrying credentials.
class AuthError extends Error {
  constructor(stage, detail) {
    super(`${stage}: ${detail}`);
    this.name = "AuthError";
  }
}
async function discordFetch(stage, url, options = {}) {
  const headers = new Headers(options.headers || {});
  let body = options.body;
  if (body instanceof URLSearchParams) {
    headers.set("Content-Type", "application/x-www-form-urlencoded");
    body = body.toString();
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(url, {
      ...options, headers, body, redirect: "manual",
      signal: controller.signal
    });
    if (res.status >= 300 && res.status < 400) {
      if (res.body) await res.body.cancel();
      throw new AuthError(stage, `redirecionamento inesperado HTTP ${res.status}`);
    }
    const raw = await res.text();
    let data = null;
    try { data = raw ? JSON.parse(raw) : null; } catch {}
    if (!res.ok) {
      const allowed = ["invalid_client", "invalid_grant", "invalid_request",
        "invalid_scope", "unauthorized_client", "unsupported_grant_type"];
      const err = allowed.includes(data?.error) ? data.error :
        Number.isSafeInteger(data?.code) ? `Discord ${data.code}` : "request_failed";
      throw new AuthError(stage, `HTTP ${res.status} (${err})`);
    }
    return { status: res.status, data };
  } catch (e) {
    const failure = e instanceof AuthError ? e :
      new AuthError(stage, controller.signal.aborted ? "tempo limite" : "falha de conexão");
    console.warn("FURIA_AUTH", failure.message);
    throw failure;
  } finally {
    clearTimeout(timer);
  }
}
function oauthForm(c, env, values) {
  return new URLSearchParams({
    client_id: c.clientId,
    client_secret: String(env.DISCORD_CLIENT_SECRET || "").trim(),
    ...values
  });
}
async function finish(env,result) {
  let payload;
  if(env.FURIA_STORE) {
    const stored=await storeCall(env,"/result-put",{result});
    payload={type:"result-ref",id:stored.id,exp:now()+300};
  } else {
    // Standalone V3 compatibility. Large profiles/tickets render immediately,
    // rather than attempting to set a cookie larger than the browser limit.
    payload={type:"result",exp:now()+300,...result};
  }
  const value=await seal(env,payload);
  if(value.length>3500) {
    const response=renderResult(result);
    response.headers.append("Set-Cookie",cookie(STATE_COOKIE,"",0));
    response.headers.append("Set-Cookie",cookie(RESULT_COOKIE,"",0));
    return response;
  }
  return redirect("/auth/result",[cookie(STATE_COOKIE,"",0),cookie(RESULT_COOKIE,value,300)]);
}
function renderResult(value) {
  if(!value) return html('<p>Sessão encerrada. Abra uma nova autorização.</p><a class="btn" href="/auth">Voltar</a>',400);
  if(value.status!=="ok") return html(`<h2>Autorização não concluída</h2><p class="warn">${esc(value.message || "Não foi possível concluir a autorização.")}</p><a class="btn" href="/auth">Tentar novamente</a>`,value.status==="cancelled"?200:400);
  const joined={not_requested:"Entrada no servidor não solicitada.",joined:"Entrada autorizada no servidor.",already_member:"Você já participa do servidor.",pending:"Entrada iniciada. Conclua as regras de verificação no Discord.",failed:"Perfil autorizado, mas a entrada no servidor não foi concluída."}[value.join] || "";
  return html(`<div class="profile"><img class="avatar" src="${esc(value.avatar_url)}" alt="Avatar do Discord"><h2 class="ok">Autorizado com sucesso!</h2><p>${esc(value.display_name)}</p><p>@${esc(value.username)}</p><small>Discord ID: ${esc(value.discord_id)}</small></div>
<div class="panel">${esc(joined)}${value.joinError?`<small>${esc(value.joinError)}</small>`:""}</div>
<p class="${value.logged?"ok":"warn"}">${value.logged?"Registro enviado ao canal privado.":"O perfil foi confirmado, mas o registro no Discord falhou. Avise a administração."}</p>${value.logError?`<small>${esc(value.logError)}</small>`:""}
${value.loader?'<div class="panel"><p class="ok">Discord vinculado. Volte ao loader: a conferência da key e deste computador será concluída automaticamente.</p></div>':""}
${value.ticket?`<div class="panel"><label for="ticket" class="label">Código de vinculação do aplicativo</label><small>Copie todo o código abaixo e cole no aplicativo que abriu esta página. Válido por cinco minutos; não compartilhe.</small><textarea id="ticket" class="ticket" readonly spellcheck="false" autocomplete="off">${esc(value.ticket)}</textarea></div>`:""}
<a class="btn" href="https://furia-cheats.sharpify.online/">Voltar para a loja</a><a class="back" href="/auth">Nova autorização</a>`);
}
async function start(request,env,c) {
  if(request.headers.get("Origin")!==c.origin)
    return html("<p>Origem inválida. Abra o Auth e tente novamente.</p>",403);
  if(!/^application\/x-www-form-urlencoded(?:;|$)/i.test(request.headers.get("Content-Type")||""))
    return html("<p>Formulário inválido.</p>",400);
  let form;
  try { form=new URLSearchParams(await boundedText(request,8192)); }
  catch { return html("<p>Formulário inválido ou muito grande.</p>",400); }
  if(form.get("consent")!=="yes") return html("<p>É necessário aceitar o registro do perfil.</p><a class=\"btn\" href=\"/auth\">Voltar</a>",400);
  const desktopChallenge=form.get("challenge");
  if(desktopChallenge!==null && !validChallenge(desktopChallenge))
    return html("<p>Solicitação do aplicativo inválida.</p>",400);
  const loaderAttempt=form.get("request");
  if(loaderAttempt!==null && (!validChallenge(loaderAttempt) || desktopChallenge!==null || form.getAll("request").length!==1))
    return html("<p>Solicitação do loader inválida.</p>",400);
  const state=random(), verifier=random(), join=c.joinEnabled && form.get("join")==="yes";
  if(loaderAttempt) {
    try { await storeCall(env,"/browser-start",{attempt_id:loaderAttempt,state_hash:await digest(state)}); }
    catch(e) { return html(`<p class="warn">${esc(e instanceof LoaderError?e.message:"Não foi possível iniciar a vinculação.")}</p>`,e.status||503); }
  }
  const challenge=b64(await crypto.subtle.digest("SHA-256",encoder.encode(verifier)));
  const s=await seal(env,{type:"oauth",state,verifier,join,desktopChallenge,loaderAttempt,exp:now()+600});
  const url=new URL("https://discord.com/oauth2/authorize");
  url.search=new URLSearchParams({client_id:c.clientId,response_type:"code",
    redirect_uri:c.origin+"/discord/callback",scope:join?"identify guilds.join":"identify",
    state,prompt:"consent",code_challenge:challenge,code_challenge_method:"S256"});
  return redirect(url.href,[cookie(STATE_COOKIE,s,600),cookie(RESULT_COOKIE,"",0)]);
}
async function callback(request,env,c,url) {
  const s=await unseal(env,readCookie(request,STATE_COOKIE),"oauth");
  if(!s || url.searchParams.getAll("state").length!==1 || !url.searchParams.get("state") || url.searchParams.get("state")!==s.state)
    return finish(env,{status:"error",message:"Sessão inválida ou expirada. Inicie a autorização novamente."});
  const loaderAttempt=validChallenge(s.loaderAttempt)?s.loaderAttempt:null;
  const stateHash=loaderAttempt?await digest(s.state):null;
  if(loaderAttempt) {
    try { await storeCall(env,"/browser-claim",{attempt_id:loaderAttempt,state_hash:stateHash}); }
    catch(e) { return finish(env,{status:"error",message:e instanceof LoaderError?e.message:"Não foi possível validar a solicitação do loader."}); }
  }
  if(url.searchParams.has("error")) {
    if(loaderAttempt) {
      try { await storeCall(env,"/browser-deny",{attempt_id:loaderAttempt,state_hash:stateHash,error:url.searchParams.get("error")==="access_denied"?"discord_denied":"oauth_failed"}); } catch {}
    }
    if(url.searchParams.get("error")==="access_denied")
      return finish(env,{status:"cancelled",message:"Autorização cancelada pelo usuário."});
    return finish(env,{status:"error",message:"DISCORD: autorização não concluída. Inicie novamente."});
  }
  const code=url.searchParams.get("code");
  const issuer=url.searchParams.get("iss");
  if(!code || url.searchParams.getAll("code").length!==1 || url.searchParams.getAll("iss").length>1 || (issuer && issuer!=="https://discord.com")) {
    if(loaderAttempt) {
      try { await storeCall(env,"/browser-deny",{attempt_id:loaderAttempt,state_hash:stateHash,error:"oauth_failed"}); } catch {}
    }
    return finish(env,{status:"error",message:"Resposta de autorização inválida."});
  }
  let tokens;
  let stage="TOKEN";
  try {
    const exchange=await discordFetch("TOKEN", OAUTH+"/token",{method:"POST",body:oauthForm(c,env,{
      grant_type:"authorization_code",code,redirect_uri:c.origin+"/discord/callback",code_verifier:s.verifier
    })});
    tokens=exchange.data;
    if(typeof tokens?.access_token!=="string" || !tokens.access_token ||
       (!String(tokens.scope||"").split(/\s+/).includes("identify") || (tokens.token_type && String(tokens.token_type).toLowerCase()!=="bearer"))) throw new AuthError("TOKEN", "resposta sem token ou permissão identify");
    stage="PERFIL";
    const info=await discordFetch("PERFIL", API+"/users/@me",{headers:{Authorization:`Bearer ${tokens.access_token}`}});
    const user=info.data;
    if(typeof user?.id!=="string" || !/^\d{17,20}$/.test(user.id) || typeof user.username!=="string" || !user.username.trim()) throw new AuthError("PERFIL", "resposta de perfil inválida");
    const avatar=safeAvatar(user);
    const profile={discord_id:user.id,username:user.username.slice(0,100),
      display_name:String(user.global_name||user.username).slice(0,100),avatar_url:avatar};
    if(loaderAttempt) {
      // No caller-supplied Discord ID is trusted: only /users/@me supplies it.
      await storeCall(env,"/browser-approve",{attempt_id:loaderAttempt,state_hash:stateHash,profile});
    }
    let join="not_requested", joinError="";
    if(s.join) {
      join="failed";
      joinError="Permissão guilds.join não concedida ou bot não configurado.";
      if(c.joinEnabled && String(tokens.scope||"").split(/\s+/).includes("guilds.join")) {
        try {
          const response=await discordFetch("ENTRADA", `${API}/guilds/${c.guildId}/members/${user.id}`,{
            method:"PUT",headers:{Authorization:`Bot ${String(env.DISCORD_BOT_TOKEN || "").trim()}`,"Content-Type":"application/json"},
            body:JSON.stringify({access_token:tokens.access_token})
          });
          if(response.status===204) { join="already_member"; joinError=""; }
          if(response.status===201) {
            const member=response.data;
            if (!member || typeof member !== "object") throw new AuthError("ENTRADA", "resposta de membro inválida");
            join=member.pending?"pending":"joined"; joinError="";
          }
        } catch(e) { joinError=e instanceof AuthError ? e.message : "ENTRADA: falha inesperada"; }
      }
    }
    let logged=false, logError="";
    const joinLabel={not_requested:"Não solicitada",joined:"Concluída",already_member:"Já é membro",pending:"Pendente de verificação",failed:"Falhou"}[join];
    try {
      const webhookUrl=new URL(c.webhook); webhookUrl.searchParams.set("wait","true");
      const log=await discordFetch("WEBHOOK", webhookUrl.href,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
        allowed_mentions:{parse:[]},
        embeds:[{title:"Autorizado com sucesso!",color:0xff6a00,thumbnail:{url:avatar},fields:[
          {name:"Nome",value:profile.display_name,inline:true},
          {name:"Usuário",value:"@"+profile.username,inline:true},
          {name:"Discord ID",value:profile.discord_id},
          {name:"Entrada voluntária",value:joinLabel}
        ],footer:{text:"FURIA AUTH • Registro autorizado"},timestamp:new Date().toISOString()}]
      })});
      logged=log.status===200 && /^\d{17,20}$/.test(String(log.data?.id || ""));
      if(!logged) logError="WEBHOOK: resposta sem confirmação da mensagem";
    } catch(e) { logError=e instanceof AuthError ? e.message : "WEBHOOK: falha inesperada"; }
    let ticket="";
    if(validChallenge(s.desktopChallenge)) {
      ticket=await seal(env,{type:"desktop-profile",exp:now()+300,aud:c.origin,
        challenge:s.desktopChallenge,profile});
    }
    return await finish(env,{status:"ok",...profile,join,logged,joinError,logError,ticket,loader:Boolean(loaderAttempt)});
  } catch(e) {
    const message=e instanceof AuthError || e instanceof LoaderError ? e.message : `${stage}: falha inesperada`;
    if(loaderAttempt) {
      try { await storeCall(env,"/browser-deny",{attempt_id:loaderAttempt,state_hash:stateHash,error:"oauth_failed"}); } catch {}
    }
    console.warn("FURIA_AUTH", e instanceof LoaderError ? "LOADER: "+e.code : message);
    return finish(env,{status:"error",message});
  } finally {
    if(tokens?.access_token || tokens?.refresh_token) {
      try { await discordFetch("REVOGACAO", OAUTH+"/token/revoke",{method:"POST",body:oauthForm(c,env,{
        token:tokens.access_token || tokens.refresh_token,token_type_hint:tokens.access_token ? "access_token" : "refresh_token"
      })}); } catch {}
    }
    // Tokens only exist in this invocation; never saved or sent to the webhook/browser.
  }
}


function jsonReply(data,status=200) {
  const headers=baseHeaders();
  headers.set("Content-Type","application/json; charset=utf-8");
  return new Response(JSON.stringify(data),{status,headers});
}
async function appProfile(request,env,c) {
  if(!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")||""))
    return jsonReply({authorized:false,error:"invalid_request"},415);
  // The input is a small token and a verifier; limit body before parsing.
  const reader=request.body?.getReader();
  if(!reader) return jsonReply({authorized:false,error:"invalid_request"},400);
  let size=0, chunks=[];
  try {
    for(;;) {
      const {done,value}=await reader.read();
      if(done) break;
      size+=value.byteLength;
      if(size>8192) { await reader.cancel(); return jsonReply({authorized:false,error:"invalid_request"},413); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  let input;
  try {
    const bytes=new Uint8Array(size);
    let offset=0;
    for(const chunk of chunks) { bytes.set(chunk,offset); offset+=chunk.byteLength; }
    input=JSON.parse(decoder.decode(bytes));
  } catch { return jsonReply({authorized:false,error:"invalid_request"},400); }
  if(typeof input?.ticket!=="string" || typeof input?.verifier!=="string" ||
     !/^[A-Za-z0-9_-]{43}$/.test(input.verifier))
    return jsonReply({authorized:false,error:"invalid_request"},400);
  const ticket=await unseal(env,input.ticket,"desktop-profile");
  if(!ticket || ticket.aud!==c.origin || !validChallenge(ticket.challenge))
    return jsonReply({authorized:false,error:"invalid_or_expired_ticket"},401);
  const challenge=b64(await crypto.subtle.digest("SHA-256",encoder.encode(input.verifier)));
  if(challenge!==ticket.challenge)
    return jsonReply({authorized:false,error:"invalid_or_expired_ticket"},401);
  return jsonReply({authorized:true,...ticket.profile,expires_at:ticket.exp});
}

export default {
  async fetch(request,env) {
    const url=new URL(request.url), isApi=url.pathname.startsWith("/api/");
    try {
      const c=config(env);
      if(url.pathname==="/health" && request.method==="GET") {
        const selected=String(env.KEYS_GITHUB_ACCESS||"auto").trim().toLowerCase();
        const access=["auto","public","private"].includes(selected)?selected:"invalid";
        const hwidMode=String(env.KEYS_HWID_MODE||"storage").trim().toLowerCase();
        const missing=env.FURIA_STORE?[]:["FURIA_STORE"];
        if(access==="invalid")missing.push("KEYS_GITHUB_ACCESS");
        if(!["storage","repository"].includes(hwidMode))missing.push("KEYS_HWID_MODE");
        if(hwidMode==="repository"&&!String(env.GITHUB_WRITE_TOKEN||"").trim())missing.push("GITHUB_WRITE_TOKEN");
        if(hwidMode!=="repository"&&access==="private"&&!String(env.GITHUB_READ_TOKEN||"").trim())missing.push("GITHUB_READ_TOKEN");
        return jsonReply({ready:c.issues.length===0,missing:c.issues,join_enabled:c.joinEnabled,
          loader_ready:c.issues.length===0 && missing.length===0,
          loader_missing:missing,keys_access:access,hwid_mode:hwidMode,checks:"configuration_only",version:"7.0-r3"},c.issues.length?503:200);
      }
      if(c.issues.length) {
        if(isApi) return jsonReply({success:false,error:"configuration_incomplete",message:"Configuração incompleta: "+c.issues.join(", ")},503);
        return html(`<p>Configuração incompleta: ${esc(c.issues.join(", "))}.</p>`,503);
      }
      if(url.origin!==c.origin) {
        if(isApi) return jsonReply({success:false,error:"invalid_host",message:"PUBLIC_BASE_URL não corresponde ao domínio acessado."},503);
        return html("<p>PUBLIC_BASE_URL não corresponde ao domínio acessado.</p>",503);
      }
      if(url.pathname.startsWith("/api/loader/")) return await loaderRoute(request,env,c,url);
      if(url.pathname==="/api/admin/device/reset") return await adminReset(request,env,c);
      if(request.method==="GET" && url.pathname==="/") return redirect("/auth");
      if(request.method==="GET" && url.pathname==="/auth") return await loaderPage(env,c,url);
      if(request.method==="POST" && url.pathname==="/auth/start") return await start(request,env,c);
      if(request.method==="GET" && url.pathname==="/discord/callback") return await callback(request,env,c,url);
      // Legacy identity-only endpoint. It does not authorize a license or a PC.
      if(request.method==="POST" && url.pathname==="/api/profile") return await appProfile(request,env,c);
      if(request.method==="GET" && url.pathname==="/auth/result") return renderResult(await readResult(request,env));
      if(isApi) return jsonReply({success:false,error:"not_found",message:"Rota não encontrada."},404);
      return html('<p>Página não encontrada.</p><a class="btn" href="/auth">Voltar</a>',404);
    } catch(e) {
      if(isApi) return loaderFailure(e);
      console.warn("FURIA_AUTH", "WORKER: erro inesperado");
      return html("<p>WORKER: erro interno. Consulte os logs da Cloudflare.</p>",500);
    }
  }
};

// FURIA Loader service. This section is kept in the same Worker module so that
// Cloudflare can export the Durable Object without bundling dependencies.
const ATTEMPT_SECONDS = 600;
const SESSION_SECONDS = 12 * 60 * 60;
const LEASE_SECONDS = 90;
const KEY_CACHE_SECONDS = 120;
const KEY_FILE_LIMIT = 1024 * 1024;
const LOADER_LICENSE = Object.freeze({product_id:"furia-samp",product_name:"FURIA SA-MP"});

class LoaderError extends Error {
  constructor(status, code, message) { super(message); this.status=status; this.code=code; }
}
class InvalidUtf8Error extends Error {
  constructor() { super("Invalid UTF-8"); this.name="InvalidUtf8Error"; }
}
const bad = (status, code, message) => { throw new LoaderError(status,code,message); };
const validDevice = v => typeof v==="string" && /^[a-f0-9]{64}$/.test(v);
const validDiscordId = v => typeof v==="string" && /^\d{17,20}$/.test(v);
const validLicense = v => typeof v==="string" && /^FURIA-[A-Z0-9][A-Z0-9_-]{7,149}$/.test(v);
const isRecord = v => v!==null && typeof v==="object" && !Array.isArray(v);
async function digest(value) {
  return b64(await crypto.subtle.digest("SHA-256",encoder.encode(value)));
}
async function boundedText(response,limit) {
  const length=Number(response.headers.get("Content-Length"));
  if(Number.isFinite(length) && length>limit) {
    try { await response.body?.cancel(); } catch {}
    bad(413,"request_too_large","O conteúdo excedeu o limite permitido.");
  }
  if(!response.body) return "";
  const reader=response.body.getReader(), chunks=[];
  let total=0;
  try {
    for(;;) {
      const {value,done}=await reader.read();
      if(done) break;
      total+=value.byteLength;
      if(total>limit) { try { await reader.cancel(); } catch {} bad(413,"request_too_large","O conteúdo excedeu o limite permitido."); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const data=new Uint8Array(total);
  let offset=0;
  for(const part of chunks) { data.set(part,offset); offset+=part.byteLength; }
  try { return new TextDecoder("utf-8",{fatal:true}).decode(data); }
  catch { throw new InvalidUtf8Error(); }
}
async function loaderBody(request) {
  if(!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")||""))
    bad(415,"invalid_content_type","Envie o corpo em JSON.");
  let input;
  try { input=JSON.parse(await boundedText(request,8192)); }
  catch(e) { if(e instanceof LoaderError) throw e; bad(400,"invalid_request","JSON inválido."); }
  if(!isRecord(input)) bad(400,"invalid_request","O corpo deve ser um objeto JSON.");
  return input;
}
function loaderFailure(error) {
  if(error instanceof LoaderError) return jsonReply({success:false,error:error.code,message:error.message},error.status);
  console.warn("FURIA_AUTH","LOADER: erro interno");
  return jsonReply({success:false,error:"internal_error",message:"Falha interna na autenticação. Tente novamente."},500);
}
function storeStub(env) {
  if(!env.FURIA_STORE || typeof env.FURIA_STORE.idFromName!=="function")
    bad(503,"storage_not_configured","Configure o binding FURIA_STORE do Durable Object no Cloudflare.");
  return env.FURIA_STORE.get(env.FURIA_STORE.idFromName("furia-auth-v4"));
}
async function storeCall(env,path,data={}) {
  const response=await storeStub(env).fetch(new Request("https://furia.internal"+path,{
    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)
  }));
  const value=await response.json();
  if(!response.ok) bad(response.status,value.error||"store_error",value.message||"Falha na autenticação.");
  return value;
}
function bearer(request) {
  const value=request.headers.get("Authorization")||"";
  const match=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(value);
  if(!match) bad(401,"session_required","A sessão do loader está ausente ou inválida.");
  return match[1];
}
async function loaderRoute(request,env,c,url) {
  try {
    if(request.method!=="POST") bad(405,"method_not_allowed","Use POST nesta rota.");
    const origin=request.headers.get("Origin");
    if(origin && origin!==c.origin) bad(403,"invalid_origin","Origem não permitida.");
    const body=await loaderBody(request);
    let result;
    switch(url.pathname) {
      case "/api/loader/start":
        result=await storeCall(env,"/loader-start",body);
        return jsonReply({...result,authorize_url:c.origin+"/auth?request="+result.attempt_id});
      case "/api/loader/poll": result=await storeCall(env,"/loader-poll",body); break;
      case "/api/loader/cancel": result=await storeCall(env,"/loader-cancel",body); break;
      case "/api/loader/session": result=await storeCall(env,"/loader-session",{...body,token:bearer(request)}); break;
      case "/api/loader/logout": result=await storeCall(env,"/loader-logout",{...body,token:bearer(request)}); break;
      default: bad(404,"not_found","Rota não encontrada.");
    }
    return jsonReply(result);
  } catch(e) { return loaderFailure(e); }
}
async function adminReset(request,env,c) {
  try {
    if(request.method!=="POST") bad(405,"method_not_allowed","Use POST nesta rota.");
    const origin=request.headers.get("Origin");
    if(origin && origin!==c.origin) bad(403,"invalid_origin","Origem não permitida.");
    const expected=String(env.ADMIN_TOKEN||"").trim();
    const supplied=(request.headers.get("Authorization")||"").replace(/^Bearer /,"");
    // ADMIN_TOKEN is a separate owner secret, never the Discord token or a loader session.
    if(expected.length<32 || supplied.length>256 || await digest(expected)!==await digest(supplied))
      bad(403,"admin_denied","Acesso administrativo negado.");
    return jsonReply(await storeCall(env,"/admin-reset",await loaderBody(request)));
  } catch(e) { return loaderFailure(e); }
}
async function loaderPage(env,c,url) {
  const attempt=url.searchParams.get("request");
  if(attempt===null) return home(c,url);
  if(!validChallenge(attempt) || url.searchParams.getAll("request").length!==1 || url.searchParams.has("challenge"))
    return html('<p class="warn">Solicitação do loader inválida.</p>',400);
  try { await storeCall(env,"/browser-info",{attempt_id:attempt}); }
  catch(e) { return html(`<p class="warn">${esc(e instanceof LoaderError?e.message:"Solicitação indisponível.")}</p>`,e.status||503); }
  return html(`<span class="badge"><i class="dot"></i> VINCULAÇÃO DO LOADER</span><h2>Confirme seu Discord</h2>
<p>Entre na conta do Discord que está vinculada à sua key FURIA. O loader continuará automaticamente depois da autorização.</p>
<div class="panel"><div class="label">Conta e computador</div><p>Seu ID, nome e avatar identificam o usuário do menu. No primeiro acesso, o ID fica vinculado ao identificador deste computador. Para trocar de PC, peça o reset ao responsável pela FURIA.</p></div>
<form method="post" action="/auth/start"><input type="hidden" name="consent" value="yes"><input type="hidden" name="request" value="${esc(attempt)}">
<button class="discord-btn" type="submit" name="join" value="no">${DISCORD_ICON} Vincular Discord ao loader</button>
${c.joinEnabled?'<button class="secondary" type="submit" name="join" value="yes">Vincular e entrar no servidor FURIA</button><small>Entrada opcional no servidor FURIA (ID '+esc(c.guildId)+').</small>':""}
</form><small>Seu perfil e o horário da autorização serão registrados no canal privado da comunidade. O Discord confirmará as permissões. Nenhuma senha é solicitada aqui.</small>`);
}
async function readResult(request,env) {
  const raw=readCookie(request,RESULT_COOKIE);
  const reference=await unseal(env,raw,"result-ref");
  if(reference && validChallenge(reference.id)) {
    try { return (await storeCall(env,"/result-get",{id:reference.id})).result; }
    catch { return null; }
  }
  return unseal(env,raw,"result");
}

// A third column is the SHA-256 machine identifier produced by the loader.
// Pins are account-wide: an unpinned second key cannot bypass a Discord pin.
// Preserve raw lines only in memory while performing a compare-and-swap write.
async function parseKeyDocument(text) {
  const entries=new Map(), records=[], pins=new Map();
  const parts=text.split(/(\r\n|\n|\r)/);
  let count=0;
  for(let index=0;index<parts.length;index+=2) {
    const source=index===0?parts[index].replace(/^\uFEFF/,""):parts[index];
    const line=source.trim();
    if(!line || line.startsWith("#")) continue;
    const match=/^(FURIA-[A-Z0-9][A-Z0-9_-]{7,149})[\t ]+(\d{17,20})(?:[\t ]+([a-fA-F0-9]{64}))?$/.exec(line);
    if(!match) bad(503,"key_file_invalid","O arquivo de keys contém uma linha inválida. Use KEY espaço ID_DISCORD e, opcionalmente, HWID de 64 caracteres hexadecimais.");
    const hash=await digest(match[1]);
    if(entries.has(hash)) bad(503,"key_file_invalid","O arquivo de keys contém uma key repetida.");
    const device=(match[3]||"").toLowerCase();
    if(device && pins.has(match[2]) && pins.get(match[2])!==device)
      bad(503,"key_file_invalid","O arquivo de keys contém HWIDs diferentes para o mesmo Discord. Corrija o vínculo antes de autorizar.");
    if(device)pins.set(match[2],device);
    entries.set(hash,{discord_id:match[2],device_id:device});
    records.push({index,hash,discord_id:match[2],device_id:device});
    if(++count>20000) bad(503,"key_file_invalid","O arquivo de keys excedeu o limite de 20.000 registros.");
  }
  for(const entry of entries.values())entry.device_id=pins.get(entry.discord_id)||"";
  return {entries:Object.fromEntries(entries),records,parts};
}
export async function parseKeyFile(text) {
  return (await parseKeyDocument(text)).entries;
}
function keyFailure(entry,owner,device,requirePin=false) {
  if(!entry || entry.discord_id!==owner)return {error:"key_revoked",message:"Esta key foi removida ou alterada no repositório."};
  if(entry.device_id && entry.device_id!==device)return {error:"device_mismatch",message:"Este Discord está vinculado a outro computador. Solicite o reset do HWID à FURIA."};
  if(requirePin && !entry.device_id)return {error:"device_binding_missing",message:"O vínculo da máquina está ausente no repositório. Autorize novamente no loader."};
  return null;
}
function requireKey(entry,owner,device,requirePin=false) {
  const failure=keyFailure(entry,owner,device,requirePin);
  if(failure)bad(403,failure.error,failure.message);
}
function base64Utf8(text) {
  const bytes=encoder.encode(text), chunks=[];
  for(let i=0;i<bytes.length;i+=16384)chunks.push(String.fromCharCode(...bytes.subarray(i,i+16384)));
  return btoa(chunks.join(""));
}

export class FuriaAuthStore {
  constructor(ctx,env) { this.ctx=ctx; this.env=env; this.keyLoad=null; this.keyEpoch=0; this.repositoryTail=Promise.resolve(); }
  async fetch(request) {
    try {
      if(request.method!=="POST") bad(405,"method_not_allowed","Use POST.");
      const input=await loaderBody(request), path=new URL(request.url).pathname;
      let out;
      switch(path) {
        case "/loader-start": out=await this.start(input); break;
        case "/loader-poll": out=await this.poll(input); break;
        case "/loader-cancel": out=await this.cancel(input); break;
        case "/loader-session": out=await this.session(input,false); break;
        case "/loader-logout": out=await this.session(input,true); break;
        case "/browser-info": out=await this.browserInfo(input); break;
        case "/browser-start": out=await this.browserStart(input); break;
        case "/browser-claim": out=await this.browserClaim(input); break;
        case "/browser-approve": out=await this.approve(input); break;
        case "/browser-deny": out=await this.deny(input); break;
        case "/result-put": out=await this.putResult(input); break;
        case "/result-get": out=await this.getResult(input); break;
        case "/admin-reset": out=await this.reset(input); break;
        default: bad(404,"not_found","Rota interna inexistente.");
      }
      await this.ensureAlarm();
      return jsonReply(out);
    } catch(e) { return loaderFailure(e); }
  }
  async keys() {
    const epoch=this.keyEpoch;
    const source=await this.keySource();
    const cached=await this.ctx.storage.get("keys-cache");
    if(epoch!==this.keyEpoch)return this.keys();
    if(cached && cached.source===source.id && cached.expires_at>now() && isRecord(cached.entries)) return cached.entries;
    const backoff=await this.ctx.storage.get("keys-backoff");
    if(backoff?.source===source.id && backoff.expires_at>now())
      bad(503,backoff.error,backoff.message);
    let active=this.keyLoad;
    if(active?.source!==source.id || active.epoch!==epoch) {
      active={source:source.id,epoch,promise:this.fetchKeys(cached,source,epoch)};
      this.keyLoad=active;
    }
    try {
      const entries=await active.promise;
      if(epoch!==this.keyEpoch) { if(this.keyLoad===active)this.keyLoad=null; return this.keys(); }
      return entries;
    } finally { if(this.keyLoad===active)this.keyLoad=null; }
  }
  hwidMode() {
    const mode=String(this.env.KEYS_HWID_MODE||"storage").trim().toLowerCase();
    if(!["storage","repository"].includes(mode))bad(503,"hwid_mode_invalid","KEYS_HWID_MODE deve ser storage ou repository.");
    return mode;
  }
  async keySource() {
    const owner=String(this.env.KEYS_GITHUB_OWNER||"jpvendasstore-byte").trim();
    const repo=String(this.env.KEYS_GITHUB_REPO||"furia-menu-vip").trim();
    const path=String(this.env.KEYS_GITHUB_PATH||"furiamenusamp.txt").trim();
    const ref=String(this.env.KEYS_GITHUB_REF||"").trim();
    const access=String(this.env.KEYS_GITHUB_ACCESS||"auto").trim().toLowerCase();
    if(!/^[A-Za-z0-9_-]{1,100}$/.test(owner) || !/^[A-Za-z0-9_.-]{1,100}$/.test(repo) ||
       repo==="." || repo===".." || !path || path.length>500 || path.split("/").some(p=>!p || p==="." || p==="..") ||
       ref.length>250 || /[\x00-\x20\x7f]/.test(ref) || ref.split("/").some(p=>p==="." || p==="..") || !["auto","public","private"].includes(access))
      bad(503,"key_source_invalid","Configuração das keys inválida. Confira repositório, arquivo, revisão e KEYS_GITHUB_ACCESS (public, private ou auto).");
    // Public mode deliberately ignores an old/expired secret. Private mode
    // never falls back to an unauthenticated URL. No credential leaves the API.
    const mode=this.hwidMode();
    const token=mode==="repository"?String(this.env.GITHUB_WRITE_TOKEN||"").trim():access==="public"?"":String(this.env.GITHUB_READ_TOKEN||"").trim();
    if(mode==="repository"&&!token)
      bad(503,"hwid_write_not_configured","Configure GITHUB_WRITE_TOKEN como secret do Worker, com Contents: Read and Write somente no repositório das keys.");
    if(token && (token.length>500 || /[^\x21-\x7e]/.test(token)))
      bad(503,"key_source_credentials_invalid","O secret GitHub está mal formatado. Informe somente o token, sem Bearer ou espaços.");
    if(access==="private" && !token)
      bad(503,"key_source_credentials_missing","O repositório está configurado como privado. Configure GITHUB_READ_TOKEN com acesso de leitura a Contents nesse repositório.");
    const encoded=path.split("/").map(encodeURIComponent).join("/");
    const api=new URL(`https://api.github.com/repos/${owner}/${repo}/contents/${encoded}`);
    if(ref)api.searchParams.set("ref",ref);
    // GitHub's HEAD raw ref follows the repository's default branch; it does
    // not pin this deployment to the commit from the original chat link.
    const raw=`https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(ref||"HEAD")}/${encoded}`;
    // A transport/mode/credential change cannot reuse another origin's ETag or
    // private entries. Only a one-way credential fingerprint is persisted.
    const id=JSON.stringify({version:7,api:api.href,raw,access,mode,credential:token?await digest(token):""});
    return {id,api:api.href,raw,access:mode==="repository"?"private":access,mode,token,path,ref};
  }
  async keyFetchFailure(response,kind) {
    const status=response.status;
    const repository=this.hwidMode()==="repository",credential=repository?"GITHUB_WRITE_TOKEN":"GITHUB_READ_TOKEN";
    let secondary=false;
    if(status===403) {
      try { secondary=/\b(?:secondary rate limit|rate limit exceeded|abuse detection)\b/i.test(await boundedText(response,8192)); }
      catch { /* Error bodies are never forwarded or logged. */ }
    } else { try { await response.body?.cancel(); } catch {} }
    const limited=status===429 || (status===403 && (response.headers.get("X-RateLimit-Remaining")==="0" || response.headers.has("Retry-After") || secondary));
    let code="key_source_unavailable", message=`O GitHub está indisponível para consultar as keys (HTTP ${status}). Tente novamente em instantes.`, retryAt=now()+15;
    if(limited) {
      code="key_source_rate_limited";message=repository?"O GitHub limitou as consultas de keys. Aguarde a liberação do limite da API; o vínculo de máquina continua obrigatório.":"O GitHub limitou as consultas de keys. Aguarde a liberação do limite; em repositório público, configure KEYS_GITHUB_ACCESS=public.";
      const retry=response.headers.get("Retry-After"), reset=Number(response.headers.get("X-RateLimit-Reset"));
      let deadline=now()+60;
      if(retry!==null) { const seconds=Number(retry);const date=Date.parse(retry);deadline=Number.isFinite(seconds)&&seconds>=0?now()+Math.ceil(seconds):Number.isFinite(date)?Math.ceil(date/1000):deadline; }
      else if(response.headers.get("X-RateLimit-Remaining")==="0" && Number.isFinite(reset) && reset>now()) deadline=Math.ceil(reset);
      retryAt=Math.max(now()+1,deadline);
    } else if(status===401) {
      code="key_source_credentials_invalid";message=`O GitHub recusou ${credential} (HTTP 401). Atualize esse secret no Worker.`;
    } else if(status===403) {
      code="key_source_forbidden";message=kind==="api"?`O GitHub negou acesso às keys (HTTP 403). Confira a permissão Contents: ${repository?"Read and Write":"Read"} e o repositório autorizado em ${credential}.`:"O GitHub negou a leitura pública das keys (HTTP 403). Confira a visibilidade e a configuração do repositório.";
    } else if(status===404) {
      code="key_source_not_found";message=`Arquivo de keys não encontrado (HTTP 404). Confira dono, repositório, arquivo, revisão e a permissão Contents em ${credential}.`;
    } else if(status>=300 && status<400) {
      code="key_source_redirect";message="O endereço das keys foi redirecionado. Atualize o dono, o nome do repositório ou a revisão no Worker.";
    } else if(status===400 || status===422) {
      code="key_source_invalid";message="O GitHub recusou a configuração das keys. Confira o caminho do arquivo e KEYS_GITHUB_REF.";
    }
    const error=new LoaderError(503,code,message);error.retryAt=retryAt;
    error.publicFallback=status===401 || status===403 || status===404 || status===429 || status>=500;
    return error;
  }
  async fetchKeys(cached,source,epoch=this.keyEpoch) {
    const transports=source.access==="public"?["raw"]:source.access==="private"?["api"]:["api","raw"];
    const previousApiBackoff=await this.ctx.storage.get("keys-api-backoff");
    let firstFailure;
    try {
      for(const kind of transports) {
        if(kind==="api" && previousApiBackoff?.source===source.id && previousApiBackoff.expires_at>now()) {
          const delayed=new LoaderError(503,previousApiBackoff.error,previousApiBackoff.message);
          delayed.retryAt=previousApiBackoff.expires_at;delayed.publicFallback=true;
          firstFailure=delayed;if(source.access==="private")throw delayed;continue;
        }
        const resource=kind==="api"?source.api:source.raw;
        const headers=new Headers({Accept:kind==="api"?"application/vnd.github.raw+json":"text/plain","User-Agent":"FURIA-Auth/6.0","Cache-Control":"no-cache","Pragma":"no-cache"});
        if(kind==="api") { headers.set("X-GitHub-Api-Version","2022-11-28");if(source.token)headers.set("Authorization","Bearer "+source.token); }
        const matching=cached?.source===source.id && cached.transport===resource && isRecord(cached.entries);
        if(matching && cached.etag)headers.set("If-None-Match",cached.etag);
        const url=new URL(resource);
        // raw.githubusercontent.com has a CDN TTL of its own. A changing query
        // and revalidation headers keep our 120-second refresh from reusing a
        // previously cached raw URL. The canonical resource still scopes ETags.
        if(kind==="raw")url.searchParams.set("furia_refresh",String(now()));
        const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),10000);
        try {
          const response=await fetch(url,{headers,redirect:"manual",signal:controller.signal,cache:"no-store"});
          let entries,etag=response.headers.get("ETag")||"";
          if(response.status===304) {
            try { await response.body?.cancel(); } catch {}
            if(!matching || !cached.etag)bad(503,"key_source_response_invalid","O GitHub retornou uma confirmação sem um cache válido. Tente novamente.");
            entries=cached.entries;etag=cached.etag;
          } else {
            if(response.status!==200)throw await this.keyFetchFailure(response,kind);
            let contents;
            try { contents=await boundedText(response,KEY_FILE_LIMIT); }
            catch(error) {
              if(error instanceof LoaderError && error.status===413)bad(503,"key_file_too_large","O arquivo de keys excedeu o limite permitido no servidor.");
              if(error instanceof InvalidUtf8Error)bad(503,"key_file_invalid","O arquivo de keys não está em UTF-8 válido.");
              throw error;
            }
            entries=await parseKeyFile(contents);
          }
          if(epoch===this.keyEpoch) {
            await this.ctx.storage.put("keys-cache",{source:source.id,transport:resource,entries,etag,expires_at:now()+KEY_CACHE_SECONDS});
            await this.ctx.storage.delete("keys-backoff");
            if(kind==="api")await this.ctx.storage.delete("keys-api-backoff");
          }
          return entries;
        } catch(e) {
          let failure;
          if(e instanceof LoaderError)failure=e;
          else {
            const timedOut=controller.signal.aborted || e?.name==="AbortError" || e?.name==="TimeoutError";
            failure=new LoaderError(503,timedOut?"key_source_timeout":"key_source_network",timedOut?"A consulta de keys ao GitHub excedeu o tempo limite. Tente novamente em instantes.":"Não foi possível conectar ao GitHub para consultar as keys. Tente novamente em instantes.");
            failure.publicFallback=true;
          }
          if(epoch===this.keyEpoch && kind==="api" && failure.code==="key_source_rate_limited")
            await this.ctx.storage.put("keys-api-backoff",{source:source.id,error:failure.code,message:failure.message,expires_at:failure.retryAt});
          if(!firstFailure)firstFailure=failure;
          if(kind==="api" && source.access==="auto" && failure.publicFallback)continue;
          if(failure.code.startsWith("key_file_") || failure.code==="key_source_response_invalid")throw failure;
          throw firstFailure;
        } finally { clearTimeout(timer); }
      }
      throw firstFailure||new LoaderError(503,"key_source_unavailable","Não foi possível consultar as keys.");
    } catch(e) {
      const failure=e instanceof LoaderError?e:new LoaderError(503,"key_source_unavailable","Não foi possível consultar o repositório de keys. Tente novamente em instantes.");
      if(epoch===this.keyEpoch)await this.ctx.storage.put("keys-backoff",{source:source.id,error:failure.code,message:failure.message,expires_at:source.access==="auto"&&failure.code==="key_source_rate_limited"?now()+15:Math.max(now()+15,failure.retryAt||0)});
      throw failure;
    }
  }
  async repositoryChange(action) {
    // The single existing DO serializes its own writes and administrative reset.
    // SHA comparison additionally protects against humans and other writers.
    const pending=this.repositoryTail.then(action);
    this.repositoryTail=pending.catch(()=>{});
    return pending;
  }
  async githubContents(source,method="GET",body) {
    const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),10000);
    const headers=new Headers({Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28",
      "User-Agent":"FURIA-Auth/7.0-r3","Authorization":"Bearer "+source.token,"Cache-Control":"no-cache"});
    if(body!==undefined)headers.set("Content-Type","application/json");
    const url=new URL(source.api);
    if(method!=="GET")url.search="";
    try {
      const response=await fetch(url,{method,headers,body:body===undefined?undefined:JSON.stringify(body),redirect:"manual",cache:"no-store",signal:controller.signal});
      if(method==="PUT" && (response.status===409 || response.status===422)) {
        try {await response.body?.cancel();}catch{}
        return {conflict:true};
      }
      if(response.status!==200) {
        const status=response.status;
        try {await response.body?.cancel();}catch{}
        if(status===401 || status===403)bad(503,"hwid_write_forbidden","O GitHub recusou o registro do HWID. Confira GITHUB_WRITE_TOKEN, Contents: Read and Write, repositório e regras da branch.");
        bad(503,"hwid_repository_unavailable","Não foi possível confirmar o vínculo no GitHub. O menu permanece bloqueado; tente novamente.");
      }
      let data;
      try {data=JSON.parse(await boundedText(response,KEY_FILE_LIMIT*2));}
      catch {bad(503,"hwid_repository_invalid","O GitHub retornou um arquivo inválido para o vínculo de máquina.");}
      if(!isRecord(data))bad(503,"hwid_repository_invalid","O GitHub retornou dados inválidos para o vínculo de máquina.");
      return data;
    } catch(error) {
      if(error instanceof LoaderError)throw error;
      bad(503,"hwid_repository_unavailable","A comunicação com o GitHub falhou durante o vínculo. O menu permanece bloqueado; tente novamente.");
    } finally {clearTimeout(timer);}
  }
  async repositoryDocument(source) {
    const data=await this.githubContents(source);
    if(data.type!=="file" || data.path!==source.path || data.encoding!=="base64" || typeof data.content!=="string" ||
       !/^[a-f0-9]{40,64}$/.test(data.sha||"") || !Number.isInteger(data.size) || data.size<0 || data.size>KEY_FILE_LIMIT)
      bad(503,"hwid_repository_invalid","O arquivo de keys não pode ser atualizado com segurança.");
    let text;
    try {
      const bytes=Uint8Array.from(atob(data.content.replace(/\s/g,"")),c=>c.charCodeAt(0));
      if(bytes.length!==data.size)throw Error("size");
      text=new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(bytes);
    } catch {bad(503,"key_file_invalid","O conteúdo das keys não está em UTF-8/base64 válido.");}
    return {sha:data.sha,...await parseKeyDocument(text)};
  }
  async cacheRepository(source,entries) {
    // Supersede in-flight reads that may still contain the old unbound line.
    this.keyEpoch++; this.keyLoad=null;
    await this.ctx.storage.delete("keys-backoff");
    await this.ctx.storage.delete("keys-api-backoff");
    await this.ctx.storage.put("keys-cache",{source:source.id,transport:source.api,entries,etag:"",expires_at:now()+KEY_CACHE_SECONDS});
  }
  async changeRepositoryPin({owner,device,keyHash,reset=false}) {
    const source=await this.keySource();
    if(source.mode!=="repository")bad(503,"hwid_write_not_configured","Habilite KEYS_HWID_MODE=repository para atualizar o vínculo no GitHub.");
    for(let attempt=0;attempt<3;attempt++) {
      const document=await this.repositoryDocument(source);
      if(!reset)requireKey(document.entries[keyHash],owner,device);
      let changed=false;
      for(const record of document.records) {
        if(record.discord_id!==owner)continue;
        if(!reset && record.device_id && record.device_id!==device)
          bad(403,"device_mismatch","O repositório já vincula este Discord a outro computador.");
        if((reset&&!record.device_id) || (!reset&&record.device_id===device))continue;
        const raw=document.parts[record.index];
        if(reset)document.parts[record.index]=raw.replace(/([\t ]+)[a-fA-F0-9]{64}([\t ]*)$/,"$2");
        else document.parts[record.index]=raw.replace(/([\t ]*)$/," "+device+"$1");
        changed=true;
      }
      const text=document.parts.join("");
      if(encoder.encode(text).byteLength>KEY_FILE_LIMIT)bad(503,"key_file_too_large","O vínculo excederia o tamanho máximo do arquivo de keys.");
      const entries=changed?await parseKeyFile(text):document.entries;
      if(changed) {
        const body={message:reset?"Reset FURIA device binding":"Bind FURIA authorized device",sha:document.sha,content:base64Utf8(text)};
        if(source.ref)body.branch=source.ref;
        const result=await this.githubContents(source,"PUT",body);
        if(result.conflict)continue;
        if(!/^[a-f0-9]{40,64}$/.test(result.content?.sha||""))
          bad(503,"hwid_repository_invalid","O GitHub não confirmou a atualização do vínculo. Autorize novamente para conferir o estado.");
      }
      await this.cacheRepository(source,entries);
      return entries;
    }
    bad(503,"hwid_repository_conflict","O arquivo de keys foi alterado simultaneamente ou a branch recusou a escrita. Nenhuma autorização foi liberada; tente novamente.");
  }
  index(exp,key) { return "x:"+String(exp).padStart(12,"0")+":"+key; }
  async expPut(tx,key,value) {
    await tx.put(key,value);
    await tx.put(this.index(value.expires_at,key),{key,expires_at:value.expires_at});
  }
  async attempt(tx,id) {
    if(!validChallenge(id)) bad(400,"invalid_request","Solicitação do loader inválida.");
    const value=await tx.get("a:"+id);
    if(!value || value.expires_at<=now()) bad(410,"attempt_expired","A vinculação expirou. Abra uma nova autorização no loader.");
    return value;
  }
  async proof(input) {
    if(!validChallenge(input.attempt_id) || !validChallenge(input.verifier) || !validDevice(input.device_id))
      bad(400,"invalid_request","Dados de vinculação inválidos.");
    return digest(input.verifier);
  }
  checkProof(a,input,challenge) {
    if(a.challenge!==challenge || a.device_id!==input.device_id)
      bad(403,"invalid_proof","A autorização pertence a outra solicitação do loader.");
  }
  terminal(a) {
    if(a.status==="denied") bad(403,a.error||"authorization_denied",a.message||"Autorização negada.");
    if(a.status==="cancelled") bad(410,"attempt_cancelled","Vinculação cancelada. Inicie novamente no loader.");
  }
  async start(input) {
    if(!validLicense(input.key) || !validDevice(input.device_id) || !validChallenge(input.challenge))
      bad(400,"invalid_request","Informe uma key FURIA válida e os dados deste computador.");
    const keyHash=await digest(input.key), entry=(await this.keys())[keyHash];
    if(!entry) bad(403,"invalid_key","Key não encontrada no arquivo autorizado.");
    const owner=entry.discord_id;
    requireKey(entry,owner,input.device_id);
    const id=random(), created=now(), window=Math.floor(created/600);
    await this.ctx.storage.transaction(async tx=>{
      const rateKey="rate:"+keyHash+":"+window;
      const rate=await tx.get(rateKey)||{count:0,expires_at:(window+1)*600+60};
      if(rate.count>=20) bad(429,"too_many_attempts","Muitas tentativas para esta key. Aguarde alguns minutos.");
      rate.count++;
      await this.expPut(tx,rateKey,rate);
      const account=await tx.get("u:"+owner);
      await this.expPut(tx,"a:"+id,{id,status:"pending",key_hash:keyHash,expected_id:owner,
        device_id:input.device_id,challenge:input.challenge,request_epoch:account?.epoch??0,
        created_at:created,expires_at:created+ATTEMPT_SECONDS});
    });
    return {success:true,attempt_id:id,expires_in:ATTEMPT_SECONDS,interval:3};
  }
  async browserInfo(input) {
    const a=await this.attempt(this.ctx.storage,input.attempt_id);
    this.terminal(a);
    if(a.status!=="pending") bad(409,"attempt_finished","Esta vinculação já foi concluída. Volte ao loader.");
    return {success:true};
  }
  async browserStart(input) {
    if(!validChallenge(input.state_hash)) bad(400,"invalid_request","Estado inválido.");
    return this.ctx.storage.transaction(async tx=>{
      const a=await this.attempt(tx,input.attempt_id); this.terminal(a);
      if(a.status!=="pending" || a.browser_state)
        bad(409,"browser_already_started","Esta autorização já foi aberta. Conclua a aba anterior ou inicie novamente no loader.");
      a.browser_state=input.state_hash;
      await tx.put("a:"+a.id,a);
      return {success:true};
    });
  }
  async browserClaim(input) {
    return this.ctx.storage.transaction(async tx=>{
      const a=await this.attempt(tx,input.attempt_id); this.terminal(a);
      if(a.status!=="pending" || !validChallenge(input.state_hash) || a.browser_state!==input.state_hash || a.browser_claimed)
        bad(409,"oauth_already_used","Esta resposta do Discord já foi usada ou não pertence à solicitação.");
      a.browser_claimed=true;
      await tx.put("a:"+a.id,a);
      return {success:true};
    });
  }
  async deny(input) {
    const allowed={discord_denied:"Autorização cancelada no Discord.",oauth_failed:"Falha ao confirmar a conta do Discord. Inicie novamente no loader."};
    return this.ctx.storage.transaction(async tx=>{
      const a=await this.attempt(tx,input.attempt_id);
      if(a.status!=="pending") return {success:true};
      if(!a.browser_claimed || a.browser_state!==input.state_hash) bad(403,"invalid_state","Estado inválido.");
      a.status="denied"; a.error=allowed[input.error]?input.error:"oauth_failed"; a.message=allowed[a.error];
      await tx.put("a:"+a.id,a);
      return {success:true};
    });
  }
  async approve(input) {
    return this.repositoryChange(()=>this.approveBound(input));
  }
  async approveBound(input) {
    const profile=input.profile;
    if(!isRecord(profile) || !validDiscordId(profile.discord_id) || typeof profile.username!=="string" ||
       typeof profile.display_name!=="string" || typeof profile.avatar_url!=="string")
      bad(400,"invalid_profile","Perfil inválido.");
    let keys=await this.keys();
    const result=await this.ctx.storage.transaction(async tx=>{
      const a=await this.attempt(tx,input.attempt_id); this.terminal(a);
      if(a.status!=="pending" || !a.browser_claimed || a.browser_state!==input.state_hash)
        bad(409,"oauth_already_used","Esta autorização já foi processada.");
      let error="", message="";
      if(profile.discord_id!==a.expected_id) { error="discord_mismatch"; message="Essa conta do Discord não é a dona da key. Entre na conta correta e tente novamente."; }
      else { const failure=keyFailure(keys[a.key_hash],a.expected_id,a.device_id); if(failure){error=failure.error;message=failure.message;} }
      const accountKey="u:"+a.expected_id;
      let account=await tx.get(accountKey);
      if(!error && a.request_epoch!==(account?.epoch??0)) {
        error="device_binding_reset";message="O vínculo mudou depois que esta autorização foi aberta. Inicie uma nova solicitação no loader.";
      }
      if(!error && account?.reset_pending) {
        error="device_reset_pending"; message="O reset do HWID ainda não foi concluído. Solicite ao responsável finalizar o reset.";
      }
      if(!error && account?.device_id && account.device_id!==a.device_id) {
        error="device_mismatch"; message="Este Discord já está vinculado a outro computador. Solicite o reset do HWID à FURIA.";
      }
      if(error) {
        a.status="denied"; a.error=error; a.message=message;
        await tx.put("a:"+a.id,a);
        return {error,message};
      }
      if(!account) account={discord_id:a.expected_id,epoch:0,created_at:now(),active_session:""};
      account.device_id=a.device_id;
      account.updated_at=now();
      // Reserve the verified account's machine before a remote write. A failed
      // write cannot let a competing PC claim this account or issue a session.
      await tx.put(accountKey,account);
      return {attempt:a,epoch:account.epoch};
    });
    if(result.error) bad(403,result.error,result.message);
    if(this.hwidMode()==="repository")keys=await this.changeRepositoryPin({owner:result.attempt.expected_id,device:result.attempt.device_id,keyHash:result.attempt.key_hash});
    return this.ctx.storage.transaction(async tx=>{
      const a=await this.attempt(tx,input.attempt_id);this.terminal(a);
      if(a.status!=="pending" || !a.browser_claimed || a.browser_state!==input.state_hash)
        bad(409,"oauth_already_used","Esta autorização já foi processada.");
      const account=await tx.get("u:"+a.expected_id);
      if(!account || account.reset_pending || account.epoch!==result.epoch || account.device_id!==a.device_id)
        bad(403,"device_binding_reset","O vínculo deste computador foi alterado. Autorize novamente.");
      requireKey(keys[a.key_hash],a.expected_id,a.device_id,this.hwidMode()==="repository");
      a.status="approved";
      a.profile={discord_id:profile.discord_id,username:profile.username.slice(0,100),display_name:profile.display_name.slice(0,100),avatar_url:profile.avatar_url};
      a.binding_epoch=account.epoch;
      await tx.put("a:"+a.id,a);
      return {success:true};
    });
  }
  async poll(input) {
    const challenge=await this.proof(input);
    const initial=await this.attempt(this.ctx.storage,input.attempt_id);
    this.checkProof(initial,input,challenge); this.terminal(initial);
    if(initial.status==="pending") return {status:"pending"};
    const keys=await this.keys();
    const newToken=random(), tokenHash=await digest(newToken);
    return this.ctx.storage.transaction(async tx=>{
      const a=await this.attempt(tx,input.attempt_id);
      this.checkProof(a,input,challenge); this.terminal(a);
      if(a.status!=="approved") return {status:"pending"};
      requireKey(keys[a.key_hash],a.expected_id,a.device_id,this.hwidMode()==="repository");
      const accountKey="u:"+a.expected_id, account=await tx.get(accountKey);
      if(!account || account.reset_pending || account.epoch!==a.binding_epoch || account.device_id!==a.device_id)
        bad(403,"device_binding_reset","O vínculo deste computador foi alterado. Autorize novamente.");
      let session, token;
      if(a.session_hash) {
        session=await tx.get("s:"+a.session_hash);
        if(!session || account.active_session!==a.session_hash || session.lease_until<=now() || session.expires_at<=now())
          bad(401,"session_expired","Esta sessão expirou ou foi substituída. Autorize novamente no loader.");
        token=a.session_token;
      } else {
        if(account.active_session) await tx.delete("s:"+account.active_session);
        token=newToken;
        session={discord_id:a.expected_id,device_id:a.device_id,key_hash:a.key_hash,binding_epoch:a.binding_epoch,
          profile:a.profile,created_at:now(),lease_until:now()+LEASE_SECONDS,expires_at:now()+SESSION_SECONDS};
        account.active_session=tokenHash;
        account.updated_at=now();
        a.session_hash=tokenHash; a.session_token=token;
        await this.expPut(tx,"s:"+tokenHash,session);
        await tx.put(accountKey,account);
        await tx.put("a:"+a.id,a);
      }
      // An idempotent poll returns only the remaining lease; it never extends it.
      return {status:"approved",session_token:token,profile:session.profile,license:LOADER_LICENSE,
        lease_seconds:Math.max(0,Math.min(session.lease_until,session.expires_at)-now())};
    });
  }
  async cancel(input) {
    const challenge=await this.proof(input);
    return this.ctx.storage.transaction(async tx=>{
      const a=await this.attempt(tx,input.attempt_id); this.checkProof(a,input,challenge);
      if(a.session_hash) {
        const accountKey="u:"+a.expected_id, account=await tx.get(accountKey);
        if(account?.active_session===a.session_hash) { account.active_session=""; await tx.put(accountKey,account); }
        await tx.delete("s:"+a.session_hash);
      }
      a.status="cancelled"; delete a.session_token;
      await tx.put("a:"+a.id,a);
      return {success:true};
    });
  }
  assertSession(session,account,input,hash) {
    if(!session || !account || account.reset_pending || account.active_session!==hash || account.epoch!==session.binding_epoch ||
       session.expires_at<=now() || session.lease_until<=now())
      bad(401,"session_expired","Sua sessão expirou, foi encerrada ou substituída. Autorize novamente.");
    if(session.device_id!==input.device_id || account.device_id!==input.device_id)
      bad(403,"device_mismatch","A sessão pertence a outro computador.");
  }
  async session(input,logout) {
    if(!validChallenge(input.token) || !validDevice(input.device_id)) bad(400,"invalid_request","Dados da sessão inválidos.");
    const hash=await digest(input.token), key="s:"+hash;
    const first=await this.ctx.storage.get(key);
    const firstAccount=first?await this.ctx.storage.get("u:"+first.discord_id):null;
    this.assertSession(first,firstAccount,input,hash);
    // Logging out must work even if GitHub is temporarily unavailable.
    const keys=logout?null:await this.keys();
    const result=await this.ctx.storage.transaction(async tx=>{
      const session=await tx.get(key), accountKey="u:"+first.discord_id, account=await tx.get(accountKey);
      this.assertSession(session,account,input,hash);
      const failure=logout?null:keyFailure(keys[session.key_hash],session.discord_id,session.device_id,this.hwidMode()==="repository");
      if(logout || failure) {
        await tx.delete(key); account.active_session=""; await tx.put(accountKey,account);
        return logout?{success:true}:{revoked:failure};
      }
      session.lease_until=Math.min(now()+LEASE_SECONDS,session.expires_at);
      await tx.put(key,session);
      return {success:true,profile:session.profile,license:LOADER_LICENSE,lease_seconds:session.lease_until-now()};
    });
    if(result.revoked) bad(403,result.revoked.error,result.revoked.message);
    return result;
  }
  async reset(input) {
    if(!validDiscordId(input.discord_id)) bad(400,"invalid_request","Informe o ID numérico do Discord.");
    return this.repositoryChange(()=>this.resetBound(input));
  }
  async resetBound(input) {
    const mode=this.hwidMode();
    await this.keySource();
    if(mode==="storage") {
      const entries=await this.keys();
      if(Object.values(entries).some(entry=>entry.discord_id===input.discord_id&&entry.device_id))
        bad(409,"repository_reset_required","Este Discord tem HWID no arquivo. Use o modo repository para remover o vínculo ou remova o campo administrativamente antes do reset.");
    }
    const epoch=await this.ctx.storage.transaction(async tx=>{
      const accountKey="u:"+input.discord_id;
      const account=await tx.get(accountKey)||{discord_id:input.discord_id,epoch:0,created_at:now()};
      if(account.active_session) await tx.delete("s:"+account.active_session);
      account.epoch++; account.reset_pending=true; account.active_session=""; account.updated_at=now();
      await tx.put(accountKey,account);
      return account.epoch;
    });
    // On a partial failure, reset_pending keeps all sessions blocked and the
    // same admin operation can safely be retried. Never claim a partial reset.
    if(mode==="repository")await this.changeRepositoryPin({owner:input.discord_id,reset:true});
    return this.ctx.storage.transaction(async tx=>{
      const accountKey="u:"+input.discord_id,account=await tx.get(accountKey);
      if(!account || account.epoch!==epoch || !account.reset_pending)
        bad(409,"device_reset_conflict","O vínculo mudou durante o reset. Tente novamente.");
      account.device_id="";account.reset_pending=false;account.updated_at=now();
      await tx.put(accountKey,account);
      return {success:true,discord_id:input.discord_id,message:"HWID liberado. A próxima autorização vinculará o novo computador."};
    });
  }
  async putResult(input) {
    if(!isRecord(input.result)) bad(400,"invalid_result","Resultado inválido.");
    const id=random(), result={...input.result,expires_at:now()+300};
    await this.ctx.storage.transaction(tx=>this.expPut(tx,"r:"+id,result));
    return {id};
  }
  async getResult(input) {
    if(!validChallenge(input.id)) bad(400,"invalid_result","Resultado inválido.");
    const result=await this.ctx.storage.get("r:"+input.id);
    if(!result || result.expires_at<=now()) bad(410,"result_expired","Resultado expirado.");
    return {result};
  }
  async ensureAlarm() {
    if(await this.ctx.storage.getAlarm()===null) await this.ctx.storage.setAlarm(Date.now()+60000);
  }
  async alarm() {
    await this.ctx.storage.transaction(async tx=>{
      const expired=await tx.list({prefix:"x:",end:"x:"+String(now()+1).padStart(12,"0"),limit:256});
      for(const [index,entry] of expired) {
        const value=await tx.get(entry.key);
        if(value && value.expires_at<=now()) await tx.delete(entry.key);
        await tx.delete(index);
      }
    });
    const next=await this.ctx.storage.list({prefix:"x:",limit:1});
    if(next.size) await this.ctx.storage.setAlarm(Date.now()+60000);
  }
}
