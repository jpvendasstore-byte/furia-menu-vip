import assert from "node:assert/strict";
import { webcrypto, createHash } from "node:crypto";
import worker, { FuriaAuthStore, parseKeyFile } from "../worker.mjs";

if(!globalThis.crypto)Object.defineProperty(globalThis,"crypto",{value:webcrypto});
let clock=1807100000000;
Date.now=()=>clock;
const tick=seconds=>{clock+=seconds*1000;};
const copy=value=>value===undefined?undefined:structuredClone(value);
const ORIGIN="https://furia-auth.example.workers.dev";
const KEY="FURIA-AAAA-BBBB-CCCC-DDDD_EEEE_FFFF";
const OTHER_KEY="FURIA-1111-2222-3333-4444_5555_6666";
const OWNER="422901450390241280";
const OTHER="777901450390241281";
const DEVICE="a".repeat(64), SECOND_DEVICE="b".repeat(64);
const b64=v=>Buffer.from(v).toString("base64url");
const random=()=>b64(crypto.getRandomValues(new Uint8Array(32)));
const challenge=async s=>b64(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)));
const fileSha=text=>createHash("sha1").update(text).digest("hex");

// Deterministic storage fake with isolated, serialized transactions and the
// SQLite-backed Durable Object value limit. No real Discord/GitHub calls occur.
class Tx {
  constructor(data){this.data=data;}
  async get(k){return copy(this.data.get(k));}
  async put(k,v){
    if(Buffer.byteLength(JSON.stringify(v))+Buffer.byteLength(k)>8*1024*1024) throw Error("DO value too large");
    this.data.set(k,copy(v));
  }
  async delete(k){return this.data.delete(k);}
  async list({prefix="",end,limit=1000}={}){
    return new Map([...this.data].sort(([a],[b])=>a.localeCompare(b)).filter(([k])=>k.startsWith(prefix)&&(!end||k<end)).slice(0,limit).map(([k,v])=>[k,copy(v)]));
  }
}
class Storage extends Tx {
  constructor(){super(new Map());this.tail=Promise.resolve();this.when=null;}
  async transaction(fn){
    const call=this.tail.then(async()=>{
      const tx=new Tx(new Map([...this.data].map(([k,v])=>[k,copy(v)])));
      const result=await fn(tx);
      this.data=tx.data;
      return result;
    });
    this.tail=call.catch(()=>{});
    return call;
  }
  async get(k){await this.tail;return super.get(k);}
  async put(k,v){await this.tail;return super.put(k,v);}
  async delete(k){await this.tail;return super.delete(k);}
  async list(opts){await this.tail;return super.list(opts);}
  async getAlarm(){return this.when;}
  async setAlarm(t){this.when=Number(t);}
}
function setup({binding=true, bot=true, file=KEY+" "+OWNER, webhookStatus=200, repository=false}={}) {
  clock=1807100000000;
  const storage=new Storage();
  const env={PUBLIC_BASE_URL:ORIGIN,DISCORD_CLIENT_SECRET:"fixture_discord_secret_not_a_real_credential",
    AUTH_LOG_WEBHOOK_URL:"https://discord.com/api/webhooks/1579322528931782706/fixture_webhook_not_a_real_token",
    ADMIN_TOKEN:"fixture_admin_"+"9".repeat(43)};
  if(bot)env.DISCORD_BOT_TOKEN="fixture_bot_not_a_real_token";
  if(repository) {env.KEYS_HWID_MODE="repository";env.GITHUB_WRITE_TOKEN="fixture_github_contents_write_token";}
  const object=new FuriaAuthStore({storage},env);
  if(binding)env.FURIA_STORE={idFromName:name=>name,get:id=>({fetch:request=>object.fetch(request)})};
  const mock={file,webhookStatus,githubStatus:200,githubHeaders:{},githubError:null,rawStatus:404,rawFile:null,rawEtag:'"raw-v1"',rawHeaders:{},rawError:null,rawCalls:0,githubEtag:'"file-v1"',githubCalls:0,fetches:[],codes:new Map(),access:new Map(),revocations:0,joins:0,logs:0,joinStatus:201,
    metadataCalls:0,putCalls:0,metadataStatus:200,putStatus:200,conflicts:0,onConflict:null,afterCommitError:null};
  globalThis.fetch=async(url,options={})=>{
    const u=new URL(url instanceof Request?url.url:url);
    mock.fetches.push({host:u.host,path:u.pathname,search:u.search,method:options.method||"GET",body:options.body,headers:new Headers(options.headers)});
    if(u.host==="api.github.com") {
      mock.githubCalls++;
      assert.equal(options.redirect,"manual");
      if(new Headers(options.headers).get("Accept")==="application/vnd.github+json") {
        assert.equal(new Headers(options.headers).get("Authorization"),"Bearer "+env.GITHUB_WRITE_TOKEN);
        if(options.method==="PUT") {
          mock.putCalls++;
          const body=JSON.parse(options.body);
          assert.equal(body.branch,env.KEYS_GITHUB_REF||undefined);
          assert.equal(u.search,"");
          assert.ok(!body.message.includes(KEY));assert.ok(!body.message.includes(DEVICE));
          if(mock.conflicts>0) {mock.conflicts--;if(mock.onConflict)await mock.onConflict();return Response.json({message:"fixture conflict"},{status:409});}
          if(mock.putStatus!==200)return Response.json({message:"fixture secret write rejection"},{status:mock.putStatus});
          if(body.sha!==fileSha(mock.file))return Response.json({message:"fixture conflict"},{status:409});
          mock.file=Buffer.from(body.content,"base64").toString("utf8");
          mock.githubEtag='"'+fileSha(mock.file)+'"';
          if(mock.afterCommitError)throw mock.afterCommitError;
          return Response.json({content:{sha:fileSha(mock.file)}});
        }
        mock.metadataCalls++;
        assert.equal(u.searchParams.get("ref"),env.KEYS_GITHUB_REF||null);
        if(mock.metadataStatus!==200)return Response.json({message:"fixture unavailable"},{status:mock.metadataStatus});
        return Response.json({type:"file",path:env.KEYS_GITHUB_PATH||"furiamenusamp.txt",encoding:"base64",content:Buffer.from(mock.file).toString("base64"),size:Buffer.byteLength(mock.file),sha:fileSha(mock.file)});
      }
      assert.equal(new Headers(options.headers).get("Accept"),"application/vnd.github.raw+json");
      if(mock.githubError)throw mock.githubError;
      if(mock.githubStatus===304) return new Response(null,{status:304,headers:{ETag:mock.githubEtag,...mock.githubHeaders}});
      return new Response(mock.file,{status:mock.githubStatus,headers:{ETag:mock.githubEtag,...mock.githubHeaders}});
    }
    if(u.host==="raw.githubusercontent.com") {
      mock.rawCalls++;
      assert.equal(options.redirect,"manual");
      assert.equal(options.cache,"no-store");
      assert.equal(new Headers(options.headers).get("Authorization"),null);
      assert.equal(new Headers(options.headers).get("Cache-Control"),"no-cache");
      assert.ok(u.searchParams.get("furia_refresh"));
      if(mock.rawError)throw mock.rawError;
      if(mock.rawStatus===304)return new Response(null,{status:304,headers:{ETag:mock.rawEtag,...mock.rawHeaders}});
      return new Response(mock.rawFile??mock.file,{status:mock.rawStatus,headers:{ETag:mock.rawEtag,...mock.rawHeaders}});
    }
    if(u.host!=="discord.com") throw Error("External calls are disabled by this test");
    if(u.pathname==="/api/oauth2/token") {
      const form=new URLSearchParams(options.body), code=form.get("code");
      assert.equal(new Headers(options.headers).get("Content-Type"),"application/x-www-form-urlencoded");
      assert.equal(form.get("redirect_uri"),ORIGIN+"/discord/callback");
      assert.match(form.get("code_verifier"),/^[A-Za-z0-9_-]{43}$/);
      if(!mock.codes.has(code)) return Response.json({error:"invalid_grant"},{status:400});
      const user=mock.codes.get(code);mock.codes.delete(code);
      const token="fixture_access_"+code;
      mock.access.set(token,user);
      return Response.json({access_token:token,refresh_token:"fixture_refresh_"+code,token_type:"Bearer",scope:"identify guilds.join"});
    }
    if(u.pathname==="/api/v10/users/@me") {
      const token=new Headers(options.headers).get("Authorization").slice(7);
      return Response.json(mock.access.get(token));
    }
    if(u.pathname==="/api/oauth2/token/revoke") {mock.revocations++;return new Response(null,{status:200});}
    if(u.pathname.includes("/members/")) {
      mock.joins++;
      return mock.joinStatus===204?new Response(null,{status:204}):Response.json({pending:mock.pending===true},{status:mock.joinStatus});
    }
    if(u.pathname.startsWith("/api/webhooks/")) {
      mock.logs++;
      assert.equal(u.searchParams.get("wait"),"true");
      const payload=JSON.parse(options.body);
      assert.deepEqual(payload.allowed_mentions,{parse:[]});
      return Response.json(mock.webhookStatus===200?{id:"111111111111111111"}:{code:50013},{status:mock.webhookStatus});
    }
    throw Error("Unmocked Discord route "+u.pathname);
  };
  async function req(path,{method="GET",body,token,cookie,headers={}}={}) {
    if(body!==undefined) headers={"Content-Type":"application/json",...headers};
    if(token)headers.Authorization="Bearer "+token;
    if(cookie)headers.Cookie=cookie;
    return worker.fetch(new Request(path.startsWith("https:")?path:ORIGIN+path,{method,headers,body:body===undefined?undefined:typeof body==="string"?body:JSON.stringify(body)}),env);
  }
  async function json(path,body,token) {
    const response=await req(path,{method:"POST",body,token});
    return {status:response.status,data:await response.json(),response};
  }
  async function begin({key=KEY,device=DEVICE}={}) {
    const verifier=random();
    const result=await json("/api/loader/start",{key,device_id:device,challenge:await challenge(verifier)});
    if(result.status!==200) return {...result,verifier,device};
    return {...result,...result.data,verifier,device};
  }
  function cookies(response) {
    return response.headers.getSetCookie().map(x=>x.split(";")[0]).filter(x=>x.split("=")[1]).join("; ");
  }
  async function browserStart(attempt,{join=false,legacyChallenge}={}) {
    const form=new URLSearchParams({consent:"yes",join:join?"yes":"no"});
    if(attempt)form.set("request",attempt.attempt_id);
    if(legacyChallenge)form.set("challenge",legacyChallenge);
    const response=await req("/auth/start",{method:"POST",body:form.toString(),headers:{Origin:ORIGIN,"Content-Type":"application/x-www-form-urlencoded"}});
    return {response,cookie:cookies(response),state:response.status===303?new URL(response.headers.get("Location")).searchParams.get("state"):null};
  }
  async function authorize(attempt,{user=OWNER,join=false,legacyChallenge,displayName="João FURIA",cancel=false}={}) {
    const start=await browserStart(attempt,{join,legacyChallenge});
    assert.equal(start.response.status,303,await start.response.clone().text());
    const code="oauth_code_"+random();
    mock.codes.set(code,{id:user,username:"furia_user",global_name:displayName,avatar:"a_123456789abcdef",discriminator:"0"});
    const response=await req("/discord/callback?"+new URLSearchParams(cancel?{state:start.state,error:"access_denied"}:{state:start.state,code,iss:"https://discord.com"}),{cookie:start.cookie});
    return {response,start,code,cookie:cookies(response)};
  }
  async function poll(a,overrides={}) {
    return json("/api/loader/poll",{attempt_id:a.attempt_id,verifier:a.verifier,device_id:a.device,...overrides});
  }
  async function approved(options={}) {
    const a=await begin(options);assert.equal(a.status,200);
    await authorize(a,options);
    const response=await poll(a);assert.equal(response.status,200,JSON.stringify(response.data));
    assert.equal(response.data.status,"approved");
    return {a,...response.data};
  }
  return {storage,object,env,mock,req,json,begin,authorize,poll,approved,browserStart,cookies};
}

