use anchor_lang::prelude::*;

use super::add_contact::validate_contact_address;
use crate::constants::*;
use crate::errors::GuardaditoError;
use crate::events::ContactAdded;
use crate::state::{Contact, Role, Vault};
use crate::time::validate_text;

#[derive(Accounts)]
pub struct AddContactTrusted<'info> {
    #[account(mut)]
    pub guardian: Signer<'info>,
    #[account(
        has_one = guardian @ GuardaditoError::Unauthorized,
        seeds = [VAULT_SEED, vault.guardian.as_ref(), vault.protegido.as_ref()],
        bump = vault.bump
    )]
    pub vault: Account<'info, Vault>,
    /// CHECK: cualquier dirección destino; se valida en el handler.
    pub address: UncheckedAccount<'info>,
    #[account(
        init,
        payer = guardian,
        space = 8 + Contact::INIT_SPACE,
        seeds = [CONTACT_SEED, vault.key().as_ref(), address.key().as_ref()],
        bump
    )]
    pub contact: Account<'info, Contact>,
    pub system_program: Program<'info, System>,
}

pub fn handler(ctx: Context<AddContactTrusted>, label: String) -> Result<()> {
    validate_text(&label, MAX_LABEL_LEN)?;
    let address = ctx.accounts.address.key();
    validate_contact_address(&ctx.accounts.vault, address)?;
    let now = Clock::get()?.unix_timestamp;

    let contact = &mut ctx.accounts.contact;
    contact.vault = ctx.accounts.vault.key();
    contact.address = address;
    contact.active_at = now;
    contact.added_by = Role::Guardian;
    contact.rent_payer = ctx.accounts.guardian.key();
    contact.label = label.clone();
    contact.bump = ctx.bumps.contact;

    emit!(ContactAdded {
        vault: ctx.accounts.vault.key(),
        address,
        label,
        active_at: now,
        by_guardian: true,
        ts: now,
    });
    Ok(())
}
