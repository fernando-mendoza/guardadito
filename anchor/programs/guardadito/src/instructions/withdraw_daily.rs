use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use super::shared::transfer_from_vault;
use crate::constants::*;
use crate::errors::GuardaditoError;
use crate::events::WithdrawnDaily;
use crate::state::Vault;
use crate::time::{consume_today, is_frozen};

#[derive(Accounts)]
pub struct WithdrawDaily<'info> {
    #[account(mut)]
    pub protegido: Signer<'info>,
    #[account(
        mut,
        has_one = protegido @ GuardaditoError::Unauthorized,
        has_one = monedero @ GuardaditoError::InvalidDestination,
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
    /// CHECK: validado con has_one = monedero.
    pub monedero: UncheckedAccount<'info>,
    #[account(
        init_if_needed,
        payer = protegido,
        associated_token::mint = mint,
        associated_token::authority = monedero,
        associated_token::token_program = token_program
    )]
    pub monedero_token: InterfaceAccount<'info, TokenAccount>,
    pub system_program: Program<'info, System>,
    pub token_program: Interface<'info, TokenInterface>,
    pub associated_token_program: Program<'info, AssociatedToken>,
}

pub fn handler(ctx: Context<WithdrawDaily>, amount: u64) -> Result<()> {
    require!(amount > 0, GuardaditoError::ZeroAmount);
    let now = Clock::get()?.unix_timestamp;
    let vault = &mut ctx.accounts.vault;
    require!(!is_frozen(vault, now), GuardaditoError::Frozen);
    consume_today(vault, now, amount)?;
    require!(ctx.accounts.vault_token.amount >= amount, GuardaditoError::InsufficientFunds);
    let spent_today = vault.spent_today;

    transfer_from_vault(
        ctx.accounts.token_program.key(),
        &ctx.accounts.vault,
        &ctx.accounts.vault_token,
        &ctx.accounts.mint,
        &ctx.accounts.monedero_token,
        amount,
    )?;

    emit!(WithdrawnDaily {
        vault: ctx.accounts.vault.key(),
        amount,
        spent_today,
        ts: now,
    });
    Ok(())
}
