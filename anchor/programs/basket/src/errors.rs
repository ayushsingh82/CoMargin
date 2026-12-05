use anchor_lang::prelude::*;

#[error_code]
pub enum BasketError {
    #[msg("Math overflow")]
    MathOverflow,
    #[msg("Oracle account does not match the market")]
    OracleMismatch,
    #[msg("Oracle account has an invalid owner or layout")]
    InvalidOracle,
    #[msg("Oracle price is not fully verified")]
    OracleNotVerified,
    #[msg("Oracle price is too old")]
    StalePrice,
    #[msg("Oracle price must be positive")]
    InvalidPrice,
    #[msg("Market account does not match the basket leg")]
    MarketMismatch,
    #[msg("Both legs must use different markets")]
    DuplicateMarket,
    #[msg("Each leg needs a non-zero margin")]
    ZeroMargin,
    #[msg("Basket is not open")]
    BasketNotOpen,
    #[msg("Leg is not open")]
    LegNotOpen,
    #[msg("Invalid leg index")]
    InvalidLeg,
    #[msg("Close percentage must be between 1 and 10000 bps")]
    InvalidCloseBps,
    #[msg("Basket is below maintenance margin and must be liquidated")]
    BelowMaintenance,
    #[msg("Basket is healthy and cannot be liquidated")]
    NotLiquidatable,
    #[msg("No take-profit or stop-loss condition is met")]
    TriggerNotHit,
    #[msg("TP/SL is on the wrong side of the entry price")]
    InvalidTrigger,
    #[msg("Vault does not hold enough USDC to pay out")]
    VaultInsufficient,
    #[msg("Amount exceeds the faucet cap")]
    FaucetCapExceeded,
    #[msg("Symbol is too long")]
    SymbolTooLong,
    #[msg("Oracle kind does not support this action")]
    WrongOracleKind,
}
