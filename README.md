<div align="center">

<img src="public/logo.svg" alt="CoMargin logo" width="88" height="88">

# CoMargin

**Basket margin perps on Solana**

Positions that back each other up. Share margin between the positions you choose, and nothing else.

[How it works](#how-it-works) · [Quick start](#quick-start) · [Program](#program) · [Demo](#demo-script) · [Docs](#documentation)

<br>

<img src="public/landing/comargin-terminal-dark.webp" alt="CoMargin trading terminal with a SOL and ETH basket open" width="900">

</div>

## The problem

Perp traders choose between two margin modes, and each has a cost.

- **Isolated margin:** every position stands alone. A winner cannot help a loser, so one leg is liquidated even when the trade as a whole is healthy.
- **Cross margin:** every position shares the whole account. One bad trade can drain all of it.

**Basket margin sits in between.** You group the positions that should support each other. They share one margin pool, and the rest of your account stays out of reach.

| $100 margin, $50 per leg, 3x | Isolated margin | Basket margin |
|------------------------------|-----------------|---------------|
| One leg falls, the other is flat | Liquidated after a ~30% drop | Survives until a ~60% drop |
| The other leg is up 40% | Liquidated after a ~30% drop | Survives until a ~99% drop |
| Both legs fall together | Each leg is liquidated on its own | The whole basket is liquidated |

## How it works

1. Pick two markets and a direction (both long or both short).
2. Deposit margin and split it between the two legs. Leverage is fixed at 3x.
3. The basket is tracked as one balance:

```
equity      = margin + PnL(leg A) + PnL(leg B)
maintenance = 5% × combined position value
liquidate when equity < maintenance
```

Because profit on one leg counts as margin for the other, **each leg's liquidation price moves with the other leg's price**.

You can set take profit and stop loss on each leg or on the whole basket, close part of a leg, or close everything. Liquidations and triggers are permissionless instructions that any keeper can call; the program re-checks every condition on chain.

```mermaid
flowchart LR
    T[Trading terminal] -->|open, TP/SL, close| P[CoMargin program]
    K[Keeper bot] -->|liquidate, execute trigger| P
    O[Pyth price accounts] -->|oracle price| P
    P <-->|test USDC| V[House vault]
```

## Deployment

| Item | Value |
|------|-------|
| Network | Solana devnet |
| Program ID | [`BfFYcHFj4gqVTHU1jApvFNAEAgxHmasBJZ96JSvTE2bZ`](https://explorer.solana.com/address/BfFYcHFj4gqVTHU1jApvFNAEAgxHmasBJZ96JSvTE2bZ?cluster=devnet) |
| Markets | SOL, ETH, BTC (Pyth prices) and SOL-D, ETH-D (demo markets priced by the admin, shown in the app as SOL/USDC and ETH/USDC) |
| Collateral | Test USDC from the built-in faucet |

## Quick start

```bash
npm install
cp .env.example .env.local   # optional
npm run dev                  # http://localhost:3000
```

| Route | What you get |
|-------|--------------|
| `/` | Landing page with an interactive isolated vs basket comparison |
| `/app` | Trading terminal: charts for both legs, order preview, live positions and liquidation prices, TP/SL, partial close, history, Compare view |

**With a wallet:** connect Phantom, Solflare, Backpack or any Wallet Standard wallet on devnet. Get devnet SOL for fees from [faucet.solana.com](https://faucet.solana.com), then use **Get 1,000 test USDC** in the wallet menu.

**Without a wallet:** **Use demo account** runs the same terminal with live prices and a simulated balance. Nothing is sent on chain.

### Environment variables

All are optional.

| Variable | Scope | Purpose |
|----------|-------|---------|
| `PYTH_API_KEY` | Server | Streams Pyth prices through `/api/pyth/stream`. Without it, SOL, ETH and BTC use Coinbase's public feed and the header says so |
| `PYTH_HERMES_URL` | Server | Hermes endpoint. Default: `https://hermes.pyth.network` |
| `NEXT_PUBLIC_SOLANA_RPC_URL` | Browser | Solana RPC. Default: public devnet, which rate limits history reads. Use a dedicated RPC for demos |

Checks: `npx tsc --noEmit`, `npm run lint`, `npm run build`.

## Repository layout

| Path | Contents |
|------|----------|
| `anchor/` | Solana program, tests, scripts and keeper bot |
| `src/app/`, `src/components/` | Next.js landing page and trading terminal |
| `src/lib/chain/` | Terminal's devnet client |
| `src/lib/basket/` | Program types, math, IDL and devnet addresses |
| `docs/` | Idea, architecture and planning notes |

<details>
<summary><b>Client libraries in detail</b></summary>

<br>

All amounts and prices are `bigint` with 6 decimals (`1_000_000n` = $1). Use `toNumber()` from `basketMath.ts` for display.

| File | Purpose |
|------|---------|
| `src/lib/chain/deployment.ts` | Typed addresses and constants from `deployment.json` |
| `src/lib/chain/client.ts` | Instruction builders, account and oracle decoding, simulate then send, readable errors, event history |
| `src/lib/chain/store.ts` | Config, markets, prices, balances and baskets, kept fresh by `chain-sync.tsx` |
| `src/lib/basket/deployment.json` | Program ID, config, USDC mint, vault and market addresses |
| `src/lib/basket/idl/` | Anchor IDL and types |
| `src/lib/basket/types.ts` | UI shapes: `Basket`, `Leg`, `Market`, `BasketLive` |
| `src/lib/basket/fromChain.ts` | Converts Anchor accounts into those shapes |
| `src/lib/basket/live.ts` | PnL, equity, liquidation prices and the isolated comparison |
| `src/lib/basket/basketMath.ts` | The same math as the program, in bigint |
| `src/lib/basket/mocks.ts` | Sample data for UI work |

`src/components/terminal/use-account.ts` gives components one interface for both the wallet and the demo account.

</details>

## Program

Written with Anchor. Trades fill at the on-chain oracle price against a house vault.

### Requirements

| Tool | Version |
|------|---------|
| Solana CLI (Agave) | 4.4.2 (`agave-install init 4.4.2`). Devnet rejects programs built with 3.x |
| Anchor CLI | 0.31.1 |
| Node / Yarn | 24 / 1.22 |

### Commands

Run these in `anchor/`.

| Command | Purpose |
|---------|---------|
| `yarn install` | Install dependencies |
| `yarn build` | Build the program and IDL |
| `yarn sync-idl` | Copy the IDL into `src/lib/basket/idl/` |
| `yarn test:unit` | Rust math tests |
| `yarn test` | Integration tests on a local validator, using cloned devnet Pyth accounts |
| `yarn setup` | Create config, markets and vault; writes `deployment.json`. Safe to re-run |
| `yarn add-markets` | Add the markets in `scripts/common.ts` that are not on chain yet (admin); writes `deployment.json`. `--dry-run` only prints the plan |
| `yarn smoke` | Devnet check: faucet, Pyth basket and a liquidatable demo basket |
| `yarn keeper` | Run the keeper bot. `--once` for a single pass |
| `yarn price SOL-D 70` | Move a demo market's price (admin) |

Scripts default to devnet and `~/.config/solana/id.json`. Override with `RPC_URL` and `ANCHOR_WALLET`. On a local validator, also set `MAX_PRICE_AGE=86400`, because cloned Pyth accounts do not update.

### Deploy

```bash
cd anchor
yarn build
solana program deploy target/deploy/basket.so --program-id target/deploy/basket-keypair.json
yarn setup
```

The program keypair (`target/deploy/basket-keypair.json`) is not in git. Back it up: it is required to upgrade the program at the same address.

### Coinbase-priced markets

Pyth's devnet accounts only stay fresh for SOL, ETH and BTC, so XRP, LINK, AVAX, SUI and HYPE trade as admin-priced markets whose on-chain price the keeper copies from Coinbase's public API. With the admin wallet, run:

```bash
cd anchor && yarn add-markets && yarn keeper
```

- `yarn add-markets` adds each market from `MARKETS` in `scripts/common.ts` that is not on chain yet, at its current Coinbase price, then rewrites `src/lib/basket/deployment.json`. Re-running it adds nothing twice. Each market costs about 0.0011 SOL of rent.
- `yarn keeper` then posts a fresh Coinbase price for all of them in one transaction every 15 seconds, besides keeping SOL-D and ETH-D fresh and running liquidations and TP/SL. It skips a market when Coinbase fails, and holds back a move of more than 10% until the next read confirms it. Keep it running: these markets pause 5 minutes after it stops.
- Commit the new `deployment.json` and redeploy the frontend. The terminal only lists markets that are in that file.

| Keeper variable | Default | Purpose |
|-----------------|---------|---------|
| `KEEPER_MIRROR` | on | `0` stops copying Coinbase prices |
| `KEEPER_MIRROR_MS` | `15000` | Time between Coinbase price updates |
| `KEEPER_MIRROR_MAX_JUMP_BPS` | `1000` | Moves larger than this wait for a second read |
| `KEEPER_REFRESH_DEMO` | on | `0` stops re-posting SOL-D and ETH-D prices |

## Demo script

Keep `yarn keeper` running with the admin wallet. It keeps demo prices fresh and performs the liquidation in step 4.

1. In `/app`, connect a devnet wallet, claim test USDC and open a long basket with $50 in SOL-D and $50 in ETH-D.
2. `yarn price SOL-D 140`: the SOL-D leg is up 40%, and ETH-D's liquidation price drops to near zero.
3. `yarn price ETH-D 200`: ETH-D is down 90% and the basket still survives. An isolated position would have been liquidated at −30%.
4. `yarn price SOL-D 70` and `yarn price ETH-D 1400`: both legs are down 30%, and the keeper liquidates the basket.

## Limitations

This is a hackathon build for devnet. It is unaudited and uses test funds only.

- Two legs per basket, both in the same direction, at fixed 3x leverage.
- The program rejects prices older than 5 minutes.
- Pyth's devnet ETH feed (and less often BTC) can stop updating for minutes or hours. Use another market or the demo markets when it does.
- Demo markets stay tradeable only while the keeper runs; otherwise the terminal shows **Demo price paused**.

**Next:** adjustable 2x to 5x leverage, legs in opposite directions and more markets.

## Documentation

[Idea](docs/IDEA.md) · [Architecture](docs/ARCHITECTURE.md) · [Tasks](docs/TASKS.md) · [Hackathon brief](docs/HACKATHON.md)

## Credits

Built for the Solana [Perps and Prediction Markets hackathon](https://hackathons.solana.com/hackathons/perps-and-prediction-markets).

UI components are adapted from [Rare UI](https://rareui.com) (license in `src/components/rareui/LICENSE`). The liquid glass surface is adapted from [Aceternity UI](https://ui.aceternity.com/components/liquid-glass). Charts use [TradingView Lightweight Charts](https://www.tradingview.com/lightweight-charts/).
