/* AuthorRadar front end. Accounts, limits, payments and leads are enforced by /api (functions/api). */
const PRICE = 20;
const SAMPLES = [
  {name:"Amara Okafor",book:"Lagos Nights",cat:"Romance",type:"New author",sold:420,platform:"Amazon KDP",challenge:"Getting reviews",added_on:"2025-01-14"},
  {name:"Daniel Reyes",book:"The Quiet Orchard",cat:"Literary fiction",type:"Established",sold:6800,platform:"Own website",challenge:"Paid ads cost too much",added_on:"2025-02-20"},
  {name:"Priya Nair",book:"Salt & Saffron",cat:"Cookbooks",type:"New author",sold:150,platform:"Gumroad",challenge:"No email list",added_on:"2025-04-09"}
];
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
let me = null, data = null, cat = "All", mode = "signup", pendingPlan = "trial";

async function api(path, body) {
  const post = body !== undefined;
  const r = await fetch("/api/" + path, {method: post ? "POST" : "GET", headers: post ? {"content-type": "application/json"} : {}, body: post ? JSON.stringify(body) : undefined});
  let j = {}; try { j = await r.json() } catch {}
  if (!r.ok) { const e = new Error(j.error || "Something went wrong. Try again."); e.status = r.status; throw e }
  return j;
}
function toast(m){const t=$("#toast");t.textContent=m;t.classList.add("show");setTimeout(()=>t.classList.remove("show"),3500)}
const month = d => new Date(d + "T00:00:00").toLocaleDateString(undefined, {month: "short", year: "numeric"});
const num = s => String(s || "").replace(/\D/g, "");

