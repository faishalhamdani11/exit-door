"use strict";
/* ExitDoor — live exit-capacity analytics for long-tail Solana tokens.
   Data: CoinGecko API (trending/new Solana onchain pools, SOL price) and,
   keyless, CoinGecko's GeckoTerminal onchain API for mint/search lookup.
   With a user-supplied CoinGecko key, every call goes to CoinGecko.
   No simulated data anywhere: API failures are shown as failures. */

const $ = (s) => document.querySelector(s);
const SOL_MINT = "So11111111111111111111111111111111111111112";
const CACHE_MS = 3 * 60 * 1000;
let state = { feed: "trending", tokens: [], selected: null, compare: [], fetchedAt: null, sort: "mirage" };

/* ---------- API routing ---------- */
function api() {
  const key = localStorage.getItem("exitdoor_cg_key") || "";
  const tier = localStorage.getItem("exitdoor_cg_tier") || "demo";
  if (key && tier === "pro") return { cg: "https://pro-api.coingecko.com/api/v3", onchain: "https://pro-api.coingecko.com/api/v3/onchain", headers: { "x-cg-pro-api-key": key } };
  if (key) return { cg: "https://api.coingecko.com/api/v3", onchain: "https://api.coingecko.com/api/v3/onchain", headers: { "x-cg-demo-api-key": key } };
  // Keyless: CoinGecko serves prices publicly but gates onchain endpoints
  // (HTTP 401 verified 11 Dec 2026), so onchain calls use GeckoTerminal,
  // CoinGecko's own onchain product with the identical schema.
  return { cg: "https://api.coingecko.com/api/v3", onchain: "https://api.geckoterminal.com/api/v2", headers: {} };
}
async function getJSON(url, retried) {
  const r = await fetch(url, { headers: { accept: "application/json", ...api().headers } });
  if (r.status === 429 && !retried) { await new Promise((res) => setTimeout(res, 4000)); return getJSON(url, true); }
  if (r.status === 429) throw new Error("CoinGecko rate limit hit (HTTP 429). Wait a minute, or add your own free API key — ExitDoor won't fake the numbers meanwhile.");
  if (!r.ok) throw new Error(`Data request failed (HTTP ${r.status}).`);
  return r.json();
}

/* ---------- the model (see Method) ---------- */
// Y = quote-side reserve ≈ total reserve / 2. Sell S at spot -> impact i=(S/Y)/(1+S/Y)
const quoteSide = (t) => t.reserve / 2;
const doorAt = (t, i) => quoteSide(t) * i / (1 - i);        // $ of tokens at spot
const proceedsAt = (t, i) => quoteSide(t) * i;              // $ actually received
const impactOf = (t, s) => { const r = s / quoteSide(t); return r / (1 + r); };
const doorShare = (t) => doorAt(t, 0.05) / t.fdv;           // 5% door as share of FDV
function verdict(t) {
  const s = doorShare(t) * 100;
  if (s >= 0.5) return ["Wide door", "wide"];
  if (s >= 0.15) return ["Moderate", "moderate"];
  if (s >= 0.05) return ["Narrow door", "narrow"];
  return ["Liquidity mirage", "mirage"];
}

