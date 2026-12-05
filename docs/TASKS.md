# Task Split

Deadline: **Tuesday 8 Dec 2026, 4:00pm ET**

## Progress (updated Sat 5 Dec)

### Program and backend (You)
| Task | Status |
|------|--------|
| Account design (`Config`, `Market`, `MockOracle`, `Basket`, `Leg`) | ✅ Done |
| Instructions: `open_basket`, `set_tp_sl`, `partial_close`, `close_basket`, `liquidate`, `execute_trigger` + admin/faucet | ✅ Done (`create_basket` and `deposit_margin` merged into `open_basket`) |
| Basket margin math + unit tests | ✅ Done |
| Pyth price reading (SOL, ETH, BTC) | ✅ Done |
| Integration tests (11, incl. real Pyth prices) | ✅ Passing |
| Keeper bot | ✅ Done, verified on devnet |
| Devnet deploy + setup | ✅ Live: `BfFYcHFj4gqVTHU1jApvFNAEAgxHmasBJZ96JSvTE2bZ` |
| Hand-off: IDL, `deployment.json`, `basketMath.ts`, types | ✅ In `src/lib/basket/` |
| Connect UI to program, full end-to-end run | ⚠️ UI is wired to the program and its open + TP/SL transaction succeeds in devnet simulation, but **no signed devnet run found** (as of 5 Dec, every program transaction is from the admin wallet). See [SHUBHAM_REVIEW.md](SHUBHAM_REVIEW.md) |

### Frontend (Shubham)
| Task | Status |
|------|--------|
| Landing page (`/`) | ✅ Done, light and dark |
| Wallet connect | ✅ Done (any Wallet Standard wallet: Phantom, Solflare, Backpack) |
| Trading terminal layout + charts | ✅ Done (`/app`, both legs charted, works on mobile) |
| Test USDC faucet button | ✅ Done |
| Create-a-basket flow | ✅ Done (opens on devnet, with optional TP/SL in the same transaction) |
| Positions view, live PnL and liquidation prices | ✅ Done (oracle account subscriptions, math from `src/lib/basket/`) |
| TP/SL inputs, partial close | ✅ Done |
| Isolated vs basket comparison | ✅ Done (Compare view in the terminal, plus the landing page) |
| History and keeper alerts | ✅ Done (final PnL from `BasketSettled`; toasts when the keeper liquidates or hits TP/SL) |
| Demo video | ⚠️ Reported as recorded; not reviewed yet. Likely recorded in "Use demo account" mode (simulated, nothing on-chain) |

Shubham's detailed step-by-step plan: [SHUBHAM_TASKS.md](SHUBHAM_TASKS.md). See [ARCHITECTURE.md](ARCHITECTURE.md) for the program reference and the [README](../README.md) for commands.

## You: program architecture and backend
1. **Basket account design:** owner, total margin, leverage (3x), direction, the 2 legs (token, entry price, size, margin share), TP/SL per leg and for the whole basket.
2. **Instructions:**
   - `create_basket`
   - `deposit_margin`
   - `open_basket` (open both legs)
   - `set_tp_sl` (per leg and for the basket)
   - `partial_close`
   - `close_basket`
   - `liquidate`
3. **Basket margin math:** combined balance, maintenance check, liquidation price for each leg.
4. **Price feeds:** Pyth for SOL and ETH (AVAX/LINK devnet feeds are stale).
5. **Keeper bot:** watches baskets and triggers liquidations and TP/SL.
6. **Deploy to devnet** and hand over the IDL and program ID.
7. **A shared TypeScript math file** (`basketMath.ts`) with the same formulas as the program, so the UI and the program never disagree.

## Shubham: frontend and trading terminal (in `src/`)
1. **Wallet connect:** Phantom and Solflare through the Solana wallet adapter.
2. **Trading terminal layout:** price chart, order panel, positions panel.
3. **Charts:** live price charts for each token (TradingView Lightweight Charts), with entry, liquidation, TP and SL lines.
4. **Create-a-basket flow:** pick 2 tokens → choose long or short → enter total margin → split it with a slider (e.g. 50/50) → 3x leverage fixed → preview → confirm.
5. **Positions view:** live profit/loss for each leg and for the whole basket, plus the basket balance and how close it is to liquidation.
6. **Live liquidation prices:** each leg's liquidation price shown moving as the other leg's price moves.
7. **TP/SL inputs and partial close:** for each leg and for the whole basket.
8. **Isolated vs basket comparison:** the same trade side by side. This is the main moment of the demo.

## How you two stay unblocked
- **Agree on the basket data shape on day 1**, before either of you builds. Shubham builds against mock data and live Pyth prices, so he doesn't have to wait for the program.
- **You hand over the IDL** once the program is on devnet, and Shubham swaps the mock data for real program calls.

## Timeline
| Day | You | Shubham |
|-----|-----|---------|
| Sat-Sun | Account design, core instructions, margin math | Wallet connect, terminal layout, charts, create-basket flow (mock data) |
| Mon | Pyth integration, liquidation and TP/SL, keeper bot, devnet deploy | Positions view, profit/loss, live liquidation prices, comparison view |
| Tue (morning) | Connect UI to program, run the full flow end to end, fix bugs | Polish, record the demo video, write the submission |
