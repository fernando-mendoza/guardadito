// Where a signed action is right now, so a button can say it instead of only spinning.
// One action at a time (the UI blocks the others while one is running). Pure TypeScript.

export type TxStage = "wallet" | "fingerprint" | "sending" | "confirming";

let stage: TxStage | null = null;
const listeners = new Set<() => void>();

export const txProgress = {
  get: (): TxStage | null => stage,
  set(next: TxStage | null) {
    if (next === stage) return;
    stage = next;
    listeners.forEach((l) => l());
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

// Short on purpose: it has to fit in a half-width button next to a spinner.
export function stageLabel(s: TxStage): string {
  return { wallet: "Esperando tu wallet…", fingerprint: "Esperando tu huella…", sending: "Enviando…", confirming: "Confirmando…" }[s];
}
