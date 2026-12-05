//! Helpers shared by user and keeper instructions.

use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Transfer};

use crate::errors::BasketError;
use crate::math::{self, Health, LegView};
use crate::oracle::read_price;
use crate::state::*;

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug)]
pub enum CloseReason {
    User,
    TakeProfit,
    StopLoss,
    BasketTakeProfit,
    BasketStopLoss,
    Liquidation,
}

#[event]
pub struct BasketOpened {
    pub basket: Pubkey,
    pub owner: Pubkey,
    pub direction: Direction,
    pub deposit: u64,
    pub entry_prices: [u64; MAX_LEGS],
    pub sizes: [u64; MAX_LEGS],
}

#[event]
pub struct LegClosed {
    pub basket: Pubkey,
    pub leg: u8,
    pub size_closed: u64,
    pub price: u64,
    pub pnl: i64,
    pub reason: CloseReason,
}

#[event]
pub struct BasketSettled {
    pub basket: Pubkey,
    pub status: BasketStatus,
    /// Final equity before payout.
    pub equity: i64,
    /// USDC sent to the owner.
    pub payout: u64,
    /// USDC sent to the liquidator (0 unless liquidated).
    pub liquidator_reward: u64,
}

/// Current price of each leg's market. Closed legs get 0 and are not read.
pub fn leg_prices(
    basket: &Basket,
    markets: [&Market; MAX_LEGS],
    market_keys: [Pubkey; MAX_LEGS],
    oracles: [&AccountInfo; MAX_LEGS],
    config: &Config,
) -> Result<[u64; MAX_LEGS]> {
    let now = Clock::get()?.unix_timestamp;
    let mut prices = [0u64; MAX_LEGS];
    for i in 0..MAX_LEGS {
        require_keys_eq!(market_keys[i], basket.legs[i].market, BasketError::MarketMismatch);
        if basket.legs[i].is_open {
            prices[i] = read_price(markets[i], oracles[i], now, config.max_price_age)?;
        }
    }
    Ok(prices)
}

pub fn open_views(basket: &Basket, prices: &[u64; MAX_LEGS]) -> Vec<LegView> {
    basket
        .legs
        .iter()
        .zip(prices.iter())
        .filter(|(l, _)| l.is_open)
        .map(|(l, p)| (l.size, l.entry_price, *p))
        .collect()
}

pub fn basket_health(basket: &Basket, prices: &[u64; MAX_LEGS], mmr_bps: u16) -> Health {
    math::health(basket.direction, basket.collateral, &open_views(basket, prices), mmr_bps)
}

/// Close `bps` of leg `i` at `price`; realized PnL goes into the basket's margin pool.
pub fn close_leg_part(
    basket: &mut Basket,
    basket_key: Pubkey,
    market: &mut Market,
    i: usize,
    bps: u16,
    price: u64,
    reason: CloseReason,
) -> Result<()> {
    require!(bps >= 1 && bps <= 10_000, BasketError::InvalidCloseBps);
    let dir = basket.direction;
    let leg = &mut basket.legs[i];
    require!(leg.is_open, BasketError::LegNotOpen);

    let full = bps == 10_000;
    let part = if full { leg.size } else { (leg.size as u128 * bps as u128 / 10_000) as u64 };
    let margin_part = if full { leg.margin } else { (leg.margin as u128 * bps as u128 / 10_000) as u64 };
    let pnl = math::leg_pnl(dir, part, leg.entry_price, price);
    let entry_notional = u64::try_from(math::notional(part, leg.entry_price)).map_err(|_| BasketError::MathOverflow)?;

    leg.size -= part;
    leg.margin -= margin_part;
    if full || leg.size == 0 {
        leg.is_open = false;
        leg.tp_price = 0;
        leg.sl_price = 0;
    }
    match dir {
        Direction::Long => market.oi_long = market.oi_long.saturating_sub(entry_notional),
        Direction::Short => market.oi_short = market.oi_short.saturating_sub(entry_notional),
    }
    let pnl64 = i64::try_from(pnl).map_err(|_| BasketError::MathOverflow)?;
    basket.collateral = basket.collateral.checked_add(pnl64).ok_or(BasketError::MathOverflow)?;

    emit!(LegClosed { basket: basket_key, leg: i as u8, size_closed: part, price, pnl: pnl64, reason });
    Ok(())
}

/// Close every open leg at the given prices.
pub fn close_all(
    basket: &mut Basket,
    basket_key: Pubkey,
    markets: [&mut Market; MAX_LEGS],
    prices: &[u64; MAX_LEGS],
    reason: CloseReason,
) -> Result<()> {
    for (i, market) in markets.into_iter().enumerate() {
        if basket.legs[i].is_open {
            close_leg_part(basket, basket_key, market, i, 10_000, prices[i], reason)?;
        }
    }
    Ok(())
}

/// Transfer USDC out of the vault, signed by the config PDA.
pub fn pay_from_vault<'info>(
    config: &Account<'info, Config>,
    vault: &Account<'info, TokenAccount>,
    to: &Account<'info, TokenAccount>,
    token_program: &Program<'info, Token>,
    amount: u64,
) -> Result<()> {
    if amount == 0 {
        return Ok(());
    }
    require!(vault.amount >= amount, BasketError::VaultInsufficient);
    let seeds: &[&[u8]] = &[b"config", &[config.bump]];
    token::transfer(
        CpiContext::new_with_signer(
            token_program.to_account_info(),
            Transfer {
                from: vault.to_account_info(),
                to: to.to_account_info(),
                authority: config.to_account_info(),
            },
            &[seeds],
        ),
        amount,
    )
}

/// After all legs are closed: pay remaining margin to the owner and mark the basket closed.
pub fn settle_to_owner<'info>(
    basket: &mut Basket,
    basket_key: Pubkey,
    config: &Account<'info, Config>,
    vault: &Account<'info, TokenAccount>,
    owner_usdc: &Account<'info, TokenAccount>,
    token_program: &Program<'info, Token>,
) -> Result<()> {
    let equity = basket.collateral;
    let payout = equity.max(0) as u64;
    pay_from_vault(config, vault, owner_usdc, token_program, payout)?;
    basket.status = BasketStatus::Closed;
    basket.collateral = 0;
    emit!(BasketSettled { basket: basket_key, status: BasketStatus::Closed, equity, payout, liquidator_reward: 0 });
    Ok(())
}
