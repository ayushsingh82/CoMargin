//! Pure basket margin math. Mirrored 1:1 in `web/src/lib/basketMath.ts`.
//!
//! Units: USDC amounts and USD prices use 6 decimals. Sizes are token units
//! with 6 decimals, so notional = size * price / 1e6.

use crate::state::Direction;

pub const SCALE: i128 = 1_000_000;
pub const BPS: i128 = 10_000;

/// Token size bought with `notional` USDC at `price`.
pub fn size_for_notional(notional: u64, price: u64) -> Option<u64> {
    if price == 0 {
        return None;
    }
    let s = (notional as i128).checked_mul(SCALE)? / price as i128;
    u64::try_from(s).ok()
}

/// USDC value of `size` tokens at `price`.
pub fn notional(size: u64, price: u64) -> i128 {
    size as i128 * price as i128 / SCALE
}

/// Unrealized PnL of a leg in USDC.
pub fn leg_pnl(dir: Direction, size: u64, entry: u64, price: u64) -> i128 {
    let diff = price as i128 - entry as i128;
    let pnl = diff * size as i128 / SCALE;
    match dir {
        Direction::Long => pnl,
        Direction::Short => -pnl,
    }
}

/// Snapshot of a basket's health at the given prices.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Health {
    /// collateral + sum of unrealized PnL of open legs.
    pub equity: i128,
    /// mmr * sum of open notional at current prices.
    pub maintenance: i128,
    /// Sum of open notional at current prices.
    pub open_notional: i128,
}

impl Health {
    pub fn is_liquidatable(&self) -> bool {
        self.open_notional > 0 && self.equity < self.maintenance
    }
}

/// One open leg as seen by the math: (size, entry, current price).
pub type LegView = (u64, u64, u64);

pub fn health(dir: Direction, collateral: i64, legs: &[LegView], mmr_bps: u16) -> Health {
    let mut equity = collateral as i128;
    let mut open_notional = 0i128;
    for &(size, entry, price) in legs {
        equity += leg_pnl(dir, size, entry, price);
        open_notional += notional(size, price);
    }
    Health {
        equity,
        maintenance: open_notional * mmr_bps as i128 / BPS,
        open_notional,
    }
}

/// Price at which `legs[i]` liquidates the basket, holding every other leg at
/// its current price. None if no positive price liquidates (fully protected).
///
/// Long:  liquidate when C + Σ_{j≠i} pnl_j + Q(P − E) < m(N_o + Q·P)
///        → P < (m·N_o − C − Σ pnl_j + Q·E) / (Q·(1 − m))
/// Short: liquidate when C + Σ pnl_j − Q(P − E) < m(N_o + Q·P)
///        → P > (C + Σ pnl_j + Q·E − m·N_o) / (Q·(1 + m))
pub fn liquidation_price(
    dir: Direction,
    collateral: i64,
    legs: &[LegView],
    i: usize,
    mmr_bps: u16,
) -> Option<u64> {
    let (q, e, _) = *legs.get(i)?;
    if q == 0 {
        return None;
    }
    let mut others_pnl = 0i128;
    let mut others_notional = 0i128;
    for (j, &(size, entry, price)) in legs.iter().enumerate() {
        if j != i {
            others_pnl += leg_pnl(dir, size, entry, price);
            others_notional += notional(size, price);
        }
    }
    let c = collateral as i128;
    let m = mmr_bps as i128;
    let q = q as i128;
    let e = e as i128;
    // Work in bps to keep precision: multiply numerator and denominator by BPS.
    let (num, den) = match dir {
        Direction::Long => (
            m * others_notional - BPS * (c + others_pnl) + BPS * q * e / SCALE,
            q * (BPS - m),
        ),
        Direction::Short => (
            BPS * (c + others_pnl) + BPS * q * e / SCALE - m * others_notional,
            q * (BPS + m),
        ),
    };
    if num <= 0 {
        return None;
    }
    let p = num * SCALE / den;
    u64::try_from(p).ok().filter(|p| *p > 0)
}

#[cfg(test)]
mod tests {
    use super::*;
    use Direction::*;

    const USD: u64 = 1_000_000;

    /// $100 margin, $50 per leg, 3x. Leg A at $10, leg B at $20.
    fn example(_dir: Direction) -> (i64, Vec<LegView>) {
        let a = size_for_notional(150 * USD, 10 * USD).unwrap();
        let b = size_for_notional(150 * USD, 20 * USD).unwrap();
        (100 * USD as i64, vec![(a, 10 * USD, 10 * USD), (b, 20 * USD, 20 * USD)])
    }

