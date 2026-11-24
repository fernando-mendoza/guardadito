use anchor_lang::prelude::*;
use anchor_lang::system_program;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::constants::*;
use crate::errors::GuardaditoError;
use crate::events::VaultCreated;
use crate::state::Vault;
use crate::time::{local_day, validate_rules, validate_text};

#[derive(Accounts)]
pub struct CreateVault<'info> {
    #[account(mut)]
    pub guardian: Signer<'info>,
    /// CHECK: llave del dispositivo de la mamá; solo recibe SOL para comisiones.
    #[account(mut)]
    pub protegido: UncheckedAccount<'info>,
    /// CHECK: monedero de la mamá; solo se guarda su dirección.
    pub monedero: UncheckedAccount<'info>,
    pub mint: InterfaceAccount<'info, Mint>,
    #[account(
        init,
        payer = guardian,
        space = 8 + Vault::INIT_SPACE,
        seeds = [VAULT_SEED, guardian.key().as_ref(), protegido.key().as_ref()],
        bump
    )]
    pub vault: Account<'info, Vault>,
    #[account(
        init,
        payer = guardian,
        associated_token::mint = mint,
        associated_token::authority = vault,
        associated_token::token_program = token_program
    )]
    pub vault_token: InterfaceAccount<'info, TokenAccount>,
    pub system_program: Program<'info, System>,
    pub token_program: Interface<'info, TokenInterface>,
    pub associated_token_program: Program<'info, AssociatedToken>,
}

pub fn handler(
    ctx: Context<CreateVault>,
    name: String,
    daily_cap: u64,
    hold_secs: i64,
    freeze_secs: i64,
    protegido_funding_lamports: u64,
) -> Result<()> {
    validate_text(&name, MAX_NAME_LEN)?;
    validate_rules(daily_cap, hold_secs, freeze_secs)?;
    require!(
        protegido_funding_lamports <= MAX_PROTEGIDO_FUNDING_LAMPORTS,
        GuardaditoError::InvalidRules
    );

    let guardian = ctx.accounts.guardian.key();
    let protegido = ctx.accounts.protegido.key();
    let monedero = ctx.accounts.monedero.key();
    require_keys_neq!(protegido, guardian, GuardaditoError::InvalidDestination);
    require_keys_neq!(monedero, guardian, GuardaditoError::InvalidDestination);
    // Plan B (TDD §10.2): se permite monedero == protegido (monedero = llave del dispositivo).

    let now = Clock::get()?.unix_timestamp;
    let vault = &mut ctx.accounts.vault;
    vault.guardian = guardian;
    vault.protegido = protegido;
    vault.monedero = monedero;
    vault.mint = ctx.accounts.mint.key();
    vault.daily_cap = daily_cap;
    vault.hold_secs = hold_secs;
    vault.freeze_secs = freeze_secs;
    vault.tz_offset_secs = TZ_OFFSET_CDMX;
    vault.day_index = local_day(now, TZ_OFFSET_CDMX);
    vault.spent_today = 0;
    vault.frozen_until = 0;
    vault.request_count = 0;
    vault.name = name;
    vault.bump = ctx.bumps.vault;

    if protegido_funding_lamports > 0 {
        system_program::transfer(
            CpiContext::new(
                system_program::ID,
                system_program::Transfer {
                    from: ctx.accounts.guardian.to_account_info(),
                    to: ctx.accounts.protegido.to_account_info(),
                },
            ),
            protegido_funding_lamports,
        )?;
    }

    emit!(VaultCreated {
        vault: ctx.accounts.vault.key(),
        guardian,
        protegido,
        monedero,
        daily_cap,
        ts: now,
    });
    Ok(())
}
