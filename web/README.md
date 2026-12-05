# Basket web app

The frontend for Basket: basket margin perps on Solana. It has two routes:

- `/` is the landing page. It explains isolated, cross and basket margin, and has an interactive comparison of isolated and basket margin.
- `/app` is the trading terminal: wallet connect, live charts for both legs, the create basket flow, open positions with live per-leg liquidation prices, TP/SL, partial close and the history of every action.

Orders are simulated in the browser with a simulated USDC balance until the Anchor program is deployed. Prices are live.

## Run it

```bash
cd web
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000.

## Environment

| Variable | Where | What it does |
| --- | --- | --- |
| `PYTH_API_KEY` | Server only | Streams Pyth prices through `/api/pyth/stream`. Without it, the terminal uses Coinbase's public feed and says so in the header. |
| `PYTH_HERMES_URL` | Server only | Hermes endpoint. Defaults to `https://hermes.pyth.network`. |
| `NEXT_PUBLIC_SOLANA_RPC_URL` | Browser | Solana RPC for the wallet adapter. Defaults to public devnet. |

Pyth's public Hermes endpoint now needs an API key, so the key stays on the server and the browser never sees it.

## How it fits together

- `src/lib/basketMath.ts`: margin math. Basket equity, maintenance margin, margin ratio, per-leg liquidation prices for basket and isolated margin.
- `src/lib/market/`: price feeds (Pyth through the server route, Coinbase fallback), 24h stats and candles, in a small zustand store that batches updates every 250 ms.
- `src/lib/trade/`: the simulated account (balance, baskets, activity) persisted to localStorage, and the order draft.
- `src/components/terminal/`: the terminal. `keeper.tsx` checks every basket on each price update and fires liquidations and TP/SL, like the on-chain keeper will.
- `src/components/landing/`: the landing page sections.
- `src/components/rareui/`: components adapted from Rare UI.

When the program is live, the store actions in `src/lib/trade/store.ts` are the place to swap in real transactions.

## Checks

```bash
npx tsc --noEmit
npm run lint
npm run build
```

## Credits

- UI components adapted from [Rare UI](https://rareui.com), under the license in `src/components/rareui/LICENSE`.
- Charts by [TradingView Lightweight Charts](https://www.tradingview.com/lightweight-charts/).
- Prices from [Pyth Network](https://pyth.network), with Coinbase's public market data as a fallback.
