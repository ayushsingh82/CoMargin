//! Permissionless instructions the keeper bot (or anyone) can call.

use anchor_lang::prelude::*;
use anchor_spl::token::{Token, TokenAccount};

use super::common::*;
use crate::errors::BasketError;
use crate::state::*;

#[derive(Accounts)]
pub struct KeeperAction<'info> {
    pub keeper: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump, has_one = vault)]
    pub config: Account<'info, Config>,
    #[account(
        mut,
        seeds = [b"basket", basket.owner.as_ref(), &basket.id.to_le_bytes()], bump = basket.bump,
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
    /// Receives the payout when a trigger closes the whole basket.
    #[account(mut, token::mint = config.usdc_mint, token::authority = basket.owner)]
    pub owner_usdc: Account<'info, TokenAccount>,
    /// Receives the liquidation reward.
    #[account(mut, token::mint = config.usdc_mint)]
    pub keeper_usdc: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

impl<'info> KeeperAction<'info> {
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

/// Liquidate a basket whose combined equity is below maintenance margin.
/// The keeper gets `liq_reward_bps` of open notional (capped by what's left);
/// any remaining equity stays in the vault.
pub fn liquidate(ctx: Context<KeeperAction>) -> Result<()> {
    let prices = ctx.accounts.prices()?;
    let a = ctx.accounts;
    let h = basket_health(&a.basket, &prices, a.config.mmr_bps);
    require!(h.is_liquidatable(), BasketError::NotLiquidatable);

    let key = a.basket.key();
    close_all(&mut a.basket, key, [&mut a.market_a, &mut a.market_b], &prices, CloseReason::Liquidation)?;

    let equity = a.basket.collateral;
    let max_reward = h.open_notional * a.config.liq_reward_bps as i128 / 10_000;
    let reward = max_reward.min(equity.max(0) as i128) as u64;
    pay_from_vault(&a.config, &a.vault, &a.keeper_usdc, &a.token_program, reward)?;

    a.basket.status = BasketStatus::Liquidated;
    a.basket.collateral = 0;
    emit!(BasketSettled {
        basket: key,
        status: BasketStatus::Liquidated,
        equity,
        payout: 0,
        liquidator_reward: reward,
    });
    Ok(())
}

/// Execute any take-profit / stop-loss that is hit. Basket-level triggers
/// close everything; leg triggers close that leg. Fails if nothing is hit.
pub fn execute_trigger(ctx: Context<KeeperAction>) -> Result<()> {
    let prices = ctx.accounts.prices()?;
    let a = ctx.accounts;
    let h = basket_health(&a.basket, &prices, a.config.mmr_bps);
    // An underwater basket goes through liquidation, not a trigger.
    require!(!h.is_liquidatable(), BasketError::BelowMaintenance);
    let key = a.basket.key();

    // Basket-level TP/SL on total PnL.
    let pnl = h.equity - a.basket.deposit as i128;
    let basket_reason = if a.basket.tp_pnl > 0 && pnl >= a.basket.tp_pnl as i128 {
        Some(CloseReason::BasketTakeProfit)
    } else if a.basket.sl_pnl > 0 && pnl <= -(a.basket.sl_pnl as i128) {
        Some(CloseReason::BasketStopLoss)
    } else {
        None
    };
    if let Some(reason) = basket_reason {
        close_all(&mut a.basket, key, [&mut a.market_a, &mut a.market_b], &prices, reason)?;
        return settle_to_owner(&mut a.basket, key, &a.config, &a.vault, &a.owner_usdc, &a.token_program);
    }

    // Leg-level TP/SL on price.
    let dir = a.basket.direction;
    let mut hit_any = false;
    for i in 0..MAX_LEGS {
        let leg = a.basket.legs[i];
        if !leg.is_open {
            continue;
        }
        let p = prices[i];
        let (tp_hit, sl_hit) = match dir {
            Direction::Long => (leg.tp_price > 0 && p >= leg.tp_price, leg.sl_price > 0 && p <= leg.sl_price),
            Direction::Short => (leg.tp_price > 0 && p <= leg.tp_price, leg.sl_price > 0 && p >= leg.sl_price),
        };
        if tp_hit || sl_hit {
            let reason = if tp_hit { CloseReason::TakeProfit } else { CloseReason::StopLoss };
            let market = if i == 0 { &mut a.market_a } else { &mut a.market_b };
            close_leg_part(&mut a.basket, key, market, i, 10_000, p, reason)?;
            hit_any = true;
        }
    }
    require!(hit_any, BasketError::TriggerNotHit);

    if a.basket.open_leg_count() == 0 {
        settle_to_owner(&mut a.basket, key, &a.config, &a.vault, &a.owner_usdc, &a.token_program)?;
    }
    Ok(())
}
