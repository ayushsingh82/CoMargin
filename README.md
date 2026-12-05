# Basket Margin Perps

**Isolated margin, but for a basket.** Pick two tokens, split your margin between them and trade both at 3x. The legs share one margin pool, so profit on one leg protects the other from liquidation, while your basket stays separate from everything else.

Built on Solana for the [Perps and Prediction Markets hackathon](https://hackathons.solana.com/hackathons/perps-and-prediction-markets).

| Example: $100 margin, $50 per leg, 3x | Isolated margin | Basket margin |
|--------------------------------------|-----------------|---------------|
| One leg falls, the other is flat | Liquidated after ~30% drop | Survives until ~60% drop |
| Other leg is up 40% | Liquidated after ~30% drop | Survives until ~99% drop |

## Status

| Part | Status |
|------|--------|
| Anchor program | ✅ Live on devnet: `BfFYcHFj4gqVTHU1jApvFNAEAgxHmasBJZ96JSvTE2bZ` |
| Markets | SOL, ETH, BTC (live Pyth prices) + SOL-D, ETH-D (demo, admin-priced) |
| Keeper bot | ✅ Liquidations and TP/SL |
| Frontend | ⏳ In progress |

## Repo layout

| Path | What |
|------|------|
| `src/` | Next.js app (trading terminal) |
| `src/lib/basket/` | Program client: types, math, IDL, devnet addresses, mocks |
| `anchor/` | Solana program, tests, scripts, keeper bot |
| `docs/` | [Idea](docs/IDEA.md), [architecture](docs/ARCHITECTURE.md), [tasks](docs/TASKS.md), [hackathon brief](docs/HACKATHON.md) |

## Frontend

```bash
npm install
npm run dev        # http://localhost:3000
```

Everything the UI needs is in `src/lib/basket/`:

| File | Use it for |
|------|------------|
| `deployment.json` | Program ID, config, USDC mint, vault and market addresses on devnet |
| `idl/basket.json`, `idl/basket.ts` | Anchor IDL and types for `new Program(idl, provider)` |
| `types.ts` | UI shapes: `Basket`, `Leg`, `Market`, `BasketLive` |
| `fromChain.ts` | Converts fetched Anchor accounts into those shapes |
| `live.ts` | `computeLive(basket, prices, mmrBps)`: PnL, equity, liquidation prices, isolated comparison |
| `basketMath.ts` | Same math as the program, in bigint |
| `mocks.ts` | Sample data to build UI before wiring the program |

All amounts and prices are `bigint` with 6 decimals (`1_000_000n` = $1). Use `toNumber()` from `basketMath.ts` for display.

## Program

### Requirements

| Tool | Version |
|------|---------|
| Solana CLI (Agave) | **4.4.2** (`agave-install init 4.4.2`). Devnet rejects programs built with 3.x |
| Anchor CLI | 0.31.1 |
| Node / Yarn | 24 / 1.22 |

### Commands (run in `anchor/`)

| Command | What it does |
|---------|--------------|
| `yarn install` | Install dependencies |
| `yarn build` | Build the program and IDL |
| `yarn sync-idl` | Copy the IDL into `src/lib/basket/idl/` |
| `yarn test:unit` | Rust math tests |
| `yarn test` | Integration tests on a local validator (clones real devnet Pyth accounts) |
| `yarn setup` | Set up config, markets and vault on devnet; writes `deployment.json`. Safe to re-run |
| `yarn smoke` | End-to-end check on devnet: faucet, Pyth basket, liquidatable demo basket |
| `yarn keeper` | Run the keeper bot (every 3s). `--once` for a single pass |
| `yarn price SOL-D 70` | Move a demo market's price (admin) |

Scripts use devnet and `~/.config/solana/id.json` by default. Override with `RPC_URL` and `ANCHOR_WALLET`. For a local validator, also set `MAX_PRICE_AGE=86400`, because cloned Pyth accounts don't update.

### Deploy

```bash
cd anchor
yarn build
solana program deploy target/deploy/basket.so --program-id target/deploy/basket-keypair.json
yarn setup
```

The program keypair (`target/deploy/basket-keypair.json`) is not in git. Keep a backup: it's needed to upgrade the program at the same address.

## Demo script

1. Get test USDC from the faucet and open a long basket: $50 SOL-D + $50 ETH-D.
2. `yarn price SOL-D 140`: the SOL-D leg is up 40%, and ETH-D's liquidation price drops to near zero.
3. `yarn price ETH-D 200`: ETH-D is down 90% and the basket still survives. An isolated position would have been liquidated at −30%.
4. `yarn price SOL-D 70` + `yarn price ETH-D 1400`: both legs down 30%, and the keeper liquidates the basket.
