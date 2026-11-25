import { PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";
import { Buffer } from "buffer";

import { UserError } from "@/src/domain/errors";
import type { Instruction } from "@/src/program";

import { connection } from "./rpc";

export function toWeb3(ix: Instruction): TransactionInstruction {
  return new TransactionInstruction({
    programId: new PublicKey(ix.programId),
    keys: ix.keys.map((k) => ({ pubkey: new PublicKey(k.pubkey), isSigner: k.isSigner, isWritable: k.isWritable })),
    data: Buffer.from(ix.data),
  });
}

export async function buildTx(feePayer: string, ixs: Instruction[]): Promise<Transaction> {
  const { blockhash, lastValidBlockHeight } = await connection().getLatestBlockhash("confirmed");
  const tx = new Transaction({ feePayer: new PublicKey(feePayer), blockhash, lastValidBlockHeight });
  ixs.forEach((ix) => tx.add(toWeb3(ix)));
  return tx;
}

function withLogs(e: unknown): Error {
  const err = e as { message?: string; logs?: string[]; transactionLogs?: string[] };
  const logs = err.logs ?? err.transactionLogs ?? [];
  return new Error(`${err.message ?? String(e)}\n${logs.join("\n")}`);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Polls getSignatureStatuses until 'confirmed' (max 60 s), as in TDD §6.8.
// The transaction is already on its way when this runs, so a failed status check (rate limit, network
// blip) is NOT a failed transaction: keep polling. Only the chain can say it failed.
export async function confirmSignature(signature: string, timeoutMs = 60_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    let st = null;
    try {
      st = (await connection().getSignatureStatuses([signature])).value[0];
    } catch {
      // unknown, not failed: ask again
    }
    if (st?.err) throw new Error(`Transaction failed: ${JSON.stringify(st.err)}`);
    if (st && (st.confirmationStatus === "confirmed" || st.confirmationStatus === "finalized")) return;
    await sleep(1_500);
  }
  throw new UserError("No pudimos confirmar todavía. Revisa el saldo en unos segundos antes de repetir.");
}

export async function sendSignedTx(tx: Transaction): Promise<string> {
  let signature: string;
  try {
    signature = await connection().sendRawTransaction(tx.serialize(), { preflightCommitment: "confirmed" });
  } catch (e) {
    throw withLogs(e);
  }
  await confirmSignature(signature);
  return signature;
}
