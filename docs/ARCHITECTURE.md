# Architecture

Basket margin perps: positions grouped into a basket share one margin pool (like cross margin), while each basket stays separate from everything else (like isolated margin). See [IDEA.md](IDEA.md) for the product idea.

## Overview

```
 Trader ──(wallet)──► Next.js app ──► basket program (devnet) ◄── keeper bot
                          │                  │      ▲
                          │                  │      └── Pyth price accounts (SOL, ETH, BTC)
                          └── basketMath.ts  └── vault (test USDC: trader margin + house liquidity)
```

- **House vault model:** there is no order book. Every trade fills at the Pyth oracle price; the vault pays trader profits and keeps trader losses (like Jupiter Perps / GMX).
- **One margin pool per basket:** `equity = collateral + Σ leg PnL`. The basket liquidates only when equity < 5% of open notional.
- **Realized PnL stays in the basket:** closing part of a leg moves its PnL into the basket's collateral, so it keeps backing the other leg. Funds leave only when the basket is fully closed.

## Devnet deployment

| Item | Address |
|------|---------|
| Program | `BfFYcHFj4gqVTHU1jApvFNAEAgxHmasBJZ96JSvTE2bZ` |
| Config | `CriZ47aSAxvLu5kiQ4BmA9AyVHbCMwJx8zoaQimovzPc` |
| Test USDC mint | `ASL3pizvj6AssDkPVboAjH9i1aBdGN7cakVauRfBL1jz` |
| Vault | `7rTuUbwjf6U2zaaEfNQxg8Leh9F2YctrsygKmsG4qBct` |

| # | Market | Price source | Market address |
|---|--------|--------------|----------------|
| 0 | SOL | Pyth `7UVi…jLiE` | `EmTzvyXx8qbUBhKLv9gVnwZXJLFEd5BXAPxRnvez7JRZ` |
| 1 | ETH | Pyth `42am…FX6X` | `546Htf3dHcEE1XtLbu7bLNLgmjmiiGL89C4CbhYrEHvA` |
| 2 | BTC | Pyth `4cSM…VPSPo` | `HYmzJKWUvcjW16C3X9GLZdjUP1xMCKJ1fF94mm6xLiwU` |
| 3 | SOL-D | Admin-set (demo) | `J2PgHiyaesFrPdma52mJpcRwKRRixbNJRAQJ9Q2sKcU` |
| 4 | ETH-D | Admin-set (demo) | `4cijNnukTzfDWkBCzK3cTadXznMfqKyZ7HaVNFQZsUeL` |

The frontend reads all of this from `src/lib/basket/deployment.json`, which `yarn setup` writes.

## Parameters