/* ---------- formatting ---------- */
function usd(n, digits) {
  if (!isFinite(n)) return "—";
  const a = Math.abs(n);
  if (a >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
  if (a >= 1e6) return "$" + (n / 1e6).toFixed(a >= 1e7 ? 1 : 2) + "M";
  if (a >= 1e4) return "$" + Math.round(n / 1e3) + "K";
  if (a >= 1e3) return "$" + (n / 1e3).toFixed(1) + "K";
  if (a >= 100) return "$" + Math.round(n).toLocaleString("en-US");
  if (a >= 1) return "$" + n.toFixed(digits ?? 2);
  if (a > 0) return "$" + n.toPrecision(2);
  return "$0";
}
const pct = (n, d = 1) => (isFinite(n) ? (n > 0 ? "+" : "") + n.toFixed(d) + "%" : "—");
function age(iso) {
  if (!iso) return "—";
  const s = (Date.now() - new Date(iso)) / 1000;
  if (s < 3600) return Math.max(1, Math.round(s / 60)) + "m old";
  if (s < 86400) return Math.round(s / 3600) + "h old";
  if (s < 86400 * 90) return Math.round(s / 86400) + "d old";
  if (s < 86400 * 730) return Math.round(s / (86400 * 30.4)) + "mo old";
  return (s / (86400 * 365)).toFixed(1) + "y old";
}
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function avatar(t) {
  return t.image
    ? `<img src="${esc(t.image)}" alt="" loading="lazy" onerror="this.outerHTML='<span class=ph>${esc((t.symbol || "?")[0])}</span>'">`
    : `<span class="ph">${esc((t.symbol || "?")[0])}</span>`;
}
// exit capacity per $100 of FDV, in cents unless it reaches a dollar
const cents = (share) => { const c = share * 10000; return c >= 100 ? "$" + (c / 100).toFixed(2) : c >= 1 ? c.toFixed(1) + "¢" : c.toFixed(2) + "¢"; };

/* ---------- parsing CoinGecko / GeckoTerminal pools ---------- */
function tokenFromPool(pool, included) {
  const a = pool.attributes, rel = pool.relationships || {};
  const baseId = rel.base_token?.data?.id || "";
  const mint = baseId.replace(/^solana_/, "");
  const info = included[baseId] || {};
  const t = {
    mint,
    symbol: info.symbol || (a.name || "?").split(" / ")[0],
    name: info.name || (a.name || "").split(" / ")[0],
    image: info.image_url && !/missing/.test(info.image_url) ? info.image_url : "",
    pool: a.address, poolName: a.name, dex: rel.dex?.data?.id || "",
    createdAt: a.pool_created_at,
    price: parseFloat(a.base_token_price_usd),
    fdv: parseFloat(a.fdv_usd), mcap: parseFloat(a.market_cap_usd),
    reserve: parseFloat(a.reserve_in_usd),
    volume24: parseFloat(a.volume_usd?.h24),
    change24: parseFloat(a.price_change_percentage?.h24),
    change1: parseFloat(a.price_change_percentage?.h1),
    tx24: a.transactions?.h24 || null,
  };
  return t;
}
function usable(t) { return t.mint && t.mint !== SOL_MINT && t.fdv > 0 && t.reserve > 500 && isFinite(t.price); }
function dedupeDeepest(tokens) {
  const by = new Map();
  for (const t of tokens.filter(usable)) if (!by.has(t.mint) || t.reserve > by.get(t.mint).reserve) by.set(t.mint, t);
  return [...by.values()];
}
function includedMap(d) { const m = {}; for (const i of d.included || []) m[i.id] = i.attributes; return m; }

async function fetchFeed(feed, force) {
  const ck = "exitdoor_cache_" + feed;
  if (!force) {
    try { const c = JSON.parse(localStorage.getItem(ck)); if (c && Date.now() - c.at < CACHE_MS) return c; } catch {}
  }
  const path = feed === "new" ? "new_pools" : "trending_pools";
  const pages = [];
  for (const p of [1, 2]) {
    const d = await getJSON(`${api().onchain}/networks/solana/${path}?include=base_token,quote_token&page=${p}`);
    pages.push(...(d.data || []).map((pool) => tokenFromPool(pool, includedMap(d))));
    if (p === 1) await new Promise((r) => setTimeout(r, 1100)); // be polite keyless
  }
  const out = { at: Date.now(), tokens: dedupeDeepest(pages) };
  try { localStorage.setItem(ck, JSON.stringify(out)); } catch {}
  return out;
}

async function lookupMint(mint) {
  const d = await getJSON(`${api().onchain}/networks/solana/tokens/${encodeURIComponent(mint)}?include=top_pools`);
  const info = d.data.attributes;
  const pools = (d.included || []).filter((i) => i.type === "pool");
  if (!pools.length) throw new Error("That mint exists, but CoinGecko shows no pools for it — there is no door to measure.");
  const inc = { ["solana_" + mint]: info };
  const cands = pools.map((p) => tokenFromPool(p, inc)).filter((t) => t.mint === mint && t.reserve > 0);
  if (!cands.length) throw new Error("No usable pool found for that mint.");
  const t = cands.sort((x, y) => y.reserve - x.reserve)[0];
  t.totalReserve = parseFloat(info.total_reserve_in_usd);
  t.poolCount = pools.length;
  if (!(t.fdv > 0)) t.fdv = parseFloat(info.fdv_usd);
  return t;
}
async function searchToken(q) {
  if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(q)) return lookupMint(q);
  const d = await getJSON(`${api().onchain}/search/pools?query=${encodeURIComponent(q)}&network=solana&include=base_token`);
  const toks = dedupeDeepest((d.data || []).map((p) => tokenFromPool(p, includedMap(d))));
  if (!toks.length) throw new Error(`No Solana token with a real pool matched “${q}”.`);
  // prefer an exact symbol match, then deepest pool
  const exact = toks.filter((t) => t.symbol.toLowerCase() === q.toLowerCase());
  return (exact.length ? exact : toks).sort((a, b) => b.reserve - a.reserve)[0];
}

