use anchor_lang::prelude::*;

use crate::constants::*;
use crate::errors::GuardaditoError;
use crate::events::Unfrozen;
use crate::state::Vault;
use crate::time::is_frozen;

#[derive(Accounts)]
pub struct Unfreeze<'info> {
    pub guardian: Signer<'info>,
    #[account(
        mut,
        has_one = guardian @ GuardaditoError::Unauthorized,
        seeds = [VAULT_SEED, vault.guardian.as_ref(), vault.protegido.as_ref()],
        bump = vault.bump
    )]
    pub vault: Account<'info, Vault>,
}

pub fn handler(ctx: Context<Unfreeze>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let vault = &mut ctx.accounts.vault;
    require!(is_frozen(vault, now), GuardaditoError::NotFrozen);
    vault.frozen_until = 0;
    emit!(Unfrozen {
        vault: vault.key(),
        ts: now,
    });
    Ok(())
}
