// Shared LiteSVM harness for the guardadito program tests (TDD §8.1).
import fs from "node:fs";
import path from "node:path";

import {
  AccountRole,
  address,
  appendTransactionMessageInstructions,
  createTransactionMessage,
  generateKeyPairSigner,
  lamports,
  pipe,
  setTransactionMessageFeePayerSigner,
  signTransactionMessageWithSigners,
  type Instruction as KitInstruction,
  type KeyPairSigner,
} from "@solana/kit";
import { getCreateAccountInstruction } from "@solana-program/system";
import { getInitializeMint2Instruction, getMintSize, getMintToInstruction, TOKEN_PROGRAM_ADDRESS } from "@solana-program/token";
import { FailedTransactionMetadata, LiteSVM, TransactionMetadata } from "litesvm";

import {
  createAtaIdempotentIx,
  createProgramClient,
  decodeContact,
  decodeRequest,
  decodeVault,
  getAssociatedTokenAddress,
  type Instruction,
} from "../../frontend/src/program";

export const ROOT = path.resolve(__dirname, "..");
export const IDL = JSON.parse(fs.readFileSync(path.join(ROOT, "target/idl/guardadito.json"), "utf8"));
export const PROGRAM_ID: string = IDL.address;
export const client = createProgramClient(PROGRAM_ID);
export const USDC = 1_000_000n;

// 2026-11-25 12:00 CDMX (UTC-6) = 18:00 UTC
export const T0 = BigInt(Date.UTC(2026, 10, 25, 18, 0, 0) / 1000);

export type Res = TransactionMetadata | FailedTransactionMetadata;

export class Harness {
  svm = new LiteSVM();
  guardian!: KeyPairSigner;
  protegido!: KeyPairSigner;
  stranger!: KeyPairSigner;
  mintKp!: KeyPairSigner;
  monedero!: string;
  vault!: string;
  mint!: string;

  setTime(unix: bigint) {
    const c = this.svm.getClock();
    c.unixTimestamp = unix;
    this.svm.setClock(c);
  }
  now(): bigint {
    return this.svm.getClock().unixTimestamp;
  }
  warp(seconds: bigint) {
    this.setTime(this.now() + seconds);
  }

  private toKit(ix: Instruction, signers: KeyPairSigner[]): KitInstruction {
    return {
      programAddress: address(ix.programId),
      accounts: ix.keys.map((k) => {
        const role = k.isSigner
          ? k.isWritable
            ? AccountRole.WRITABLE_SIGNER
            : AccountRole.READONLY_SIGNER
          : k.isWritable
            ? AccountRole.WRITABLE
            : AccountRole.READONLY;
        const signer = signers.find((sg) => sg.address === k.pubkey);
        return k.isSigner && signer ? { address: address(k.pubkey), role, signer } : { address: address(k.pubkey), role };
      }),
      data: ix.data,
    } as KitInstruction;
  }