/* ---------- rendering ---------- */
function setStatus(msg, err) { const el = $("#status"); el.textContent = msg || ""; el.className = "status" + (err ? " err" : ""); }

function renderHeadline() {
  const ts = state.tokens; if (!ts.length) return;
  const fdv = ts.reduce((s, t) => s + t.fdv, 0);
  const door = ts.reduce((s, t) => s + doorAt(t, 0.05), 0);
  const narrow = [...ts].sort((a, b) => doorShare(a) - doorShare(b))[0];
  const label = state.feed === "new" ? "newest Solana pools" : "trending Solana tokens";
  $("#headline").innerHTML = `
    <div class="stat"><div class="v">${usd(fdv)}</div><div class="k">combined FDV of ${ts.length} ${label} right now</div></div>
    <div class="stat"><div class="v amber">${usd(door)}</div><div class="k">can actually be sold across all of them before ~5% price impact</div></div>
    <div class="stat"><div class="v">${cents(door / fdv)}</div><div class="k">of exit capacity per $100 of headline valuation</div></div>
    <div class="stat"><div class="v red">${esc(narrow.symbol)}</div><div class="k">narrowest door: ${usd(narrow.fdv)} FDV, ${usd(doorAt(narrow, 0.05))} door at 5%</div></div>`;
  $("#asOf").textContent = `Live CoinGecko onchain data · fetched ${new Date(state.fetchedAt).toLocaleString()} · main pool per token · constant-product estimate`;
}

function sorted() {
  const s = state.sort, ts = [...state.tokens];
  const by = {
    mirage: (a, b) => doorShare(a) - doorShare(b),
    fdv: (a, b) => b.fdv - a.fdv,
    reserve: (a, b) => b.reserve - a.reserve,
    volume: (a, b) => (b.volume24 || 0) - (a.volume24 || 0),
    door: (a, b) => doorAt(b, 0.05) - doorAt(a, 0.05),
  };
  return ts.sort(by[s] || by.mirage);
}

