# Basket Margin Perps

**One line:** Isolated margin, but for a basket. The positions you group together share margin like cross margin, while the rest of your account stays safe.

## The Problem

Traders today have two choices, and both have a flaw:

- **Isolated margin:** each position stands alone. A winning position can't help a losing one, so one bad leg gets liquidated even when your trade as a whole is fine.
- **Cross margin:** every position shares the whole account. One bad trade can drain everything.

**Basket margin sits in between.** You choose the positions that should support each other. They share margin with each other and nothing else.

## How It Works

1. The user deposits margin into a basket, for example **$100**.
2. The user picks tokens, for example **AVAX/USDT** and **LINK/USDT**.
3. The user decides how much margin each leg gets, for example **$50 / $50**.
4. Every leg uses the **same leverage**, for example **3x**, so each leg has $150 of position size, $300 in total.
5. The basket tracks one combined balance:
   `basket equity = margin + PnL(AVAX) + PnL(LINK)`
6. The basket is liquidated only when this combined balance drops below the **maintenance margin**, for example 5% of total position size = $15.

### Example ($100 margin, 3x, $50 per leg)

| Scenario | Isolated margin | Basket margin |
|----------|-----------------|---------------|
| LINK falls, AVAX flat | LINK liquidated after ~30% drop | LINK can fall **~60%** (it uses AVAX's margin) |
| AVAX +40% (+$60), LINK falls | LINK liquidated after ~30% drop | LINK can fall **~99%** (AVAX's profit protects it) |
| Both crash together | Each leg liquidated on its own | The whole basket is liquidated, and you lose $100 |

**Key effect:** profit on one leg works as extra margin for the other, so each leg's liquidation price keeps moving as the other leg moves.

### Liquidation Math

For a long leg *i* with entry price `E_i` and size `Q_i` (in tokens):

```
equity       = M + Σ Q_i × (P_i − E_i)
maintenance  = mmr × Σ Q_i × P_i
liquidate if equity < maintenance
```

Each leg's liquidation price, with the other legs held at their current price:

```
P_i_liq = (mmr × Σ_{j≠i} Q_j P_j − M − Σ_{j≠i} Q_j (P_j − E_j) + Q_i E_i) / (Q_i × (1 − mmr))
```

For shorts, flip the sign of the PnL term.

## Demo Scope (Hackathon)

These are kept fixed to keep it simple:

- **Fixed leverage: 3x** for every leg
- **Same direction across the basket:** all legs long or all legs short
- **2 tokens per basket.** The devnet demo uses **SOL + ETH** (live Pyth prices), plus admin-priced **SOL-D + ETH-D** markets for scripted price moves
- The user chooses how to split margin between the legs
- **TP / SL on each leg**
- **TP / SL on the whole basket**, based on combined PnL
- **Partial close** of a leg
- **Live liquidation prices** for each leg that move as the other leg moves
- **Isolated vs basket comparison** for the same trade (the demo's "aha" moment)

## Future Roadmap

- **Adjustable leverage, 2x–5x** (one setting for the whole basket)
- **Opposite directions:** for example long AVAX + short LINK, which allows pair trades and hedges
- **More than 2 tokens** per basket
- Different leverage for each leg
- Moving margin between legs inside the basket, and rebalancing
- Preset baskets ("L1 basket", "AI tokens basket") and copy trading of baskets

## Why Solana

- Fast, cheap transactions make keeper-driven TP/SL and liquidations at basket level practical
- Pyth price feeds update quickly enough for live per-leg liquidation prices
- The basket is an on-chain account that anyone can inspect, so its margin state is transparent

## Decisions

| Question | Decision | Why |
|----------|----------|-----|
| How to build it | **Option 1: our own Anchor program on devnet** | Solana-native, fully in our control |
| Who takes the other side of a trade | A house vault that fills every trade at the Pyth oracle price | Same model as Jupiter Perps and GMX |
| Maintenance margin | **5%** of open notional | Matches the examples above |
| Liquidator reward | 1% of open notional, capped by remaining equity | Pays keepers to act |
| Demo pair | **SOL + ETH** | Devnet Pyth prices for AVAX and LINK were last updated ~100 days ago; SOL, ETH and BTC update every ~30s |
| Collateral | Our own devnet test USDC with a faucet | No outside dependencies |

AVAX + LINK remain good examples for explaining the idea, and any Pyth market can be added later with `add_pyth_market`.

## Build Options (decided: Option 1)

### Option 1: Our own Anchor program on devnet ✅ chosen
- **How it works:** A program holds a basket account with the legs. It reads prices from Pyth price feeds and does the combined margin and liquidation math on-chain. A keeper bot handles liquidations and TP/SL.
- **Pros:** Clearly Solana-native and fully in our control. Fits the "something new" pitch.
- **Cons:** Trades against prices with no real order book behind them.

### Option 2: Build on Drift
- **How it works:** Each basket becomes a Drift subaccount. We add the basket UI, TP/SL and the liquidation view on top.
- **Pros:** Real markets and fewer moving parts.
- **Cons:** We depend on Drift's SDK and on which markets it lists, and the idea looks less new.
