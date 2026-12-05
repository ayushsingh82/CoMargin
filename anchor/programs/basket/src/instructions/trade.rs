use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Transfer};

use super::common::*;
use crate::errors::BasketError;
use crate::math;
use crate::oracle::read_price;
use crate::state::*;

// --------------------------------------------------------------- open_basket

#[derive(Accounts)]
#[instruction(id: u64)]
pub struct OpenBasket<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump, has_one = vault)]
    pub config: Account<'info, Config>,
    #[account(
        init, payer = owner, space = 8 + Basket::INIT_SPACE,
        seeds = [b"basket", owner.key().as_ref(), &id.to_le_bytes()], bump,
    )]
    pub basket: Account<'info, Basket>,
    #[account(mut)]
    pub market_a: Account<'info, Market>,
    /// CHECK: checked against market_a.oracle in read_price
    pub oracle_a: UncheckedAccount<'info>,
    #[account(mut, constraint = market_b.key() != market_a.key() @ BasketError::DuplicateMarket)]
    pub market_b: Account<'info, Market>,
    /// CHECK: checked against market_b.oracle in read_price
    pub oracle_b: UncheckedAccount<'info>,
    #[account(mut)]
    pub vault: Account<'info, TokenAccount>,
    #[account(mut, token::mint = config.usdc_mint, token::authority = owner)]
    pub owner_usdc: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

/// Deposit `margin_a + margin_b` USDC and open both legs at the oracle price,
/// each with notional = its margin × leverage. The two legs share one margin pool.
pub fn open_basket(
    ctx: Context<OpenBasket>,
    id: u64,
    direction: Direction,
    margin_a: u64,
    margin_b: u64,
) -> Result<()> {
    require!(margin_a > 0 && margin_b > 0, BasketError::ZeroMargin);
    let a = ctx.accounts;
    let config = &a.config;
    let now = Clock::get()?.unix_timestamp;
    let price_a = read_price(&a.market_a, &a.oracle_a.to_account_info(), now, config.max_price_age)?;
    let price_b = read_price(&a.market_b, &a.oracle_b.to_account_info(), now, config.max_price_age)?;

    let deposit = margin_a.checked_add(margin_b).ok_or(BasketError::MathOverflow)?;
    token::transfer(
        CpiContext::new(
            a.token_program.to_account_info(),
            Transfer {
                from: a.owner_usdc.to_account_info(),
                to: a.vault.to_account_info(),
                authority: a.owner.to_account_info(),
            },
        ),
        deposit,
    )?;

    let lev = config.leverage as u64;
    let mut legs = [Leg::default(); MAX_LEGS];
    for (i, (market, margin, price)) in [
        (&mut a.market_a, margin_a, price_a),
        (&mut a.market_b, margin_b, price_b),
    ]
    .into_iter()
    .enumerate()
    {
        let notional = margin.checked_mul(lev).ok_or(BasketError::MathOverflow)?;
        let size = math::size_for_notional(notional, price).ok_or(BasketError::MathOverflow)?;
        legs[i] = Leg {
            market: market.key(),
            size,
            entry_price: price,
            margin,
            tp_price: 0,
            sl_price: 0,
            is_open: true,
        };
        match direction {
            Direction::Long => market.oi_long = market.oi_long.saturating_add(notional),
            Direction::Short => market.oi_short = market.oi_short.saturating_add(notional),
        }
    }

    let b = &mut a.basket;
    b.owner = a.owner.key();
    b.id = id;
    b.direction = direction;
    b.status = BasketStatus::Open;
    b.leverage = config.leverage;
    b.deposit = deposit;
    b.collateral = i64::try_from(deposit).map_err(|_| BasketError::MathOverflow)?;
    b.legs = legs;
    b.tp_pnl = 0;
    b.sl_pnl = 0;
    b.opened_at = now;
    b.bump = ctx.bumps.basket;

    emit!(BasketOpened {
        basket: b.key(),
        owner: b.owner,
        direction,
        deposit,
        entry_prices: [price_a, price_b],
        sizes: [legs[0].size, legs[1].size],
    });
    Ok(())
}

// ---------------------------------------------- owner actions on a basket

