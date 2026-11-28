// Client for the `guardadito` Anchor program (neutral format: base58 strings + bytes).
// Discriminators are sha256("<namespace>:<Name>")[0..8]; anchor/tests checks them against the IDL.
import { sha256 } from "@noble/hashes/sha2";
import { Buffer } from "buffer";

import { Reader, Writer, equalBytes, u64le, utf8Encode } from "./codec";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  SYSTEM_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  addressBytes,
  findProgramAddress,
  getAssociatedTokenAddress,
} from "./pda";

export * from "./pda";
export { u64le } from "./codec";

export type AccountMeta = { pubkey: string; isSigner: boolean; isWritable: boolean };
export type Instruction = { programId: string; keys: AccountMeta[]; data: Uint8Array };

const disc = (ns: string, name: string) => sha256(utf8Encode(`${ns}:${name}`)).slice(0, 8);

export const INSTRUCTION_NAMES = [
  "create_vault",
  "deposit",
  "withdraw_daily",
  "add_contact",
  "add_contact_trusted",
  "activate_contact",
  "cancel_contact",
  "pay_contact",
  "create_request",
  "cancel_request",
  "approve_request",
  "reject_request",
  "freeze",
  "unfreeze",
  "update_rules",
] as const;
export type InstructionName = (typeof INSTRUCTION_NAMES)[number];
export const INSTRUCTION_DISCRIMINATORS = Object.fromEntries(
  INSTRUCTION_NAMES.map((n) => [n, disc("global", n)]),
) as Record<InstructionName, Uint8Array>;

export const ACCOUNT_DISCRIMINATORS = {
  Vault: disc("account", "Vault"),
  Contact: disc("account", "Contact"),
  Request: disc("account", "Request"),
};

type FieldType = "pubkey" | "u64" | "i64" | "string" | "bool";
export const EVENT_SCHEMAS: Record<string, [string, FieldType][]> = {
  VaultCreated: [["vault", "pubkey"], ["guardian", "pubkey"], ["protegido", "pubkey"], ["monedero", "pubkey"], ["daily_cap", "u64"], ["ts", "i64"]],
  Deposited: [["vault", "pubkey"], ["from", "pubkey"], ["amount", "u64"], ["ts", "i64"]],
  WithdrawnDaily: [["vault", "pubkey"], ["amount", "u64"], ["spent_today", "u64"], ["ts", "i64"]],
  ContactAdded: [["vault", "pubkey"], ["address", "pubkey"], ["label", "string"], ["active_at", "i64"], ["by_guardian", "bool"], ["ts", "i64"]],
  ContactActivated: [["vault", "pubkey"], ["address", "pubkey"], ["ts", "i64"]],
  ContactCancelled: [["vault", "pubkey"], ["address", "pubkey"], ["ts", "i64"]],
  PaidContact: [["vault", "pubkey"], ["address", "pubkey"], ["amount", "u64"], ["ts", "i64"]],
  RequestCreated: [["vault", "pubkey"], ["id", "u64"], ["amount", "u64"], ["destination", "pubkey"], ["ts", "i64"]],
  RequestApproved: [["vault", "pubkey"], ["id", "u64"], ["ts", "i64"]],
  RequestRejected: [["vault", "pubkey"], ["id", "u64"], ["ts", "i64"]],
  RequestCancelled: [["vault", "pubkey"], ["id", "u64"], ["ts", "i64"]],
  Frozen: [["vault", "pubkey"], ["until", "i64"], ["ts", "i64"]],
  Unfrozen: [["vault", "pubkey"], ["ts", "i64"]],
  RulesUpdated: [["vault", "pubkey"], ["daily_cap", "u64"], ["hold_secs", "i64"], ["freeze_secs", "i64"], ["ts", "i64"]],
};
export const EVENT_DISCRIMINATORS: Record<string, Uint8Array> = Object.fromEntries(
  Object.keys(EVENT_SCHEMAS).map((n) => [n, disc("event", n)]),
);

export interface DecodedEvent {
  name: string;
  data: Record<string, unknown>;
}

