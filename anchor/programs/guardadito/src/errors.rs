use anchor_lang::prelude::*;

// El orden es obligatorio (6000..6012): la app traduce por código.
#[error_code]
pub enum GuardaditoError {
    #[msg("Unauthorized")]
    Unauthorized,
    #[msg("Vault is frozen")]
    Frozen,
    #[msg("Daily cap exceeded")]
    DailyCapExceeded,
    #[msg("Amount must be greater than zero")]
    ZeroAmount,
    #[msg("Contact is not active yet")]
    ContactNotActive,
    #[msg("Contact is already active")]
    ContactAlreadyActive,
    #[msg("Invalid destination")]
    InvalidDestination,
    #[msg("Request is not pending")]
    RequestNotPending,
    #[msg("Insufficient funds in vault")]
    InsufficientFunds,
    #[msg("Rules out of range")]
    InvalidRules,
    #[msg("Name or label too long")]
    NameTooLong,
    #[msg("Vault is not frozen")]
    NotFrozen,
    #[msg("Math overflow")]
    MathOverflow,
}
