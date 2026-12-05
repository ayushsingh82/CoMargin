# Shubham: Frontend Plan

Deadline: **Tuesday 8 Dec 2026, 4:00pm ET**. Stack: Next.js 16, React 19, Tailwind 4 (already set up in this repo).

The program is **already live on devnet**, so you can build against mock data and the real program side by side. Read the [README](../README.md) "Frontend" section first; [ARCHITECTURE.md](ARCHITECTURE.md) has every instruction and account.

## What's already done for you (`src/lib/basket/`)

| File | Gives you |
|------|-----------|
| `deployment.json` | Program ID, config, USDC mint, vault, all 5 market addresses |
| `idl/basket.json`, `idl/basket.ts` | IDL + TS types: `new Program<Basket>(idl, provider)` |
| `types.ts` | `Basket`, `Leg`, `Market`, `BasketLive` |
| `fromChain.ts` | `basketFromChain()`, `marketFromChain()`, `configFromChain()` |
| `live.ts` | `computeLive(basket, prices, mmrBps)` → PnL per leg, equity, total PnL, maintenance, liquidation price per leg, **isolated** liquidation price per leg |
| `basketMath.ts` | Same math as the program; `toNumber()` / `fromNumber()` for display and input |
| `mocks.ts` | `MOCK_BASKET`, `MOCK_MARKETS`, `MOCK_PRICES_PROTECTED` |

All amounts and prices are `bigint` with 6 decimals (`1_000_000n` = $1).

## Packages to add

| Package | For |
|---------|-----|
| `@solana/web3.js@1`, `@coral-xyz/anchor@0.31`, `@solana/spl-token@0.4` | Program client |
| `@solana/wallet-adapter-react`, `-react-ui`, `-wallets`, `-base` | Wallet connect (Phantom, Solflare) |
| `lightweight-charts` | Price charts with entry / liquidation / TP / SL lines |

## Price data

| Market | Live price | Chart history |
|--------|-----------|---------------|
| SOL / ETH / BTC (Pyth) | Pyth Hermes stream: `https://hermes.pyth.network/v2/updates/price/stream?ids[]=<feedId>` | Pyth Benchmarks: `https://benchmarks.pyth.network/v1/shims/tradingview/history?symbol=Crypto.SOL/USD&resolution=1&from=…&to=…` |
| SOL-D / ETH-D (demo) | Subscribe to the `MockOracle` account with `connection.onAccountChange(market.oracle)` | Build the line from price updates as they arrive |

Feed IDs are in `anchor/scripts/common.ts` (`MARKETS`).

## Task plan

| # | Task | Details | Done when | Day |
|---|------|---------|-----------|-----|
| 1 | Wallet connect | `WalletProvider` + `ConnectionProvider` (devnet) in `layout.tsx`, connect button in the header | Phantom/Solflare connects and shows the address | Sat |
| 2 | Program hooks | `useProgram()` (Anchor `Program` from IDL + wallet), `useConfig()`, `useMarkets()` (use `fromChain.ts`) | Config and 5 markets load from devnet | Sat |
| 3 | Terminal layout | 3 areas: chart (left), order panel (right), positions (bottom). Dark theme | Static layout renders with mock data | Sat |
| 4 | Live prices | `usePrices()`: Hermes stream for Pyth markets, `onAccountChange` for demo markets | Prices tick live in the header | Sat |
| 5 | Price chart | `lightweight-charts` candles/line per selected market, tabs to switch between the basket's 2 tokens | Chart shows history + live updates | Sun |
| 6 | Faucet button | Calls `faucet(amount)`; shows test USDC balance (`useUsdcBalance()`) | Balance goes up after clicking | Sun |
| 7 | Create-basket form | Pick 2 markets → long/short toggle → total margin input → split slider (e.g. 50/50) → leverage shown as fixed 3x | Form state is complete and validated | Sun |
| 8 | Order preview | Before confirming: size per leg, notional, entry prices, **liquidation price per leg (basket vs isolated)** using `basketMath` | Preview numbers match `computeLive()` | Sun |
| 9 | Open basket tx | `openBasket(id = Date.now(), direction, marginA, marginB)`; accounts from `deployment.json` + basket PDA | Basket appears on-chain; toast with explorer link | Sun |
| 10 | Positions list | `useBaskets()`: `program.account.basket.all([{ memcmp: { offset: 8, bytes: wallet } }])` → `basketFromChain()` → `computeLive()` | Open baskets show with live PnL | Mon |
| 11 | Basket card | Per leg: entry, price, PnL, **liquidation price moving live**; basket: equity, total PnL, health bar (equity vs maintenance) | Moving a demo price (`yarn price SOL-D 140`) updates the card live | Mon |
| 12 | TP/SL inputs | Per leg (price) and per basket (USDC PnL): `setTpSl(target, tp, sl)`, `target = 255` for the basket | TP/SL saved and shown on the chart as lines | Mon |
| 13 | Partial close / close | Slider 25/50/75/100% per leg → `partialClose(leg, bps)`; close-all → `closeBasket()` | Balances update after closing | Mon |
| 14 | Isolated vs basket comparison | Side-by-side panel for the same basket: isolated liq price (`isolatedLiqPrice`) vs basket liq price (`liqPrice`), with a "protected by the other leg" badge | The demo moment: SOL-D +40%, ETH-D −90% shows "isolated: liquidated / basket: safe" | Mon |
| 15 | History | Closed / liquidated baskets with final PnL (`status` from the account) | Liquidated basket shows as liquidated | Tue AM |
| 16 | Polish | Loading/error states, tx toasts with explorer links, number formatting, mobile check | No console errors through the full flow | Tue AM |
| 17 | Demo video | Follow the "Demo script" in the README, using demo markets | Video recorded | Tue AM |

## Transactions cheat sheet

| Action | Method | Main accounts |
|--------|--------|---------------|
| Faucet | `faucet(amount)` | `user`, `config`, `usdcMint`, `userUsdc` (wallet's USDC ATA) |
| Open | `openBasket(id, { long: {} } \| { short: {} }, marginA, marginB)` | `owner`, `config`, `basket` PDA, `marketA`, `oracleA`, `marketB`, `oracleB`, `vault`, `ownerUsdc` |
| TP/SL | `setTpSl(target, tp, sl)` | Same as open (without `system_program`) |
| Partial close | `partialClose(legIndex, bps)` | Same as TP/SL |
| Close | `closeBasket()` | Same as TP/SL |

Basket PDA: `["basket", owner, id as u64 little-endian]`. See `pdas()` in `anchor/scripts/common.ts` for a working example of every PDA and call.

## Errors to show nicely

| Error | Show as |
|-------|---------|
| `StalePrice` | "Price feed is updating, try again in a few seconds" |
| `BelowMaintenance` | "Basket is below maintenance margin and is being liquidated" |
| `InvalidTrigger` | "TP must be above entry and SL below entry (reversed for shorts)" |
| `FaucetCapExceeded` | "Max 10,000 test USDC per request" |
| `VaultInsufficient` | "Protocol vault is low, try a smaller trade" |

## Sync points with the program side

| When | What |
|------|------|
| Now | Build tasks 1–8 with `mocks.ts`; the program is live, so you can switch to real data any time |
| If the program changes | `yarn sync-idl` in `anchor/` updates `src/lib/basket/idl/` |
| Tue AM | Full end-to-end run together, then record the demo |