export function decodeEvent(bytes: Uint8Array): DecodedEvent | null {
  const head = bytes.slice(0, 8);
  const name = Object.keys(EVENT_DISCRIMINATORS).find((n) => equalBytes(EVENT_DISCRIMINATORS[n], head));
  if (!name) return null;
  const r = new Reader(bytes, 8);
  const data: Record<string, unknown> = {};
  for (const [field, type] of EVENT_SCHEMAS[name]) {
    data[field] = type === "pubkey" ? r.pubkey() : type === "u64" ? r.u64() : type === "i64" ? r.i64() : type === "bool" ? r.bool() : r.string();
  }
  return { name, data };
}

const ADDRESS = "[1-9A-HJ-NP-Za-km-z]{32,44}";
const INVOKE_LINE = new RegExp(`^Program (${ADDRESS}) invoke \\[\\d+\\]$`);
const EXIT_LINE = new RegExp(`^Program ${ADDRESS} (success|failed)`);

// Any program can write a "Program data:" line with our event bytes, and any transaction can
// name a vault: only the lines written while `programId` is the one running count.
export function parseEventsFromLogs(logs: string[], programId: string): DecodedEvent[] {
  const out: DecodedEvent[] = [];
  const running: string[] = [];
  for (const line of logs) {
    // The runtime writes these two with a program address. A program's own text arrives as
    // "Program log: …", which is not an address, so it cannot open or close a frame here.
    const invoke = INVOKE_LINE.exec(line);
    if (invoke) {
      running.push(invoke[1]);
      continue;
    }
    if (EXIT_LINE.test(line)) {
      running.pop();
      continue;
    }
    if (!line.startsWith("Program data: ") || running[running.length - 1] !== programId) continue;
    try {
      const ev = decodeEvent(new Uint8Array(Buffer.from(line.slice("Program data: ".length), "base64")));
      if (ev) out.push(ev);
    } catch {
      // not one of ours
    }
  }
  return out;
}

// ---------- Accounts ----------
export interface VaultAccount {
  guardian: string;
  protegido: string;
  monedero: string;
  mint: string;
  dailyCap: bigint;
  holdSecs: bigint;
  freezeSecs: bigint;
  tzOffsetSecs: number;
  dayIndex: bigint;
  spentToday: bigint;
  frozenUntil: bigint;
  requestCount: bigint;
  name: string;
  bump: number;
}
export interface ContactAccount {
  vault: string;
  address: string;
  activeAt: bigint;
  addedBy: "guardian" | "protegido";
  rentPayer: string;
  label: string;
  bump: number;
}
export interface RequestAccount {
  vault: string;
  id: bigint;
  amount: bigint;
  destination: string;
  status: "pending" | "approved" | "rejected" | "cancelled";
  createdAt: bigint;
  resolvedAt: bigint;
  bump: number;
}

function check(data: Uint8Array, d: Uint8Array, name: string) {
  if (!equalBytes(data.slice(0, 8), d)) throw new Error(`Not a ${name} account`);
}

export function decodeVault(data: Uint8Array): VaultAccount {
  check(data, ACCOUNT_DISCRIMINATORS.Vault, "Vault");
  const r = new Reader(data, 8);
  return {
    guardian: r.pubkey(),
    protegido: r.pubkey(),
    monedero: r.pubkey(),
    mint: r.pubkey(),
    dailyCap: r.u64(),
    holdSecs: r.i64(),
    freezeSecs: r.i64(),
    tzOffsetSecs: r.i32(),
    dayIndex: r.i64(),
    spentToday: r.u64(),
    frozenUntil: r.i64(),
    requestCount: r.u64(),
    name: r.string(),
    bump: r.u8(),
  };
}

export function decodeContact(data: Uint8Array): ContactAccount {
  check(data, ACCOUNT_DISCRIMINATORS.Contact, "Contact");
  const r = new Reader(data, 8);
  return {
    vault: r.pubkey(),
    address: r.pubkey(),
    activeAt: r.i64(),
    addedBy: r.u8() === 0 ? "guardian" : "protegido",
    rentPayer: r.pubkey(),
    label: r.string(),
    bump: r.u8(),
  };
}

const STATUSES = ["pending", "approved", "rejected", "cancelled"] as const;
export function decodeRequest(data: Uint8Array): RequestAccount {
  check(data, ACCOUNT_DISCRIMINATORS.Request, "Request");
  const r = new Reader(data, 8);
  return {
    vault: r.pubkey(),
    id: r.u64(),
    amount: r.u64(),
    destination: r.pubkey(),
    status: STATUSES[r.u8()] ?? "pending",
    createdAt: r.i64(),
    resolvedAt: r.i64(),
    bump: r.u8(),
  };
}

