use anchor_lang::prelude::*;

use crate::constants::*;
use crate::errors::GuardaditoError;
use crate::events::ContactActivated;
use crate::state::{Contact, Vault};

#[derive(Accounts)]
pub struct ActivateContact<'info> {
    pub guardian: Signer<'info>,
    #[account(
        has_one = guardian @ GuardaditoError::Unauthorized,
        seeds = [VAULT_SEED, vault.guardian.as_ref(), vault.protegido.as_ref()],
        bump = vault.bump
    )]
    pub vault: Account<'info, Vault>,
    #[account(
        mut,
        has_one = vault @ GuardaditoError::InvalidDestination,
        seeds = [CONTACT_SEED, vault.key().as_ref(), contact.address.as_ref()],
        bump = contact.bump
    )]
    pub contact: Account<'info, Contact>,
}

pub fn handler(ctx: Context<ActivateContact>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let contact = &mut ctx.accounts.contact;
    require!(now < contact.active_at, GuardaditoError::ContactAlreadyActive);
    contact.active_at = now;
    emit!(ContactActivated {
        vault: ctx.accounts.vault.key(),
        address: contact.address,
        ts: now,
    });
    Ok(())
}
