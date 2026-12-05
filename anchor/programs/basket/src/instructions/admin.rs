use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token::{self, Mint, MintTo, Token, TokenAccount};

use crate::errors::BasketError;
use crate::state::*;

pub const USDC_DECIMALS: u8 = 6;

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy)]
pub struct ConfigParams {
    pub leverage: u8,
    pub mmr_bps: u16,
    pub liq_reward_bps: u16,
    pub max_price_age: u32,
    pub faucet_cap: u64,
}

// ---------------------------------------------------------------- initialize

#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(init, payer = admin, space = 8 + Config::INIT_SPACE, seeds = [b"config"], bump)]
    pub config: Account<'info, Config>,
    #[account(
        init, payer = admin, seeds = [b"usdc"], bump,
        mint::decimals = USDC_DECIMALS, mint::authority = config,
    )]
    pub usdc_mint: Account<'info, Mint>,
    #[account(
        init, payer = admin, seeds = [b"vault"], bump,
        token::mint = usdc_mint, token::authority = config,
    )]
    pub vault: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
    pub rent: Sysvar<'info, Rent>,
}

pub fn initialize(ctx: Context<Initialize>, params: ConfigParams) -> Result<()> {
    let c = &mut ctx.accounts.config;
    c.admin = ctx.accounts.admin.key();
    c.usdc_mint = ctx.accounts.usdc_mint.key();
    c.vault = ctx.accounts.vault.key();
    c.market_count = 0;
    c.bump = ctx.bumps.config;
    c.mint_bump = ctx.bumps.usdc_mint;
    c.vault_bump = ctx.bumps.vault;
    apply_params(c, params)
}

fn apply_params(c: &mut Config, p: ConfigParams) -> Result<()> {
    require!(p.leverage >= 1 && p.leverage <= 20, BasketError::MathOverflow);
    require!(p.mmr_bps > 0 && (p.mmr_bps as u32) < 10_000, BasketError::MathOverflow);
    c.leverage = p.leverage;
    c.mmr_bps = p.mmr_bps;
    c.liq_reward_bps = p.liq_reward_bps;
    c.max_price_age = p.max_price_age;
    c.faucet_cap = p.faucet_cap;
    Ok(())
}

// ------------------------------------------------------------- update_config

#[derive(Accounts)]
pub struct AdminOnly<'info> {
    pub admin: Signer<'info>,
    #[account(mut, seeds = [b"config"], bump = config.bump, has_one = admin)]
    pub config: Account<'info, Config>,
}

pub fn update_config(ctx: Context<AdminOnly>, params: ConfigParams) -> Result<()> {
    apply_params(&mut ctx.accounts.config, params)
}

// ------------------------------------------------------------ add markets

fn symbol_bytes(symbol: &str) -> Result<[u8; SYMBOL_LEN]> {
    let b = symbol.as_bytes();
    require!(b.len() <= SYMBOL_LEN, BasketError::SymbolTooLong);
    let mut out = [0u8; SYMBOL_LEN];
    out[..b.len()].copy_from_slice(b);
    Ok(out)
}

#[derive(Accounts)]
pub struct AddPythMarket<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(mut, seeds = [b"config"], bump = config.bump, has_one = admin)]
    pub config: Account<'info, Config>,
    #[account(
        init, payer = admin, space = 8 + Market::INIT_SPACE,
        seeds = [b"market", config.market_count.to_le_bytes().as_ref()], bump,
    )]
    pub market: Account<'info, Market>,
    /// CHECK: Pyth PriceUpdateV2 account; owner, layout and feed id are checked on every read.
    #[account(owner = crate::oracle::PYTH_RECEIVER @ BasketError::InvalidOracle)]
    pub price_update: UncheckedAccount<'info>,
    pub system_program: Program<'info, System>,
}

pub fn add_pyth_market(ctx: Context<AddPythMarket>, symbol: String, feed_id: [u8; 32]) -> Result<()> {
    let config = &mut ctx.accounts.config;
    let m = &mut ctx.accounts.market;
    m.index = config.market_count;
    m.symbol = symbol_bytes(&symbol)?;
    m.oracle_kind = OracleKind::Pyth;
    m.oracle = ctx.accounts.price_update.key();
    m.feed_id = feed_id;
    m.bump = ctx.bumps.market;
    config.market_count += 1;
    Ok(())
}

