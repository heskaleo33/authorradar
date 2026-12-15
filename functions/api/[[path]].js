// AuthorRadar API: Cloudflare Pages Function + D1 + Stripe Checkout.
const PRICE_CENTS = 2000, PLAN_DAYS = 30, TRIAL_DAYS = 3, FREE_VISIBLE = 5, DAY = 864e5;
const enc = new TextEncoder();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
const sha = async s => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
const rand = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const J = (d, s = 200, h = {}) => new Response(JSON.stringify(d), {status: s, headers: {"content-type": "application/json", "cache-control": "no-store", ...h}});
const err = (m, s = 400) => J({error: m}, s);

async function hashPw(pw, salt) {
  const k = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: 100000}, k, 256));
}
const cookie = (v, age) => `sid=${v}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${age}`;

async function getUser(req, env) {
  const m = (req.headers.get("cookie") || "").match(/(?:^|;\s*)sid=([a-f0-9]+)/);
  if (!m) return null;
  return await env.DB.prepare("SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires>?")
    .bind(await sha(m[1]), Date.now()).first();
}
async function startSession(env, uid) {
  const t = rand(32);
  await env.DB.prepare("INSERT INTO sessions(token_hash,user_id,expires) VALUES(?,?,?)").bind(await sha(t), uid, Date.now() + 30 * DAY).run();
  return cookie(t, 30 * 86400);
}
function access(u) {
  const n = Date.now(), day = Math.floor((n - u.created_at) / DAY) + 1;
  const level = u.is_owner ? "owner" : u.paid_until > n ? "pro" : day <= TRIAL_DAYS ? "trial" : "expired";
  return {level, day, trialDays: TRIAL_DAYS, freeVisible: FREE_VISIBLE, paidUntil: u.paid_until};
}
const pub = u => ({name: u.name, email: u.email});

async function verifyStripe(body, header, secret) {
  const parts = (header || "").split(",");
  const t = (parts.find(p => p.startsWith("t=")) || "").slice(2);
  const sigs = parts.filter(p => p.startsWith("v1=")).map(p => p.slice(3));
  if (!t || !sigs.length || Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const k = await crypto.subtle.importKey("raw", enc.encode(secret), {name: "HMAC", hash: "SHA-256"}, false, ["sign"]);
  const good = hex(await crypto.subtle.sign("HMAC", k, enc.encode(`${t}.${body}`)));
  return sigs.includes(good);
}

export async function onRequest({request, env, params}) {
  const route = [].concat(params.path || []).join("/");
  const method = request.method;
  try {
    // Stripe webhook: raw body, signature checked, no cookie needed
    if (route === "webhook" && method === "POST") {
      const body = await request.text();
      if (!env.STRIPE_WEBHOOK_SECRET || !(await verifyStripe(body, request.headers.get("stripe-signature"), env.STRIPE_WEBHOOK_SECRET))) return err("Bad signature", 400);
      const ev = JSON.parse(body);
      if (ev.type === "checkout.session.completed" && ev.data.object.payment_status === "paid") {
        const s = ev.data.object, uid = Number(s.client_reference_id);
        if (uid) {
          const ins = await env.DB.prepare("INSERT OR IGNORE INTO payments(session_id,user_id,amount,created_at) VALUES(?,?,?,?)").bind(s.id, uid, s.amount_total, Date.now()).run();
          if (ins.meta.changes) await env.DB.prepare("UPDATE users SET paid_until=MAX(paid_until,?1)+?2 WHERE id=?3").bind(Date.now(), PLAN_DAYS * DAY, uid).run();
        }
      }
      return J({ok: true});
    }

    if (method === "POST" && !(request.headers.get("content-type") || "").includes("application/json")) return err("Bad request", 415);
    const data = method === "POST" ? await request.json().catch(() => ({})) : {};

    if (route === "signup" && method === "POST") {
      const email = String(data.email || "").trim().toLowerCase(), pw = String(data.password || ""), name = String(data.name || "").trim().slice(0, 80) || "there";
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return err("Enter a valid email address.");
      if (pw.length < 8) return err("Password must be at least 8 characters.");
      if (await env.DB.prepare("SELECT 1 FROM users WHERE email=?").bind(email).first()) return err("That email already has an account. Log in instead.", 409);
      const salt = rand(16), r = await env.DB.prepare("INSERT INTO users(email,name,pw_hash,salt,created_at) VALUES(?,?,?,?,?)").bind(email, name, await hashPw(pw, salt), salt, Date.now()).run();
      return J({user: {name, email}}, 200, {"set-cookie": await startSession(env, r.meta.last_row_id)});
    }
    if (route === "login" && method === "POST") {
      const email = String(data.email || "").trim().toLowerCase();
      const u = await env.DB.prepare("SELECT * FROM users WHERE email=?").bind(email).first();
      if (!u || (await hashPw(String(data.password || ""), u.salt)) !== u.pw_hash) return err("Email or password is incorrect. Check both and try again.", 401);
      return J({user: pub(u)}, 200, {"set-cookie": await startSession(env, u.id)});
    }
    if (route === "logout" && method === "POST") {
      const m = (request.headers.get("cookie") || "").match(/sid=([a-f0-9]+)/);
      if (m) await env.DB.prepare("DELETE FROM sessions WHERE token_hash=?").bind(await sha(m[1])).run();
      return J({ok: true}, 200, {"set-cookie": cookie("", 0)});
    }

    const u = await getUser(request, env);
    if (route === "me") return J({user: u ? pub(u) : null});
    if (!u) return err("Please log in.", 401);

    if (route === "leads" && method === "GET") {
      const a = access(u), {results} = await env.DB.prepare("SELECT * FROM leads ORDER BY id").all();
      const leads = results.map((l, i) => (a.level === "owner" || a.level === "pro" || (a.level === "trial" && i < FREE_VISIBLE))
        ? l : {id: l.id, locked: true, cat: l.cat, type: l.type, platform: l.platform});  // locked leads never include private details
      return J({access: a, leads});
    }
    if (route === "checkout" && method === "POST") {
      if (!env.STRIPE_SECRET_KEY) return err("Payments are not set up yet.", 500);
      const origin = new URL(request.url).origin, f = new URLSearchParams({
        mode: "payment", "line_items[0][quantity]": "1", "line_items[0][price_data][currency]": "usd",
        "line_items[0][price_data][unit_amount]": String(PRICE_CENTS), "line_items[0][price_data][product_data][name]": "AuthorRadar Pro (30 days)",
        client_reference_id: String(u.id), customer_email: u.email, success_url: origin + "/?paid=1", cancel_url: origin + "/"});
      const r = await fetch("https://api.stripe.com/v1/checkout/sessions", {method: "POST", headers: {authorization: "Bearer " + env.STRIPE_SECRET_KEY, "content-type": "application/x-www-form-urlencoded"}, body: f});
      const s = await r.json();
      return r.ok ? J({url: s.url}) : err("Could not start checkout. Try again.", 502);
    }
    return err("Not found", 404);
  } catch (e) { return err("Server error. Try again.", 500); }
}
