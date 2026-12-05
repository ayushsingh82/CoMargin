//! Basket margin perps: isolated baskets whose legs share one margin pool.
//! See web/docs/IDEA.md for the design.

use anchor_lang::prelude::*;

pub mod errors;
pub mod instructions;
pub mod math;
pub mod oracle;
pub mod state;

use instructions::*;
use state::Direction;

declare_id!("BfFYcHFj4gqVTHU1jApvFNAEAgxHmasBJZ96JSvTE2bZ");

#[program]
pub mod basket {
    use super::*;

    // ---- admin / setup
    pub fn initialize(ctx: Context<Initialize>, params: ConfigParams) -> Result<()> {
        instructions::admin::initialize(ctx, params)
    }

    pub fn update_config(ctx: Context<AdminOnly>, params: ConfigParams) -> Result<()> {
        instructions::admin::update_config(ctx, params)
    }

    pub fn add_pyth_market(ctx: Context<AddPythMarket>, symbol: String, feed_id: [u8; 32]) -> Result<()> {
        instructions::admin::add_pyth_market(ctx, symbol, feed_id)
    }

    pub fn add_mock_market(ctx: Context<AddMockMarket>, symbol: String, price: u64) -> Result<()> {
        instructions::admin::add_mock_market(ctx, symbol, price)
    }

    pub fn set_mock_price(ctx: Context<SetMockPrice>, price: u64) -> Result<()> {
        instructions::admin::set_mock_price(ctx, price)
    }

    pub fn fund_vault(ctx: Context<FundVault>, amount: u64) -> Result<()> {
        instructions::admin::fund_vault(ctx, amount)
    }

    pub fn faucet(ctx: Context<Faucet>, amount: u64) -> Result<()> {
        instructions::admin::faucet(ctx, amount)
    }

    // ---- trader
    pub fn open_basket(
        ctx: Context<OpenBasket>,
        id: u64,
        direction: Direction,
        margin_a: u64,
        margin_b: u64,
    ) -> Result<()> {
        instructions::trade::open_basket(ctx, id, direction, margin_a, margin_b)
    }

    pub fn set_tp_sl(ctx: Context<ManageBasket>, target: u8, tp: u64, sl: u64) -> Result<()> {
        instructions::trade::set_tp_sl(ctx, target, tp, sl)
    }

    pub fn partial_close(ctx: Context<ManageBasket>, leg_index: u8, bps: u16) -> Result<()> {
        instructions::trade::partial_close(ctx, leg_index, bps)
    }

    pub fn close_basket(ctx: Context<ManageBasket>) -> Result<()> {
        instructions::trade::close_basket(ctx)
    }

    // ---- keeper (permissionless)
    pub fn liquidate(ctx: Context<KeeperAction>) -> Result<()> {
        instructions::keeper::liquidate(ctx)
    }

    pub fn execute_trigger(ctx: Context<KeeperAction>) -> Result<()> {
        instructions::keeper::execute_trigger(ctx)
    }
}
