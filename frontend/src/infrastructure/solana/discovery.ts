// Which accounts to read without asking the RPC to scan the whole program.
// getProgramAccounts is the method the public devnet endpoint limits hardest, so the app scans once
// to learn the addresses and afterwards reads them by key (getMultipleAccounts).
// Pure TypeScript, no React Native imports: it is unit-tested from anchor/tests.

export const MAX_ACCOUNTS_PER_CALL = 100;

// Remembers a list of addresses for `ttlMs`. An expired list means "scan again".
export function createKeyCache(ttlMs: number, now: () => number = () => Date.now()) {
  const map = new Map<string, { at: number; keys: string[] }>();
  const fresh = (id: string): string[] | null => {
    const e = map.get(id);
    if (!e || now() - e.at > ttlMs) return null;
    return e.keys;
  };
  return {
    get: fresh,
    set(id: string, keys: string[]) {
      map.set(id, { at: now(), keys: [...keys] });
    },
    // Adds an address the app just created or saw in an event. Without a fresh list there is nothing
    // to extend: the next read scans and finds it.
    add(id: string, key: string) {
      const keys = fresh(id);
      if (keys && !keys.includes(key)) keys.push(key);
    },
    clear() {
      map.clear();
    },
  };
}

// Request accounts are derived from (vault, id) with id < vault.requestCount and are never closed,
// so they can be listed without a scan. Returns the ids to read next to the vault account in one
// call: everything known plus a small lookahead, keeping only the most recent ones if they do not fit.
export function requestIdsToRead(knownCount: bigint, lookahead = 2n, max = MAX_ACCOUNTS_PER_CALL - 1): bigint[] {
  const end = knownCount + lookahead;
  const start = end > BigInt(max) ? end - BigInt(max) : 0n;
  const ids: bigint[] = [];
  for (let id = start; id < end; id += 1n) ids.push(id);
  return ids;
}
