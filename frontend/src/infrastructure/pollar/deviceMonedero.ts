// Plan B monedero (TDD §10.2): the monedero is the device key itself and
// "Desde mi monedero" is a plain transfer_checked signed with it.
import type { Monedero } from "@/src/application/ports";
import { USDC_DECIMALS } from "@/src/domain/money";
import { createAtaIdempotentIx, transferCheckedIx } from "@/src/program";

import { config } from "../config";
import { deviceKeySigner } from "../signers/deviceKeySigner";

export interface MonederoApi extends Monedero {
  mode: "pollar" | "device";
  isAuthenticated: boolean;
  solanaAddress: string | null;
}

export const deviceMonedero: MonederoApi = {
  mode: "device",
  isAuthenticated: true,
  solanaAddress: null,
  login: async () => {},
  address: () => deviceKeySigner.address(),
  async pay(destination, amount) {
    const owner = await deviceKeySigner.address();
    if (!owner) throw new Error("No device key");
    const signature = await deviceKeySigner.send([
      createAtaIdempotentIx(owner, destination, config.usdcMint),
      transferCheckedIx(owner, config.usdcMint, destination, amount, USDC_DECIMALS),
    ]);
    return { signature };
  },
  logout: async () => {},
};
