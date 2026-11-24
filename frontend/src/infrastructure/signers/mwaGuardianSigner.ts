import type { GuardianSigner } from "@/src/application/ports";
import { UserError } from "@/src/domain/errors";

import { confirmSignature, buildTx, sendSignedTx } from "../solana/tx";
import { mwaAuthorize, mwaDeauthorize, mwaSignAndSend } from "./mwa";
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
      const tx = await buildTx(current, instructions);
      if (mode === "mwa") {
        const sig = await mwaSignAndSend(tx);
        await confirmSignature(sig);
        return sig;
      }
      const kp = await loadTestWallet();
      if (!kp || kp.publicKey.toBase58() !== current) throw new UserError("No encontramos tu wallet de prueba.");
      tx.sign(kp);
      return sendSignedTx(tx);
    },
  };
}
