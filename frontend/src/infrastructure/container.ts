// Shared singletons for the app (reader, program client, clock).
import type { Clock } from "@/src/application/ports";
import { createProgramClient } from "@/src/program";

import { config } from "./config";
import { createVaultReader } from "./solana/vaultGateway";

export const programClient = createProgramClient(config.programId || "11111111111111111111111111111111");
export const vaultReader = createVaultReader(programClient);
export const systemClock: Clock = { now: () => BigInt(Math.floor(Date.now() / 1000)) };
