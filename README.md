# ExitDoor — How much can actually leave a Solana token?

**The market cap is the building. We measure the door.**

A long-tail Solana token can show a $100M+ valuation while only a few thousand dollars can be sold before the price moves 5%. ExitDoor turns live CoinGecko onchain pool data into the number dashboards usually hide: **exit capacity** — how much can leave, at 2% / 5% / 10% average price impact, next to the headline FDV.

Built for the **CoinGecko Long Tail hackathon — Analytics, Data & Media** track on Superteam Earn. A separate project from any other track entry: this is pure analytics/media, no payments, no trading, no wallet.

![Live headline: combined FDV vs real exit capacity](screenshots/01-headline.png)

## What it does

- **A live data story, not a table of numbers.** The hero computes, from the current CoinGecko feed, the combined FDV of trending Solana tokens vs. how much can actually be sold before ~5% impact — e.g. on 11 Dec 2026: *$1.31B of FDV, $619K of 5% exit capacity, 4.7¢ per $100 of valuation.*
- **Ranking by narrowest door** (also sortable by FDV, pool depth, volume, door size), one row per token using its deepest pool in the feed, with FDV, reserve, 5% door and exit-per-$100 bars. Tabs for **Trending** and **New pools**.
- **Token detail**: verdict (Wide / Moderate / Narrow / Liquidity mirage), a to-scale FDV-vs-reserve-vs-door bar, 2/5/10% doors with estimated proceeds, the **“1% holder test”** (what happens if 1% of FDV is sold at once), an interactive *“I need to sell…”* slider, FDV/reserve, volume/reserve, pool age, trades, mint.
- **Any token**: search by name/symbol or paste a Solana mint (also shareable as `?mint=…`), including all-pools reserve.
- **Side-by-side compare** with a plain-English takeaway (“per dollar of valuation, X's door is 6.8× wider…”).
- **Shareable**: one-click 1200×630 PNG share card, copyable summary, and full **CSV export** of the ranking with fetch timestamp.
- **Honest states**: every figure carries its fetch time; rate limits and API failures are shown as errors, never replaced with simulated data. 3-minute local cache, labelled.

![Ranking and token detail](screenshots/02-ranking-detail.png)
![Side-by-side compare](screenshots/03-compare.png)
![Share card](screenshots/04-share-card.png)

## The model (and its limits)

For a constant-product pool (`x·y = k`) whose quote-side reserve is worth `Y` dollars, selling tokens worth `S` at spot gives average price impact `i = (S/Y) / (1 + S/Y)`. Inverting:

```
S = Y · i / (1 − i)        proceeds = Y · i        Y ≈ total reserve / 2
```

Worked example: a $200,000 pool → Y = $100,000 → 5% door = $5,263 of tokens at spot, ≈ $5,000 received. (Verified by plugging S back in: impact = 0.0500.)

Limits, stated in the UI too: this is **not a quote**. Concentrated-liquidity pools (Orca, Raydium CLMM) can be deeper or thinner near the current price than constant-product math suggests; routers split orders across pools, so real capacity is usually somewhat higher than the main pool measured here; fees and MEV are excluded; reserves move every block. Verdict bands are editorial (5% door as a share of FDV) and always shown next to the raw numbers.

## How CoinGecko API is used

CoinGecko onchain data is the entire data layer — there is no other source and no static dataset:

| Data | Endpoint |
|---|---|
| Trending Solana pools (reserves, FDV, volume, txns, pool age, price changes) | `GET /onchain/networks/solana/trending_pools?include=base_token,quote_token` |
| New Solana pools | `GET /onchain/networks/solana/new_pools?include=base_token,quote_token` |
| Any mint + its top pools / total reserve | `GET /onchain/networks/solana/tokens/{mint}?include=top_pools` |
| Token search | `GET /onchain/search/pools?query=…&network=solana` |
| SOL reference price | `GET /simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true` |

CoinGecko gates its onchain endpoints behind a key (keyless requests return HTTP 401 — verified 11 Dec 2026), so keyless visits read the same data through **GeckoTerminal**, CoinGecko's onchain product with the identical schema (`api.geckoterminal.com/api/v2`), while the SOL price always comes from the CoinGecko API. Add your own CoinGecko Demo or Analyst/Pro key in the UI (localStorage only, never committed, sent only to CoinGecko) and **every call switches to the CoinGecko API** (`api.coingecko.com` / `pro-api.coingecko.com`). Attribution — “Data powered by CoinGecko · On-chain data powered by GeckoTerminal” — is in the footer, next to the data timestamps, and on every share card.

## How Solana is used

ExitDoor is Solana-only analytics over Solana onchain market structure: Solana DEX pools (Raydium, Orca, Meteora, PumpSwap, …), their reserves, FDVs, volumes, transaction counts and pool ages, resolved by Solana mint address, with the SOL reference price. No wallet connection is needed to read public market structure — which is the point: anyone can check the door before walking in.

## Run it

No build step, no dependencies.

```bash
git clone https://github.com/faishalhamdani11/exit-door.git
cd exit-door
python3 -m http.server 8000   # or any static server
# open http://localhost:8000
```

Optional: copy `.env.example` for reference — the app itself needs no key; a CoinGecko key can be pasted in the UI (“API key” button) and is stored only in your browser.

Deploy: any static host (GitHub Pages: Settings → Pages → deploy from `main`, root).

## Files

- `index.html` — page, method section, attribution
- `styles.css` — editorial dark theme, responsive desktop/mobile
- `app.js` — API routing (keyless/keyed), exit-capacity model, ranking/detail/compare/CSV/share-card
- `screenshots/` — real captures from the live app (11 Dec 2026)
- `SUBMISSION.md` — hackathon submission package · `demo-script.md` — ≤75s demo script

Not financial advice. Estimates, not quotes.