#[derive(Accounts)]
pub struct AddMockMarket<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(mut, seeds = [b"config"], bump = config.bump, has_one = admin)]
    pub config: Account<'info, Config>,
    #[account(
        init, payer = admin, space = 8 + Market::INIT_SPACE,
        seeds = [b"market", config.market_count.to_le_bytes().as_ref()], bump,
    )]
    pub market: Account<'info, Market>,
    #[account(
        init, payer = admin, space = 8 + MockOracle::INIT_SPACE,
        seeds = [b"mock", market.key().as_ref()], bump,
    )]
    pub mock_oracle: Account<'info, MockOracle>,
    pub system_program: Program<'info, System>,
}

pub fn add_mock_market(ctx: Context<AddMockMarket>, symbol: String, price: u64) -> Result<()> {
    require!(price > 0, BasketError::InvalidPrice);
    let config = &mut ctx.accounts.config;
    let m = &mut ctx.accounts.market;
    m.index = config.market_count;
    m.symbol = symbol_bytes(&symbol)?;
    m.oracle_kind = OracleKind::Mock;
    m.oracle = ctx.accounts.mock_oracle.key();
    m.bump = ctx.bumps.market;
    let o = &mut ctx.accounts.mock_oracle;
    o.market = m.key();
    o.price = price;
    o.publish_time = Clock::get()?.unix_timestamp;
    o.bump = ctx.bumps.mock_oracle;
    config.market_count += 1;
    Ok(())
}

// ----------------------------------------------------------- set_mock_price

#[derive(Accounts)]
pub struct SetMockPrice<'info> {
    pub admin: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump, has_one = admin)]
    pub config: Account<'info, Config>,
    #[account(mut, seeds = [b"mock", mock_oracle.market.as_ref()], bump = mock_oracle.bump)]
    pub mock_oracle: Account<'info, MockOracle>,
}

pub fn set_mock_price(ctx: Context<SetMockPrice>, price: u64) -> Result<()> {
    require!(price > 0, BasketError::InvalidPrice);
    let o = &mut ctx.accounts.mock_oracle;
    o.price = price;
    o.publish_time = Clock::get()?.unix_timestamp;
    Ok(())
}

// ------------------------------------------------------- fund_vault / faucet

fn mint_usdc<'info>(
    config: &Account<'info, Config>,
    mint: &Account<'info, Mint>,
    to: AccountInfo<'info>,
    token_program: &Program<'info, Token>,
    amount: u64,
) -> Result<()> {
    let seeds: &[&[u8]] = &[b"config", &[config.bump]];
    token::mint_to(
        CpiContext::new_with_signer(
            token_program.to_account_info(),
            MintTo { mint: mint.to_account_info(), to, authority: config.to_account_info() },
            &[seeds],
        ),
        amount,
    )
}

#[derive(Accounts)]
pub struct FundVault<'info> {
    pub admin: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump, has_one = admin, has_one = usdc_mint, has_one = vault)]
    pub config: Account<'info, Config>,
    #[account(mut)]
    pub usdc_mint: Account<'info, Mint>,
    #[account(mut)]
    pub vault: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

/// Seed house liquidity (devnet only: mints test USDC straight into the vault).
pub fn fund_vault(ctx: Context<FundVault>, amount: u64) -> Result<()> {
    let a = &ctx.accounts;
    mint_usdc(&a.config, &a.usdc_mint, a.vault.to_account_info(), &a.token_program, amount)
}

#[derive(Accounts)]
pub struct Faucet<'info> {
    #[account(mut)]
    pub user: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump, has_one = usdc_mint)]
    pub config: Account<'info, Config>,
    #[account(mut)]
    pub usdc_mint: Account<'info, Mint>,
    #[account(
        init_if_needed, payer = user,
        associated_token::mint = usdc_mint, associated_token::authority = user,
    )]
    pub user_usdc: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

/// Mint test USDC to the caller (devnet).
pub fn faucet(ctx: Context<Faucet>, amount: u64) -> Result<()> {
    let a = &ctx.accounts;
    require!(amount <= a.config.faucet_cap, BasketError::FaucetCapExceeded);
    mint_usdc(&a.config, &a.usdc_mint, a.user_usdc.to_account_info(), &a.token_program, amount)
}
