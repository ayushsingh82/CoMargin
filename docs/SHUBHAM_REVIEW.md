# Review: Shubham's Frontend (`shubham/frontend-trading-terminal`)

Reviewed: Sat 5 Dec 2026. Branch tip: `20ceddc`. Merged locally into `main` (not committed yet).

## Summary

| Question | Answer |
|----------|--------|
| Did he build his part? | **Yes, all 17 UI tasks have working code**, plus a landing page that wasn't in the plan |
| Does it build? | ✅ Lint clean, `next build` passes (TypeScript included) |
| Does it talk to the program correctly? | ✅ His open-basket transaction (open + leg TP/SL + basket TP in one transaction) **succeeds in devnet simulation** |
| Was it run end to end on devnet? | ❌ **No signed devnet run found.** All 19 program transactions on devnet are from the admin wallet, and no other wallet holds test USDC |
| Demo video | ⚠️ Reported as recorded, not reviewed. Most likely recorded in "Use demo account" mode (simulated, nothing on-chain) |
| Behind `main`? | 0 commits. Merges cleanly with no conflicts |

## Branch history

| Commit | Time | What |
|--------|------|------|
| `07065e1` | Sat 18:15 | Moved the Next.js app into `web/` (undone by the later merges; final layout matches `main`) |
| `7762d97` | Sat 18:15 | Landing page and trading terminal |
| `27c7c72`, `d65b806` | Sat 18:43, 18:46 | Merged `main` in |
| `6a1e4f5` | Sat 20:28 | Wired the terminal to the devnet program |
| `20ceddc` | Sat 20:39 | Marked end-to-end run and demo video as done |

73 files changed, about 16,000 lines added. He did not touch `anchor/` or `src/lib/basket/`.

## What he built

### Pages and routes
| Route | What |
|-------|------|
| `/` | Landing page: hero with animated visual, features, how it works, margin modes, interactive isolated vs basket comparison, FAQ, footer. Light and dark themes |
| `/app` | Trading terminal |
| `/api/pyth/stream` | Server route that proxies Pyth's price stream (uses `PYTH_API_KEY`; falls back to Coinbase's public feed without it) |

### Trading terminal (`src/components/terminal/`)
| Feature | Files | Plan task |
|---------|-------|-----------|
| Wallet connect (any Wallet Standard wallet: Phantom, Solflare, Backpack), wallet menu, faucet button | `wallet.tsx`, `wallet-providers.tsx`, `header.tsx` | 1, 6 |
| Program client hooks and live chain sync (account subscriptions) | `chain-sync.tsx`, `use-account.ts` | 2, 10 |
| Terminal layout | `terminal.tsx`, `main-view.tsx`, `market-bar.tsx` | 3 |
| Live prices (Pyth / Coinbase for SOL, ETH, BTC; oracle accounts for demo markets) | `market-feed.tsx`, `src/lib/market/` | 4 |
| Price charts for both legs, with entry / liquidation / TP / SL lines | `price-chart.tsx` | 5, 12 |
| Create-basket form, order preview with basket vs isolated liquidation prices, open with optional TP/SL in the same transaction | `order-panel.tsx`, `src/lib/trade/preview.ts` | 7, 8, 9 |
| Positions with live PnL, equity, health and moving liquidation prices | `positions.tsx` | 10, 11 |
| TP/SL editing, partial close, close | `basket-dialogs.tsx`, `positions.tsx` | 12, 13 |
| Isolated vs basket Compare view | `src/components/shared/scenario-compare.tsx` | 14 |
| History with final PnL from `BasketSettled` events; toasts when the keeper liquidates or hits TP/SL | `positions.tsx`, `tx-toast.ts`, `src/lib/chain/client.ts` | 15 |
| Readable program errors, loading states, explorer links | `src/lib/chain/client.ts`, `tx-toast.ts` | 16 |
| **Demo account mode**: the full terminal with a simulated balance and nothing on-chain; includes a simulated keeper | `use-account.ts`, `keeper.tsx`, `src/lib/trade/store.ts` | Extra |