// ---------- Instruction builders ----------
const m = (pubkey: string, isSigner = false, isWritable = false): AccountMeta => ({ pubkey, isSigner, isWritable });
const ws = (k: string) => m(k, true, true);
const s = (k: string) => m(k, true, false);
const w = (k: string) => m(k, false, true);
const r = (k: string) => m(k, false, false);

export function systemTransferIx(from: string, to: string, lamports: bigint): Instruction {
  return { programId: SYSTEM_PROGRAM_ID, keys: [ws(from), w(to)], data: new Writer().u32(2).u64(lamports).toBytes() };
}

export function createAtaIdempotentIx(payer: string, owner: string, mint: string): Instruction {
  const ata = getAssociatedTokenAddress(owner, mint);
  return {
    programId: ASSOCIATED_TOKEN_PROGRAM_ID,
    keys: [ws(payer), w(ata), r(owner), r(mint), r(SYSTEM_PROGRAM_ID), r(TOKEN_PROGRAM_ID)],
    data: new Uint8Array([1]),
  };
}

export function transferCheckedIx(owner: string, mint: string, destOwner: string, amount: bigint, decimals: number): Instruction {
  return {
    programId: TOKEN_PROGRAM_ID,
    keys: [w(getAssociatedTokenAddress(owner, mint)), r(mint), w(getAssociatedTokenAddress(destOwner, mint)), s(owner)],
    data: new Writer().u8(12).u64(amount).u8(decimals).toBytes(),
  };
}

