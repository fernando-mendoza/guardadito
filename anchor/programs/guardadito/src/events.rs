use anchor_lang::prelude::*;

#[event]
pub struct VaultCreated {
    pub vault: Pubkey,
    pub guardian: Pubkey,
    pub protegido: Pubkey,
    pub monedero: Pubkey,
    pub daily_cap: u64,
    pub ts: i64,
}

#[event]
pub struct Deposited {
    pub vault: Pubkey,
    pub from: Pubkey,
    pub amount: u64,
    pub ts: i64,
}

#[event]
pub struct WithdrawnDaily {
    pub vault: Pubkey,
    pub amount: u64,
    pub spent_today: u64,
    pub ts: i64,
}

#[event]
pub struct ContactAdded {
    pub vault: Pubkey,
    pub address: Pubkey,
    pub label: String,
    pub active_at: i64,
    pub by_guardian: bool,
    pub ts: i64,
}

#[event]
pub struct ContactActivated {
    pub vault: Pubkey,
    pub address: Pubkey,
    pub ts: i64,
}

#[event]
pub struct ContactCancelled {
    pub vault: Pubkey,
    pub address: Pubkey,
    pub ts: i64,
}

#[event]
pub struct PaidContact {
    pub vault: Pubkey,
    pub address: Pubkey,
    pub amount: u64,
    pub ts: i64,
}

#[event]
pub struct RequestCreated {
    pub vault: Pubkey,
    pub id: u64,
    pub amount: u64,
    pub destination: Pubkey,
    pub ts: i64,
}

#[event]
pub struct RequestApproved {
    pub vault: Pubkey,
    pub id: u64,
    pub ts: i64,
}

#[event]
pub struct RequestRejected {
    pub vault: Pubkey,
    pub id: u64,
    pub ts: i64,
}

#[event]
pub struct RequestCancelled {
    pub vault: Pubkey,
    pub id: u64,
    pub ts: i64,
}

#[event]
pub struct Frozen {
    pub vault: Pubkey,
    pub until: i64,
    pub ts: i64,
}

#[event]
pub struct Unfrozen {
    pub vault: Pubkey,
    pub ts: i64,
}

#[event]
pub struct RulesUpdated {
    pub vault: Pubkey,
    pub daily_cap: u64,
    pub hold_secs: i64,
    pub freeze_secs: i64,
    pub ts: i64,
}
