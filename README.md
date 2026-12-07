# CoMargin

**Basket margin perps on Solana.** CoMargin shares margin between the positions you choose, and nothing else.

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
| Frontend | ✅ Landing page at `/`, trading terminal at `/app`, wired to the devnet program |

## Repo layout

| Path | What |
|------|------|
| `src/` | Next.js app: landing page (`/`) and trading terminal (`/app`) |
| `src/lib/chain/` | Devnet client the terminal uses: transactions, account reads, oracle prices, event history |
| `src/lib/basket/` | Program client: types, math, IDL, devnet addresses, mocks |
| `anchor/` | Solana program, tests, scripts, keeper bot |
| `docs/` | [Idea](docs/IDEA.md), [architecture](docs/ARCHITECTURE.md), [tasks](docs/TASKS.md), [hackathon brief](docs/HACKATHON.md) |

## Frontend

```bash
npm install
cp .env.example .env.local   # optional, see the table below
npm run dev                  # http://localhost:3000
```

| Route | What |
|-------|------|
| `/` | Landing page: what basket margin is, with an interactive isolated vs basket comparison |
| `/app` | Trading terminal: charts for both legs, create-a-basket flow, positions with live liquidation prices, TP/SL, partial close, history, and the isolated vs basket Compare view |

Connect any Wallet Standard wallet (Phantom, Solflare, Backpack) on devnet. It needs a little devnet SOL for fees ([faucet.solana.com](https://faucet.solana.com)); test USDC comes from **Get 1,000 test USDC** in the wallet menu. Without a wallet, **Use demo account** runs the same terminal with live prices and a simulated balance, with nothing on chain.

| Variable | Where | What it does |
|----------|-------|--------------|
| `PYTH_API_KEY` | Server only | Streams Pyth prices through `/api/pyth/stream`. Without it, SOL, ETH and BTC use Coinbase's public feed and the header says so |
| `PYTH_HERMES_URL` | Server only | Hermes endpoint. Defaults to `https://hermes.pyth.network` |
| `NEXT_PUBLIC_SOLANA_RPC_URL` | Browser | Solana RPC. Defaults to `rpcUrl` in `deployment.json` (public devnet), which rate limits history reads, so use a dedicated devnet RPC for the demo |

The prices on screen come from Pyth (or Coinbase), but trades always fill at the on-chain oracle price. Chart history for SOL, ETH and BTC comes from Coinbase candles. For SOL-D and ETH-D it is rebuilt from the program's `set_mock_price` transactions and cached in the browser.

The terminal's program client is in `src/lib/chain/`:

| File | What |
|------|------|
| `deployment.ts` | Typed addresses and constants from `deployment.json` |
| `client.ts` | Instruction builders (open with TP/SL in the same transaction, set TP/SL, partial close, close, faucet), account and oracle decoding, simulate then send, readable errors, event history |
| `store.ts` | Config, markets, oracle prices, wallet balances and baskets. `src/components/terminal/chain-sync.tsx` keeps it fresh with account subscriptions and polling |

`src/components/terminal/use-account.ts` gives the components one interface for both the wallet and the demo account.

Devnet notes:

- The program rejects prices older than 5 minutes. SOL-D and ETH-D only move when the admin pushes a price; **`yarn keeper` (run with the admin wallet) re-posts their current price every ~2.5 minutes**, so they stay tradeable while it runs. Without the keeper, the terminal shows **Demo price paused**.
- **Known issue:** Pyth's devnet ETH feed sometimes stops updating (it was ~2 hours stale on 5 Dec). Baskets with ETH then fail with a stale-price message; use SOL + BTC or the demo markets.
- Pyth's devnet ETH feed sometimes goes several minutes without an update (BTC less often). The order button then says which oracle it is waiting for.
- Every transaction is simulated before the wallet opens, so program errors show as plain messages instead of failed transactions.

Checks: `npx tsc --noEmit`, `npm run lint`, `npm run build`.

UI components are adapted from [Rare UI](https://rareui.com) (license in `src/components/rareui/LICENSE`). The landing page's liquid glass surface is adapted from [Aceternity UI](https://ui.aceternity.com/components/liquid-glass) (`src/components/ui/liquid-glass.tsx`). Charts use [TradingView Lightweight Charts](https://www.tradingview.com/lightweight-charts/).

Everything the UI needs from the program side is in `src/lib/basket/`:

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

Keep `yarn keeper` running during the demo: it keeps demo prices fresh and performs the liquidation in step 4.

1. In `/app`, connect a devnet wallet, click **Get 1,000 test USDC** in the wallet menu and open a long basket: $50 SOL-D + $50 ETH-D.
2. `yarn price SOL-D 140`: the SOL-D leg is up 40%, and ETH-D's liquidation price drops to near zero.
3. `yarn price ETH-D 200`: ETH-D is down 90% and the basket still survives. An isolated position would have been liquidated at −30%. The Compare view shows both side by side.
4. `yarn price SOL-D 70` + `yarn price ETH-D 1400`: both legs down 30%, and the keeper liquidates the basket.