function renderTable() {
  const ts = sorted();
  const maxShare = Math.max(...ts.map(doorShare), 0.0001);
  $("#rankBody").innerHTML = ts.map((t, i) => `
    <tr data-mint="${esc(t.mint)}" class="${state.selected?.mint === t.mint ? "sel" : ""}">
      <td class="rank">${i + 1}</td>
      <td><div class="tok">${avatar(t)}<div><div class="sym">${esc(t.symbol)}</div><div class="meta">${esc(t.dex)} · ${age(t.createdAt)}</div></div></div></td>
      <td class="num">${usd(t.fdv)}</td>
      <td class="num hide-s">${usd(t.reserve)}</td>
      <td class="num"><b>${usd(doorAt(t, 0.05))}</b></td>
      <td class="hide-m doorcell"><div class="doorbar"><i style="width:${Math.max(2, doorShare(t) / maxShare * 100)}%"></i></div><small>${cents(doorShare(t))}</small></td>
          </tr>`).join("");
  document.querySelectorAll("#rankBody tr").forEach((tr) =>
    tr.addEventListener("click", () => select(state.tokens.find((t) => t.mint === tr.dataset.mint), true)));
}

function select(t, scroll) {
  if (!t) return;
  state.selected = t;
  renderTable(); renderDetail();
  if (scroll && window.innerWidth <= 920) $("#detail").scrollIntoView({ behavior: "smooth", block: "start" });
}

function renderDetail() {
  const t = state.selected, el = $("#detail");
  if (!t) { el.innerHTML = `<p class="empty">Pick a token to measure its door.</p>`; return; }
  const [vLabel, vClass] = verdict(t);
  const resW = Math.min(100, t.reserve / t.fdv * 100), doorW = Math.min(100, doorShare(t) * 100);
  const tx = t.tx24;
  el.innerHTML = `
    <div class="dhead">${avatar(t)}<div><h3 class="name">${esc(t.symbol)}</h3>
      <div class="meta">${esc(t.name)} · ${esc(t.dex)} · pool ${age(t.createdAt)}</div></div></div>
    <span class="verdict v-${vClass}">${vLabel}</span>
    <p class="bigline">A <b>${usd(t.fdv)}</b> valuation with a <b>${usd(doorAt(t, 0.05))}</b> door — ${cents(doorShare(t))} can leave per $100 of FDV before the price moves 5%.</p>
    <div class="scale" title="To scale: full bar = FDV">
      <div class="bar"><div class="reserve" style="width:${resW}%"></div><div class="door5" style="width:${doorW}%"></div></div>
      <div class="labels"><span class="l-door">■ 5% door ${usd(doorAt(t, 0.05))}</span><span class="l-res">■ reserve ${usd(t.reserve)}</span><span>FDV ${usd(t.fdv)}</span></div>
    </div>
    <div class="doors">${[0.02, 0.05, 0.10].map((i) => `
      <div class="doorbox"><div class="p">${i * 100}% impact</div><div class="a">${usd(doorAt(t, i))}</div>
      <div class="b">sellable at spot<br>≈ ${usd(proceedsAt(t, i))} received</div></div>`).join("")}
    </div>
    <p class="whale">The 1% holder test: selling 1% of FDV (${usd(t.fdv * .01)} at spot) in one go ≈ <b>${(impactOf(t, t.fdv * .01) * 100).toFixed(0)}% price impact</b>, receiving ≈ <b>${usd(t.fdv * .01 * (1 - impactOf(t, t.fdv * .01)))}</b>.</p>
    <div class="sliderbox">
      <label for="sellRange">“I need to sell…” <b id="sellAmt"></b></label>
      <input id="sellRange" type="range" min="0" max="100" value="38">
      <div class="out" id="sellOut"></div>
    </div>
    <div class="kv">
      <div><span>Price</span><b>${usd(t.price)}</b></div>
      <div><span>FDV / reserve</span><b>${(t.fdv / t.reserve).toFixed(1)}×</b></div>
      <div><span>24h volume</span><b>${usd(t.volume24)}</b></div>
      <div><span>Volume / reserve</span><b>${isFinite(t.volume24) ? (t.volume24 / t.reserve).toFixed(2) + "×" : "—"}</b></div>
      <div><span>Price 1h / 24h</span><b>${pct(t.change1)} / ${pct(t.change24)}</b></div>
      <div><span>Trades 24h</span><b>${tx ? (tx.buys + tx.sells).toLocaleString() + ` (${tx.buyers.toLocaleString()} buyers)` : "—"}</b></div>
      ${t.totalReserve ? `<div><span>All pools reserve</span><b>${usd(t.totalReserve)} (${t.poolCount} top pools)</b></div>` : ""}
      <div><span>Mint</span><b title="${esc(t.mint)}">${esc(t.mint.slice(0, 6))}…${esc(t.mint.slice(-4))}</b></div>
    </div>
    <div class="actions">
      <button class="primary" id="cmpBtn" type="button">＋ Compare</button>
      <button class="ghost" id="cardBtn" type="button">⬇ Share card</button>
      <button class="ghost" id="copyBtn" type="button">Copy summary</button>
    </div>
    <p class="fine">Main pool ${esc(t.poolName || "")} · constant-product estimate, fees excluded · data ${new Date(state.fetchedAt || Date.now()).toLocaleTimeString()} · CoinGecko</p>`;

  // log-scale sell slider: $100 .. max(2× reserve, $10K)
  const range = $("#sellRange"), lo = Math.log(100), hi = Math.log(Math.max(t.reserve * 2, 10000));
  const upd = () => {
    const s = Math.exp(lo + (hi - lo) * range.value / 100), i = impactOf(t, s);
    $("#sellAmt").textContent = usd(s) + " worth";
    $("#sellOut").innerHTML = `≈ <b>${(i * 100).toFixed(i < 0.1 ? 1 : 0)}%</b> average price impact · you receive ≈ <b>${usd(s * (1 - i))}</b>${i > 0.5 ? " — the door is effectively closed at this size." : i > 0.15 ? " — you are the market now." : ""}`;
  };
  range.addEventListener("input", upd); upd();
  $("#cmpBtn").addEventListener("click", () => addCompare(t));
  $("#cardBtn").addEventListener("click", () => shareCard(t));
  $("#copyBtn").addEventListener("click", async (e) => {
    await navigator.clipboard.writeText(summaryText(t)).catch(() => {});
    e.target.textContent = "Copied ✓"; setTimeout(() => (e.target.textContent = "Copy summary"), 1600);
  });
}

