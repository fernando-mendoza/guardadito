import type { GuardianSigner } from "@/src/application/ports";
import { UserError } from "@/src/domain/errors";

import { txProgress } from "@/src/application/txProgress";

import { devLog } from "@/src/utils/devLog";

import { assertBlockhashFresh } from "../solana/blockhashAge";
import { freshBlockhash } from "../solana/freshBlockhash";
import { buildTx, prepareTx, sendSignedTx } from "../solana/tx";
import { mwaAuthorize, mwaDeauthorize, mwaSign } from "./mwa";
import { createTestWallet, loadTestWallet } from "./testWallet";

export type GuardianMode = "mwa" | "test";

// The wallet is always the single signer and fee payer.
export function createGuardianSigner(mode: GuardianMode | null, current: string | null): GuardianSigner {
  return {
    address: () => current,
    async connect() {
      if (mode === "mwa") return mwaAuthorize();
      return (await createTestWallet()).publicKey.toBase58();
    },
    async disconnect() {
      if (mode === "mwa") await mwaDeauthorize();
    },
    async send(instructions) {
      if (!current) throw new UserError("Conecta tu wallet primero.");
      if (mode === "mwa") {
        // The transaction is ready BEFORE the wallet opens. Inside the wallet session this app is
        // paused and must not wait on the network (docs/wallet-mwa.md). If the network is not
        // available, the person finds out here, in this app, and the wallet never opens.
        txProgress.set("preparing");
        const { tx, readAt } = await prepareTx(current, instructions);
        txProgress.set("wallet");
        const signed = await mwaSign(async () => {
          // The wallet just authorized. A newer blockhash gives back the seconds spent connecting
          // (freshBlockhash.ts). If that read fails, the transaction keeps the one it had, and then
          // its age decides whether the wallet is asked to sign at all.
          const t0 = Date.now();
          const fresh = await freshBlockhash();
          devLog("mwa", fresh ? `blockhash renovado en ${Date.now() - t0} ms (el anterior tenía ${t0 - readAt} ms)` : `no se pudo renovar el blockhash en ${Date.now() - t0} ms; sigue el anterior (${t0 - readAt} ms)`);
          if (fresh) {
            tx.recentBlockhash = fresh.blockhash;
            tx.lastValidBlockHeight = fresh.lastValidBlockHeight;
          } else {
            assertBlockhashFresh(readAt, Date.now());
          }
          return tx;
        }, current);
        return sendSignedTx(signed);
      }
      const tx = await buildTx(current, instructions);
      const kp = await loadTestWallet();
      if (!kp || kp.publicKey.toBase58() !== current) throw new UserError("No encontramos tu wallet de prueba.");
      tx.sign(kp);
      return sendSignedTx(tx);
    },
  };
}
