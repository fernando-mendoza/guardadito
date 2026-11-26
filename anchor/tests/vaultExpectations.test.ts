// The screen shows a vault change at once and a stale read does not undo it (docs/rpc.md).
import { describe, expect, it } from "vitest";

import type { VaultState } from "../../frontend/src/application/ports";
import { createVaultExpectations, patchVaultData } from "../../frontend/src/application/vaultExpectations";

const vault = (over: Partial<VaultState> = {}): VaultState => ({
  address: "V1",
  guardian: "G",
  protegido: "P",
  monedero: "M",
  mint: "USDC",
  name: "Mamá",
  dailyCap: 5_000_000n,
  holdSecs: 120n,
  freezeSecs: 300n,
  tzOffsetSecs: -21_600,
  dayIndex: 1n,
  spentToday: 0n,
  frozenUntil: 0n,
  requestCount: 1n,
  balance: 4_000_000n,
  ...over,
});

describe("lo que la app ya sabe de la bóveda", () => {
  it("una lectura atrasada no deshace el cambio", () => {
    let t = 0;
    const exp = createVaultExpectations(() => t);
    exp.expect("V1", { frozenUntil: 900n }, 15_000);
    t = 1_000;
    expect(exp.apply(vault()).frozenUntil).toBe(900n);
    // the rest of the read is kept
    expect(exp.apply(vault({ balance: 7n })).balance).toBe(7n);
  });

  it("cuando una lectura coincide, las siguientes pasan sin tocar", () => {
    let t = 0;
    const exp = createVaultExpectations(() => t);
    exp.expect("V1", { frozenUntil: 900n }, 15_000);
    const fresh = vault({ frozenUntil: 900n });
    expect(exp.apply(fresh)).toBe(fresh);
    // the guardian unfreezes from somewhere else: the new read wins
    expect(exp.apply(vault({ frozenUntil: 0n })).frozenUntil).toBe(0n);
  });

  it("caduca: después del plazo manda la red", () => {
    let t = 0;
    const exp = createVaultExpectations(() => t);
    exp.expect("V1", { frozenUntil: 900n }, 15_000);
    t = 15_000;
    expect(exp.apply(vault()).frozenUntil).toBe(0n);
  });

  it("no toca otras bóvedas ni lecturas vacías", () => {
    const exp = createVaultExpectations(() => 0);
    exp.expect("V1", { frozenUntil: 900n }, 15_000);
    expect(exp.apply(vault({ address: "V2" })).frozenUntil).toBe(0n);
    expect(exp.apply(null)).toBeNull();
    expect(exp.apply(undefined)).toBeUndefined();
  });

  it("el aviso en vivo corrige la estimación de la app", () => {
    let t = 0;
    const exp = createVaultExpectations(() => t);
    // the app estimates the end of the freeze; the network then pushes the exact account
    exp.expect("V1", { frozenUntil: 900n }, 15_000);
    t = 700;
    exp.expect("V1", { frozenUntil: 902n, spentToday: 0n }, 5_000);
    expect(exp.apply(vault()).frozenUntil).toBe(902n);
    t = 5_700;
    expect(exp.apply(vault()).frozenUntil).toBe(0n);
  });
});

describe("ajuste de lo que guarda una consulta", () => {
  it("ajusta una bóveda, una lista o nada", () => {
    expect(patchVaultData(vault(), "V1", { frozenUntil: 5n }).frozenUntil).toBe(5n);
    const list = patchVaultData([vault(), vault({ address: "V2" })], "V1", { frozenUntil: 5n });
    expect(list.map((v) => v.frozenUntil)).toEqual([5n, 0n]);
    expect(patchVaultData(null, "V1", { frozenUntil: 5n })).toBeNull();
    expect(patchVaultData(undefined, "V1", { frozenUntil: 5n })).toBeUndefined();
  });

  it("no cambia el objeto de otra bóveda", () => {
    const other = vault({ address: "V2" });
    expect(patchVaultData(other, "V1", { frozenUntil: 5n })).toBe(other);
  });
});
