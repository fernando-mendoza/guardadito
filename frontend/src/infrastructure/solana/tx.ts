import { PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";
import { Buffer } from "buffer";

import { txProgress } from "@/src/application/txProgress";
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
  if (__DEV__) console.warn(`[tiempo] envío ${t1 - t0} ms, confirmación ${Date.now() - t1} ms (${by === "push" ? "aviso en vivo" : "consulta"})`);
  return signature;
}
