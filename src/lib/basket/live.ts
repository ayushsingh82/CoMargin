import { health, isolatedLiquidationPrice, legPnl, liquidationPrice, type LegView } from "./basketMath";
import type { Basket, BasketLive } from "./types";

/**
 * Everything the positions view needs for one basket at current prices.
 * `prices[i]` is the current price of basket.legs[i]'s market (ignored for closed legs).
 */
export function computeLive(basket: Basket, prices: [bigint, bigint], mmrBps: number): BasketLive {
  const dir = basket.direction;
  const openIdx = basket.legs.map((l, i) => (l.isOpen ? i : -1)).filter((i) => i >= 0);
  const views: LegView[] = openIdx.map((i) => ({
    size: basket.legs[i].size,
    entry: basket.legs[i].entryPrice,
    price: prices[i],
  }));
  const h = health(dir, basket.collateral, views, mmrBps);

  const legPnlArr: [bigint, bigint] = [0n, 0n];
  const liq: [bigint | null, bigint | null] = [null, null];
  const iso: [bigint | null, bigint | null] = [null, null];
  openIdx.forEach((i, k) => {
    const l = basket.legs[i];
    legPnlArr[i] = legPnl(dir, l.size, l.entryPrice, prices[i]);
    liq[i] = liquidationPrice(dir, basket.collateral, views, k, mmrBps);
    iso[i] = isolatedLiquidationPrice(dir, l.margin, l.size, l.entryPrice, mmrBps);
  });

  return {
    basket,
    prices,
    legPnl: legPnlArr,
    equity: h.equity,
    totalPnl: h.equity - basket.deposit,
    maintenance: h.maintenance,
    liquidatable: h.liquidatable,
    liqPrice: liq,
    isolatedLiqPrice: iso,
  };
}
