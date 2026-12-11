# PAKET SUBMIT SUPERTEAM — ExitDoor (Long Tail: Analytics, Data & Media)

Listing: https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data
Batas aman internal: 15 Des 2026 malam WIB. Faishal submit + upload video sendiri.
Field URL di form sudah ada prefix https:// — tempel tanpa prefix.

## Link to Your Submission (live app)
faishalhamdani11.github.io/exit-door/

## Tweet Link (opsional)
(kosongkan, kecuali Faishal post sendiri)

## Public GitHub repository
github.com/faishalhamdani11/exit-door

## Demo video
(BELUM — naskah di demo-script.md, voiceover Inggris Sebastian menyusul, Faishal upload)

## Project name and one-line pitch
ExitDoor — The market cap is the building, we measure the door: live exit capacity for long-tail Solana tokens, showing how much can actually be sold before 2/5/10% price impact.

## What role does CoinGecko API play in your project? (maks 1000 karakter)
CoinGecko onchain data is the entire data layer; there is no other source and no static dataset. Trending and new Solana pools (reserves, FDV, volume, transactions, pool age, price changes) drive the live headline and the narrowest-door ranking; token + top-pools lookup measures any mint; pool search finds tokens by name; /simple/price gives the SOL reference. Exit capacity is computed transparently from pool reserves with constant-product math (S = Y·i/(1−i), Y ≈ reserve/2), with limits stated in the UI. CoinGecko gates onchain endpoints behind a key (keyless = HTTP 401, verified), so keyless visits read the same data via GeckoTerminal, CoinGecko's onchain product; adding your own Demo/Analyst key (browser localStorage only) switches every call to the CoinGecko API. Attribution is shown with the data and on share cards. No simulated data: rate limits are shown as errors.

## How does your project use Solana?
ExitDoor is Solana-only analytics over Solana onchain market structure: Solana DEX pools (Raydium, Orca, Meteora, PumpSwap and more), their reserves, FDVs, volumes, transaction counts and pool ages, resolved by Solana mint address, with the SOL reference price. It answers a Solana-specific question — in a market of millions of long-tail tokens, how much of a headline valuation can actually exit through the main pool? No wallet is needed to read public market structure, which is the point: anyone can check the door before walking in.

## Team members' X handles
@Anakpapah27

## Any feedback on building with CoinGecko API?
The onchain schema is excellent — reserves, FDV, transactions and pool age in one response made a real analytics product possible with no other data source. One friction: onchain endpoints return HTTP 401 keyless, so a public demo needs the GeckoTerminal fallback or a user-supplied key. A small keyless onchain quota would make hackathon demos much easier to share.

## Anything Else?
ExitDoor is a data story, not another dashboard. The hero recomputes the story from the live feed on every visit — on 11 Dec 2026, 39 trending Solana tokens showed $1.31B of combined FDV but only ~$619K of exit capacity before ~5% price impact, 4.7 cents per $100 of valuation; the narrowest door was a $743M token with an $86K door, and BONK's main pool measured under $5K at 5%. Features: narrowest-door ranking (trending + new pools), to-scale FDV/reserve/door bar, 2/5/10% doors with proceeds, the "1% holder test", an interactive sell-size slider, any-mint lookup with shareable ?mint= links, side-by-side compare with a plain-English takeaway, PNG share cards, copyable summaries and CSV export. The model is constant-product, openly documented with its limits (concentrated liquidity, multi-pool routing, fees) — estimates, never presented as quotes, and never simulated data. Completely separate project from my Consumer Apps entry.

## Checklist sebelum submit
- [ ] Repo publik + GitHub Pages aktif, live URL memuat data (lihat NOTES.md — publish terhalang auth di mesin Bro)
- [ ] Video demo <=3 menit terupload, link dimasukkan di atas
- [ ] Cek ulang angka di "Anything Else" masih masuk akal saat submit (data live bergerak; tanggal sudah dicantumkan)
