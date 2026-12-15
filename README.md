# AuthorRadar
public/    website (index.html, style.css, script.js)  -> Cloudflare Pages "build output directory"
functions/ API (accounts, paywall, Stripe)            -> deployed automatically by Cloudflare Pages
database/  schema.sql + seed.sql                      -> paste into Cloudflare D1 console (never served publicly)
Setup steps: see the chat instructions (GitHub -> D1 -> Pages -> Stripe -> owner account).
