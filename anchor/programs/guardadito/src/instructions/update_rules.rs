use anchor_lang::prelude::*;

use crate::constants::*;
use crate::errors::GuardaditoError;
use crate::events::RulesUpdated;
use crate::state::Vault;
use crate::time::validate_rules;

#[derive(Accounts)]
pub struct UpdateRules<'info> {
    pub guardian: Signer<'info>,
    #[account(
        mut,
        has_one = guardian @ GuardaditoError::Unauthorized,
        seeds = [VAULT_SEED, vault.guardian.as_ref(), vault.protegido.as_ref()],
        bump = vault.bump
    )]
    pub vault: Account<'info, Vault>,
}

// No toca spent_today: si el tope baja de lo gastado, lo que queda del día es 0.
pub fn handler(ctx: Context<UpdateRules>, daily_cap: u64, hold_secs: i64, freeze_secs: i64) -> Result<()> {
    validate_rules(daily_cap, hold_secs, freeze_secs)?;
    let vault = &mut ctx.accounts.vault;
    vault.daily_cap = daily_cap;
    vault.hold_secs = hold_secs;
    vault.freeze_secs = freeze_secs;
    emit!(RulesUpdated {
        vault: vault.key(),
        daily_cap,
        hold_secs,
        freeze_secs,
        ts: Clock::get()?.unix_timestamp,
    });
    Ok(())
}
