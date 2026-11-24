use anchor_lang::prelude::*;

use crate::constants::*;
use crate::errors::GuardaditoError;
use crate::events::Frozen;
use crate::state::Vault;

#[derive(Accounts)]
pub struct Freeze<'info> {
    pub guardian: Signer<'info>,
    #[account(
        mut,
        has_one = guardian @ GuardaditoError::Unauthorized,
        seeds = [VAULT_SEED, vault.guardian.as_ref(), vault.protegido.as_ref()],
        bump = vault.bump
    )]
    pub vault: Account<'info, Vault>,
}

// Si ya está congelada, extiende desde ahora.
pub fn handler(ctx: Context<Freeze>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let vault = &mut ctx.accounts.vault;
    let until = now.checked_add(vault.freeze_secs).ok_or(GuardaditoError::MathOverflow)?;
    vault.frozen_until = until;
    emit!(Frozen {
        vault: vault.key(),
        until,
        ts: now,
    });
    Ok(())
}
