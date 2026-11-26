// Where a signed action is right now, so a button can say it instead of only spinning.
// One action at a time (the UI blocks the others while one is running). Pure TypeScript.

export type TxStage = "preparing" | "wallet" | "fingerprint" | "sending" | "confirming";

let stage: TxStage | null = null;
// The request the action is waiting on is held back by the RPC's rate limit (rateLimit.ts).
let busy = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

// Short on purpose: it has to fit in a half-width button next to a spinner.
export function stageLabel(s: TxStage): string {
  return { preparing: "Preparando…", wallet: "Esperando tu wallet…", fingerprint: "Esperando tu huella…", sending: "Enviando…", confirming: "Confirmando…" }[s];
}

export const BUSY_LABEL = "Red ocupada, espera…";

export const txProgress = {
  get: (): TxStage | null => stage,
  set(next: TxStage | null) {
    if (next === stage) return;
    stage = next;
    if (next === null) busy = false;
    emit();
  },
  setBusy(next: boolean) {
    if (next === busy) return;
    busy = next;
    if (stage !== null) emit();
  },
  // What the button shows. While the person is in the wallet or at the fingerprint prompt, that
  // is what the app is waiting for, whatever the network does.
  label(): string | null {
    if (stage === null) return null;
    return busy && stage !== "wallet" && stage !== "fingerprint" ? BUSY_LABEL : stageLabel(stage);
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
