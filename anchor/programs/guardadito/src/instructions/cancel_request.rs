use anchor_lang::prelude::*;

use crate::constants::*;
use crate::errors::GuardaditoError;
use crate::events::RequestCancelled;
use crate::state::{Request, RequestStatus, Vault};

#[derive(Accounts)]
pub struct CancelRequest<'info> {
    pub protegido: Signer<'info>,
    #[account(
        has_one = protegido @ GuardaditoError::Unauthorized,
        seeds = [VAULT_SEED, vault.guardian.as_ref(), vault.protegido.as_ref()],
        bump = vault.bump
    )]
    pub vault: Account<'info, Vault>,
    #[account(
        mut,
        has_one = vault @ GuardaditoError::InvalidDestination,
        seeds = [REQUEST_SEED, vault.key().as_ref(), &request.id.to_le_bytes()],
        bump = request.bump
    )]
    pub request: Account<'info, Request>,
}

pub fn handler(ctx: Context<CancelRequest>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let request = &mut ctx.accounts.request;
    require!(request.status == RequestStatus::Pending, GuardaditoError::RequestNotPending);
    request.status = RequestStatus::Cancelled;
    request.resolved_at = now;
    emit!(RequestCancelled {
        vault: ctx.accounts.vault.key(),
        id: request.id,
        ts: now,
    });
    Ok(())
}
