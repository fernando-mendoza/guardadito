pub const VAULT_SEED: &[u8] = b"vault";
pub const CONTACT_SEED: &[u8] = b"contact";
pub const REQUEST_SEED: &[u8] = b"request";

pub const SECONDS_PER_DAY: i64 = 86_400;
pub const TZ_OFFSET_CDMX: i32 = -21_600; // UTC-6, sin horario de verano
pub const MIN_HOLD_SECS: i64 = 60; // demo: 120
pub const MAX_HOLD_SECS: i64 = 30 * 86_400;
pub const MIN_FREEZE_SECS: i64 = 60; // demo: 300
pub const MAX_FREEZE_SECS: i64 = 30 * 86_400;
pub const MAX_NAME_LEN: usize = 24;
pub const MAX_LABEL_LEN: usize = 32;
pub const MAX_PROTEGIDO_FUNDING_LAMPORTS: u64 = 1_000_000_000; // 1 SOL de devnet como tope
