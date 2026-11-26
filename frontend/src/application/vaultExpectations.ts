// What the app already knows about a vault before the next read confirms it.
// After a signature (or a live account notification) the screen shows the new state at once. A read
// that arrives afterwards can come from an RPC server that has not seen the transaction yet; without
// this, that stale answer would put the old state back on screen.
// Pure TypeScript, no React Native imports: it is unit-tested from anchor/tests.

import type { VaultState } from "./ports";

export type VaultPatch = Partial<Omit<VaultState, "address">>;

export function createVaultExpectations(now: () => number = () => Date.now()) {
  const map = new Map<string, { until: number; patch: VaultPatch }>();

  const live = (address: string) => {
    const e = map.get(address);
    if (!e) return null;
    if (now() >= e.until) {
      map.delete(address);
      return null;
    }
    return e;
  };

  return {
    // Fields the next reads must show for `ttlMs`. A later call for the same vault adds to them.
    expect(address: string, patch: VaultPatch, ttlMs: number) {
      const prev = live(address);
      map.set(address, { until: now() + ttlMs, patch: { ...prev?.patch, ...patch } });
    },
    // Applied to every vault read. Once a read agrees with what was expected, the expectation is
    // done and later reads pass untouched.
    apply<T extends VaultState | null | undefined>(vault: T): T {
      if (!vault) return vault;
      const e = live(vault.address);
      if (!e) return vault;
      const keys = Object.keys(e.patch) as (keyof VaultPatch)[];
      if (keys.every((k) => vault[k] === e.patch[k])) {
        map.delete(vault.address);
        return vault;
      }
      return { ...vault, ...e.patch };
    },
    clear() {
      map.clear();
    },
  };
}

// The same patch over whatever a vault query holds: one vault, a list of them, or nothing yet.
export function patchVaultData<D>(data: D, address: string, patch: VaultPatch): D {
  if (Array.isArray(data)) return data.map((v) => patchVaultData(v, address, patch)) as D;
  if (data && typeof data === "object" && (data as unknown as VaultState).address === address) return { ...data, ...patch };
  return data;
}
