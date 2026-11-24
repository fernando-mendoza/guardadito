use anchor_lang::prelude::*;

use crate::constants::*;
use crate::errors::GuardaditoError;
use crate::events::ContactCancelled;
use crate::state::{Contact, Vault};

#[derive(Accounts)]
pub struct CancelContact<'info> {
    pub guardian: Signer<'info>,
    #[account(
        has_one = guardian @ GuardaditoError::Unauthorized,
        seeds = [VAULT_SEED, vault.guardian.as_ref(), vault.protegido.as_ref()],
        bump = vault.bump
    )]
    pub vault: Account<'info, Vault>,
    #[account(
        mut,
        close = rent_payer,
        has_one = vault @ GuardaditoError::InvalidDestination,
        has_one = rent_payer @ GuardaditoError::InvalidDestination,
        seeds = [CONTACT_SEED, vault.key().as_ref(), contact.address.as_ref()],
        bump = contact.bump
    )]
    pub contact: Account<'info, Contact>,
    /// CHECK: validado con has_one = rent_payer; recibe la renta de vuelta.
    #[account(mut)]
    pub rent_payer: UncheckedAccount<'info>,
}

// Funciona esté el contacto activo o en espera.
pub fn handler(ctx: Context<CancelContact>) -> Result<()> {
    emit!(ContactCancelled {
        vault: ctx.accounts.vault.key(),
        address: ctx.accounts.contact.address,
        ts: Clock::get()?.unix_timestamp,
    });
    Ok(())
}