function body(l){
  return `<h3>${esc(l.name)}<span class="tag ${l.type==="New author"?"new":""}">${esc(l.type)}</span></h3>
  <p class="book">${esc(l.book)} · ${esc(l.cat)}</p>
  <dl class="facts"><dt>Copies sold</dt><dd>${Number(l.sold).toLocaleString()}</dd><dt>Sells on</dt><dd>${esc(l.platform)}</dd><dt>Challenge</dt><dd>${esc(l.challenge)}</dd></dl>
  <p class="added">Added ${month(l.added_on)}</p>`;
}
function links(l){
  const a = [`<a class="cbtn" href="mailto:${esc(l.email)}?subject=${encodeURIComponent("Hello from AuthorRadar")}">Email</a>`];
  if (num(l.whatsapp)) a.push(`<a class="cbtn wa" target="_blank" rel="noopener" href="https://wa.me/${num(l.whatsapp)}?text=${encodeURIComponent("Hi "+l.name.split(" ")[0]+", I found you on AuthorRadar and would love to chat about "+l.book+".")}">WhatsApp</a>`);
  const ig = String(l.instagram || "").replace(/[^\w.]/g, "");
  if (ig) a.push(`<a class="cbtn" target="_blank" rel="noopener" href="https://instagram.com/${ig}">Instagram</a>`);
  if (/^https:\/\//i.test(l.website || "")) a.push(`<a class="cbtn" target="_blank" rel="noopener" href="${esc(l.website)}">Website</a>`);
  return a.join("");
}
const fullCard = l => `<article class="lead">${body(l)}<div class="contact"><div class="links">${links(l)}</div></div></article>`;
const fake = {name:"Hidden Author",book:"Hidden Title",cat:"Category",type:"Established",sold:1234,platform:"Platform",challenge:"Challenge hidden",added_on:"2025-01-01"};
const lockedCard = () => `<article class="lead locked"><div class="inner">${body(fake)}<div class="contact"><div class="links"><span class="cbtn">Email</span><span class="cbtn">WhatsApp</span></div></div></div><div class="lock"><button class="btn" data-upgrade>Pay $${PRICE} to see</button></div></article>`;
const sampleCard = l => `<article class="lead">${body(l)}<div class="contact"><span class="blur">Email · WhatsApp · Instagram</span><button class="btn" data-open="signup">Sign up to see</button></div></article>`;

function renderDash(){
  if(!me||!data) return;
  const a=data.access;
  $("#welcome").innerHTML = `Welcome, ${esc(me.name.split(" ")[0])}${a.level==="owner"?'<span class="badge">Owner</span>':""}`;
  $("#planInfo").textContent = a.level==="owner" ? "Owner account: full access, free."
    : a.level==="pro" ? `Pro: full access until ${new Date(a.paidUntil).toLocaleDateString()}.`
    : a.level==="trial" ? `Free trial, day ${a.day} of ${a.trialDays}. ${a.freeVisible} leads are visible; the rest are blurred.`
    : `Your free trial has ended. Pay $${PRICE} to see all leads for 30 days.`;
  $("#upgradeBtn").hidden = a.level==="owner";
  $("#upgradeBtn").textContent = a.level==="pro" ? `Extend 30 days: $${PRICE}` : `Get Pro: $${PRICE} / 30 days`;
  const cats=["All",...[...new Set(data.leads.map(l=>l.cat))].sort()];
  $("#chips").innerHTML = cats.map(c=>`<button class="chip ${c===cat?"on":""}" data-cat="${esc(c)}" aria-pressed="${c===cat}">${esc(c)}</button>`).join("");
  const fill=(id,label,vals)=>{const s=$(id),cur=s.value;s.innerHTML=`<option value="">${label}</option>`+vals.map(v=>`<option ${v===cur?"selected":""}>${esc(v)}</option>`).join("")};
  fill("#fPlatform","All platforms",[...new Set(data.leads.map(l=>l.platform))].sort());
  fill("#fYear","All years",[...new Set(data.leads.map(l=>l.added_on.slice(0,4)))].sort().reverse());
  const q=$("#search").value.toLowerCase(), p=$("#fPlatform").value, y=$("#fYear").value, t=$("#fType").value;
  const list=data.leads.filter(l=>(cat==="All"||l.cat===cat)&&(!p||l.platform===p)&&(!y||l.added_on.startsWith(y))&&(!t||l.type===t)&&(!q||(!l.locked&&(l.name+l.book).toLowerCase().includes(q))));
  $("#leadGrid").innerHTML = list.length ? list.map(l=>l.locked?lockedCard():fullCard(l)).join("") : "<p>No leads match these filters. Clear a filter to see more.</p>";
}
async function loadLeads(){
  try { data = await api("leads"); renderDash(); }
  catch(e){ if(e.status===401){me=null;showView()} else toast(e.message) }
}
function showView(){
  $("#dashboard").hidden=!me; $("main").hidden=!!me; $("footer").hidden=!!me;
  $("#navActions").innerHTML = me ? `<button class="btn ghost" id="navOut">Log out</button>` : `<button class="btn ghost" data-open="login">Log in</button><button class="btn" data-open="signup">Start free trial</button>`;
  if(me) loadLeads(); window.scrollTo(0,0);
}
async function upgrade(){
  if(!me) return openModal("signup","paid");
  try { location.href = (await api("checkout",{})).url } catch(e){ toast(e.message) }
}
function openModal(m,plan){
  mode=m; pendingPlan=plan||"trial"; const s=m==="signup";
  $("#authTitle").textContent = s ? (pendingPlan==="paid"?"Create your Pro account":"Start your free trial") : "Log in";
  $("#authSubmit").textContent = s ? "Create account" : "Log in";
  $("#nameWrap").hidden=!s; $("#switchMode").textContent = s ? "Already have an account? Log in" : "New here? Start free trial";
  $("#authError").textContent=""; $("#authModal").showModal();
}
document.addEventListener("click", async e=>{
  const o=e.target.closest("[data-open]"); if(o){e.preventDefault();openModal(o.dataset.open,o.dataset.plan);return}
  if(e.target.closest("[data-upgrade]")) return upgrade();
  const c=e.target.closest("[data-cat]"); if(c){cat=c.dataset.cat;renderDash()}
  if(e.target.closest("#logoutBtn,#navOut")){try{await api("logout",{})}catch{} me=null;data=null;showView()}
});
$("#closeModal").onclick=()=>$("#authModal").close();
$("#switchMode").onclick=e=>{e.preventDefault();openModal(mode==="signup"?"login":"signup")};
$("#upgradeBtn").onclick=upgrade;
["search","fPlatform","fYear","fType"].forEach(id=>$("#"+id).addEventListener("input",renderDash));
$("#authForm").addEventListener("submit", async e=>{
  e.preventDefault();
  const f=Object.fromEntries(new FormData(e.target)), btn=$("#authSubmit"); btn.disabled=true;
  try { me=(await api(mode,f)).user; $("#authModal").close(); e.target.reset(); showView(); if(mode==="signup"&&pendingPlan==="paid") upgrade(); }
  catch(err){ $("#authError").textContent=err.message }
  btn.disabled=false;
});
(async function init(){
  $("#yr").textContent=new Date().getFullYear();
  $("#previewGrid").innerHTML=SAMPLES.map(sampleCard).join("");
  try { me=(await api("me")).user } catch {}
  showView();
  const qs=new URLSearchParams(location.search), ref=qs.get("reference")||qs.get("trxref");
  if(qs.get("paid")){
    history.replaceState(null,"","/"); toast("Payment received. Updating your access...");
    if(me&&ref){ try{await api("verify?reference="+encodeURIComponent(ref))}catch{} }
    for(let i=0;i<4&&me;i++){ await loadLeads(); if(data&&["pro","owner"].includes(data.access.level)){toast("Pro is active. Enjoy all leads.");break} await new Promise(r=>setTimeout(r,2500)) }
  }
})();
