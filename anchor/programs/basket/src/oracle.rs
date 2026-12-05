//! Reads a market's USD price (6 decimals) from its oracle account.
//!
//! Pyth PriceUpdateV2 is parsed by hand to avoid SDK version conflicts.
//! Layout (verified against devnet):
//!   [0..8]   discriminator  22f123639d7ef4cd
//!   [8..40]  write_authority
//!   [40]     verification level: 0 = Partial (+1 byte num_signatures), 1 = Full
//!   then     feed_id[32] price i64 conf u64 exponent i32 publish_time i64 ...

use anchor_lang::prelude::*;

use crate::errors::BasketError;
use crate::state::{Market, MockOracle, OracleKind};

/// Pyth Solana receiver program (owner of PriceUpdateV2 accounts).
pub const PYTH_RECEIVER: Pubkey = pubkey!("rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ");
const PRICE_UPDATE_V2_DISC: [u8; 8] = [0x22, 0xf1, 0x23, 0x63, 0x9d, 0x7e, 0xf4, 0xcd];
const PRICE_DECIMALS: i32 = 6;

pub fn read_price(market: &Market, oracle: &AccountInfo, now: i64, max_age: u32) -> Result<u64> {
    require_keys_eq!(oracle.key(), market.oracle, BasketError::OracleMismatch);
    let (price, publish_time) = match market.oracle_kind {
        OracleKind::Pyth => read_pyth(oracle, &market.feed_id)?,
        OracleKind::Mock => {
            require_keys_eq!(*oracle.owner, crate::ID, BasketError::InvalidOracle);
            let data = oracle.try_borrow_data()?;
            let mock = MockOracle::try_deserialize(&mut &data[..])?;
            (mock.price, mock.publish_time)
        }
    };
    require!(price > 0, BasketError::InvalidPrice);
    require!(now.saturating_sub(publish_time) <= max_age as i64, BasketError::StalePrice);
    Ok(price)
}

fn read_pyth(oracle: &AccountInfo, feed_id: &[u8; 32]) -> Result<(u64, i64)> {
    require_keys_eq!(*oracle.owner, PYTH_RECEIVER, BasketError::InvalidOracle);
    let d = oracle.try_borrow_data()?;
    require!(d.len() >= 8 + 32 + 2 + 32 + 8 + 8 + 4 + 8, BasketError::InvalidOracle);
    require!(d[..8] == PRICE_UPDATE_V2_DISC, BasketError::InvalidOracle);
    // Only accept fully verified updates.
    require!(d[40] == 1, BasketError::OracleNotVerified);
    let mut o = 41;
    require!(&d[o..o + 32] == feed_id, BasketError::OracleMismatch);
    o += 32;
    let raw = i64::from_le_bytes(d[o..o + 8].try_into().unwrap());
    o += 8 + 8; // skip conf
    let expo = i32::from_le_bytes(d[o..o + 4].try_into().unwrap());
    o += 4;
    let publish_time = i64::from_le_bytes(d[o..o + 8].try_into().unwrap());
    require!(raw > 0, BasketError::InvalidPrice);
    Ok((scale_price(raw as u64, expo)?, publish_time))
}

/// Convert price * 10^expo into 6-decimal fixed point.
fn scale_price(raw: u64, expo: i32) -> Result<u64> {
    let shift = PRICE_DECIMALS + expo;
    let p = if shift >= 0 {
        (raw as u128).checked_mul(10u128.pow(shift as u32))
    } else {
        Some(raw as u128 / 10u128.pow((-shift) as u32))
    }
    .ok_or(BasketError::MathOverflow)?;
    u64::try_from(p).map_err(|_| BasketError::MathOverflow.into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn scales_pyth_exponents() {
        // SOL 56.410001 with expo -8 → 5641000100
        assert_eq!(scale_price(5_641_000_100, -8).unwrap(), 56_410_001);
        assert_eq!(scale_price(123, -6).unwrap(), 123);
        assert_eq!(scale_price(5, -4).unwrap(), 500);
    }
}
