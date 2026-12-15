/* AuthorRadar front end. All accounts, limits and leads are enforced by /api (see functions/api). */
const PRICE = 20;
const SAMPLES = [
  {name:"Amara Okafor",book:"Lagos Nights",cat:"Romance",type:"New author",sold:420,platform:"Amazon KDP",challenge:"Getting reviews"},
  {name:"Daniel Reyes",book:"The Quiet Orchard",cat:"Literary fiction",type:"Established",sold:6800,platform:"Own website",challenge:"Paid ads cost too much"},
  {name:"Priya Nair",book:"Salt & Saffron",cat:"Cookbooks",type:"New author",sold:150,platform:"Gumroad",challenge:"No email list"}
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

function body(l){
  return `<h3>${esc(l.name)}<span class="tag ${l.type==="New author"?"new":""}">${esc(l.type)}</span></h3>
  <p class="book">${esc(l.book)} · ${esc(l.cat)}</p>
  <dl class="facts"><dt>Copies sold</dt><dd>${Number(l.sold).toLocaleString()}</dd><dt>Sells on</dt><dd>${esc(l.platform)}</dd><dt>Challenge</dt><dd>${esc(l.challenge)}</dd></dl>`;
}
const fullCard = l => `<article class="lead">${body(l)}<div class="contact"><a href="mailto:${esc(l.email)}">${esc(l.email)}</a></div></article>`;
const fake = {name:"Hidden Author",book:"Hidden Title",cat:"Category",type:"Established",sold:1234,platform:"Platform",challenge:"Challenge hidden"};
const lockedCard = () => `<article class="lead locked"><div class="inner">${body(fake)}<div class="contact">hidden@email.com</div></div><div class="lock"><button class="btn" data-upgrade>Pay $${PRICE} to see</button></div></article>`;
const sampleCard = l => `<article class="lead">${body(l)}<div class="contact"><span class="blur">hidden@email.com</span><button class="btn" data-open="signup">Sign up to see</button></div></article>`;

function renderDash(){
  if(!me||!data) return;
  const a=data.access, pro=a.level==="owner"||a.level==="pro";
  $("#welcome").innerHTML = `Welcome, ${esc(me.name.split(" ")[0])}${a.level==="owner"?'<span class="badge">Owner</span>':""}`;
  $("#planInfo").textContent = a.level==="owner" ? "Owner account: full access, free."
    : a.level==="pro" ? `Pro: full access until ${new Date(a.paidUntil).toLocaleDateString()}.`
    : a.level==="trial" ? `Free trial, day ${a.day} of ${a.trialDays}. ${a.freeVisible} leads are visible; the rest are blurred.`
    : `Your free trial has ended. Pay $${PRICE} to see all leads for 30 days.`;
  $("#upgradeBtn").hidden = a.level==="owner";
  $("#upgradeBtn").textContent = a.level==="pro" ? `Extend 30 days: $${PRICE}` : `Get Pro: $${PRICE} / 30 days`;
  const cats=["All",...[...new Set(data.leads.map(l=>l.cat))].sort()];
  $("#chips").innerHTML = cats.map(c=>`<button class="chip ${c===cat?"on":""}" data-cat="${esc(c)}" aria-pressed="${c===cat}">${esc(c)}</button>`).join("");
  const sel=$("#fPlatform"), cur=sel.value, plats=[...new Set(data.leads.map(l=>l.platform))].sort();
  sel.innerHTML = '<option value="">All platforms</option>'+plats.map(p=>`<option ${p===cur?"selected":""}>${esc(p)}</option>`).join("");
  const q=$("#search").value.toLowerCase(), p=sel.value, t=$("#fType").value;
  const list=data.leads.filter(l=>(cat==="All"||l.cat===cat)&&(!p||l.platform===p)&&(!t||l.type===t)&&(!q||(!l.locked&&(l.name+l.book).toLowerCase().includes(q))));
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
["search","fPlatform","fType"].forEach(id=>$("#"+id).addEventListener("input",renderDash));

$("#authForm").addEventListener("submit", async e=>{
  e.preventDefault();
  const f=Object.fromEntries(new FormData(e.target)), btn=$("#authSubmit"); btn.disabled=true;
  try {
    me=(await api(mode,f)).user; $("#authModal").close(); e.target.reset(); showView();
    if(mode==="signup"&&pendingPlan==="paid") upgrade();
  } catch(err){ $("#authError").textContent=err.message }
  btn.disabled=false;
});

(async function init(){
  $("#yr").textContent=new Date().getFullYear();
  $("#previewGrid").innerHTML=SAMPLES.map(sampleCard).join("");
  try { me=(await api("me")).user } catch {}
  showView();
  if(new URLSearchParams(location.search).get("paid")){
    history.replaceState(null,"","/"); toast("Payment received. Updating your access...");
    for(let i=0;i<5&&me;i++){ await new Promise(r=>setTimeout(r,2000)); await loadLeads(); if(data&&["pro","owner"].includes(data.access.level)){toast("Pro is active. Enjoy all leads.");break} }
  }
})();
