use anchor_lang::prelude::*;
use anchor_spl::token_interface::{self, Mint, TokenAccount, TransferChecked};

use crate::constants::VAULT_SEED;
use crate::state::Vault;

/// Transfiere desde la ATA de la bóveda, firmando con la PDA de la bóveda.
pub fn transfer_from_vault<'info>(
    token_program: Pubkey,
    vault: &Account<'info, Vault>,
    vault_token: &InterfaceAccount<'info, TokenAccount>,
    mint: &InterfaceAccount<'info, Mint>,
    to: &InterfaceAccount<'info, TokenAccount>,
    amount: u64,
) -> Result<()> {
    let guardian = vault.guardian;
    let protegido = vault.protegido;
    let bump = [vault.bump];
    let seeds: &[&[u8]] = &[VAULT_SEED, guardian.as_ref(), protegido.as_ref(), &bump];
    let signer = &[seeds];
    let cpi = CpiContext::new_with_signer(
        token_program,
        TransferChecked {
            from: vault_token.to_account_info(),
            mint: mint.to_account_info(),
            to: to.to_account_info(),
            authority: vault.to_account_info(),
        },
        signer,
    );
    token_interface::transfer_checked(cpi, amount, mint.decimals)
}
