use anchor_lang::prelude::*;

// El orden de los campos es obligatorio: la app filtra con memcmp usando estos offsets.
#[account]
#[derive(InitSpace)]
pub struct Vault {
    pub guardian: Pubkey,  // 8
    pub protegido: Pubkey, // 40
    pub monedero: Pubkey,  // 72
    pub mint: Pubkey,      // 104
    pub daily_cap: u64,    // 136
    pub hold_secs: i64,    // 144
    pub freeze_secs: i64,  // 152
    pub tz_offset_secs: i32, // 160
    pub day_index: i64,    // 164
    pub spent_today: u64,  // 172
    pub frozen_until: i64, // 180
    pub request_count: u64, // 188
    #[max_len(24)]
    pub name: String, // 196
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum Role {
    Guardian,
    Protegido,
}

#[account]
#[derive(InitSpace)]
pub struct Contact {
    pub vault: Pubkey,      // 8
    pub address: Pubkey,    // 40
    pub active_at: i64,     // 72
    pub added_by: Role,     // 80
    pub rent_payer: Pubkey, // 81
    #[max_len(32)]
    pub label: String, // 113
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum RequestStatus {
    Pending,
    Approved,
    Rejected,
    Cancelled,
}

#[account]
#[derive(InitSpace)]
pub struct Request {
    pub vault: Pubkey,          // 8
    pub id: u64,                // 40
    pub amount: u64,            // 48
    pub destination: Pubkey,    // 56
    pub status: RequestStatus,  // 88
    pub created_at: i64,        // 89
    pub resolved_at: i64,       // 97
    pub bump: u8,               // 105
}
