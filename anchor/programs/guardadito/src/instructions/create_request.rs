use anchor_lang::prelude::*;

use crate::constants::*;
use crate::errors::GuardaditoError;
use crate::events::RequestCreated;
use crate::state::{Contact, Request, RequestStatus, Vault};

#[derive(Accounts)]
pub struct CreateRequest<'info> {
    #[account(mut)]
    pub protegido: Signer<'info>,
    #[account(
        mut,
        has_one = protegido @ GuardaditoError::Unauthorized,
        seeds = [VAULT_SEED, vault.guardian.as_ref(), vault.protegido.as_ref()],
        bump = vault.bump
    )]
    pub vault: Account<'info, Vault>,
    #[account(
        init,
        payer = protegido,
        space = 8 + Request::INIT_SPACE,
        seeds = [REQUEST_SEED, vault.key().as_ref(), &vault.request_count.to_le_bytes()],
        bump
    )]
    pub request: Account<'info, Request>,
    /// CHECK: monedero o contact.address; se valida en el handler.
    pub destination: UncheckedAccount<'info>,
    pub contact: Option<Account<'info, Contact>>,
    pub system_program: Program<'info, System>,
}

pub fn check_contact_destination(
    vault: &Account<Vault>,
    contact: &Option<Account<Contact>>,
    destination: Pubkey,
    now: i64,
) -> Result<()> {
    if destination == vault.monedero {
        return Ok(());
    }
    let Some(contact) = contact else {
        return err!(GuardaditoError::ContactNotActive);
    };
    require_keys_eq!(contact.vault, vault.key(), GuardaditoError::InvalidDestination);
    require_keys_eq!(contact.address, destination, GuardaditoError::InvalidDestination);
    require!(now >= contact.active_at, GuardaditoError::ContactNotActive);
    Ok(())
}

// Permitido aunque la bóveda esté congelada.
pub fn handler(ctx: Context<CreateRequest>, amount: u64) -> Result<()> {
    require!(amount > 0, GuardaditoError::ZeroAmount);
    let now = Clock::get()?.unix_timestamp;
    let destination = ctx.accounts.destination.key();
    check_contact_destination(&ctx.accounts.vault, &ctx.accounts.contact, destination, now)?;

    let vault = &mut ctx.accounts.vault;
    let id = vault.request_count;
    vault.request_count = id.checked_add(1).ok_or(GuardaditoError::MathOverflow)?;

    let request = &mut ctx.accounts.request;
    request.vault = vault.key();
    request.id = id;
    request.amount = amount;
    request.destination = destination;
    request.status = RequestStatus::Pending;
    request.created_at = now;
    request.resolved_at = 0;
    request.bump = ctx.bumps.request;

    emit!(RequestCreated {
        vault: vault.key(),
        id,
        amount,
        destination,
        ts: now,
    });
    Ok(())
}