  async send(feePayer: KeyPairSigner, ixs: (Instruction | KitInstruction)[], extraSigners: KeyPairSigner[] = []): Promise<Res> {
    this.svm.expireBlockhash();
    const signers = [feePayer, ...extraSigners];
    const kitIxs = ixs.map((ix) => ("programAddress" in ix ? ix : this.toKit(ix, signers)));
    const msg = pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayerSigner(feePayer, m),
      (m) => this.svm.setTransactionMessageLifetimeUsingLatestBlockhash(m),
      (m) => appendTransactionMessageInstructions(kitIxs, m),
    );
    const tx = await signTransactionMessageWithSigners(msg);
    return this.svm.sendTransaction(tx);
  }

  async ok(feePayer: KeyPairSigner, ixs: (Instruction | KitInstruction)[], extra: KeyPairSigner[] = []) {
    const res = await this.send(feePayer, ixs, extra);
    if (res instanceof FailedTransactionMetadata) {
      throw new Error(`Expected success: ${res.toString()}\n${res.meta().logs().join("\n")}`);
    }
    return res;
  }

  // Asserts failure with the given Anchor error number (e.g. 6001) and returns logs.
  async fails(feePayer: KeyPairSigner, ixs: Instruction[], errorNumber: number, extra: KeyPairSigner[] = []) {
    const res = await this.send(feePayer, ixs, extra);
    if (!(res instanceof FailedTransactionMetadata)) throw new Error(`Expected error ${errorNumber}, got success`);
    const logs = res.meta().logs().join("\n");
    if (!logs.includes(`Error Number: ${errorNumber}`)) throw new Error(`Expected error ${errorNumber}, got:\n${logs}`);
    return logs;
  }

  account(addr: string) {
    const acc = this.svm.getAccount(address(addr));
    return acc.exists ? acc : null;
  }
  vaultState() {
    return decodeVault(new Uint8Array(this.account(this.vault)!.data));
  }
  contactState(addr: string) {
    const acc = this.account(client.contactPda(this.vault, addr));
    return acc ? decodeContact(new Uint8Array(acc.data)) : null;
  }
  requestState(id: bigint) {
    return decodeRequest(new Uint8Array(this.account(client.requestPda(this.vault, id))!.data));
  }
  tokenBalance(owner: string): bigint {
    const acc = this.account(getAssociatedTokenAddress(owner, this.mint));
    if (!acc) return 0n;
    const d = new Uint8Array(acc.data);
    let v = 0n;
    for (let i = 71; i >= 64; i--) v = (v << 8n) | BigInt(d[i]);
    return v;
  }
  lamports(addr: string): bigint {
    return BigInt(this.svm.getBalance(address(addr)) ?? 0n);
  }

  createVaultIx(over: Partial<Parameters<typeof client.createVault>[0]> = {}) {
    return client.createVault({
      guardian: this.guardian.address,
      protegido: this.protegido.address,
      monedero: this.monedero,
      mint: this.mint,
      name: "Mamá",
      dailyCap: 50n * USDC,
      holdSecs: 120n,
      freezeSecs: 300n,
      fundingLamports: 50_000_000n,
      ...over,
    });
  }

  depositIx(amount: bigint) {
    return client.deposit({ depositor: this.guardian.address, vault: this.vault, mint: this.mint, amount });
  }
  withdrawIx(amount: bigint, signer = this.protegido.address) {
    return client.withdrawDaily({ protegido: signer, vault: this.vault, mint: this.mint, monedero: this.monedero, amount });
  }
  payIx(destination: string, amount: bigint, signer = this.protegido.address) {
    return client.payContact({ protegido: signer, vault: this.vault, mint: this.mint, destination, amount });
  }
  addContactIx(addr: string, label = "Farmacia") {
    return client.addContact({ protegido: this.protegido.address, vault: this.vault, address: addr, label });
  }
  addTrustedIx(addr: string, label = "Doctor") {
    return client.addContactTrusted({ guardian: this.guardian.address, vault: this.vault, address: addr, label });
  }
  requestIx(destination: string, amount: bigint, viaContact: boolean) {
    const id = this.vaultState().requestCount;
    return { id, ix: client.createRequest({ protegido: this.protegido.address, vault: this.vault, requestId: id, destination, viaContact, amount }) };
  }
  approveIx(id: bigint, destination: string, contactExists: boolean, guardian = this.guardian.address) {
    return client.approveRequest({ guardian, vault: this.vault, mint: this.mint, requestId: id, destination, contactExists });
  }

  static async create(opts: { deposit?: bigint | null; createVault?: boolean } = {}) {
    const h = new Harness();
    h.svm.addProgramFromFile(address(PROGRAM_ID), path.join(ROOT, "target/deploy/guardadito.so"));
    h.setTime(T0);
    h.guardian = await generateKeyPairSigner();
    h.protegido = await generateKeyPairSigner();
    h.stranger = await generateKeyPairSigner();
    h.mintKp = await generateKeyPairSigner();
    h.monedero = (await generateKeyPairSigner()).address;
    h.mint = h.mintKp.address;
    for (const kp of [h.guardian, h.protegido, h.stranger]) h.svm.airdrop(kp.address, lamports(10_000_000_000n));

    // Test mint (6 decimals) created inside the SVM; 1,000 test dollars to the guardian.
    const space = BigInt(getMintSize());
    await h.ok(
      h.guardian,
      [
        getCreateAccountInstruction({
          payer: h.guardian,
          newAccount: h.mintKp,
          lamports: lamports(h.svm.minimumBalanceForRentExemption(space)),
          space,
          programAddress: TOKEN_PROGRAM_ADDRESS,
        }),
        getInitializeMint2Instruction({ mint: h.mintKp.address, decimals: 6, mintAuthority: h.guardian.address }),
      ],
      [h.mintKp],
    );
    await h.ok(h.guardian, [
      createAtaIdempotentIx(h.guardian.address, h.guardian.address, h.mint),
      getMintToInstruction({
        mint: h.mintKp.address,
        token: address(getAssociatedTokenAddress(h.guardian.address, h.mint)),
        mintAuthority: h.guardian,
        amount: 1_000n * USDC,
      }) as unknown as KitInstruction,
    ]);

    h.vault = client.vaultPda(h.guardian.address, h.protegido.address);
    if (opts.createVault !== false) {
      await h.ok(h.guardian, [h.createVaultIx()]);
      const dep = opts.deposit === undefined ? 100n * USDC : opts.deposit;
      if (dep) await h.ok(h.guardian, [h.depositIx(dep)]);
    }
    return h;
  }
}
