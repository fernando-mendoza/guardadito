#![allow(clippy::too_many_arguments)]
use anchor_lang::prelude::*;

pub mod constants;
pub mod errors;
pub mod events;
pub mod instructions;
pub mod state;
pub mod time;

use instructions::*;

declare_id!("4RocL5MnNzWGMT2e87w3eVLa2CWbd4BxR6h6CUKng265");

#[program]
pub mod guardadito {
    use super::*;

    pub fn create_vault(
        ctx: Context<CreateVault>,
        name: String,
        daily_cap: u64,
        hold_secs: i64,
        freeze_secs: i64,
        protegido_funding_lamports: u64,
    ) -> Result<()> {
        instructions::create_vault::handler(ctx, name, daily_cap, hold_secs, freeze_secs, protegido_funding_lamports)
    }

    pub fn deposit(ctx: Context<Deposit>, amount: u64) -> Result<()> {
        instructions::deposit::handler(ctx, amount)
    }

    pub fn withdraw_daily(ctx: Context<WithdrawDaily>, amount: u64) -> Result<()> {
        instructions::withdraw_daily::handler(ctx, amount)
    }

    pub fn add_contact(ctx: Context<AddContact>, label: String) -> Result<()> {
        instructions::add_contact::handler(ctx, label)
    }

    pub fn add_contact_trusted(ctx: Context<AddContactTrusted>, label: String) -> Result<()> {
        instructions::add_contact_trusted::handler(ctx, label)
    }

    pub fn activate_contact(ctx: Context<ActivateContact>) -> Result<()> {
        instructions::activate_contact::handler(ctx)
    }

    pub fn cancel_contact(ctx: Context<CancelContact>) -> Result<()> {
        instructions::cancel_contact::handler(ctx)
    }

    pub fn pay_contact(ctx: Context<PayContact>, amount: u64) -> Result<()> {
        instructions::pay_contact::handler(ctx, amount)
    }

    pub fn create_request(ctx: Context<CreateRequest>, amount: u64) -> Result<()> {
        instructions::create_request::handler(ctx, amount)
    }

    pub fn cancel_request(ctx: Context<CancelRequest>) -> Result<()> {
        instructions::cancel_request::handler(ctx)
    }

    pub fn approve_request(ctx: Context<ApproveRequest>) -> Result<()> {
        instructions::approve_request::handler(ctx)
    }

    pub fn reject_request(ctx: Context<RejectRequest>) -> Result<()> {
        instructions::reject_request::handler(ctx)
    }

    pub fn freeze(ctx: Context<Freeze>) -> Result<()> {
        instructions::freeze::handler(ctx)
    }

    pub fn unfreeze(ctx: Context<Unfreeze>) -> Result<()> {
        instructions::unfreeze::handler(ctx)
    }

    pub fn update_rules(ctx: Context<UpdateRules>, daily_cap: u64, hold_secs: i64, freeze_secs: i64) -> Result<()> {
        instructions::update_rules::handler(ctx, daily_cap, hold_secs, freeze_secs)
    }
}
