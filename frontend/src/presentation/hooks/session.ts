// Role and local session (zustand), persisted field by field in @/src/utils/storage.
import { create } from "zustand";

import { storage } from "@/src/utils/storage";

export type Role = "guardian" | "protegido";

export interface SessionData {
  role: Role | null;
  protegidoName: string;
  monederoAddress: string | null;
  monederoMode: "pollar" | "device" | null;
  // The vault this phone paired with (findProtegidoVault).
  protegidoVault: string | null;
  guardianMode: "mwa" | "test" | null;
  guardianAddress: string | null;
  guardianVault: string | null;
}

const KEYS: Record<keyof SessionData, string> = {
  role: "session-role",
  protegidoName: "session-protegido-name",
  monederoAddress: "session-monedero-address",
  monederoMode: "session-monedero-mode",
  protegidoVault: "session-protegido-vault",
  guardianMode: "session-guardian-mode",
  guardianAddress: "session-guardian-address",
  guardianVault: "session-guardian-vault",
};

const DEFAULTS: SessionData = {
  role: null,
  protegidoName: "Mamá",
  monederoAddress: null,
  monederoMode: null,
  protegidoVault: null,
  guardianMode: null,
  guardianAddress: null,
  guardianVault: null,
};

interface SessionStore extends SessionData {
  hydrated: boolean;
  hydrate: () => Promise<void>;
  update: (patch: Partial<SessionData>) => Promise<void>;
  // H1-CA3: clears this role's local state; the device key and test wallet stay.
  resetRole: () => Promise<void>;
}

export const useSession = create<SessionStore>((set, get) => ({
  ...DEFAULTS,
  hydrated: false,
  async hydrate() {
    const entries = await Promise.all(
      (Object.keys(KEYS) as (keyof SessionData)[]).map(async (k) => [k, await storage.getItem(KEYS[k], DEFAULTS[k])] as const),
    );
    set({ ...(Object.fromEntries(entries) as unknown as SessionData), hydrated: true });
  },
  async update(patch) {
    set(patch);
    await Promise.all(
      (Object.keys(patch) as (keyof SessionData)[]).map((k) => {
        const v = patch[k];
        return v === null || v === undefined ? storage.removeItem(KEYS[k]) : storage.setItem(KEYS[k], v);
      }),
    );
  },
  async resetRole() {
    const role = get().role;
    const cleared: Partial<SessionData> =
      role === "protegido"
        ? { role: null, monederoAddress: null, monederoMode: null, protegidoVault: null, protegidoName: DEFAULTS.protegidoName }
        : { role: null, guardianMode: null, guardianAddress: null, guardianVault: null };
    await get().update(cleared);
  },
}));
