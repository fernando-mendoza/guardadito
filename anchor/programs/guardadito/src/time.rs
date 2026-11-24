use anchor_lang::prelude::*;

use crate::constants::*;
use crate::errors::GuardaditoError;
use crate::state::Vault;

pub fn local_day(now: i64, tz_offset: i32) -> i64 {
    (now + tz_offset as i64).div_euclid(SECONDS_PER_DAY)
}

pub fn remaining_today(v: &Vault, now: i64) -> u64 {
    if local_day(now, v.tz_offset_secs) == v.day_index {
        v.daily_cap.saturating_sub(v.spent_today)
    } else {
        v.daily_cap
    }
}

pub fn consume_today(v: &mut Vault, now: i64, amount: u64) -> Result<()> {
    let today = local_day(now, v.tz_offset_secs);
    if today != v.day_index {
        v.day_index = today;
        v.spent_today = 0;
    }
    let new_spent = v.spent_today.checked_add(amount).ok_or(GuardaditoError::MathOverflow)?;
    require!(new_spent <= v.daily_cap, GuardaditoError::DailyCapExceeded);
    v.spent_today = new_spent;
    Ok(())
}

pub fn is_frozen(v: &Vault, now: i64) -> bool {
    now < v.frozen_until
}

pub fn validate_rules(daily_cap: u64, hold_secs: i64, freeze_secs: i64) -> Result<()> {
    require!(daily_cap > 0, GuardaditoError::InvalidRules);
    require!((MIN_HOLD_SECS..=MAX_HOLD_SECS).contains(&hold_secs), GuardaditoError::InvalidRules);
    require!((MIN_FREEZE_SECS..=MAX_FREEZE_SECS).contains(&freeze_secs), GuardaditoError::InvalidRules);
    Ok(())
}

pub fn validate_text(text: &str, max_len: usize) -> Result<()> {
    require!(text.len() <= max_len, GuardaditoError::NameTooLong);
    Ok(())
}