export function createProgramClient(programId: string) {
  const data = (name: InstructionName) => new Writer().bytes(INSTRUCTION_DISCRIMINATORS[name]);
  const ix = (keys: AccountMeta[], bytes: Uint8Array): Instruction => ({ programId, keys, data: bytes });
  const vaultPda = (guardian: string, protegido: string) =>
    findProgramAddress([utf8Encode("vault"), addressBytes(guardian), addressBytes(protegido)], programId)[0];
  const contactPda = (vault: string, address: string) =>
    findProgramAddress([utf8Encode("contact"), addressBytes(vault), addressBytes(address)], programId)[0];
  const requestPda = (vault: string, id: bigint) =>
    findProgramAddress([utf8Encode("request"), addressBytes(vault), u64le(id)], programId)[0];
  const programs = [r(SYSTEM_PROGRAM_ID), r(TOKEN_PROGRAM_ID), r(ASSOCIATED_TOKEN_PROGRAM_ID)];

  return {
    programId,
    vaultPda,
    contactPda,
    requestPda,
    ata: getAssociatedTokenAddress,

    createVault(a: {
      guardian: string;
      protegido: string;
      monedero: string;
      mint: string;
      name: string;
      dailyCap: bigint;
      holdSecs: bigint;
      freezeSecs: bigint;
      fundingLamports: bigint;
    }): Instruction {
      const vault = vaultPda(a.guardian, a.protegido);
      return ix(
        [ws(a.guardian), w(a.protegido), r(a.monedero), r(a.mint), w(vault), w(getAssociatedTokenAddress(vault, a.mint)), ...programs],
        data("create_vault").string(a.name).u64(a.dailyCap).i64(a.holdSecs).i64(a.freezeSecs).u64(a.fundingLamports).toBytes(),
      );
    },

    deposit(a: { depositor: string; vault: string; mint: string; amount: bigint }): Instruction {
      return ix(
        [s(a.depositor), r(a.vault), r(a.mint), w(getAssociatedTokenAddress(a.depositor, a.mint)), w(getAssociatedTokenAddress(a.vault, a.mint)), r(TOKEN_PROGRAM_ID)],
        data("deposit").u64(a.amount).toBytes(),
      );
    },

    withdrawDaily(a: { protegido: string; vault: string; mint: string; monedero: string; amount: bigint }): Instruction {
      return ix(
        [
          ws(a.protegido),
          w(a.vault),
          r(a.mint),
          w(getAssociatedTokenAddress(a.vault, a.mint)),
          r(a.monedero),
          w(getAssociatedTokenAddress(a.monedero, a.mint)),
          ...programs,
        ],
        data("withdraw_daily").u64(a.amount).toBytes(),
      );
    },

    addContact(a: { protegido: string; vault: string; address: string; label: string }): Instruction {
      return ix(
        [ws(a.protegido), r(a.vault), r(a.address), w(contactPda(a.vault, a.address)), r(SYSTEM_PROGRAM_ID)],
        data("add_contact").string(a.label).toBytes(),
      );
    },

    addContactTrusted(a: { guardian: string; vault: string; address: string; label: string }): Instruction {
      return ix(
        [ws(a.guardian), r(a.vault), r(a.address), w(contactPda(a.vault, a.address)), r(SYSTEM_PROGRAM_ID)],
        data("add_contact_trusted").string(a.label).toBytes(),
      );
    },

    activateContact(a: { guardian: string; vault: string; address: string }): Instruction {
      return ix([s(a.guardian), r(a.vault), w(contactPda(a.vault, a.address))], data("activate_contact").toBytes());
    },

    cancelContact(a: { guardian: string; vault: string; address: string; rentPayer: string }): Instruction {
      return ix([s(a.guardian), r(a.vault), w(contactPda(a.vault, a.address)), w(a.rentPayer)], data("cancel_contact").toBytes());
    },

    payContact(a: { protegido: string; vault: string; mint: string; destination: string; amount: bigint }): Instruction {
      return ix(
        [
          ws(a.protegido),
          w(a.vault),
          r(a.mint),
          w(getAssociatedTokenAddress(a.vault, a.mint)),
          r(contactPda(a.vault, a.destination)),
          r(a.destination),
          w(getAssociatedTokenAddress(a.destination, a.mint)),
          ...programs,
        ],
        data("pay_contact").u64(a.amount).toBytes(),
      );
    },

    // contact = true when destination is a contact (not the monedero).
    createRequest(a: { protegido: string; vault: string; requestId: bigint; destination: string; viaContact: boolean; amount: bigint }): Instruction {
      return ix(
        [
          ws(a.protegido),
          w(a.vault),
          w(requestPda(a.vault, a.requestId)),
          r(a.destination),
          r(a.viaContact ? contactPda(a.vault, a.destination) : programId),
          r(SYSTEM_PROGRAM_ID),
        ],
        data("create_request").u64(a.amount).toBytes(),
      );
    },

    cancelRequest(a: { protegido: string; vault: string; requestId: bigint }): Instruction {
      return ix([s(a.protegido), r(a.vault), w(requestPda(a.vault, a.requestId))], data("cancel_request").toBytes());
    },

    // contactExists: pass the contact PDA only when the account exists (else None).
    approveRequest(a: { guardian: string; vault: string; mint: string; requestId: bigint; destination: string; contactExists: boolean }): Instruction {
      return ix(
        [
          ws(a.guardian),
          r(a.vault),
          r(a.mint),
          w(getAssociatedTokenAddress(a.vault, a.mint)),
          w(requestPda(a.vault, a.requestId)),
          r(a.destination),
          w(getAssociatedTokenAddress(a.destination, a.mint)),
          r(a.contactExists ? contactPda(a.vault, a.destination) : programId),
          ...programs,
        ],
        data("approve_request").toBytes(),
      );
    },

    rejectRequest(a: { guardian: string; vault: string; requestId: bigint }): Instruction {
      return ix([s(a.guardian), r(a.vault), w(requestPda(a.vault, a.requestId))], data("reject_request").toBytes());
    },

    freeze(a: { guardian: string; vault: string }): Instruction {
      return ix([s(a.guardian), w(a.vault)], data("freeze").toBytes());
    },

    unfreeze(a: { guardian: string; vault: string }): Instruction {
      return ix([s(a.guardian), w(a.vault)], data("unfreeze").toBytes());
    },

    updateRules(a: { guardian: string; vault: string; dailyCap: bigint; holdSecs: bigint; freezeSecs: bigint }): Instruction {
      return ix([s(a.guardian), w(a.vault)], data("update_rules").u64(a.dailyCap).i64(a.holdSecs).i64(a.freezeSecs).toBytes());
    },
  };
}

export type ProgramClient = ReturnType<typeof createProgramClient>;