const tests=[];
const test=(name,fn)=>tests.push([name,fn]);

test("key parser: exact whole-line match, ID strings, comments/BOM/CRLF",async()=>{
  const map=await parseKeyFile("\uFEFF# lista\r\n"+KEY+"\t"+OWNER+"\r\n\n");
  assert.deepEqual(map[await challenge(KEY)],{discord_id:OWNER,device_id:""});
  assert.equal(typeof map[await challenge(KEY)].discord_id,"string");
  for(const invalid of [KEY+" "+OWNER+" extra",KEY+" "+OWNER+"\n"+KEY+" "+OWNER,KEY+" "+OWNER+"\n"+KEY+" "+OTHER,"prefix "+KEY+" "+OWNER,"<html>error</html>"])
    await assert.rejects(()=>parseKeyFile(invalid),e=>e.code==="key_file_invalid");
  assert.deepEqual(await parseKeyFile("# disabled\n"),{});
});
test("health reports OAuth and loader binding independently",async()=>{
  const h=setup({binding:false});
  const result=await (await h.req("/health")).json();
  assert.equal(result.ready,true);assert.equal(result.loader_ready,false);assert.deepEqual(result.loader_missing,["FURIA_STORE"]);
  assert.equal((await h.begin()).status,503);
});
test("start checks the GitHub exact key before producing a browser URL",async()=>{
  const h=setup();
  const a=await h.begin();assert.equal(a.status,200);
  assert.match(a.attempt_id,/^[A-Za-z0-9_-]{43}$/);
  assert.equal(a.authorize_url,ORIGIN+"/auth?request="+a.attempt_id);
  assert.equal(a.expires_in,600);assert.equal(a.interval,3);
  assert.ok(!JSON.stringify(a.data).includes(KEY));assert.ok(!a.authorize_url.includes(DEVICE));
  assert.equal((await h.begin({key:KEY+"X"})).data.error,"invalid_key");
  assert.equal(h.mock.githubCalls,1);
  const page=await h.req(a.authorize_url);assert.equal(page.status,200);
  const text=await page.text();assert.ok(text.includes("Vincular Discord ao loader"));assert.ok(!text.includes(KEY));
});
test("pending poll is proof-bound and never returns an identity",async()=>{
  const h=setup(), a=await h.begin();
  assert.deepEqual((await h.poll(a)).data,{status:"pending"});
  const wrong=await h.poll(a,{verifier:random()});
  assert.equal(wrong.status,403);assert.equal(wrong.data.error,"invalid_proof");
  assert.ok(!JSON.stringify(wrong.data).includes(OWNER));
  assert.equal((await h.poll(a,{device_id:SECOND_DEVICE})).status,403);
});
test("complete OAuth binds verified Discord and produces only the paired loader session",async()=>{
  const h=setup(), a=await h.begin(), browser=await h.authorize(a);
  assert.equal(browser.response.status,303);
  const resultPage=await h.req("/auth/result",{cookie:browser.cookie});
  assert.equal(resultPage.status,200);assert.ok((await resultPage.text()).includes("Discord vinculado"));
  const result=await h.poll(a);assert.equal(result.data.status,"approved");
  assert.equal(result.data.profile.discord_id,OWNER);assert.equal(result.data.profile.display_name,"João FURIA");
  assert.equal(result.data.lease_seconds,90);assert.equal(result.data.license.product_id,"furia-samp");
  assert.equal(h.mock.revocations,1);assert.equal(h.mock.logs,1);assert.equal(h.mock.joins,0);
  const stored=JSON.stringify([...h.storage.data]);
  assert.ok(!stored.includes("fixture_access_"));assert.ok(!stored.includes("fixture_refresh_"));assert.ok(!stored.includes(KEY));
});
test("wrong Discord is denied before binding, optional join or webhook",async()=>{
  const h=setup(), a=await h.begin();await h.authorize(a,{user:OTHER,join:true});
  const result=await h.poll(a);assert.equal(result.status,403);assert.equal(result.data.error,"discord_mismatch");
  assert.equal(await h.storage.get("u:"+OWNER),undefined);assert.equal(await h.storage.get("u:"+OTHER),undefined);
  assert.equal(h.mock.joins,0);assert.equal(h.mock.logs,0);assert.equal(h.mock.revocations,1);
});
test("second computer is denied even with another key for the same Discord",async()=>{
  const h=setup({file:KEY+" "+OWNER+"\n"+OTHER_KEY+" "+OWNER});
  await h.approved();
  const second=await h.begin({key:OTHER_KEY,device:SECOND_DEVICE});await h.authorize(second);
  const result=await h.poll(second);assert.equal(result.status,403);assert.equal(result.data.error,"device_mismatch");
});
test("simultaneous first authorizations can bind only one PC",async()=>{
  const h=setup(), a=await h.begin(), b=await h.begin({device:SECOND_DEVICE});
  await Promise.all([h.authorize(a),h.authorize(b)]);
  const results=await Promise.all([h.poll(a),h.poll(b)]);
  assert.equal(results.filter(x=>x.status===200&&x.data.status==="approved").length,1);
  assert.equal(results.filter(x=>x.status===403&&x.data.error==="device_mismatch").length,1);
});
test("redeem retry returns the same token and never extends its lease",async()=>{
  const h=setup(), a=await h.begin();await h.authorize(a);
  const [one,two]=await Promise.all([h.poll(a),h.poll(a)]);
  assert.equal(one.data.session_token,two.data.session_token);
  tick(20);
  const later=await h.poll(a);assert.equal(later.data.session_token,one.data.session_token);assert.equal(later.data.lease_seconds,70);
});
test("new login on the same PC replaces the earlier session",async()=>{
  const h=setup(), one=await h.approved(), two=await h.approved();
  assert.notEqual(one.session_token,two.session_token);
  const old=await h.json("/api/loader/session",{device_id:DEVICE},one.session_token);
  assert.equal(old.status,401);
  assert.equal((await h.poll(one.a)).status,401);
  assert.equal((await h.json("/api/loader/session",{device_id:DEVICE},two.session_token)).data.lease_seconds,90);
});
test("heartbeat checks device, resets a live lease and cannot revive expiry",async()=>{
  const h=setup(), s=await h.approved();
  assert.equal((await h.json("/api/loader/session",{device_id:SECOND_DEVICE},s.session_token)).status,403);
  tick(60);
  const live=await h.json("/api/loader/session",{device_id:DEVICE},s.session_token);
  assert.equal(live.data.lease_seconds,90);
  tick(91);
  assert.equal((await h.json("/api/loader/session",{device_id:DEVICE},s.session_token)).status,401);
  assert.equal((await h.poll(s.a)).status,401);
});
test("removing a key is enforced after the bounded GitHub cache interval",async()=>{
  const h=setup(), s=await h.approved();
  h.mock.file="";
  for(let i=0;i<3;i++) {tick(30);assert.equal((await h.json("/api/loader/session",{device_id:DEVICE},s.session_token)).status,200);}
  tick(31);
  const result=await h.json("/api/loader/session",{device_id:DEVICE},s.session_token);
  assert.equal(result.status,403);assert.equal(result.data.error,"key_revoked");assert.equal(h.mock.githubCalls,2);
});
test("changing the key owner also revokes an active session",async()=>{
  const h=setup(), s=await h.approved();h.mock.file=KEY+" "+OTHER;
  for(let i=0;i<4;i++){tick(29);await h.json("/api/loader/session",{device_id:DEVICE},s.session_token);}
  tick(5);
  assert.equal((await h.json("/api/loader/session",{device_id:DEVICE},s.session_token)).data.error,"key_revoked");
});
test("logout works during a repository outage and keeps the device binding",async()=>{
  const h=setup(), s=await h.approved();h.mock.githubStatus=503;
  assert.equal((await h.json("/api/loader/logout",{device_id:DEVICE},s.session_token)).status,200);
  assert.equal((await h.json("/api/loader/session",{device_id:DEVICE},s.session_token)).status,401);
  assert.equal((await h.storage.get("u:"+OWNER)).device_id,DEVICE);
});
test("cancel pending and approved attempts; the latter revokes its session",async()=>{
  const h=setup(), a=await h.begin();
  const params={attempt_id:a.attempt_id,verifier:a.verifier,device_id:DEVICE};
  assert.equal((await h.json("/api/loader/cancel",params)).status,200);
  assert.equal((await h.poll(a)).data.error,"attempt_cancelled");
  const b=await h.approved();
  await h.json("/api/loader/cancel",{attempt_id:b.a.attempt_id,verifier:b.a.verifier,device_id:DEVICE});
  assert.equal((await h.json("/api/loader/session",{device_id:DEVICE},b.session_token)).status,401);
});
test("OAuth cancellation and callback replay cannot approve or replace identities",async()=>{
  const h=setup(), a=await h.begin();await h.authorize(a,{cancel:true});
  assert.equal((await h.poll(a)).data.error,"discord_denied");
  const b=await h.begin(), result=await h.authorize(b);
  const before=h.mock.revocations;
  const replay=await h.req("/discord/callback?"+new URLSearchParams({state:result.start.state,code:result.code}),{cookie:result.start.cookie});
  assert.equal(replay.status,303);assert.equal(h.mock.revocations,before);
  assert.equal((await h.poll(b)).data.status,"approved");
});
test("webhook failure is visible but is not a license authorization gate",async()=>{
  const h=setup({webhookStatus:500}), a=await h.begin(), auth=await h.authorize(a);
  assert.equal((await h.poll(a)).data.status,"approved");
  const page=await h.req("/auth/result",{cookie:auth.cookie});assert.ok((await page.text()).includes("registro no Discord falhou"));
});
test("optional server join stays explicit and supports already-member response",async()=>{
  const h=setup();h.mock.joinStatus=204;
  const a=await h.begin(), auth=await h.authorize(a,{join:true});
  assert.equal(h.mock.joins,1);assert.equal((await h.poll(a)).data.status,"approved");
  const page=await h.req("/auth/result",{cookie:auth.cookie});assert.ok((await page.text()).includes("já participa"));
});
test("large Unicode profile does not exceed the browser cookie limit",async()=>{
  const h=setup(), a=await h.begin(), auth=await h.authorize(a,{displayName:"🔥".repeat(100)});
  for(const cookie of auth.response.headers.getSetCookie())assert.ok(Buffer.byteLength(cookie)<4096);
  const page=await h.req("/auth/result",{cookie:auth.cookie});assert.equal(page.status,200);
});
test("standalone V3 browser authorization works with and without a DO binding",async()=>{
  for(const binding of [true,false]){
    const h=setup({binding}), auth=await h.authorize(null);
    assert.equal(auth.response.status,303);
    const page=await h.req("/auth/result",{cookie:auth.cookie});assert.equal(page.status,200);
    assert.ok((await page.text()).includes("Autorizado com sucesso"));
    assert.equal(await h.storage.get("u:"+OWNER),undefined);
  }
});
test("legacy /api/profile remains proof-bound identity only, not a loader session",async()=>{
  const h=setup(), verifier=random(), auth=await h.authorize(null,{legacyChallenge:await challenge(verifier)});
  const page=await (await h.req("/auth/result",{cookie:auth.cookie})).text();
  const match=/<textarea[^>]*>([^<]+)<\/textarea>/.exec(page);assert.ok(match);
  const result=await h.json("/api/profile",{ticket:match[1],verifier});
  assert.equal(result.data.authorized,true);assert.equal(result.data.discord_id,OWNER);assert.equal(result.data.session_token,undefined);
  assert.equal((await h.json("/api/profile",{ticket:match[1],verifier:random()})).status,401);
  assert.equal(await h.storage.get("u:"+OWNER),undefined);
});
test("owner reset requires a separate secret, invalidates old approval and allows a new PC",async()=>{
  const h=setup(), s=await h.approved();
  const stale=await h.begin();await h.authorize(stale);
  assert.equal((await h.json("/api/admin/device/reset",{discord_id:OWNER},s.session_token)).status,403);
  assert.equal((await h.json("/api/admin/device/reset",{discord_id:OWNER},h.env.ADMIN_TOKEN)).status,200);
  assert.equal((await h.json("/api/loader/session",{device_id:DEVICE},s.session_token)).status,401);
  assert.equal((await h.poll(stale)).data.error,"device_binding_reset");
  const replacement=await h.approved({device:SECOND_DEVICE});assert.ok(replacement.session_token);
});
test("GitHub source changes do not reuse an unexpired cache from another source",async()=>{
  const h=setup();await h.begin();h.env.KEYS_GITHUB_REF="another-branch";h.mock.file=OTHER_KEY+" "+OWNER;
  assert.equal((await h.begin()).data.error,"invalid_key");assert.equal(h.mock.githubCalls,2);
  assert.equal((await h.begin({key:OTHER_KEY})).status,200);
});
test("expired cache fails closed, upstream failures back off and a 304 refresh is honored",async()=>{
  const h=setup();await h.begin();tick(121);h.mock.githubStatus=503;
  assert.equal((await h.begin()).status,503);assert.equal((await h.begin()).status,503);assert.equal(h.mock.githubCalls,2);
  tick(16);h.mock.githubStatus=304;
  assert.equal((await h.begin()).status,200);assert.equal(h.mock.githubCalls,3);
});
test("private repository token is server-only and raw response redirects are rejected",async()=>{
  const h=setup();h.env.GITHUB_READ_TOKEN="fixture_github_read_only_token";
  const a=await h.begin();assert.equal(a.status,200);
  assert.equal(h.mock.fetches.find(x=>x.host==="api.github.com").headers.get("Authorization"),"Bearer fixture_github_read_only_token");
  assert.ok(!JSON.stringify(a.data).includes(h.env.GITHUB_READ_TOKEN));
  tick(121);h.mock.githubStatus=302;
  assert.equal((await h.begin()).status,503);
});
test("public mode follows raw HEAD and ignores a stale or malformed token",async()=>{
  const h=setup();h.env.KEYS_GITHUB_ACCESS="public";h.env.GITHUB_READ_TOKEN="Bearer old token\n";h.mock.rawStatus=200;
  const a=await h.begin();assert.equal(a.status,200);assert.equal(h.mock.githubCalls,0);assert.equal(h.mock.rawCalls,1);
  const raw=h.mock.fetches.find(x=>x.host==="raw.githubusercontent.com");
  assert.equal(raw.path,"/jpvendasstore-byte/furia-menu-vip/HEAD/furiamenusamp.txt");
  assert.equal(raw.headers.get("Authorization"),null);
  const health=await (await h.req("/health")).json();assert.equal(health.version,"7.0-r3");assert.equal(health.keys_access,"public");assert.equal(health.checks,"configuration_only");
  assert.ok(!JSON.stringify(a.data).includes(h.env.GITHUB_READ_TOKEN));
});
test("auto mode can read a public repository after an expired PAT without forwarding it",async()=>{
  const h=setup();h.env.GITHUB_READ_TOKEN="fixture_expired_token";h.mock.githubStatus=401;h.mock.rawStatus=200;
  assert.equal((await h.begin()).status,200);assert.equal(h.mock.githubCalls,1);assert.equal(h.mock.rawCalls,1);
  const api=h.mock.fetches.find(x=>x.host==="api.github.com"),raw=h.mock.fetches.find(x=>x.host==="raw.githubusercontent.com");
  assert.equal(api.headers.get("Authorization"),"Bearer "+h.env.GITHUB_READ_TOKEN);assert.equal(raw.headers.get("Authorization"),null);
  assert.ok(!(await h.storage.get("keys-cache")).source.includes(h.env.GITHUB_READ_TOKEN));
});
test("private mode requires a token and never falls back to public data",async()=>{
  const h=setup();h.env.KEYS_GITHUB_ACCESS="private";h.mock.rawStatus=200;
  assert.equal((await h.begin()).data.error,"key_source_credentials_missing");assert.equal(h.mock.fetches.length,0);
  let health=await (await h.req("/health")).json();assert.equal(health.loader_ready,false);assert.ok(health.loader_missing.includes("GITHUB_READ_TOKEN"));
  h.env.GITHUB_READ_TOKEN="fixture_private_token";h.mock.githubStatus=404;
  const missing=await h.begin();assert.equal(missing.status,503);assert.equal(missing.data.error,"key_source_not_found");assert.equal(h.mock.rawCalls,0);
});
test("rate-limited API uses public fallback and honors its separate retry deadline",async()=>{
  const h=setup();h.mock.githubStatus=403;h.mock.githubHeaders={"X-RateLimit-Remaining":"0","X-RateLimit-Reset":String(Math.floor(clock/1000)+900)};h.mock.rawStatus=200;
  assert.equal((await h.begin()).status,200);assert.equal(h.mock.githubCalls,1);
  tick(121);h.mock.rawStatus=304;
  assert.equal((await h.begin()).status,200);assert.equal(h.mock.githubCalls,1);assert.equal(h.mock.rawCalls,2);
  const raws=h.mock.fetches.filter(x=>x.host==="raw.githubusercontent.com");
  assert.equal(raws[0].headers.get("If-None-Match"),null);assert.equal(raws[1].headers.get("If-None-Match"),h.mock.rawEtag);assert.notEqual(raws[0].search,raws[1].search);
  tick(901);h.mock.githubStatus=200;h.mock.githubHeaders={};
  assert.equal((await h.begin()).status,200);assert.equal(h.mock.githubCalls,2);
  assert.equal(h.mock.fetches.filter(x=>x.host==="api.github.com").at(-1).headers.get("If-None-Match"),null);
});
test("private rate limit backoff respects Retry-After and distinguishes forbidden access",async()=>{
  const h=setup();h.env.KEYS_GITHUB_ACCESS="private";h.env.GITHUB_READ_TOKEN="fixture_private_token";h.mock.githubStatus=429;h.mock.githubHeaders={"Retry-After":"60"};
  assert.equal((await h.begin()).data.error,"key_source_rate_limited");tick(16);
  assert.equal((await h.begin()).data.error,"key_source_rate_limited");assert.equal(h.mock.githubCalls,1);assert.equal(h.mock.rawCalls,0);
  tick(45);h.mock.githubStatus=403;h.mock.githubHeaders={};
  assert.equal((await h.begin()).data.error,"key_source_forbidden");assert.equal(h.mock.githubCalls,2);
});
test("401, network failures and timeouts return specific safe diagnostics",async()=>{
  const h=setup();h.env.KEYS_GITHUB_ACCESS="private";h.env.GITHUB_READ_TOKEN="fixture_private_token";h.mock.githubStatus=401;
  let result=await h.begin();assert.equal(result.data.error,"key_source_credentials_invalid");assert.ok(!JSON.stringify(result.data).includes(h.env.GITHUB_READ_TOKEN));
  tick(16);h.mock.githubStatus=200;h.mock.githubError=new TypeError("fixture network details must not be shown");
  result=await h.begin();assert.equal(result.data.error,"key_source_network");assert.ok(!result.data.message.includes("fixture"));
  tick(16);h.mock.githubError=Object.assign(new Error("fixture timeout details"),{name:"AbortError"});
  assert.equal((await h.begin()).data.error,"key_source_timeout");
});
test("public expired cache fails closed on outage and honors subsequent key removal",async()=>{
  const h=setup();h.env.KEYS_GITHUB_ACCESS="public";h.mock.rawStatus=200;const session=await h.approved();
  for(let i=0;i<3;i++){tick(30);assert.equal((await h.json("/api/loader/session",{device_id:DEVICE},session.session_token)).status,200);}
  tick(31);h.mock.rawStatus=503;
  const failed=await h.json("/api/loader/session",{device_id:DEVICE},session.session_token);assert.equal(failed.status,503);assert.equal(failed.data.error,"key_source_unavailable");
  assert.equal((await h.begin()).status,503);assert.equal(h.mock.rawCalls,2);
  tick(16);h.mock.rawStatus=200;h.mock.rawFile="";
  assert.equal((await h.json("/api/loader/session",{device_id:DEVICE},session.session_token)).data.error,"key_revoked");
});
test("malformed or oversized successful responses cannot activate a public fallback",async()=>{
  const h=setup({file:"<html>not a key list</html>"});h.mock.rawStatus=200;h.mock.rawFile=KEY+" "+OWNER;
  assert.equal((await h.begin()).data.error,"key_file_invalid");assert.equal(h.mock.rawCalls,0);
  const next=setup();next.env.KEYS_GITHUB_ACCESS="public";next.mock.rawStatus=200;next.mock.rawFile="#"+"x".repeat(1024*1024);
  assert.equal((await next.begin()).data.error,"key_file_too_large");assert.equal(await next.storage.get("keys-cache"),undefined);
  tick(16);next.mock.rawFile=new Uint8Array([255]);
  assert.equal((await next.begin()).data.error,"key_file_invalid");
});
test("an oversized response remains rejected even when stream cleanup fails",async()=>{
  for(const declared of [true,false]) {
    const h=setup();h.mock.rawStatus=200;h.mock.rawFile=KEY+" "+OWNER;
    h.mock.githubHeaders=declared?{"Content-Length":String(1024*1024+1)}:{};
    h.mock.file=new ReadableStream({
      start(controller){if(!declared)controller.enqueue(new Uint8Array(1024*1024+1));},
      cancel(){throw new TypeError("fixture cleanup failure");}
    });
    assert.equal((await h.begin()).data.error,"key_file_too_large");assert.equal(h.mock.rawCalls,0);
  }
});
test("a failed response stream can recover publicly while invalid UTF-8 cannot",async()=>{
  const h=setup();h.mock.file=new ReadableStream({start(controller){controller.error(new TypeError("fixture body connection failure"));}});h.mock.rawStatus=200;h.mock.rawFile=KEY+" "+OWNER;
  assert.equal((await h.begin()).status,200);assert.equal(h.mock.githubCalls,1);assert.equal(h.mock.rawCalls,1);
  const broken=setup();broken.mock.file=new Uint8Array([255]);broken.mock.rawStatus=200;broken.mock.rawFile=KEY+" "+OWNER;
  assert.equal((await broken.begin()).data.error,"key_file_invalid");assert.equal(broken.mock.rawCalls,0);
});
test("cache and ETag never cross public/private mode, ref, credential or transport changes",async()=>{
  const h=setup();h.env.KEYS_GITHUB_ACCESS="public";h.mock.rawStatus=200;assert.equal((await h.begin()).status,200);
  h.env.KEYS_GITHUB_REF="release-v2";h.mock.rawFile=OTHER_KEY+" "+OWNER;
  assert.equal((await h.begin()).data.error,"invalid_key");assert.ok(h.mock.fetches.at(-1).path.includes("/release-v2/"));assert.equal(h.mock.fetches.at(-1).headers.get("If-None-Match"),null);
  h.env.KEYS_GITHUB_ACCESS="private";h.env.GITHUB_READ_TOKEN="fixture_token_one";h.mock.file=OTHER_KEY+" "+OWNER;
  assert.equal((await h.begin()).data.error,"invalid_key");assert.equal(h.mock.githubCalls,1);assert.equal(h.mock.fetches.at(-1).headers.get("If-None-Match"),null);
  h.env.GITHUB_READ_TOKEN="fixture_token_two";assert.equal((await h.begin({key:OTHER_KEY})).status,200);assert.equal(h.mock.githubCalls,2);assert.equal(h.mock.fetches.at(-1).headers.get("If-None-Match"),null);
});
test("raw redirects and unbacked 304 responses are rejected without following locations",async()=>{
  const h=setup();h.env.KEYS_GITHUB_ACCESS="public";h.mock.rawStatus=302;h.mock.rawHeaders={Location:"https://untrusted.invalid/keys"};
  assert.equal((await h.begin()).data.error,"key_source_redirect");assert.equal(h.mock.fetches.length,1);
  tick(16);h.mock.rawStatus=304;h.mock.rawHeaders={};
  assert.equal((await h.begin()).data.error,"key_source_response_invalid");assert.equal(await h.storage.get("keys-cache"),undefined);
});
test("large 3,000-key fixture fits the SQLite-backed DO and exact matching still works",async()=>{
  const lines=Array.from({length:3000},(_,i)=>"FURIA-TESTKEY-"+String(i).padStart(8,"0")+" "+OWNER);
  const h=setup({file:lines.join("\n")});
  assert.equal((await h.begin({key:"FURIA-TESTKEY-00002999"})).status,200);
  const cache=await h.storage.get("keys-cache");assert.equal(Object.keys(cache.entries).length,3000);
  assert.ok(Buffer.byteLength(JSON.stringify(cache))<8*1024*1024);
});
test("malformed, oversized, invalid-origin and missing-token API requests fail clearly",async()=>{
  const h=setup();
  assert.equal((await h.req("/api/loader/start",{method:"POST",body:"{}",headers:{"Content-Type":"text/plain"}})).status,415);
  assert.equal((await h.req("/api/loader/start",{method:"POST",body:"x".repeat(9000)})).status,413);
  assert.equal((await h.req("/api/loader/start",{method:"POST",body:{},headers:{Origin:"https://foreign.example"}})).status,403);
  assert.equal((await h.json("/api/loader/session",{device_id:DEVICE})).status,401);
  assert.equal((await h.req("/api/loader/start")).status,405);
  assert.equal((await h.req("https://wrong.example/api/loader/start",{method:"POST",body:{}})).status,503);
});
test("start rate limit and TTL cleanup bound temporary records",async()=>{
  const h=setup(), first=await h.begin();
  for(let i=1;i<20;i++)assert.equal((await h.begin()).status,200);
  assert.equal((await h.begin()).status,429);
  tick(700);
  assert.equal((await h.poll(first)).status,410);
  h.storage.when=null;await h.object.alarm();
  assert.equal([...h.storage.data.keys()].filter(k=>k.startsWith("a:")).length,0);
  assert.equal([...h.storage.data.keys()].filter(k=>k.startsWith("rate:")).length,0);
});

