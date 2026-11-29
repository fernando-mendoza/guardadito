import { ComputeBudgetProgram, PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";
import { Buffer } from "buffer";

import { txProgress } from "@/src/application/txProgress";
import { devLog } from "@/src/utils/devLog";
import type { Instruction } from "@/src/program";

import { waitForConfirmation } from "./confirm";
import { connection } from "./rpc";

export function toWeb3(ix: Instruction): TransactionInstruction {
  return new TransactionInstruction({
    programId: new PublicKey(ix.programId),
    keys: ix.keys.map((k) => ({ pubkey: new PublicKey(k.pubkey), isSigner: k.isSigner, isWritable: k.isWritable })),
    data: Buffer.from(ix.data),
  });
}

// Well above what any instruction of the program uses; the fee does not depend on it.
const COMPUTE_UNIT_LIMIT = 400_000;

// The only network read a transaction needs. `readAt` is when its blockhash was read: the
// transaction stops being valid about a minute later (blockhashAge.ts).
export async function prepareTx(feePayer: string, ixs: Instruction[]): Promise<{ tx: Transaction; readAt: number }> {
  const { blockhash, lastValidBlockHeight } = await connection().getLatestBlockhash("confirmed");
  const readAt = Date.now();
  const tx = new Transaction({ feePayer: new PublicKey(feePayer), blockhash, lastValidBlockHeight });
  // The transaction states its own compute budget and priority fee (1 micro-lamport per unit: under
  // one lamport in total). A wallet that finds none tries to estimate and add its own before it
  // shows the sign sheet; with Phantom on devnet that estimate fails ("Couldn't fetch network fee")
  // after a long wait (docs/wallet-mwa.md).
  tx.add(ComputeBudgetProgram.setComputeUnitLimit({ units: COMPUTE_UNIT_LIMIT }), ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 1 }));
  ixs.forEach((ix) => tx.add(toWeb3(ix)));
  return { tx, readAt };
}

export async function buildTx(feePayer: string, ixs: Instruction[]): Promise<Transaction> {
  return (await prepareTx(feePayer, ixs)).tx;
}

function withLogs(e: unknown): Error {
  const err = e as { message?: string; logs?: string[]; transactionLogs?: string[] };
  const logs = err.logs ?? err.transactionLogs ?? [];
  return new Error(`${err.message ?? String(e)}\n${logs.join("\n")}`);
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// The transaction is already on its way when this runs, so a failed status check (rate limit, network
// blip) is NOT a failed transaction. The rules live in confirm.ts; this wires them to the connection:
// polling getSignatureStatuses, plus the websocket notification when the connection is up.
export async function confirmSignature(signature: string, timeoutMs = 60_000): Promise<"push" | "poll"> {
  const c = connection();
  return waitForConfirmation({
    timeoutMs,
    sleep,
    now: () => Date.now(),
    poll: async () => {
      const st = (await c.getSignatureStatuses([signature])).value[0];
      if (!st) return null;
      return { err: st.err, confirmed: st.confirmationStatus === "confirmed" || st.confirmationStatus === "finalized" };
    },
    listen: (onResult) => {
      // The connection drops a signature subscription by itself once it fires: removing it again
      // only logs a warning.
      let fired = false;
      const id = c.onSignature(
        signature,
        (res) => {
          fired = true;
          onResult(res.err);
        },
        "confirmed",
      );
      return () => {
        if (!fired) c.removeSignatureListener(id).catch(() => {});
      };
    },
  });
}

export async function sendSignedTx(tx: Transaction): Promise<string> {
  let signature: string;
  const t0 = Date.now();
  txProgress.set("sending");
  try {
    signature = await connection().sendRawTransaction(tx.serialize(), { preflightCommitment: "confirmed" });
  } catch (e) {
    throw withLogs(e);
  }
  const t1 = Date.now();
  txProgress.set("confirming");
  const by = await confirmSignature(signature);
  devLog("tiempo", `envío ${t1 - t0} ms, confirmación ${Date.now() - t1} ms (${by === "push" ? "aviso en vivo" : "consulta"})`);
  return signature;
}