function summaryText(t) {
  return `${t.symbol} on Solana: ${usd(t.fdv)} FDV, but only ~${usd(doorAt(t, 0.05))} can be sold before ~5% price impact (${cents(doorShare(t))} per $100 of FDV). Main pool reserve ${usd(t.reserve)} (${t.dex}). Measured with ExitDoor, live CoinGecko onchain data, ${new Date(state.fetchedAt || Date.now()).toLocaleString()}. Constant-product estimate, not a quote.`;
}

/* ---------- compare ---------- */
function addCompare(t) {
  if (state.compare.some((c) => c.mint === t.mint)) return;
  state.compare = [...state.compare.slice(-1), t];
  renderCompare();
  $("#compare").scrollIntoView({ behavior: "smooth", block: "start" });
}
function renderCompare() {
  const el = $("#compareBody"), [a, b] = state.compare;
  const card = (t) => t ? `
    <div class="card"><button class="ghost x" data-x="${esc(t.mint)}" type="button">✕</button>
      <h4>${esc(t.symbol)}</h4><div class="meta" style="color:var(--faint);font-size:12px">${esc(t.dex)} · pool ${age(t.createdAt)} · ${verdict(t)[0]}</div>
      ${[["FDV (the building)", usd(t.fdv)], ["Pool reserve", usd(t.reserve)], ["2% door", usd(doorAt(t, .02))],
         ["5% door", usd(doorAt(t, .05))], ["10% door", usd(doorAt(t, .10))],
         ["Exit per $100 FDV", cents(doorShare(t))], ["FDV / reserve", (t.fdv / t.reserve).toFixed(1) + "×"],
         ["24h volume", usd(t.volume24)]].map(([k, v]) => `<div class="row2"><span>${k}</span><b>${v}</b></div>`).join("")}
    </div>` : `<div class="placeholder">Empty slot — open a token above and press ＋ Compare</div>`;
  let note = "";
  if (a && b) {
    const [wide, narrow] = doorShare(a) > doorShare(b) ? [a, b] : [b, a];
    const x = doorShare(wide) / doorShare(narrow);
    note = `<p class="cmp-note">Per dollar of valuation, <b>${esc(wide.symbol)}</b>’s door is <b>${x >= 10 ? Math.round(x) : x.toFixed(1)}× wider</b> than ${esc(narrow.symbol)}’s — ${cents(doorShare(wide))} vs ${cents(doorShare(narrow))} of 5% exit capacity. Same chart, very different fire exit.</p>`;
  }
  el.innerHTML = `<div class="cmp">${card(a)}${card(b)}</div>${note}`;
  el.querySelectorAll("[data-x]").forEach((btn) => btn.addEventListener("click", () => {
    state.compare = state.compare.filter((c) => c.mint !== btn.dataset.x); renderCompare();
  }));
}

