// Ports (TDD §6.6). Infrastructure implements these; use cases depend only on them.
import type { Instruction, ProgramClient } from "@/src/program";

export type Address = string; // base58

export interface VaultState {
  address: Address;
  guardian: Address;
  protegido: Address;
  monedero: Address;
  mint: Address;
  name: string;
  dailyCap: bigint;
  holdSecs: bigint;
  freezeSecs: bigint;
  tzOffsetSecs: number;
  dayIndex: bigint;
  spentToday: bigint;
  frozenUntil: bigint;
  requestCount: bigint;
  balance: bigint;
}

// The vault account itself, without its address and without the token balance (a separate account).
export type VaultFields = Omit<VaultState, "address" | "balance">;

export interface ContactState {
  address: Address;
  pda: Address;
  label: string;
  activeAt: bigint;
  addedBy: "guardian" | "protegido";
  rentPayer: Address;
}

export interface RequestState {
  pda: Address;
  id: bigint;
  amount: bigint;
  destination: Address;
  status: "pending" | "approved" | "rejected" | "cancelled";
  createdAt: bigint;
  resolvedAt: bigint;
}

export type VaultEvent = { kind: string; ts: bigint; signature: string; data: Record<string, unknown> };

export interface VaultReader {
  findByGuardian(guardian: Address): Promise<VaultState[]>;
  findByProtegido(protegido: Address): Promise<VaultState | null>;
  get(vault: Address): Promise<VaultState | null>;
  contacts(vault: Address): Promise<ContactState[]>;
  contact(vault: Address, address: Address): Promise<ContactState | null>;
  requests(vault: Address): Promise<RequestState[]>;
  history(vault: Address): Promise<VaultEvent[]>;
  // Transactions of the vault the last history() could not read yet; they come on the next calls.
  historyMissing(vault: Address): number;
  solBalance(a: Address): Promise<bigint>;
  tokenBalance(owner: Address, mint: Address): Promise<bigint>;
  accountExists(a: Address): Promise<boolean>;
  // `onVault` receives the vault account as the network pushes it: the new state without a read.
  subscribe(vault: Address, onChange: () => void, onVault?: (fields: VaultFields) => void): () => void;
  // The reader lists vaults and contacts from addresses it already knows. These tell it about an
  // account the app just created, or force it to look for new ones.
  noteVault(guardian: Address, vault: Address): void;
  noteContact(vault: Address, address: Address): void;
  rescan(): void;
}

export interface GuardianSigner {
  address(): Address | null;
  connect(): Promise<Address>;
  disconnect(): Promise<void>;
  send(instructions: Instruction[]): Promise<string>;
}

export interface ProtegidoSigner {
  exists(): Promise<boolean>;
  create(): Promise<Address>;
  address(): Promise<Address | null>;
  send(instructions: Instruction[]): Promise<string>;
}

export interface Monedero {
  login(): Promise<void>;
  address(): Promise<string | null>;
  pay(destination: string, amountBaseUnits: bigint): Promise<{ signature: string }>;
  logout(): Promise<void>;
}

export interface Clock {
  now(): bigint;
}

export interface BaseDeps {
  reader: VaultReader;
  client: ProgramClient;
  clock: Clock;
  mint: Address;
}

export interface GuardianDeps extends BaseDeps {
  signer: GuardianSigner;
}

export interface ProtegidoDeps extends BaseDeps {
  signer: ProtegidoSigner;
  monedero: Monedero;
}