#[derive(Accounts)]
pub struct ManageBasket<'info> {
    pub owner: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump, has_one = vault)]
    pub config: Account<'info, Config>,
    #[account(
        mut, has_one = owner,
        seeds = [b"basket", owner.key().as_ref(), &basket.id.to_le_bytes()], bump = basket.bump,
        constraint = basket.status == BasketStatus::Open @ BasketError::BasketNotOpen,
    )]
    pub basket: Account<'info, Basket>,
    #[account(mut)]
    pub market_a: Account<'info, Market>,
    /// CHECK: checked against market_a.oracle in read_price
    pub oracle_a: UncheckedAccount<'info>,
    #[account(mut)]
    pub market_b: Account<'info, Market>,
    /// CHECK: checked against market_b.oracle in read_price
    pub oracle_b: UncheckedAccount<'info>,
    #[account(mut)]
    pub vault: Account<'info, TokenAccount>,
    #[account(mut, token::mint = config.usdc_mint, token::authority = owner)]
    pub owner_usdc: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

impl<'info> ManageBasket<'info> {
    fn prices(&self) -> Result<[u64; MAX_LEGS]> {
        leg_prices(
            &self.basket,
            [&self.market_a, &self.market_b],
            [self.market_a.key(), self.market_b.key()],
            [&self.oracle_a.to_account_info(), &self.oracle_b.to_account_info()],
            &self.config,
        )
    }
}

/// Sentinel leg index meaning "the whole basket".
pub const BASKET_TARGET: u8 = u8::MAX;

/// Set TP/SL. `target` = leg index (prices) or BASKET_TARGET (total PnL in USDC).
/// Pass 0 to clear a value.
pub fn set_tp_sl(ctx: Context<ManageBasket>, target: u8, tp: u64, sl: u64) -> Result<()> {
    let b = &mut ctx.accounts.basket;
    if target == BASKET_TARGET {
        b.tp_pnl = tp;
        b.sl_pnl = sl;
        return Ok(());
    }
    let i = target as usize;
    require!(i < MAX_LEGS, BasketError::InvalidLeg);
    let dir = b.direction;
    let leg = &mut b.legs[i];
    require!(leg.is_open, BasketError::LegNotOpen);
    let e = leg.entry_price;
    let ok = match dir {
        Direction::Long => (tp == 0 || tp > e) && (sl == 0 || sl < e),
        Direction::Short => (tp == 0 || tp < e) && (sl == 0 || sl > e),
    };
    require!(ok, BasketError::InvalidTrigger);
    leg.tp_price = tp;
    leg.sl_price = sl;
    Ok(())
}

/// Close `bps` (1–10000) of one leg. Realized PnL stays in the basket's margin
/// pool and keeps backing the other leg. Closing the last open leg settles the basket.
pub fn partial_close(ctx: Context<ManageBasket>, leg_index: u8, bps: u16) -> Result<()> {
    let i = leg_index as usize;
    require!(i < MAX_LEGS, BasketError::InvalidLeg);
    let prices = ctx.accounts.prices()?;
    let a = ctx.accounts;
    let h = basket_health(&a.basket, &prices, a.config.mmr_bps);
    require!(!h.is_liquidatable(), BasketError::BelowMaintenance);

    let key = a.basket.key();
    let market = if i == 0 { &mut a.market_a } else { &mut a.market_b };
    close_leg_part(&mut a.basket, key, market, i, bps, prices[i], CloseReason::User)?;

    if a.basket.open_leg_count() == 0 {
        settle_to_owner(&mut a.basket, key, &a.config, &a.vault, &a.owner_usdc, &a.token_program)?;
    }
    Ok(())
}

/// Close every leg and withdraw the remaining margin (0 if equity is negative).
pub fn close_basket(ctx: Context<ManageBasket>) -> Result<()> {
    let prices = ctx.accounts.prices()?;
    let a = ctx.accounts;
    let key = a.basket.key();
    close_all(&mut a.basket, key, [&mut a.market_a, &mut a.market_b], &prices, CloseReason::User)?;
    settle_to_owner(&mut a.basket, key, &a.config, &a.vault, &a.owner_usdc, &a.token_program)
}