/* ---------- share card (canvas PNG) ---------- */
function shareCard(t) {
  const c = document.createElement("canvas"); c.width = 1200; c.height = 630;
  const x = c.getContext("2d");
  x.fillStyle = "#101214"; x.fillRect(0, 0, 1200, 630);
  const g = x.createRadialGradient(1020, 40, 40, 1020, 40, 620);
  g.addColorStop(0, "rgba(255,178,36,.22)"); g.addColorStop(1, "rgba(255,178,36,0)");
  x.fillStyle = g; x.fillRect(0, 0, 1200, 630);
  // building + door, to scale-ish (door min visible, labelled)
  x.fillStyle = "#262b31"; x.fillRect(820, 90, 290, 450);
  x.fillStyle = "rgba(242,239,231,.16)";
  for (let r = 0; r < 9; r++) for (let col = 0; col < 5; col++) x.fillRect(845 + col * 54, 120 + r * 44, 26, 20);
  const dw = Math.max(7, Math.min(200, 290 * Math.sqrt(doorShare(t)) * 2.2));
  x.fillStyle = "#ffb224"; x.fillRect(965 - dw / 2, 540 - 120, dw, 120);
  x.fillStyle = "#f2efe7"; x.font = "600 25px -apple-system,Segoe UI,Roboto,sans-serif";
  x.fillText("EXITDOOR · SOLANA LIQUIDITY, MEASURED HONESTLY", 64, 84);
  x.font = "500 84px Georgia,serif"; x.fillText(t.symbol.slice(0, 14), 60, 190);
  x.font = "500 40px Georgia,serif"; x.fillStyle = "#a7adb6";
  x.fillText(`${usd(t.fdv)} building.`, 64, 262);
  x.fillStyle = "#ffb224"; x.fillText(`${usd(doorAt(t, 0.05))} door.`, 64, 322);
  x.fillStyle = "#f2efe7"; x.font = "28px -apple-system,Segoe UI,Roboto,sans-serif";
  x.fillText(`${cents(doorShare(t))} can leave per $100 of FDV`, 64, 392);
  x.fillText(`before ~5% price impact · ${verdict(t)[0]}`, 64, 434);
  x.fillStyle = "#767e89"; x.font = "21px ui-monospace,Menlo,monospace";
  x.fillText(`reserve ${usd(t.reserve)} · ${t.dex} · 24h vol ${usd(t.volume24)}`, 64, 520);
  x.fillText(`Live CoinGecko onchain data · ${new Date(state.fetchedAt || Date.now()).toLocaleString()} · estimate, not a quote`, 64, 562);
  const a = document.createElement("a");
  a.download = `exitdoor-${t.symbol.replace(/[^\w-]/g, "") || "token"}.png`;
  a.href = c.toDataURL("image/png"); a.click();
}

