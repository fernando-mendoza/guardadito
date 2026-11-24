use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use super::shared::transfer_from_vault;
use crate::constants::*;
use crate::errors::GuardaditoError;
use crate::events::PaidContact;
use crate::state::{Contact, Vault};
use crate::time::{consume_today, is_frozen};

#[derive(Accounts)]
pub struct PayContact<'info> {
    #[account(mut)]
    pub protegido: Signer<'info>,
    #[account(
        mut,
        has_one = protegido @ GuardaditoError::Unauthorized,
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
        has_one = vault @ GuardaditoError::InvalidDestination,
        seeds = [CONTACT_SEED, vault.key().as_ref(), contact.address.as_ref()],
        bump = contact.bump
    )]
    pub contact: Account<'info, Contact>,
    /// CHECK: debe ser contact.address.
    #[account(constraint = destination.key() == contact.address @ GuardaditoError::InvalidDestination)]
    pub destination: UncheckedAccount<'info>,
    #[account(
        init_if_needed,
        payer = protegido,
        associated_token::mint = mint,
        associated_token::authority = destination,
        associated_token::token_program = token_program
    )]
    pub destination_token: InterfaceAccount<'info, TokenAccount>,
    pub system_program: Program<'info, System>,
    pub token_program: Interface<'info, TokenInterface>,
    pub associated_token_program: Program<'info, AssociatedToken>,
}

pub fn handler(ctx: Context<PayContact>, amount: u64) -> Result<()> {
    require!(amount > 0, GuardaditoError::ZeroAmount);
    let now = Clock::get()?.unix_timestamp;
    let vault = &mut ctx.accounts.vault;
    require!(!is_frozen(vault, now), GuardaditoError::Frozen);
    require!(now >= ctx.accounts.contact.active_at, GuardaditoError::ContactNotActive);
    consume_today(vault, now, amount)?;
    require!(ctx.accounts.vault_token.amount >= amount, GuardaditoError::InsufficientFunds);

    transfer_from_vault(
        ctx.accounts.token_program.key(),
        &ctx.accounts.vault,
        &ctx.accounts.vault_token,
        &ctx.accounts.mint,
        &ctx.accounts.destination_token,
        amount,
    )?;

    emit!(PaidContact {
        vault: ctx.accounts.vault.key(),
        address: ctx.accounts.contact.address,
        amount,
        ts: now,
    });
    Ok(())
}