### Libraries (`src/lib/`)
| Path | What |
|------|------|
| `chain/client.ts` | Instruction builders (faucet, open, TP/SL, partial close, close) using our IDL with `accountsStrict`, account and oracle decoding, simulate-then-send, readable errors, event history |
| `chain/deployment.ts`, `chain/store.ts` | Typed addresses from `deployment.json`, chain state store, stale-price detection |
| `basketMath.ts` | Thin wrapper over our `src/lib/basket/basketMath.ts` (same math, not a copy) |
| `market/`, `trade/` | Price feeds, candles, trade and UI state (zustand) |
| `format.ts`, `tokens.ts`, `site.ts`, `utils.ts`, `use-now.ts` | Helpers |

### Other
| Item | Note |
|------|------|
| Packages added | `@coral-xyz/anchor`, `@solana/web3.js`, `@solana/spl-token`, `@solana/wallet-adapter-react`/`-base`, `lightweight-charts`, `zustand`, `motion`, `sonner`, `lucide-react`, `clsx`, `tailwind-merge`, `figma-squircle` |
| `src/components/rareui/` | Third-party components (animated counter, FAQ, fluid orb, theme selector, toast, token picker). License is **MIT + Commons Clause + Attribution**: keep the copyright notice, and don't sell or redistribute the components on their own. Using them in the app is fine |
| `.env.example` | `PYTH_API_KEY`, `PYTH_HERMES_URL`, `NEXT_PUBLIC_SOLANA_RPC_URL`. No secrets committed |
| Docs | Updated README (frontend section), `ARCHITECTURE.md`, `TASKS.md`, `SHUBHAM_TASKS.md` |

## How it was verified

| Check | Result |
|-------|--------|
| `npx eslint .` | ✅ Clean |
| `next build` (includes TypeScript) | ✅ Passes; routes `/`, `/app`, `/api/pyth/stream` |
| Devnet simulation of his open-basket transaction, SOL + BTC | ✅ `OpenBasket` + 2× `SetTpSl` succeed |
| Same, SOL-D + ETH-D (after demo price refresh) | ✅ Succeed |
| Same, SOL + ETH | ❌ `StalePrice`: Pyth's devnet ETH feed had stopped updating (~2 hours old). Not his bug |
| Close / partial close / history | Not simulated; code is type-checked against the IDL |
| Baskets on devnet by owner | Only the admin wallet (2 baskets, both from the smoke test) |
| Program transaction signers | 19 of 19 from the admin wallet |
| Test USDC holders | Vault and admin wallet only |

## Problems found and fixed during the merge (not committed)

| Problem | Fix |
|---------|-----|
| Demo market prices went stale 120s after the last `yarn price`, making SOL-D / ETH-D untradeable | Keeper now re-posts demo prices when they reach half of `max_price_age` (`anchor/keeper/keeper.ts`) |
| BTC's devnet Pyth price was often 70–115s old, close to the 120s limit | `max_price_age` raised to **300s** on devnet; `yarn setup` defaults to 300 and writes it to `deployment.json` |
| Frontend hardcoded the 120s limit | `src/lib/chain/deployment.ts` now reads `maxPriceAge` from `deployment.json` |
| A stale Pyth feed showed "try again in a few seconds", even when the feed had been down for hours | `staleMessage()` in `src/lib/chain/client.ts` now names the Pyth market and suggests another one |
| `TASKS.md` / `SHUBHAM_TASKS.md` claimed a signed end-to-end run and a recorded demo video | Marked ⚠️ with what was actually verified |

## Still open

| # | Item | Owner |
|---|------|-------|
| 1 | **Real signed run on devnet** with his own wallet: faucet → open → TP/SL → partial close → close, plus a keeper liquidation on demo markets | Shubham |
| 2 | Re-record the demo video using a real devnet wallet (not demo account mode), with `yarn keeper` running | Shubham + you |
| 3 | ETH: devnet Pyth ETH feed can stop updating. Lasting fix: accept a fresh Pyth price update posted in the same transaction (pull oracle), which needs a program change and redeploy. Short term: demo with SOL + BTC or the demo markets | You |
| 4 | Use a dedicated devnet RPC for the demo (`NEXT_PUBLIC_SOLANA_RPC_URL`); the public one rate-limits | Both |
| 5 | Commit the merge | You |