/* ---------- wiring ---------- */
async function load(feed, force) {
  state.feed = feed;
  $("#tabTrending").classList.toggle("active", feed === "trending");
  $("#tabNew").classList.toggle("active", feed === "new");
  setStatus("Fetching live CoinGecko onchain pools…");
  try {
    const { at, tokens } = await fetchFeed(feed, force);
    state.tokens = tokens; state.fetchedAt = at;
    if (!tokens.length) throw new Error("CoinGecko returned no usable Solana pools just now. Try Refresh in a moment.");
    setStatus("");
    renderHeadline();
    state.selected = sorted()[0];
    renderTable(); renderDetail();
  } catch (e) {
    setStatus(e.message, true);
    $("#headline").innerHTML = `<div class="skel">Live data unavailable right now — ${esc(e.message)}</div>`;
  }
}
$("#tabTrending").addEventListener("click", () => load("trending"));
$("#tabNew").addEventListener("click", () => load("new"));
$("#refreshBtn").addEventListener("click", () => load(state.feed, true));
$("#sortSel").addEventListener("change", (e) => { state.sort = e.target.value; renderTable(); });
$("#searchForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const q = $("#searchInput").value.trim(); if (!q) return;
  setStatus(`Measuring “${q}” on CoinGecko…`);
  try {
    const t = await searchToken(q);
    if (!state.tokens.some((x) => x.mint === t.mint)) state.tokens = [t, ...state.tokens];
    else state.tokens = state.tokens.map((x) => (x.mint === t.mint ? { ...x, ...t } : x));
    state.fetchedAt = Date.now(); setStatus("");
    select(state.tokens.find((x) => x.mint === t.mint), true);
  } catch (err) { setStatus(err.message, true); }
});

const dlg = $("#keyDialog");
$("#keyBtn").addEventListener("click", () => { $("#keyInput").value = localStorage.getItem("exitdoor_cg_key") || ""; $("#keyTier").value = localStorage.getItem("exitdoor_cg_tier") || "demo"; dlg.showModal(); });
$("#keyForm").addEventListener("submit", (e) => {
  const v = e.submitter?.value;
  if (v === "save") { localStorage.setItem("exitdoor_cg_key", $("#keyInput").value.trim()); localStorage.setItem("exitdoor_cg_tier", $("#keyTier").value); load(state.feed, true); }
  if (v === "clear") { localStorage.removeItem("exitdoor_cg_key"); load(state.feed, true); }
});

getJSON(`${api().cg}/simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true`)
  .then((d) => { const s = d.solana; $("#solChip").innerHTML = `SOL <b>$${s.usd.toLocaleString()}</b> <span class="${s.usd_24h_change >= 0 ? "up" : "down"}">${pct(s.usd_24h_change)}</span>`; })
  .catch(() => { $("#solChip").textContent = "SOL —"; });

$("#csvBtn").addEventListener("click", () => {
  const rows = [["symbol","name","mint","dex","pool","pool_created_at","fdv_usd","reserve_usd","door_2pct_usd","door_5pct_usd","door_10pct_usd","exit_cents_per_100_fdv","fdv_to_reserve","volume_24h_usd","price_usd","change_24h_pct","fetched_at"],
    ...sorted().map((t) => [t.symbol,t.name,t.mint,t.dex,t.pool,t.createdAt,t.fdv,t.reserve,doorAt(t,.02),doorAt(t,.05),doorAt(t,.10),(doorShare(t)*10000).toFixed(3),(t.fdv/t.reserve).toFixed(2),t.volume24,t.price,t.change24,new Date(state.fetchedAt).toISOString()])];
  const csv = rows.map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g,'""')}"`).join(",")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = `exitdoor-solana-${state.feed}.csv`; a.click(); URL.revokeObjectURL(a.href);
});

renderCompare();
load("trending").then(async () => {
  const mint = new URLSearchParams(location.search).get("mint");
  if (mint) { $("#searchInput").value = mint; $("#searchForm").requestSubmit(); }
});
