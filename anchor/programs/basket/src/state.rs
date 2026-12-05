use anchor_lang::prelude::*;

pub const MAX_LEGS: usize = 2;
pub const SYMBOL_LEN: usize = 8;

/// Global protocol settings. PDA: ["config"]
#[account]
#[derive(InitSpace)]
pub struct Config {
    pub admin: Pubkey,
    /// Devnet test USDC mint (6 decimals). Config PDA is its mint authority.
    pub usdc_mint: Pubkey,
    /// House vault token account. Holds trader collateral + house liquidity.
    pub vault: Pubkey,
    /// Leverage applied to every leg (demo: fixed 3x).
    pub leverage: u8,
    /// Maintenance margin rate in bps of open notional (500 = 5%).
    pub mmr_bps: u16,
    /// Liquidator reward in bps of open notional, capped by remaining equity.
    pub liq_reward_bps: u16,
    /// Max accepted age of an oracle price, in seconds.
    pub max_price_age: u32,
    /// Max test USDC one faucet call can mint (6 decimals).
    pub faucet_cap: u64,
    pub market_count: u8,
    pub bump: u8,
    pub mint_bump: u8,
    pub vault_bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum OracleKind {
    /// Pyth PriceUpdateV2 account (owned by the Pyth receiver program).
    Pyth,
    /// Admin-controlled MockOracle account. For tests and scripted demo moves.
    Mock,
}

/// A tradeable token. PDA: ["market", index]
#[account]
#[derive(InitSpace)]
pub struct Market {
    pub index: u8,
    pub symbol: [u8; SYMBOL_LEN],
    pub oracle_kind: OracleKind,
    /// Price account to read: a Pyth PriceUpdateV2 or a MockOracle.
    pub oracle: Pubkey,
    /// Pyth feed id the price account must carry (ignored for Mock).
    pub feed_id: [u8; 32],
    /// Open interest in USDC notional at entry (6 decimals).
    pub oi_long: u64,
    pub oi_short: u64,
    pub bump: u8,
}

/// Admin-set price for a Mock market. PDA: ["mock", market]
#[account]
#[derive(InitSpace)]
pub struct MockOracle {
    pub market: Pubkey,
    /// USD price, 6 decimals.
    pub price: u64,
    pub publish_time: i64,
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum Direction {
    Long,
    Short,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum BasketStatus {
    Open,
    Closed,
    Liquidated,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug, Default)]
pub struct Leg {
    pub market: Pubkey,
    /// Position size in token units, 6 decimals.
    pub size: u64,
    /// Entry price, USD 6 decimals.
    pub entry_price: u64,
    /// Margin the user allocated to this leg (sets its size; PnL is shared).
    pub margin: u64,
    /// Take-profit / stop-loss trigger prices. 0 = not set.
    pub tp_price: u64,
    pub sl_price: u64,
    pub is_open: bool,
}

/// One basket of legs sharing a single margin pool.
/// PDA: ["basket", owner, id (u64 LE)]
#[account]
#[derive(InitSpace)]
pub struct Basket {
    pub owner: Pubkey,
    pub id: u64,
    pub direction: Direction,
    pub status: BasketStatus,
    pub leverage: u8,
    /// USDC the user deposited when opening.
    pub deposit: u64,
    /// Margin pool: deposit + realized PnL from closed parts. Can go negative.
    pub collateral: i64,
    pub legs: [Leg; MAX_LEGS],
    /// Basket-level triggers on total PnL (equity - deposit). 0 = not set.
    /// tp_pnl: close all when PnL >= tp_pnl. sl_pnl: close all when PnL <= -sl_pnl.
    pub tp_pnl: u64,
    pub sl_pnl: u64,
    pub opened_at: i64,
    pub bump: u8,
}

impl Basket {
    pub fn open_leg_count(&self) -> usize {
        self.legs.iter().filter(|l| l.is_open).count()
    }
}