test("HWID parser normalizes hex, inherits pins across keys and rejects conflicting account pins",async()=>{
  const entries=await parseKeyFile(KEY+" "+OWNER+" "+DEVICE.toUpperCase()+"\n"+OTHER_KEY+" "+OWNER);
  assert.deepEqual(entries[await challenge(KEY)],{discord_id:OWNER,device_id:DEVICE});
  assert.deepEqual(entries[await challenge(OTHER_KEY)],{discord_id:OWNER,device_id:DEVICE});
  for(const file of [KEY+" "+OWNER+" "+DEVICE+" extra",KEY+" "+OWNER+" "+"z".repeat(64),
      KEY+" "+OWNER+" "+DEVICE+"\n"+OTHER_KEY+" "+OWNER+" "+SECOND_DEVICE])
    await assert.rejects(()=>parseKeyFile(file),error=>error.code==="key_file_invalid");
});
test("repository mode requires its server-only write secret and reports readiness accurately",async()=>{
  const h=setup({repository:true});delete h.env.GITHUB_WRITE_TOKEN;
  assert.equal((await h.begin()).data.error,"hwid_write_not_configured");assert.equal(h.mock.fetches.length,0);
  const health=await (await h.req("/health")).json();
  assert.equal(health.loader_ready,false);assert.equal(health.hwid_mode,"repository");assert.ok(health.loader_missing.includes("GITHUB_WRITE_TOKEN"));
  h.env.GITHUB_WRITE_TOKEN="fixture_restored_write_token";h.env.KEYS_HWID_MODE="unknown";
  assert.equal((await h.begin()).data.error,"hwid_mode_invalid");
});
test("only verified Discord authorization pins all its keys; comments, BOM, CRLF and other accounts survive",async()=>{
  const unrelated="FURIA-UNRELATED-TEST-KEY";
  const before="\uFEFF# lista de clientes\r\n\t"+KEY+"\t"+OWNER+"  \r\n"+OTHER_KEY+" "+OWNER+"\r\n"+unrelated+" "+OTHER+"\r\n";
  const h=setup({repository:true,file:before}),a=await h.begin();
  assert.equal(a.status,200);assert.equal(h.mock.putCalls,0);assert.equal(h.mock.metadataCalls,0);
  await h.authorize(a);
  const result=await h.poll(a);assert.equal(result.data.status,"approved");assert.equal(h.mock.putCalls,1);
  const expected="\uFEFF# lista de clientes\r\n\t"+KEY+"\t"+OWNER+" "+DEVICE+"  \r\n"+OTHER_KEY+" "+OWNER+" "+DEVICE+"\r\n"+unrelated+" "+OTHER+"\r\n";
  assert.equal(h.mock.file,expected);assert.equal(h.mock.rawCalls,0);
  assert.ok(!JSON.stringify(result.data).includes(h.env.GITHUB_WRITE_TOKEN));
  assert.ok(!JSON.stringify([...h.storage.data]).includes(h.env.GITHUB_WRITE_TOKEN));
  assert.ok(!JSON.stringify([...h.storage.data]).includes(KEY));
  const wrong=await h.begin({key:unrelated});await h.authorize(wrong,{user:OWNER});
  assert.equal((await h.poll(wrong)).data.error,"discord_mismatch");assert.equal(h.mock.putCalls,1);
});
test("repository pins survive local binding loss and an alternate key cannot open another PC",async()=>{
  const h=setup({repository:true,file:KEY+" "+OWNER+"\n"+OTHER_KEY+" "+OWNER});
  await h.approved();await h.storage.delete("u:"+OWNER);
  const rejected=await h.begin({key:OTHER_KEY,device:SECOND_DEVICE});
  assert.equal(rejected.status,403);assert.equal(rejected.data.error,"device_mismatch");
  assert.equal(h.mock.putCalls,1);
  const valid=await h.approved({key:OTHER_KEY});assert.ok(valid.session_token);assert.equal(h.mock.putCalls,1);
});
test("storage migration respects an explicit repository HWID without issuing a write",async()=>{
  const h=setup({file:KEY+" "+OWNER+" "+DEVICE+"\n"+OTHER_KEY+" "+OWNER});
  assert.equal((await h.begin({key:OTHER_KEY,device:SECOND_DEVICE})).data.error,"device_mismatch");
  assert.ok((await h.approved()).session_token);assert.equal(h.mock.putCalls,0);
  assert.equal((await h.json("/api/admin/device/reset",{discord_id:OWNER},h.env.ADMIN_TOKEN)).data.error,"repository_reset_required");
});
test("enabling repository mode preserves a pre-existing DO device before any pin write",async()=>{
  const h=setup();await h.approved();
  h.env.KEYS_HWID_MODE="repository";h.env.GITHUB_WRITE_TOKEN="fixture_upgrade_write_token";
  const wrong=await h.begin({device:SECOND_DEVICE});await h.authorize(wrong);
  assert.equal((await h.poll(wrong)).data.error,"device_mismatch");assert.equal(h.mock.putCalls,0);
  assert.ok((await h.approved()).session_token);assert.equal(h.mock.putCalls,1);
  assert.equal((await h.storage.get("u:"+OWNER)).device_id,DEVICE);
});
test("SHA conflicts retry from fresh contents and preserve concurrent edits on the selected branch",async()=>{
  const h=setup({repository:true});h.env.KEYS_GITHUB_REF="license-branch";
  h.mock.conflicts=1;h.mock.onConflict=async()=>{h.mock.file+="\n# concurrent admin note\nFURIA-OTHER-CUSTOMER-KEY "+OTHER;};
  const s=await h.approved();assert.ok(s.session_token);
  assert.equal(h.mock.putCalls,2);assert.equal(h.mock.metadataCalls,2);
  assert.equal(h.mock.file,KEY+" "+OWNER+" "+DEVICE+"\n# concurrent admin note\nFURIA-OTHER-CUSTOMER-KEY "+OTHER);
});
test("a competing pin discovered after a SHA conflict is never overwritten",async()=>{
  const h=setup({repository:true});h.mock.conflicts=1;
  h.mock.onConflict=async()=>{h.mock.file=KEY+" "+OWNER+" "+SECOND_DEVICE;};
  const a=await h.begin();await h.authorize(a);
  assert.notEqual((await h.poll(a)).data.status,"approved");
  assert.equal(h.mock.putCalls,1);assert.equal(h.mock.file,KEY+" "+OWNER+" "+SECOND_DEVICE);
  assert.equal([...h.storage.data.keys()].filter(key=>key.startsWith("s:")).length,0);
});
test("write failure and an exhausted conflict budget never issue a menu session",async()=>{
  for(const scenario of ["forbidden","conflict"]){
    const h=setup({repository:true});if(scenario==="forbidden")h.mock.putStatus=403;else h.mock.conflicts=10;
    const a=await h.begin(),browser=await h.authorize(a),result=await h.poll(a);
    assert.notEqual(result.data.status,"approved");assert.equal(result.data.session_token,undefined);
    const page=await (await h.req("/auth/result",{cookie:browser.cookie})).text();
    assert.ok(!page.includes(h.env.GITHUB_WRITE_TOKEN));assert.ok(!page.includes("fixture secret"));
    assert.equal([...h.storage.data.keys()].filter(key=>key.startsWith("s:")).length,0);
    assert.equal(h.mock.putCalls,scenario==="conflict"?3:1);
  }
});
test("an uncertain response after a committed pin stays blocked and a fresh authorization recovers idempotently",async()=>{
  const h=setup({repository:true});h.mock.afterCommitError=new TypeError("fixture disconnected after GitHub commit");
  const a=await h.begin();await h.authorize(a);assert.notEqual((await h.poll(a)).data.status,"approved");
  assert.equal(h.mock.file,KEY+" "+OWNER+" "+DEVICE);
  h.mock.afterCommitError=null;
  assert.ok((await h.approved()).session_token);assert.equal(h.mock.putCalls,1);
});
test("simultaneous repository first authorizations bind only one PC",async()=>{
  const h=setup({repository:true}),a=await h.begin(),b=await h.begin({device:SECOND_DEVICE});
  await Promise.all([h.authorize(a),h.authorize(b)]);
  const results=await Promise.all([h.poll(a),h.poll(b)]);
  assert.equal(results.filter(result=>result.data.status==="approved").length,1);
  assert.equal(results.filter(result=>result.data.error==="device_mismatch").length,1);
  assert.equal(h.mock.putCalls,1);
});
test("manual pin changes revoke a live lease after cache refresh and cannot revive expiry",async()=>{
  const h=setup({repository:true}),s=await h.approved();
  h.mock.file=KEY+" "+OWNER+" "+SECOND_DEVICE;
  for(let i=0;i<4;i++){tick(29);assert.equal((await h.json("/api/loader/session",{device_id:DEVICE},s.session_token)).status,200);}
  tick(5);
  assert.equal((await h.json("/api/loader/session",{device_id:DEVICE},s.session_token)).data.error,"device_mismatch");
  assert.equal((await h.json("/api/loader/session",{device_id:DEVICE},s.session_token)).data.error,"session_expired");
});
test("repository reset clears all account pins with SHA and revokes sessions before admitting the new PC",async()=>{
  const h=setup({repository:true,file:KEY+" "+OWNER+"\n"+OTHER_KEY+" "+OWNER+"\nFURIA-OTHER-KEEP-KEY "+OTHER+" "+SECOND_DEVICE});
  const s=await h.approved(),old=await h.begin();await h.authorize(old);
  const reset=await h.json("/api/admin/device/reset",{discord_id:OWNER},h.env.ADMIN_TOKEN);
  assert.equal(reset.status,200);
  assert.equal(h.mock.file,KEY+" "+OWNER+"\n"+OTHER_KEY+" "+OWNER+"\nFURIA-OTHER-KEEP-KEY "+OTHER+" "+SECOND_DEVICE);
  assert.equal((await h.json("/api/loader/session",{device_id:DEVICE},s.session_token)).status,401);
  assert.equal((await h.poll(old)).status,403);
  assert.ok((await h.approved({device:SECOND_DEVICE})).session_token);
  assert.equal((await h.storage.get("u:"+OWNER)).device_id,SECOND_DEVICE);
});
test("partial reset stays locked, can be retried, and never silently clears only one side",async()=>{
  const h=setup({repository:true}),s=await h.approved();h.mock.putStatus=403;
  assert.equal((await h.json("/api/admin/device/reset",{discord_id:OWNER},h.env.ADMIN_TOKEN)).status,503);
  const account=await h.storage.get("u:"+OWNER);assert.equal(account.reset_pending,true);assert.equal(account.device_id,DEVICE);
  assert.equal((await h.json("/api/loader/session",{device_id:DEVICE},s.session_token)).status,401);
  const a=await h.begin();await h.authorize(a);assert.equal((await h.poll(a)).data.error,"device_reset_pending");
  h.mock.putStatus=200;
  assert.equal((await h.json("/api/admin/device/reset",{discord_id:OWNER},h.env.ADMIN_TOKEN)).status,200);
  assert.ok((await h.approved({device:SECOND_DEVICE})).session_token);
});
test("separate DO instances racing on the same file cannot overwrite another first binding",async()=>{
  const h=setup({repository:true});
  const second=new FuriaAuthStore({storage:new Storage()},h.env);
  async function prepared(object,device){
    const start=await object.start({key:KEY,device_id:device,challenge:await challenge(random())});
    const state=random();await object.browserStart({attempt_id:start.attempt_id,state_hash:state});
    await object.browserClaim({attempt_id:start.attempt_id,state_hash:state});
    return {object,input:{attempt_id:start.attempt_id,state_hash:state,profile:{discord_id:OWNER,username:"fixture",display_name:"Fixture",avatar_url:"https://cdn.discordapp.com/embed/avatars/0.png"}}};
  }
  const one=await prepared(h.object,DEVICE),two=await prepared(second,SECOND_DEVICE);
  const results=await Promise.allSettled([one.object.approve(one.input),two.object.approve(two.input)]);
  assert.equal(results.filter(result=>result.status==="fulfilled").length,1);
  assert.equal(results.filter(result=>result.status==="rejected"&&result.reason.code==="device_mismatch").length,1);
  assert.ok(h.mock.file===KEY+" "+OWNER+" "+DEVICE||h.mock.file===KEY+" "+OWNER+" "+SECOND_DEVICE);
});
test("an old in-flight read cannot overwrite the freshly committed HWID cache",async()=>{
  const h=setup({repository:true}),originalFetch=globalThis.fetch;
  let release,started;
  const waiting=new Promise(resolve=>{started=resolve;});
  const held=new Promise(resolve=>{release=resolve;});
  let delayed=false;
  globalThis.fetch=async(url,options={})=>{
    if(!delayed && new URL(url).host==="api.github.com" && new Headers(options.headers).get("Accept")==="application/vnd.github.raw+json"){
      delayed=true;started();await held;
      return new Response(KEY+" "+OWNER,{headers:{ETag:'"old-unbound"'}});
    }
    return originalFetch(url,options);
  };
  try {
    const oldRead=h.object.keys();await waiting;
    await h.object.changeRepositoryPin({owner:OWNER,device:DEVICE,keyHash:await challenge(KEY)});
    release();const entries=await oldRead;
    assert.equal(entries[await challenge(KEY)].device_id,DEVICE);
    assert.equal((await h.storage.get("keys-cache")).entries[await challenge(KEY)].device_id,DEVICE);
  } finally {release();globalThis.fetch=originalFetch;}
});
test("removing the required repository pin revokes rather than falling back to a local-only binding",async()=>{
  const h=setup({repository:true}),s=await h.approved();h.mock.file=KEY+" "+OWNER;
  for(let i=0;i<4;i++){tick(29);assert.equal((await h.json("/api/loader/session",{device_id:DEVICE},s.session_token)).status,200);}
  tick(5);const result=await h.json("/api/loader/session",{device_id:DEVICE},s.session_token);
  assert.equal(result.data.error,"device_binding_missing");assert.equal(result.data.lease_seconds,undefined);
});
test("reset invalidates OAuth attempts opened before it, even before the first account binding",async()=>{
  for(const previouslyBound of [false,true]) {
    const h=setup({repository:true});if(previouslyBound)await h.approved();
    const stale=await h.begin();
    assert.equal((await h.json("/api/admin/device/reset",{discord_id:OWNER},h.env.ADMIN_TOKEN)).status,200);
    const writes=h.mock.putCalls;await h.authorize(stale);
    assert.equal((await h.poll(stale)).data.error,"device_binding_reset");assert.equal(h.mock.putCalls,writes);
    assert.ok((await h.approved({device:SECOND_DEVICE})).session_token);
  }
});

let failures=0;
for(const [name,fn] of tests) {
  try { await fn(); console.log("PASS",name); }
  catch(e) {failures++;console.error("FAIL",name);console.error(e.stack);}
}
console.log(`${tests.length-failures}/${tests.length} tests passed; all network calls mocked.`);
if(failures)process.exitCode=1;
