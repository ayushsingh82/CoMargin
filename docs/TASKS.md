# Task Split

Deadline: **Tuesday 8 Dec 2026, 4:00pm ET**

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
4. **Price feeds:** Pyth for AVAX and LINK (or whichever pair we choose).
5. **Keeper bot:** watches baskets and triggers liquidations and TP/SL.
6. **Deploy to devnet** and hand over the IDL and program ID.
7. **A shared TypeScript math file** (`basketMath.ts`) with the same formulas as the program, so the UI and the program never disagree.

## Shubham: frontend and trading terminal (in `web/`)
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
| Sat–Sun | Account design, core instructions, margin math | Wallet connect, terminal layout, charts, create-basket flow (mock data) |
| Mon | Pyth integration, liquidation and TP/SL, keeper bot, devnet deploy | Positions view, profit/loss, live liquidation prices, comparison view |
| Tue (morning) | Connect UI to program, run the full flow end to end, fix bugs | Polish, record the demo video, write the submission |
