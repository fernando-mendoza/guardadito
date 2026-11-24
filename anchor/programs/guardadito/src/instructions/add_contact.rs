use anchor_lang::prelude::*;

use crate::constants::*;
use crate::errors::GuardaditoError;
use crate::events::ContactAdded;
use crate::state::{Contact, Role, Vault};
use crate::time::validate_text;

#[derive(Accounts)]
pub struct AddContact<'info> {
    #[account(mut)]
    pub protegido: Signer<'info>,
    #[account(
        has_one = protegido @ GuardaditoError::Unauthorized,
        seeds = [VAULT_SEED, vault.guardian.as_ref(), vault.protegido.as_ref()],
        bump = vault.bump
    )]
    pub vault: Account<'info, Vault>,
    /// CHECK: cualquier dirección destino; se valida en el handler.
    pub address: UncheckedAccount<'info>,
    #[account(
        init,
        payer = protegido,
        space = 8 + Contact::INIT_SPACE,
        seeds = [CONTACT_SEED, vault.key().as_ref(), address.key().as_ref()],
        bump
    )]
    pub contact: Account<'info, Contact>,
    pub system_program: Program<'info, System>,
}

pub fn validate_contact_address(vault: &Account<Vault>, address: Pubkey) -> Result<()> {
    let forbidden = [vault.key(), vault.monedero, vault.protegido, vault.guardian];
    require!(!forbidden.contains(&address), GuardaditoError::InvalidDestination);
    Ok(())
}

// Permitido aunque la bóveda esté congelada.
pub fn handler(ctx: Context<AddContact>, label: String) -> Result<()> {
    validate_text(&label, MAX_LABEL_LEN)?;
    let address = ctx.accounts.address.key();
    validate_contact_address(&ctx.accounts.vault, address)?;
    let now = Clock::get()?.unix_timestamp;
    let active_at = now
        .checked_add(ctx.accounts.vault.hold_secs)
        .ok_or(GuardaditoError::MathOverflow)?;

    let contact = &mut ctx.accounts.contact;
    contact.vault = ctx.accounts.vault.key();
    contact.address = address;
    contact.active_at = active_at;
    contact.added_by = Role::Protegido;
    contact.rent_payer = ctx.accounts.protegido.key();
    contact.label = label.clone();
    contact.bump = ctx.bumps.contact;

    emit!(ContactAdded {
        vault: ctx.accounts.vault.key(),
        address,
        label,
        active_at,
        by_guardian: false,
        ts: now,
    });
    Ok(())
}
