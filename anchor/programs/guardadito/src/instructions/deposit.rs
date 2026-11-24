use anchor_lang::prelude::*;
use anchor_spl::token_interface::{self, Mint, TokenAccount, TokenInterface, TransferChecked};

use crate::constants::*;
use crate::errors::GuardaditoError;
use crate::events::Deposited;
use crate::state::Vault;

#[derive(Accounts)]
pub struct Deposit<'info> {
    pub depositor: Signer<'info>,
    #[account(
        has_one = mint @ GuardaditoError::InvalidDestination,
        seeds = [VAULT_SEED, vault.guardian.as_ref(), vault.protegido.as_ref()],
        bump = vault.bump
    )]
    pub vault: Account<'info, Vault>,
    pub mint: InterfaceAccount<'info, Mint>,
    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = depositor,
        associated_token::token_program = token_program
    )]
    pub depositor_token: InterfaceAccount<'info, TokenAccount>,
    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = vault,
        associated_token::token_program = token_program
    )]
    pub vault_token: InterfaceAccount<'info, TokenAccount>,
    pub token_program: Interface<'info, TokenInterface>,
}

// Permitido aunque la bóveda esté congelada (R8).
pub fn handler(ctx: Context<Deposit>, amount: u64) -> Result<()> {
    require!(amount > 0, GuardaditoError::ZeroAmount);
    let cpi = CpiContext::new(
        ctx.accounts.token_program.key(),
        TransferChecked {
            from: ctx.accounts.depositor_token.to_account_info(),
            mint: ctx.accounts.mint.to_account_info(),
            to: ctx.accounts.vault_token.to_account_info(),
            authority: ctx.accounts.depositor.to_account_info(),
        },
    );
    token_interface::transfer_checked(cpi, amount, ctx.accounts.mint.decimals)?;
    emit!(Deposited {
        vault: ctx.accounts.vault.key(),
        from: ctx.accounts.depositor.key(),
        amount,
        ts: Clock::get()?.unix_timestamp,
    });
    Ok(())
}