    fn at(legs: &[LegView], pa: u64, pb: u64) -> Vec<LegView> {
        vec![(legs[0].0, legs[0].1, pa), (legs[1].0, legs[1].1, pb)]
    }

    #[test]
    fn sizes_and_pnl() {
        let (_, legs) = example(Long);
        assert_eq!(legs[0].0, 15 * USD); // 15 tokens
        assert_eq!(legs[1].0, 7_500_000); // 7.5 tokens
        assert_eq!(leg_pnl(Long, 15 * USD, 10 * USD, 14 * USD), 60 * USD as i128);
        assert_eq!(leg_pnl(Short, 15 * USD, 10 * USD, 14 * USD), -(60 * USD as i128));
    }

    #[test]
    fn isolated_leg_liquidates_near_30pct() {
        // A single leg with only its own $50 margin.
        let a = size_for_notional(150 * USD, 10 * USD).unwrap();
        let p = liquidation_price(Long, 50 * USD as i64, &[(a, 10 * USD, 10 * USD)], 0, 500).unwrap();
        // (0 - 50 + 150) / (15 * 0.95) = 7.017 → ~29.8% drop
        assert!(p > 7_000_000 && p < 7_050_000, "{p}");
    }

    #[test]
    fn basket_other_leg_flat_survives_about_60pct() {
        let (c, legs) = example(Long);
        assert!(!health(Long, c, &at(&legs, 10 * USD, 8_500_000), 500).is_liquidatable()); // -57.5%
        assert!(health(Long, c, &at(&legs, 10 * USD, 7 * USD), 500).is_liquidatable()); // -65%
        let p = liquidation_price(Long, c, &legs, 1, 500).unwrap();
        // B liq ≈ $8.07 → ~59.6% drop
        assert!(p > 8_000_000 && p < 8_150_000, "{p}");
        assert!(!health(Long, c, &at(&legs, 10 * USD, p + 10_000), 500).is_liquidatable());
        assert!(health(Long, c, &at(&legs, 10 * USD, p - 10_000), 500).is_liquidatable());
    }

    #[test]
    fn basket_profit_protects_other_leg() {
        let (c, legs) = example(Long);
        // A +40% → B can fall ~99.6%.
        let moved = at(&legs, 14 * USD, 20 * USD);
        let p = liquidation_price(Long, c, &moved, 1, 500).unwrap();
        assert!(p < 200_000, "B liq should be < $0.20 (>99% drop), got {p}");
        assert!(!health(Long, c, &at(&legs, 14 * USD, 200_000), 500).is_liquidatable()); // -99%
    }

    #[test]
    fn short_basket_mirror() {
        let (c, legs) = example(Short);
        let p = liquidation_price(Short, c, &legs, 1, 500).unwrap();
        // Short B liquidates on a rise: (100 + 150 - 7.5) / (7.5 * 1.05) ≈ $30.79 → +54%
        assert!(p > 30_700_000 && p < 30_900_000, "{p}");
        assert!(!health(Short, c, &at(&legs, 10 * USD, p - 10_000), 500).is_liquidatable());
        assert!(health(Short, c, &at(&legs, 10 * USD, p + 10_000), 500).is_liquidatable());
    }

    #[test]
    fn both_crash_liquidates_whole_basket() {
        let (c, legs) = example(Long);
        assert!(health(Long, c, &at(&legs, 7 * USD, 14 * USD), 500).is_liquidatable()); // both -30%
    }
}

#[cfg(test)]
mod parity {
    //! Prints exact values; compared against basketMath.ts by web/src/lib/basket/parity.check.ts.
    use super::*;
    #[test]
    fn print_parity_values() {
        let a = size_for_notional(150_000_000, 10_000_000).unwrap();
        let b = size_for_notional(150_000_000, 20_000_000).unwrap();
        let cases: [(Direction, u64, u64); 4] = [
            (Direction::Long, 10_000_000, 20_000_000),
            (Direction::Long, 14_000_000, 20_000_000),
            (Direction::Short, 10_000_000, 20_000_000),
            (Direction::Short, 9_123_457, 23_456_789),
        ];
        for (dir, pa, pb) in cases {
            let legs = [(a, 10_000_000, pa), (b, 20_000_000, pb)];
            let h = health(dir, 100_000_000, &legs, 500);
            println!(
                "PARITY {:?} {} {} {} {} {:?} {:?}",
                dir, h.equity, h.maintenance, h.open_notional, h.is_liquidatable(),
                liquidation_price(dir, 100_000_000, &legs, 0, 500),
                liquidation_price(dir, 100_000_000, &legs, 1, 500),
            );
        }
    }
}