| Parameter | Value |
|-----------|-------|
| Leverage | 3x, fixed for every leg |
| Maintenance margin | 5% of open notional |
| Liquidator reward | 1% of open notional, capped by remaining equity |
| Max price age | 300 seconds (raised from 120: Pyth's devnet feeds can go 1–2 minutes between updates) |
| Faucet cap | 10,000 test USDC per call |
| Units | USDC and USD prices have 6 decimals; sizes are token units with 6 decimals |

## Accounts

| Account | PDA seeds | Holds |
|---------|-----------|-------|
| `Config` | `["config"]` | admin, USDC mint, vault, leverage, maintenance margin, liquidator reward, max price age, faucet cap, market count |
| USDC mint | `["usdc"]` | Test USDC; `Config` is the mint authority |
| Vault | `["vault"]` | Token account owned by `Config` |
| `Market` | `["market", index]` | symbol, oracle kind (Pyth / Mock), price account, Pyth feed ID, open interest |
| `MockOracle` | `["mock", market]` | Admin-set price for demo markets |
| `Basket` | `["basket", owner, id (u64 LE)]` | owner, direction, status, leverage, deposit, collateral, 2 legs, basket TP/SL |
| `Leg` (inside `Basket`) | - | market, size, entry price, margin, TP/SL prices, open flag |

## Instructions

| Instruction | Caller | What it does |
|-------------|--------|--------------|
| `initialize` | Admin | Creates config, test USDC mint and vault |
| `update_config` | Admin | Changes parameters |
| `add_pyth_market` | Admin | Adds a market priced by a Pyth price account |
| `add_mock_market` | Admin | Adds a demo market with an admin-set price |
| `set_mock_price` | Admin | Moves a demo market's price |
| `fund_vault` | Admin | Mints house liquidity into the vault |
| `faucet` | Anyone | Mints up to 10,000 test USDC (creates the token account if needed) |
| `open_basket(id, direction, margin_a, margin_b)` | Trader | Deposits margin, opens both legs at the oracle price; each leg's size = margin × 3 ÷ price |
| `set_tp_sl(target, tp, sl)` | Trader | `target` = leg index (prices) or `255` for the whole basket (PnL in USDC). `0` clears |
| `partial_close(leg, bps)` | Trader | Closes 1-10,000 bps of a leg; PnL stays in the basket. Closing the last leg settles it |
| `close_basket` | Trader | Closes all legs and pays out equity (0 if negative) |
| `liquidate` | Anyone (keeper) | If equity < maintenance: closes everything, pays the keeper its reward, rest stays in the vault |
| `execute_trigger` | Anyone (keeper) | Executes any hit TP/SL: basket-level closes everything, leg-level closes that leg |

Events: `BasketOpened`, `LegClosed` (with reason: User, TakeProfit, StopLoss, BasketTakeProfit, BasketStopLoss, Liquidation), `BasketSettled`.

## Formulas

| Value | Formula |
|-------|---------|
| Leg size | margin × leverage ÷ entry price |
| Leg PnL | size × (price − entry); flipped for shorts |
| Equity | collateral + Σ open leg PnL |
| Maintenance | 5% × Σ size × current price |
| Liquidatable | equity < maintenance |
| Long liquidation price of leg *i* | (m·N₀ − C − Σ pnl₀ + Q·E) ÷ (Q·(1 − m)) |
| Short liquidation price of leg *i* | (C + Σ pnl₀ + Q·E − m·N₀) ÷ (Q·(1 + m)) |

`C` = collateral, `m` = maintenance rate, `Q`/`E` = leg size/entry, `N₀`/`pnl₀` = notional and PnL of the other legs at current prices.

The same math exists in Rust (`anchor/programs/basket/src/math.rs`) and TypeScript (`src/lib/basket/basketMath.ts`). Both use integer math and give identical results: `node src/lib/basket/parity.check.ts` prints the same lines as the Rust parity test.

## Price reading

The program reads Pyth `PriceUpdateV2` accounts directly (no Pyth SDK, to avoid dependency conflicts) and checks:
1. The account is owned by the Pyth receiver program `rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ`
2. The account type and that the price is **fully verified**
3. The feed ID matches the market
4. The price is positive and at most 300 seconds old (`config.max_price_age`)

## Keeper bot

`anchor/keeper/keeper.ts` checks every open basket every 3 seconds. It recomputes health with `basketMath.ts` and calls `liquidate` or `execute_trigger` when needed. Both instructions re-check everything on-chain, so a wrong local guess simply fails.

When the keeper runs with the admin wallet, it also re-posts each demo market's current price (`set_mock_price`) once it is half as old as `max_price_age`, so SOL-D and ETH-D stay tradeable between scripted moves. Disable with `KEEPER_REFRESH_DEMO=0`.

## Code map

| Path | Contents |
|------|----------|
| `anchor/programs/basket/src/state.rs` | Accounts |
| `anchor/programs/basket/src/math.rs` | Margin math + unit tests |
| `anchor/programs/basket/src/oracle.rs` | Pyth / mock price reader |
| `anchor/programs/basket/src/instructions/` | `admin.rs`, `trade.rs`, `keeper.rs`, `common.rs` |
| `anchor/tests/basket.ts` | Integration tests |
| `anchor/scripts/` | `setup.ts`, `smoke.ts`, `price.ts`, `common.ts` |
| `anchor/keeper/keeper.ts` | Keeper bot |
| `src/lib/basket/` | Frontend: `types.ts`, `basketMath.ts`, `live.ts`, `fromChain.ts`, `mocks.ts`, `idl/`, `deployment.json` |
| `src/lib/chain/` | Terminal's program client: `deployment.ts`, `client.ts` (transactions, decoding, events), `store.ts` |
| `src/components/terminal/` | Trading terminal (`/app`); `chain-sync.tsx` keeps chain state fresh, `use-account.ts` switches between wallet and demo account |
