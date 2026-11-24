use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use super::create_request::check_contact_destination;
use super::shared::transfer_from_vault;
use crate::constants::*;
use crate::errors::GuardaditoError;
use crate::events::RequestApproved;
use crate::state::{Contact, Request, RequestStatus, Vault};
use crate::time::is_frozen;

#[derive(Accounts)]
pub struct ApproveRequest<'info> {
    #[account(mut)]
    pub guardian: Signer<'info>,
    #[account(
        has_one = guardian @ GuardaditoError::Unauthorized,
        has_one = mint @ GuardaditoError::InvalidDestination,
        seeds = [VAULT_SEED, vault.guardian.as_ref(), vault.protegido.as_ref()],
        bump = vault.bump
    )]
    pub vault: Account<'info, Vault>,
    pub mint: InterfaceAccount<'info, Mint>,
    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = vault,
        associated_token::token_program = token_program
    )]
    pub vault_token: InterfaceAccount<'info, TokenAccount>,
    #[account(
        mut,
        has_one = vault @ GuardaditoError::InvalidDestination,
        seeds = [REQUEST_SEED, vault.key().as_ref(), &request.id.to_le_bytes()],
        bump = request.bump
    )]
    pub request: Account<'info, Request>,
    /// CHECK: debe ser request.destination (R6: el guardián no elige el destino).
    #[account(constraint = destination.key() == request.destination @ GuardaditoError::InvalidDestination)]
    pub destination: UncheckedAccount<'info>,
    #[account(
        init_if_needed,
        payer = guardian,
        associated_token::mint = mint,
        associated_token::authority = destination,
        associated_token::token_program = token_program
    )]
    pub destination_token: InterfaceAccount<'info, TokenAccount>,
    pub contact: Option<Account<'info, Contact>>,
    pub system_program: Program<'info, System>,
    pub token_program: Interface<'info, TokenInterface>,
    pub associated_token_program: Program<'info, AssociatedToken>,
}

// No toca spent_today (R4).
pub fn handler(ctx: Context<ApproveRequest>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    require!(
        ctx.accounts.request.status == RequestStatus::Pending,
        GuardaditoError::RequestNotPending
    );
    require!(!is_frozen(&ctx.accounts.vault, now), GuardaditoError::Frozen);
    let destination = ctx.accounts.destination.key();
    check_contact_destination(&ctx.accounts.vault, &ctx.accounts.contact, destination, now)?;
    let amount = ctx.accounts.request.amount;
    require!(ctx.accounts.vault_token.amount >= amount, GuardaditoError::InsufficientFunds);

    transfer_from_vault(
        ctx.accounts.token_program.key(),
        &ctx.accounts.vault,
        &ctx.accounts.vault_token,
        &ctx.accounts.mint,
        &ctx.accounts.destination_token,
        amount,
    )?;

    let request = &mut ctx.accounts.request;
    request.status = RequestStatus::Approved;
    request.resolved_at = now;
    emit!(RequestApproved {
        vault: ctx.accounts.vault.key(),
        id: request.id,
        ts: now,
    });
    Ok(())
}
