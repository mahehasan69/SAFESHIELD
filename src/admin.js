import { validatePolicyAssessment, policyTriagePriority, policyGuidance } from "./assessment.js";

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
<div class="bar"><div><div class="eyebrow">OVERVIEW</div><div class="muted" id="updated">Loading statistics…</div></div><div style="display:flex;gap:8px"><button id="exportReports">Export reports CSV</button><button id="refresh">↻ Refresh</button></div></div>
<nav class="tabs"><button class="active" data-tab="evidence">Evidence inbox</button><button data-tab="history">Evidence history</button><button data-tab="reports">Reports & history</button><button data-tab="activity">Activity log</button></nav>
<section class="card panel active" id="evidence"><h2>Evidence awaiting review</h2><div id="evidenceList" class="muted">Loading…</div></section>
<section class="card panel" id="history"><h2>Evidence history & source trail</h2><div class="muted" style="margin-bottom:12px">Reference completeness is not proof of a policy violation. Only metadata and review events are stored.</div><div id="historyList" class="muted">Loading…</div></section>
<section class="card panel" id="reports"><h2>Professional report register</h2><div class="muted" style="margin-bottom:12px">Unique report references, template versions and reviewer-confirmed submission states.</div><div id="reportList" class="muted">Loading…</div><h2 style="margin-top:22px">Submission history</h2><div id="reportHistory" class="muted">Loading…</div></section>
<section class="card panel" id="activity"><h2>Recent audit activity</h2><div id="activityList" class="muted">Loading…</div></section>
<p class="notice">Coverage is limited to submitted public message references and authorized new-post references. SAFESHIELD does not crawl channel history, download media, determine guilt, or submit reports automatically. Telegram decides enforcement independently.</p></section></main>
<script>
const $=id=>document.getElementById(id);let loaded=false;
async function api(path,opts={}){const r=await fetch('/api/admin'+path,{...opts,headers:{'content-type':'application/json',...(opts.headers||{})}});const d=await r.json().catch(()=>({error:'Invalid server response'}));if(!r.ok)throw Error(d.error||'Request failed');return d}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function showApp(){ $('login').hidden=true;$('app').hidden=false;loadAll()}
function item(title,sub,status,actions=''){return '<div class="item"><div class="itemmain"><div class="itemtitle">'+esc(title)+'</div><div class="muted">'+esc(sub)+'</div><span class="pill">'+esc(status)+'</span></div><div class="actions">'+actions+'</div></div>'}
async function loadAll(){try{const [s,e,r,a,h,rh]=await Promise.all([api('/stats'),api('/evidence'),api('/reports'),api('/activity'),api('/evidence-history'),api('/report-history')]);$('totalEvidence').textContent=s.totalEvidence;$('pending').textContent=s.pending;$('dismissed').textContent=s.dismissed;$('approved').textContent=s.approved;$('rejectedReports').textContent=s.rejectedReports;$('submitted').textContent=s.submitted;$('acknowledged').textContent=s.acknowledged;$('totalReports').textContent=s.totalReports;$('updated') .textContent='Updated '+new Date().toLocaleTimeString()+' · '+s.totalEvidence+' submitted references';
$('evidenceList').innerHTML=e.items.length?e.items.map(x=>item('@'+x.channel_username+'/'+x.message_id,x.category+' · '+x.created_at+' · duplicates: '+x.duplicate_count+' · '+x.quality_indicator,x.status,
'<a href="'+esc(x.message_url)+'" target="_blank" rel="noopener" style="color:var(--mint)">Open link ↗</a>'+
'<details style="width:100%;margin-top:8px"><summary style="cursor:pointer;color:var(--mint)">Policy assessment · '+esc(x.assessment_outcome||'not assessed')+'</summary>'+
'<form data-assessment-form data-id="'+esc(x.id)+'" style="display:grid;gap:8px;margin-top:10px">'+
'<label><input type="checkbox" name="reference_accessible" '+(x.reference_accessible?'checked':'')+'> Public reference accessible</label>'+
'<label><input type="checkbox" name="public_context_reviewed" '+(x.public_context_reviewed?'checked':'')+'> Public context reviewed</label>'+
'<label><input type="checkbox" name="category_supported" '+(x.category_supported?'checked':'')+'> Selected category supported by reviewer</label>'+
'<label><input type="checkbox" name="urgency_considered" '+(x.urgency_considered?'checked':'')+'> Urgency considered</label>'+
'<div class="muted">Triage priority: '+esc(x.triage_priority)+' · This is a routing aid, not a violation finding.</div>'+
'<div class="muted">'+esc(x.policy_guidance)+'</div>'+
'<select name="reviewer_confidence" required><option value="undetermined" '+(!x.reviewer_confidence||x.reviewer_confidence==='undetermined'?'selected':'')+'>Confidence: undetermined</option><option value="low" '+(x.reviewer_confidence==='low'?'selected':'')+'>Reviewer confidence: low</option><option value="medium" '+(x.reviewer_confidence==='medium'?'selected':'')+'>Reviewer confidence: medium</option><option value="high" '+(x.reviewer_confidence==='high'?'selected':'')+'>Reviewer confidence: high</option></select>'+
'<select name="reviewer_outcome" required><option value="needs_more_information" '+(x.assessment_outcome==='needs_more_information'?'selected':'')+'>Needs more information</option><option value="not_supported" '+(x.assessment_outcome==='not_supported'?'selected':'')+'>Not supported</option><option value="ready_for_report_draft" '+(x.assessment_outcome==='ready_for_report_draft'?'selected':'')+'>Ready for report draft</option></select>'+
'<textarea name="reviewer_notes" rows="2" maxlength="2000" placeholder="Reviewer notes (optional)">'+esc(x.reviewer_notes||'')+'</textarea>'+
'<button class="primary" type="submit">Save assessment</button></form></details>'+
'<button class="primary" data-action="approve" data-id="'+esc(x.id)+'" '+(x.assessment_outcome==='ready_for_report_draft'?'':'disabled title="Complete the policy assessment first"')+'>Approve & draft</button>'+
'<button class="danger" data-action="reject" data-id="'+esc(x.id)+'">Reject</button>')).join(''):'<div class="empty">No pending evidence.</div>';
$('historyList').innerHTML=h.items.length?h.items.map(x=>item(x.event_type,'@'+x.channel_username+'/'+x.message_id+' · source: '+x.source_type+' · duplicates: '+x.duplicate_count+' · '+x.created_at+' · '+(x.details_json||'{}'),x.actor_type)).join(''):'<div class="empty">No evidence events yet.</div>';
$('reportList').innerHTML=r.items.length?r.items.map(x=>item(x.report_code||('Report '+x.id),x.message_url+' · template '+x.template_version+' · created '+x.created_at+' · submitted '+(x.submitted_at||'not recorded')+' · acknowledged '+(x.acknowledged_at||'not recorded')+' · email delivery: '+(x.delivery_status||'not sent')+(x.provider_message_id?' · Resend ID '+x.provider_message_id:'')+(x.delivered_at?' · delivered '+x.delivered_at:''),x.status,(x.status==='approved'?'<button class="primary" data-action="send-email" data-destination="abuse@telegram.org" data-id="'+esc(x.id)+'">Send to Telegram</button>'+(x.category==='illegal_sexual_exploitation'?'<button data-action="send-email" data-destination="stopCA@telegram.org" data-id="'+esc(x.id)+'">Send child-safety report</button>':''):'')+(x.status==='submitted'?'<button data-action="ack" data-id="'+esc(x.id)+'">Record acknowledgement</button>':'')+'<button data-action="prepare-email" data-destination="abuse@telegram.org" data-id="'+esc(x.id)+'">Prepare Telegram abuse email</button>'+(x.category==='illegal_sexual_exploitation'?'<button data-action="prepare-email" data-destination="stopCA@telegram.org" data-id="'+esc(x.id)+'">Prepare child-safety email</button>':'')+'<button data-action="export-one" data-id="'+esc(x.id)+'">Export report</button>')).join(''):'<div class="empty">No report drafts yet.</div>';
$('reportHistory').innerHTML=rh.items.length?rh.items.map(x=>item(x.report_code+' · '+x.from_status+' → '+x.to_status,x.created_at+' · '+(x.details_json||'{}'),x.actor_type)).join(''):'<div class="empty">No report status history yet.</div>';
$('activityList').innerHTML=a.items.length?a.items.map(x=>item(x.event_type,x.created_at+' · '+(x.metadata_json||'{}'),x.actor_type)).join(''):'<div class="empty">No audit events yet.</div>';loaded=true}catch(err){$('updated').textContent=err.message}}
$('loginForm').addEventListener('submit',async ev=>{ev.preventDefault();$('loginError').textContent='Signing in…';try{await api('/login',{method:'POST',body:JSON.stringify({password:$('password').value})});$('password').value='';showApp()}catch(e){$('loginError').textContent=e.message;$('loginError').className='notice error'}});
$('logout').onclick=async()=>{try{await api('/logout',{method:'POST',body:'{}'})}finally{$('app').hidden=true;$('login').hidden=false;loaded=false}};
$('refresh').onclick=loadAll;
$('exportReports').onclick=()=>{window.location.href='/api/admin/reports/export.csv'};
function downloadReport(id){window.location.href='/api/admin/reports/'+encodeURIComponent(id)+'/export.txt'}
async function prepareTelegramEmail(id,destination){const d=await api('/reports/'+encodeURIComponent(id)+'/email-draft?destination='+encodeURIComponent(destination));const href='mailto:'+d.to+'?subject='+encodeURIComponent(d.subject)+'&body='+encodeURIComponent(d.body);window.location.href=href}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-tab]').forEach(x=>x.classList.toggle('active',x===b));document.querySelectorAll('.panel').forEach(x=>x.classList.toggle('active',x.id===b.dataset.tab))});
document.addEventListener('submit',async ev=>{const f=ev.target.closest('form[data-assessment-form]');if(!f)return;ev.preventDefault();const data=new FormData(f);const payload={reference_accessible:data.get('reference_accessible')==='on',public_context_reviewed:data.get('public_context_reviewed')==='on',category_supported:data.get('category_supported')==='on',urgency_considered:data.get('urgency_considered')==='on',reviewer_outcome:data.get('reviewer_outcome'),reviewer_confidence:data.get('reviewer_confidence'),reviewer_notes:data.get('reviewer_notes')||''};const b=f.querySelector('button[type="submit"]');b.disabled=true;try{await api('/evidence/'+f.dataset.id+'/assessment',{method:'POST',body:JSON.stringify(payload)});await loadAll();alert('Assessment saved. It is a reviewer checklist, not an automated finding.')}catch(e){alert(e.message)}finally{b.disabled=false}});
document.addEventListener('click',async ev=>{const b=ev.target.closest('button[data-action]');if(!b)return;b.disabled=true;try{const a=b.dataset.action,id=b.dataset.id;if(a==='approve')await api('/evidence/'+id+'/approve',{method:'POST',body:'{}'});if(a==='reject')await api('/evidence/'+id+'/reject',{method:'POST',body:'{}'});if(a==='send-email'){const destination=b.dataset.destination;const label=destination==='stopCA@telegram.org'?'Telegram child-safety team':'Telegram Trust & Safety';if(!window.confirm('Send approved report '+id+' to '+label+' via SAFESHIELD mail service? No media will be attached.')){b.disabled=false;return}const result=await api('/reports/'+id+'/send-email',{method:'POST',body:JSON.stringify({destination})});alert('Email accepted by Resend. Message ID: '+result.messageId+'. This does not confirm Telegram received or acted on it.')}if(a==='submitted'){const destination=window.prompt('After sending the email, enter the Telegram destination used (abuse@telegram.org or stopCA@telegram.org):','abuse@telegram.org');if(destination===null){b.disabled=false;return}await api('/reports/'+id+'/submitted',{method:'POST',body:JSON.stringify({destination})})}if(a==='prepare-email')await prepareTelegramEmail(id,b.dataset.destination);if(a==='ack')await api('/reports/'+id+'/acknowledged',{method:'POST',body:'{}'});if(a==='export-one')downloadReport(id);await loadAll()}catch(e){alert(e.message)}finally{b.disabled=false}});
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
   const r=await env.DB.prepare("SELECT e.id,e.channel_username,e.message_id,e.message_url,e.category,e.status,e.created_at,e.duplicate_count,e.last_duplicate_at,e.source_type,p.reviewer_outcome AS assessment_outcome,p.reviewer_confidence,p.reference_accessible,p.public_context_reviewed,p.category_supported,p.urgency_considered,p.reviewer_notes FROM evidence_submissions e LEFT JOIN policy_assessments p ON p.evidence_id=e.id WHERE e.status='pending_review' ORDER BY e.created_at ASC LIMIT 100").all();
   const items=(r.results||[]).map(x=>({...x,quality_indicator:x.message_url&&x.channel_username&&x.message_id&&x.category&&x.created_at?"Reference complete · receipt time recorded":"Reference metadata incomplete",policy_guidance:policyGuidance(x.category),triage_priority:policyTriagePriority(x.category)}));
   return reply({items});
  }
  let assessmentMatch=path.match(new RegExp("^/api/admin/evidence/([0-9a-f-]{36})/assessment$","i"));
  if(assessmentMatch&&request.method==="POST"){
   const id=assessmentMatch[1],e=await env.DB.prepare("SELECT id,category,status FROM evidence_submissions WHERE id=?").bind(id).first();
   if(!e||e.status!=="pending_review")return reply({error:"Evidence not found or no longer pending review."},409);
   const body=await jsonBody(request),validated=validatePolicyAssessment(body);
   if(!validated.ok)return reply({error:validated.error},400);
   const v=validated.value,priority=policyTriagePriority(e.category);
   await env.DB.prepare("INSERT INTO policy_assessments (id,evidence_id,reviewer_chat_id,reference_accessible,public_context_reviewed,category_supported,urgency_considered,reviewer_outcome,triage_priority,reviewer_confidence,reviewer_notes,assessed_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,strftime('%Y-%m-%dT%H:%M:%fZ','now')) ON CONFLICT(evidence_id) DO UPDATE SET reviewer_chat_id=excluded.reviewer_chat_id,reference_accessible=excluded.reference_accessible,public_context_reviewed=excluded.public_context_reviewed,category_supported=excluded.category_supported,urgency_considered=excluded.urgency_considered,reviewer_outcome=excluded.reviewer_outcome,triage_priority=excluded.triage_priority,reviewer_confidence=excluded.reviewer_confidence,reviewer_notes=excluded.reviewer_notes,assessed_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')").bind(crypto.randomUUID(),id,"web-admin",v.reference_accessible?1:0,v.public_context_reviewed?1:0,v.category_supported?1:0,v.urgency_considered?1:0,v.reviewer_outcome,priority,v.reviewer_confidence,v.reviewer_notes).run();
   await env.DB.prepare("INSERT INTO evidence_events (evidence_id,event_type,actor_type,details_json) VALUES (?,'policy_assessment_saved','admin',?)").bind(id,JSON.stringify({outcome:v.reviewer_outcome,triage_priority:priority,reviewer_confidence:v.reviewer_confidence,source:"web_dashboard"})).run();
   await audit(env,"policy_assessment_saved",{evidence_id:id,outcome:v.reviewer_outcome,triage_priority:priority});
   return reply({ok:true,triage_priority:priority,reviewer_outcome:v.reviewer_outcome,reviewer_confidence:v.reviewer_confidence});
  }
  if(path==="/api/admin/evidence-history"&&request.method==="GET"){
   const r=await env.DB.prepare("SELECT ev.id,ev.evidence_id,ev.event_type,ev.actor_type,ev.details_json,ev.created_at,e.channel_username,e.message_id,e.message_url,e.source_type,e.duplicate_count FROM evidence_events ev JOIN evidence_submissions e ON e.id=ev.evidence_id ORDER BY ev.created_at DESC,ev.id DESC LIMIT 200").all();
   return reply({items:r.results||[]});
  }
  if(path==="/api/admin/reports"&&request.method==="GET"){
   const r=await env.DB.prepare("SELECT r.id,r.report_code,r.template_version,r.evidence_id,r.status,r.created_at,r.updated_at,r.submitted_at,r.acknowledged_at,e.message_url,e.category,d.delivery_status,d.provider_message_id,d.delivered_at,d.last_event_at FROM reports r JOIN evidence_submissions e ON e.id=r.evidence_id LEFT JOIN report_email_deliveries d ON d.report_id=r.id ORDER BY r.created_at DESC LIMIT 100").all();
   return reply({items:r.results||[]});
  }
  let emailDraftMatch=path.match(/^\/api\/admin\/reports\/([0-9a-f-]{36})\/email-draft$/i);
  if(emailDraftMatch&&request.method==="GET"){
   const id=emailDraftMatch[1],destination=url.searchParams.get("destination");
   if(!["abuse@telegram.org","stopCA@telegram.org"].includes(destination))return reply({error:"Unsupported Telegram reporting destination."},400);
   const r=await env.DB.prepare("SELECT r.report_code,r.draft_text,e.category FROM reports r JOIN evidence_submissions e ON e.id=r.evidence_id WHERE r.id=?").bind(id).first();
   if(!r)return reply({error:"Report not found."},404);
   if(destination==="stopCA@telegram.org"&&r.category!=="illegal_sexual_exploitation")return reply({error:"The child-safety destination is available only for reviewer-classified sexual exploitation reports."},400);
   const subject="Public Telegram content review request — "+r.report_code;
   const body=[r.draft_text,"","Please independently review the public reference under Telegram's policies.","No media is attached. SAFESHIELD does not download, store or redistribute suspected child sexual abuse material.","SAFESHIELD does not claim a violation has been established; Telegram makes its own assessment."].join("\n").slice(0,5000);
   return reply({to:destination,subject,body,manual_submission_required:true});
  }
  if(path==="/api/admin/report-history"&&request.method==="GET"){
   const r=await env.DB.prepare("SELECT h.report_id,h.from_status,h.to_status,h.actor_type,h.actor_reference,h.details_json,h.created_at,r.report_code FROM report_status_events h JOIN reports r ON r.id=h.report_id ORDER BY h.created_at DESC,h.id DESC LIMIT 200").all();
   return reply({items:r.results||[]});
  }
  if(path==="/api/admin/reports/export.csv"&&request.method==="GET"){
   const r=await env.DB.prepare("SELECT r.report_code,r.id,r.status,r.template_version,r.created_at,r.updated_at,r.submitted_at,r.acknowledged_at,e.channel_username,e.message_id,e.message_url,e.category,p.reviewer_confidence FROM reports r JOIN evidence_submissions e ON e.id=r.evidence_id LEFT JOIN policy_assessments p ON p.evidence_id=e.id ORDER BY r.created_at DESC").all();
   const cell=v=>'"'+String(v??"").replace(/"/g,'""')+'"';
   const rows=[["report_code","internal_id","status","template_version","created_at","updated_at","submitted_at","acknowledged_at","channel_username","message_id","message_url","reviewer_selected_category","reviewer_confidence"],...(r.results||[]).map(x=>[x.report_code,x.id,x.status,x.template_version,x.created_at,x.updated_at,x.submitted_at,x.acknowledged_at,x.channel_username,x.message_id,x.message_url,x.category,x.reviewer_confidence])];
   return new Response(rows.map(row=>row.map(cell).join("," )).join("\r\n"),{headers:{"content-type":"text/csv; charset=utf-8","content-disposition":'attachment; filename="safeshield-reports.csv"',"cache-control":"no-store"}});
  }
  let exportMatch=path.match(new RegExp("^/api/admin/reports/([0-9a-f-]{36})/export\\.txt$","i"));
  if(exportMatch&&request.method==="GET"){
   const r=await env.DB.prepare("SELECT r.report_code,r.id,r.status,r.template_version,r.draft_text,r.created_at,r.submitted_at,r.acknowledged_at,p.reviewer_confidence FROM reports r JOIN policy_assessments p ON p.evidence_id=r.evidence_id WHERE r.id=?").bind(exportMatch[1]).first();
   if(!r)return reply({error:"Report not found."},404);
   const history=await env.DB.prepare("SELECT from_status,to_status,actor_type,created_at,details_json FROM report_status_events WHERE report_id=? ORDER BY created_at,id").bind(r.id).all();
   const content=[r.draft_text,"","REPORT RECORD","Reference: "+r.report_code,"Status: "+r.status,"Template: "+r.template_version,"Reviewer confidence: "+r.reviewer_confidence+" (subjective reviewer estimate; not a model score)","Created: "+r.created_at,"Submitted (reviewer recorded): "+(r.submitted_at||"Not recorded"),"Acknowledged (reviewer recorded): "+(r.acknowledged_at||"Not recorded"),"","STATUS HISTORY",...(history.results||[]).map(x=>(x.from_status||"created")+" → "+x.to_status+" · "+x.created_at+" · "+x.actor_type),"","Statuses are based on reviewer confirmation, not independently verified by SAFESHIELD."].join("\n");
   return new Response(content,{headers:{"content-type":"text/plain; charset=utf-8","content-disposition":'attachment; filename="'+r.report_code+'.txt"',"cache-control":"no-store"}});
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
   const assessment=await env.DB.prepare("SELECT reviewer_outcome,reference_accessible,public_context_reviewed,category_supported,urgency_considered,triage_priority,reviewer_confidence FROM policy_assessments WHERE evidence_id=?").bind(id).first();
   if(!assessment||assessment.reviewer_outcome!=="ready_for_report_draft"||!assessment.reference_accessible||!assessment.public_context_reviewed||!assessment.category_supported||!assessment.urgency_considered)return reply({error:"Complete all policy checklist items and save 'Ready for report draft' before approval."},409);
   const labels={illegal_sexual_exploitation:"Potential illegal sexual exploitation",nonconsensual_intimate_imagery:"Potential non-consensual intimate imagery",illegal_pornography:"Potential illegal pornography",sexual_solicitation:"Potential sexual solicitation",other:"Other / requires review"};
   const reportId=crypto.randomUUID(),reportCode="SSF-"+reportId.replace(/-/g,"").slice(0,10).toUpperCase();
   const draft=["SAFESHIELD — TELEGRAM REVIEW REQUEST","Report reference: "+reportCode,"Prepared: "+new Date().toISOString(),"","Public message: "+e.message_url,"Reviewer-selected concern: "+(labels[e.category]||labels.other),"Triage: "+assessment.triage_priority+" (routing aid only; not a finding)","Reviewer confidence: "+assessment.reviewer_confidence+" (subjective reviewer estimate; not a model score)","","Please independently review this public message under Telegram's applicable rules. The reviewer has not established that a violation occurred. Telegram makes its own assessment and enforcement decision."].join("\n");
   const result=await env.DB.prepare("INSERT INTO reports (id,evidence_id,created_by_chat_id,status,draft_text,report_code,template_version) VALUES (?,?,?,'approved',?,?,'2026-12')").bind(reportId,e.id,"web-admin",draft,reportCode).run();
   if(result.meta?.changes!==1)return reply({error:"Could not create report draft."},500);
   await env.DB.prepare("UPDATE evidence_submissions SET status='report_drafted',reviewed_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status='pending_review'").bind(id).run();
   await env.DB.prepare("INSERT INTO evidence_events (evidence_id,event_type,actor_type,details_json) VALUES (?,'status_changed','admin',?)").bind(id,JSON.stringify({from:"pending_review",to:"report_drafted",report_id:reportId,source:"web_dashboard"})).run();
   await env.DB.prepare("INSERT INTO report_status_events (report_id,from_status,to_status,actor_type,actor_reference,details_json) VALUES (?,NULL,'approved','admin','web-admin',?)").bind(reportId,JSON.stringify({event:"draft_created",template_version:"2026-12"})).run();
   await audit(env,"report_draft_approved",{report_id:reportId,report_code:reportCode,evidence_id:id,source:"web_dashboard"});
   return reply({ok:true,reportId,draft});
  }
  m=path.match(/^\/api\/admin\/reports\/([0-9a-f-]{36})\/send-email$/i);
  if(m&&request.method==="POST"){
   const [,id]=m,body=await jsonBody(request),destination=body.destination;
   if(!["abuse@telegram.org","stopCA@telegram.org"].includes(destination))return reply({error:"Unsupported Telegram reporting destination."},400);
   if(!env.RESEND_API_KEY||!env.RESEND_FROM)return reply({error:"Mail service is not configured. Add RESEND_API_KEY and RESEND_FROM Worker secrets."},503);
   const report=await env.DB.prepare("SELECT r.id,r.report_code,r.status,r.draft_text,e.category,e.message_url FROM reports r JOIN evidence_submissions e ON e.id=r.evidence_id WHERE r.id=?").bind(id).first();
   if(!report||report.status!=="approved")return reply({error:"Only an approved report draft can be sent."},409);
   if(destination==="stopCA@telegram.org"&&report.category!=="illegal_sexual_exploitation")return reply({error:"The child-safety destination is restricted to reviewer-classified sexual exploitation reports."},400);
   const existing=await env.DB.prepare("SELECT status,provider_message_id FROM report_email_deliveries WHERE report_id=? AND destination=?").bind(id,destination).first();
   if(existing?.status==="sent")return reply({error:"This report has already been accepted by the email provider for this destination.",messageId:existing.provider_message_id},409);
   if(existing?.status==="sending")return reply({error:"A send attempt is already in progress. Check again shortly."},409);
   if(existing){
    const claimed=await env.DB.prepare("UPDATE report_email_deliveries SET status='sending',attempts=attempts+1,error_message=NULL,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE report_id=? AND destination=? AND status='failed'").bind(id,destination).run();
    if(claimed.meta?.changes!==1)return reply({error:"Could not claim this send attempt. Refresh and retry."},409);
   }else{
    const claimed=await env.DB.prepare("INSERT OR IGNORE INTO report_email_deliveries (report_id,destination,status,attempts) VALUES (?,?,'sending',1)").bind(id,destination).run();
    if(claimed.meta?.changes!==1)return reply({error:"A send attempt already exists. Refresh and retry."},409);
   }
   const subject="SAFESHIELD Telegram review request "+report.report_code;
   const textBody=[report.draft_text,"","Public reference: "+report.message_url,"","Please independently review this public reference under Telegram's applicable policies. This report reflects a human reviewer's concern and does not establish a violation.","No media is attached. SAFESHIELD does not download, store or redistribute suspected child sexual abuse material.","Telegram makes its own assessment and enforcement decision."].join("\n").slice(0,12000);
   try{
    const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{"authorization":"Bearer "+env.RESEND_API_KEY,"content-type":"application/json","idempotency-key":"safeshield-"+report.report_code+"-"+(destination==="stopCA@telegram.org"?"child-safety":"abuse")},body:JSON.stringify({from:env.RESEND_FROM,to:[destination],subject,text:textBody})});
    const payload=await response.json().catch(()=>({}));
    if(!response.ok||!payload.id)throw new Error(typeof payload.message==="string"?payload.message:"Resend rejected the email (HTTP "+response.status+").");
    await env.DB.prepare("UPDATE report_email_deliveries SET status='sent',provider_message_id=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE report_id=? AND destination=?").bind(payload.id,id,destination).run();
    await env.DB.prepare("UPDATE reports SET status='submitted',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),submitted_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status='approved'").bind(id).run();
    await env.DB.prepare("INSERT INTO report_status_events (report_id,from_status,to_status,actor_type,actor_reference,details_json) VALUES (?,'approved','submitted','admin','web-admin',?)").bind(id,JSON.stringify({event:"email_accepted_by_provider",provider:"resend",provider_message_id:payload.id,destination,recipient_delivery_unverified:true})).run();
    await audit(env,"telegram_report_email_accepted_by_provider",{report_id:id,report_code:report.report_code,provider:"resend",provider_message_id:payload.id,destination,recipient_delivery_unverified:true});
    return reply({ok:true,messageId:payload.id,provider:"resend",recipientDeliveryConfirmed:false});
   }catch(error){
    await env.DB.prepare("UPDATE report_email_deliveries SET status='failed',error_message=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE report_id=? AND destination=?").bind(String(error.message||"Email provider request failed").slice(0,500),id,destination).run();
    await audit(env,"telegram_report_email_send_failed",{report_id:id,destination,provider:"resend",error:String(error.message||"unknown").slice(0,300)});
    return reply({error:"Email provider could not accept the report. The failed attempt is recorded; check provider configuration and retry."},502);
   }
  }
  m=path.match(/^\/api\/admin\/reports\/([0-9a-f-]{36})\/(submitted|acknowledged)$/i);
  if(m&&request.method==="POST"){
   const [,id,action]=m,from=action==="submitted"?"approved":"submitted",to=action==="submitted"?"submitted":"acknowledged";
   const requestBody=action==="submitted"?await jsonBody(request):{};
   const destination=action==="submitted"?requestBody.destination:null;
   if(action==="submitted"&&!["abuse@telegram.org","stopCA@telegram.org"].includes(destination))return reply({error:"Record the official Telegram destination used."},400);
   const r=await env.DB.prepare("UPDATE reports SET status=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),submitted_at=CASE WHEN ?='submitted' THEN strftime('%Y-%m-%dT%H:%M:%fZ','now') ELSE submitted_at END,acknowledged_at=CASE WHEN ?='acknowledged' THEN strftime('%Y-%m-%dT%H:%M:%fZ','now') ELSE acknowledged_at END WHERE id=? AND status=?").bind(to,to,to,id,from).run();
   if(r.meta?.changes!==1)return reply({error:"Report not found or status transition is not allowed."},409);
   await env.DB.prepare("INSERT INTO report_status_events (report_id,from_status,to_status,actor_type,actor_reference,details_json) VALUES (?,?,?,'admin','web-admin',?)").bind(id,from,to,JSON.stringify({manual_confirmation:true,source:"web_dashboard",destination:destination||null})).run();
   await audit(env,action==="submitted"?"report_marked_submitted":"telegram_acknowledgement_recorded",{report_id:id,source:"web_dashboard",manual_confirmation:true,destination:destination||null});
   return reply({ok:true});
  }
  return reply({error:"Not found"},404);
 }catch(err){console.error("Admin API error:",err instanceof Error?err.message:"unknown");return reply({error:"Dashboard request failed. Check Worker logs."},500)}
}
