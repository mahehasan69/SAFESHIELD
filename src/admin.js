const HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store"
};

function reply(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), { status, headers: { ...HEADERS, ...extra } });
}
function cookie(value, maxAge) {
  return `safeshield_admin=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}
function bytesToHex(bytes) {
  return [...new Uint8Array(bytes)].map(x => x.toString(16).padStart(2, "0")).join("");
}
async function sign(value, secret) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return bytesToHex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value)));
}
function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
async function session(request, env) {
  if (!env.ADMIN_SESSION_SECRET) return false;
  const raw = request.headers.get("Cookie") || "";
  const match = raw.split(";").map(x => x.trim()).find(x => x.startsWith("safeshield_admin="));
  if (!match) return false;
  const token = decodeURIComponent(match.slice("safeshield_admin=".length));
  const [expires, nonce, signature] = token.split(".");
  if (!expires || !nonce || !signature || !/^\d+$/.test(expires) || Number(expires) < Date.now()) return false;
  return safeEqual(signature, await sign(expires + "." + nonce, env.ADMIN_SESSION_SECRET));
}
function html() {
 return new Response(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#0b1017"><title>SAFESHIELD · Command</title>
<style>
:root{color-scheme:dark;--bg:#0b1017;--panel:#111a24;--panel2:#162330;--line:#263747;--text:#edf4f7;--muted:#9aadb9;--mint:#73e0c0;--red:#ff8585;--amber:#f3c879}*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at 15% -20%,#183c3b 0,transparent 42%),var(--bg);color:var(--text);font:15px/1.5 Inter,ui-sans-serif,system-ui,sans-serif}button,input{font:inherit}button{cursor:pointer;border:1px solid var(--line);border-radius:10px;background:var(--panel2);color:var(--text);padding:10px 14px}button.primary{background:var(--mint);color:#071712;border-color:var(--mint);font-weight:700}button.danger{color:var(--red)}button:disabled{opacity:.5;cursor:not-allowed}.shell{max-width:1180px;margin:auto;padding:24px}.top{display:flex;justify-content:space-between;align-items:center;gap:16px;margin-bottom:28px}.brand{display:flex;align-items:center;gap:12px}.mark{width:42px;height:42px;border-radius:13px;background:#183b39;display:grid;place-items:center;color:var(--mint);font-weight:900;font-size:20px}.eyebrow{color:var(--mint);font-size:11px;letter-spacing:.16em;font-weight:800}.muted{color:var(--muted)}h1{font-size:25px;margin:0}h2{font-size:17px;margin:0 0 14px}.grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:13px;margin:22px 0}.card{background:linear-gradient(145deg,#14212c,#101720);border:1px solid var(--line);border-radius:16px;padding:18px;min-width:0}.metric{font-size:30px;font-weight:750;letter-spacing:-.04em;margin-top:8px}.label{color:var(--muted);font-size:13px}.tabs{display:flex;gap:8px;flex-wrap:wrap;margin:22px 0}.tabs button.active{border-color:var(--mint);color:var(--mint);background:#15312e}.panel{display:none}.panel.active{display:block}.item{border-top:1px solid var(--line);padding:15px 0;display:flex;justify-content:space-between;gap:18px;align-items:flex-start}.item:first-of-type{border-top:0}.itemmain{min-width:0;overflow-wrap:anywhere}.itemtitle{font-weight:700}.pill{display:inline-block;border:1px solid var(--line);border-radius:99px;padding:3px 9px;font-size:11px;color:var(--amber);margin:5px 0}.actions{display:flex;gap:7px;flex-wrap:wrap;margin-top:10px}.actions button{font-size:13px;padding:7px 10px}.login{max-width:410px;margin:12vh auto;padding:28px}.login input{width:100%;padding:13px;border-radius:10px;border:1px solid var(--line);background:#0b121a;color:var(--text);margin:12px 0}.notice{color:var(--muted);font-size:13px;margin-top:12px}.empty{padding:26px 0;color:var(--muted)}.error{color:var(--red)}.bar{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px}@media(max-width:760px){.shell{padding:16px}.grid{grid-template-columns:repeat(2,minmax(0,1fr))}.item{display:block}.item>.actions{margin-top:12px}.top{align-items:flex-start}.metric{font-size:26px}}@media(max-width:380px){.grid{grid-template-columns:1fr 1fr}.card{padding:13px}}
</style></head><body><main class="shell"><section id="login" class="card login"><div class="brand"><div class="mark">S</div><div><div class="eyebrow">SAFESHIELD</div><h1>Admin sign in</h1></div></div><p class="muted">Private reviewer access. Your password is checked by the SAFESHIELD Worker.</p><form id="loginForm"><input id="password" type="password" autocomplete="current-password" placeholder="Admin password" required minlength="12"><button class="primary" style="width:100%">Sign in securely</button></form><div id="loginError" class="notice"></div></section>
<section id="app" hidden><header class="top"><div class="brand"><div class="mark">S</div><div><div class="eyebrow">SAFESHIELD / COMMAND</div><h1>Safety operations</h1><div class="muted" style="font-size:12px">Evidence-led review · Human approval required</div></div></div><button id="logout">Sign out</button></header>
<div class="grid">
<article class="card"><div class="label">Total evidence received</div><div class="metric" id="totalEvidence">—</div></article>
<article class="card"><div class="label">Pending review</div><div class="metric" id="pending">—</div></article>
<article class="card"><div class="label">Dismissed evidence</div><div class="metric" id="dismissed">—</div></article>
<article class="card"><div class="label">Approved report drafts</div><div class="metric" id="approved">—</div></article>
<article class="card"><div class="label">Rejected reports</div><div class="metric" id="rejectedReports">—</div></article>
<article class="card"><div class="label">Submitted reports</div><div class="metric" id="submitted">—</div></article>
<article class="card"><div class="label">Acknowledged reports</div><div class="metric" id="acknowledged">—</div></article>
<article class="card"><div class="label">Total reports</div><div class="metric" id="totalReports">—</div></article>
</div>
<div class="bar"><div><div class="eyebrow">OVERVIEW</div><div class="muted" id="updated">Loading statistics…</div></div><button id="refresh">↻ Refresh</button></div>
<nav class="tabs"><button class="active" data-tab="evidence">Evidence inbox</button><button data-tab="history">Evidence history</button><button data-tab="reports">Reports</button><button data-tab="activity">Activity log</button></nav>
<section class="card panel active" id="evidence"><h2>Evidence awaiting review</h2><div id="evidenceList" class="muted">Loading…</div></section>
<section class="card panel" id="history"><h2>Evidence history & source trail</h2><div class="muted" style="margin-bottom:12px">Reference completeness is not proof of a policy violation. Only metadata and review events are stored.</div><div id="historyList" class="muted">Loading…</div></section>
<section class="card panel" id="reports"><h2>Report tracking</h2><div id="reportList" class="muted">Loading…</div></section>
<section class="card panel" id="activity"><h2>Recent audit activity</h2><div id="activityList" class="muted">Loading…</div></section>
<p class="notice">Coverage is limited to submitted public message references and authorized new-post references. SAFESHIELD does not crawl channel history, download media, determine guilt, or submit reports automatically. Telegram decides enforcement independently.</p></section></main>
<script>
const $=id=>document.getElementById(id);let loaded=false;
async function api(path,opts={}){const r=await fetch('/api/admin'+path,{...opts,headers:{'content-type':'application/json',...(opts.headers||{})}});const d=await r.json().catch(()=>({error:'Invalid server response'}));if(!r.ok)throw Error(d.error||'Request failed');return d}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function showApp(){ $('login').hidden=true;$('app').hidden=false;loadAll()}
function item(title,sub,status,actions=''){return '<div class="item"><div class="itemmain"><div class="itemtitle">'+esc(title)+'</div><div class="muted">'+esc(sub)+'</div><span class="pill">'+esc(status)+'</span></div><div class="actions">'+actions+'</div></div>'}
async function loadAll(){try{const [s,e,r,a,h]=await Promise.all([api('/stats'),api('/evidence'),api('/reports'),api('/activity'),api('/evidence-history')]);$('totalEvidence').textContent=s.totalEvidence;$('pending').textContent=s.pending;$('dismissed').textContent=s.dismissed;$('approved').textContent=s.approved;$('rejectedReports').textContent=s.rejectedReports;$('submitted').textContent=s.submitted;$('acknowledged').textContent=s.acknowledged;$('totalReports').textContent=s.totalReports;$('updated') .textContent='Updated '+new Date().toLocaleTimeString()+' · '+s.totalEvidence+' submitted references';
$('evidenceList').innerHTML=e.items.length?e.items.map(x=>item('@'+x.channel_username+'/'+x.message_id,x.category+' · '+x.created_at+' · duplicates: '+x.duplicate_count+' · '+x.quality_indicator,x.status,'<a href="'+esc(x.message_url)+'" target="_blank" rel="noopener" style="color:var(--mint)">Open link ↗</a><button class="primary" data-action="approve" data-id="'+esc(x.id)+'">Approve & draft</button><button class="danger" data-action="reject" data-id="'+esc(x.id)+'">Reject</button>')).join(''):'<div class="empty">No pending evidence.</div>';
$('historyList').innerHTML=h.items.length?h.items.map(x=>item(x.event_type,'@'+x.channel_username+'/'+x.message_id+' · source: '+x.source_type+' · duplicates: '+x.duplicate_count+' · '+x.created_at+' · '+(x.details_json||'{}'),x.actor_type)).join(''):'<div class="empty">No evidence events yet.</div>';
$('reportList').innerHTML=r.items.length?r.items.map(x=>item('Report '+x.id,x.message_url,x.status,(x.status==='approved'?'<button data-action="submitted" data-id="'+esc(x.id)+'">Mark submitted</button>':'')+(x.status==='submitted'?'<button data-action="ack" data-id="'+esc(x.id)+'">Record acknowledgement</button>':'')+'<button data-action="status" data-id="'+esc(x.id)+'">Refresh status</button>')).join(''):'<div class="empty">No report drafts yet.</div>';
$('activityList').innerHTML=a.items.length?a.items.map(x=>item(x.event_type,x.created_at+' · '+(x.metadata_json||'{}'),x.actor_type)).join(''):'<div class="empty">No audit events yet.</div>';loaded=true}catch(err){$('updated').textContent=err.message}}
$('loginForm').addEventListener('submit',async ev=>{ev.preventDefault();$('loginError').textContent='Signing in…';try{await api('/login',{method:'POST',body:JSON.stringify({password:$('password').value})});$('password').value='';showApp()}catch(e){$('loginError').textContent=e.message;$('loginError').className='notice error'}});
$('logout').onclick=async()=>{try{await api('/logout',{method:'POST',body:'{}'})}finally{$('app').hidden=true;$('login').hidden=false;loaded=false}};
$('refresh').onclick=loadAll;
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-tab]').forEach(x=>x.classList.toggle('active',x===b));document.querySelectorAll('.panel').forEach(x=>x.classList.toggle('active',x.id===b.dataset.tab))});
document.addEventListener('click',async ev=>{const b=ev.target.closest('button[data-action]');if(!b)return;b.disabled=true;try{const a=b.dataset.action,id=b.dataset.id;if(a==='approve')await api('/evidence/'+id+'/approve',{method:'POST',body:'{}'});if(a==='reject')await api('/evidence/'+id+'/reject',{method:'POST',body:'{}'});if(a==='submitted')await api('/reports/'+id+'/submitted',{method:'POST',body:'{}'});if(a==='ack')await api('/reports/'+id+'/acknowledged',{method:'POST',body:'{}'});await loadAll()}catch(e){alert(e.message)}finally{b.disabled=false}});
(async()=>{try{await api('/session');showApp()}catch(e){if(e.message!=='Unauthorized')$('loginError').textContent=e.message}})();
</script></body></html>`, {headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store","content-security-policy":"default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'","x-content-type-options":"nosniff","referrer-policy":"no-referrer","x-frame-options":"DENY"}});
}
async function audit(env,event,meta={}) {
 await env.DB.prepare("INSERT INTO audit_events (job_id,event_type,actor_type,metadata_json) VALUES (NULL,?,'admin',?)").bind(event,JSON.stringify(meta)).run();
}
async function adminStats(env) {
 const q=async(sql)=>{const r=await env.DB.prepare(sql).first();return Number(r?.n||0)};
 const [pending,dismissed,approved,rejectedReports,submitted,acknowledged,totalEvidence,totalReports]=await Promise.all([
 q("SELECT COUNT(*) n FROM evidence_submissions WHERE status='pending_review'"),
 q("SELECT COUNT(*) n FROM evidence_submissions WHERE status='dismissed'"),
 q("SELECT COUNT(*) n FROM reports WHERE status='approved'"),
 q("SELECT COUNT(*) n FROM reports WHERE status='rejected'"),
 q("SELECT COUNT(*) n FROM reports WHERE status='submitted'"),
 q("SELECT COUNT(*) n FROM reports WHERE status='acknowledged'"),
 q("SELECT COUNT(*) n FROM evidence_submissions"),q("SELECT COUNT(*) n FROM reports")
 ]);
 return {pending,dismissed,approved,rejectedReports,submitted,acknowledged,totalEvidence,totalReports};
}
async function jsonBody(request){try{return await request.json()}catch{return {}}}
export async function handleAdmin(request,env) {
 const url=new URL(request.url),path=url.pathname;
 if(path==="/admin"||path==="/admin/")return html();
 if(!path.startsWith("/api/admin/"))return null;
 if(path==="/api/admin/login"&&request.method==="POST"){
  if(!env.ADMIN_PASSWORD||!env.ADMIN_SESSION_SECRET)return reply({error:"Admin login is not configured. Add ADMIN_PASSWORD and ADMIN_SESSION_SECRET as Worker secrets."},503);
  const body=await jsonBody(request);
  if(typeof body.password!=="string"||!safeEqual(body.password,env.ADMIN_PASSWORD))return reply({error:"Invalid password."},401);
  const expires=String(Date.now()+8*60*60*1000),nonce=bytesToHex(crypto.getRandomValues(new Uint8Array(16))),base=expires+"."+nonce;
  const value=base+"."+await sign(base,env.ADMIN_SESSION_SECRET);
  return reply({ok:true},200,{"set-cookie":cookie(value,8*60*60)});
 }
 if(path==="/api/admin/logout"&&request.method==="POST")return reply({ok:true},200,{"set-cookie":cookie("",0)});
 if(!(await session(request,env)))return reply({error:"Unauthorized"},401);
 if(request.method!=="GET"&&request.headers.get("Origin")!==url.origin)return reply({error:"Invalid request origin"},403);
 try{
  if(path==="/api/admin/session"&&request.method==="GET")return reply({ok:true});
  if(path==="/api/admin/stats"&&request.method==="GET")return reply(await adminStats(env));
  if(path==="/api/admin/evidence"&&request.method==="GET"){
   const r=await env.DB.prepare("SELECT id,channel_username,message_id,message_url,category,status,created_at,duplicate_count,last_duplicate_at,source_type FROM evidence_submissions WHERE status='pending_review' ORDER BY created_at ASC LIMIT 100").all();
   const items=(r.results||[]).map(x=>({...x,quality_indicator:x.message_url&&x.channel_username&&x.message_id&&x.category&&x.created_at?"Reference complete · receipt time recorded":"Reference metadata incomplete"}));
   return reply({items});
  }
  if(path==="/api/admin/evidence-history"&&request.method==="GET"){
   const r=await env.DB.prepare("SELECT ev.id,ev.evidence_id,ev.event_type,ev.actor_type,ev.details_json,ev.created_at,e.channel_username,e.message_id,e.message_url,e.source_type,e.duplicate_count FROM evidence_events ev JOIN evidence_submissions e ON e.id=ev.evidence_id ORDER BY ev.created_at DESC,ev.id DESC LIMIT 200").all();
   return reply({items:r.results||[]});
  }
  if(path==="/api/admin/reports"&&request.method==="GET"){
   const r=await env.DB.prepare("SELECT r.id,r.evidence_id,r.status,r.created_at,e.message_url FROM reports r JOIN evidence_submissions e ON e.id=r.evidence_id ORDER BY r.created_at DESC LIMIT 100").all();
   return reply({items:r.results||[]});
  }
  if(path==="/api/admin/activity"&&request.method==="GET"){
   const r=await env.DB.prepare("SELECT event_type,actor_type,metadata_json,created_at FROM audit_events ORDER BY created_at DESC LIMIT 50").all();
   return reply({items:r.results||[]});
  }
  let m=path.match(/^\/api\/admin\/evidence\/([0-9a-f-]{36})\/(approve|reject)$/i);
  if(m&&request.method==="POST"){
   const [,id,action]=m;
   const e=await env.DB.prepare("SELECT id,message_url,category,status FROM evidence_submissions WHERE id=?").bind(id).first();
   if(!e||e.status!=="pending_review")return reply({error:"Evidence not found or no longer pending."},409);
   if(action==="reject"){
    const r=await env.DB.prepare("UPDATE evidence_submissions SET status='dismissed',reviewed_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status='pending_review'").bind(id).run();
    if(r.meta?.changes!==1)return reply({error:"Evidence changed; refresh and retry."},409);
    await env.DB.prepare("INSERT INTO evidence_events (evidence_id,event_type,actor_type,details_json) VALUES (?,'status_changed','admin',?)").bind(id,JSON.stringify({from:"pending_review",to:"dismissed",source:"web_dashboard"})).run();
    await audit(env,"evidence_rejected_by_reviewer",{evidence_id:id,source:"web_dashboard"});
    return reply({ok:true});
   }
   const labels={illegal_sexual_exploitation:"Potential illegal sexual exploitation",nonconsensual_intimate_imagery:"Potential non-consensual intimate imagery",illegal_pornography:"Potential illegal pornography",sexual_solicitation:"Potential sexual solicitation",other:"Other / requires review"};
   const draft=["Request for Telegram review","","Public message: "+e.message_url,"Reviewer-selected category: "+(labels[e.category]||labels.other),"","Please review this public message under Telegram's applicable rules. The category is a reviewer-selected concern, not an independently verified finding. SAFESHIELD has not independently verified the allegation or determined that a policy violation occurred."].join("\n");
   const reportId=crypto.randomUUID();
   const result=await env.DB.prepare("INSERT INTO reports (id,evidence_id,created_by_chat_id,status,draft_text) VALUES (?,?,?,'approved',?)").bind(reportId,e.id,"web-admin",draft).run();
   if(result.meta?.changes!==1)return reply({error:"Could not create report draft."},500);
   await env.DB.prepare("UPDATE evidence_submissions SET status='report_drafted',reviewed_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status='pending_review'").bind(id).run();
   await env.DB.prepare("INSERT INTO evidence_events (evidence_id,event_type,actor_type,details_json) VALUES (?,'status_changed','admin',?)").bind(id,JSON.stringify({from:"pending_review",to:"report_drafted",report_id:reportId,source:"web_dashboard"})).run();
   await audit(env,"report_draft_approved",{report_id:reportId,evidence_id:id,source:"web_dashboard"});
   return reply({ok:true,reportId,draft});
  }
  m=path.match(/^\/api\/admin\/reports\/([0-9a-f-]{36})\/(submitted|acknowledged)$/i);
  if(m&&request.method==="POST"){
   const [,id,action]=m,from=action==="submitted"?"approved":"submitted",to=action==="submitted"?"submitted":"acknowledged";
   const r=await env.DB.prepare("UPDATE reports SET status=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),submitted_at=CASE WHEN ?='submitted' THEN strftime('%Y-%m-%dT%H:%M:%fZ','now') ELSE submitted_at END,acknowledged_at=CASE WHEN ?='acknowledged' THEN strftime('%Y-%m-%dT%H:%M:%fZ','now') ELSE acknowledged_at END WHERE id=? AND status=?").bind(to,to,to,id,from).run();
   if(r.meta?.changes!==1)return reply({error:"Report not found or status transition is not allowed."},409);
   await audit(env,action==="submitted"?"report_marked_submitted":"telegram_acknowledgement_recorded",{report_id:id,source:"web_dashboard"});
   return reply({ok:true});
  }
  return reply({error:"Not found"},404);
 }catch(err){console.error("Admin API error:",err instanceof Error?err.message:"unknown");return reply({error:"Dashboard request failed. Check Worker logs."},500)}
}
