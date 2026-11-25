// Program error code -> message per role (TDD §4.5). Pure: string parsing only.
export type Role = "guardian" | "protegido";

export class UserError extends Error {
  userMessage: string;
  constructor(userMessage: string) {
    super(userMessage);
    this.userMessage = userMessage;
  }
}

type ErrorEntry = { code: string; protegido: string; guardian: string };

export const PROGRAM_ERRORS: Record<number, ErrorEntry> = {
  6000: { code: "Unauthorized", protegido: "Esta acción no es tuya.", guardian: "Esta wallet no es la guardiana de esta bóveda." },
  6001: { code: "Frozen", protegido: "Tu guardadito está en pausa.", guardian: "La bóveda está congelada. Descongélala primero." },
  6002: {
    code: "DailyCapExceeded",
    protegido: "Eso pasa de lo que puedes sacar hoy. Pide más a tu hijo/a.",
    guardian: "Excede el tope diario.",
  },
  6003: { code: "ZeroAmount", protegido: "Escribe un monto.", guardian: "Escribe un monto." },
  6004: { code: "ContactNotActive", protegido: "Ese contacto todavía está en espera.", guardian: "El contacto no está activo." },
  6005: { code: "ContactAlreadyActive", protegido: "Ese contacto ya está disponible.", guardian: "Ese contacto ya está activo." },
  6006: { code: "InvalidDestination", protegido: "Esa dirección no se puede usar.", guardian: "Destino inválido." },
  6007: { code: "RequestNotPending", protegido: "Esa solicitud ya se resolvió.", guardian: "Esa solicitud ya se resolvió." },
  6008: { code: "InsufficientFunds", protegido: "No hay suficiente guardado.", guardian: "La bóveda no tiene saldo suficiente." },
  6009: { code: "InvalidRules", protegido: "Algo salió mal. Intenta de nuevo.", guardian: "Revisa los valores: fuera de rango." },
  6010: { code: "NameTooLong", protegido: "El nombre es muy largo.", guardian: "El nombre es muy largo." },
  6011: { code: "NotFrozen", protegido: "Tu guardadito no está en pausa.", guardian: "La bóveda no está congelada." },
  6012: { code: "MathOverflow", protegido: "Algo salió mal. Intenta de nuevo.", guardian: "Algo salió mal. Intenta de nuevo." },
};

export const LOW_FEE_MESSAGE: Record<Role, string> = {
  protegido: "Pídele a tu hijo/a que recargue tu saldo para comisiones.",
  guardian: "Te falta SOL de devnet para la comisión.",
};

export const GENERIC_ERROR = "Algo salió mal. Intenta de nuevo.";

export function messageForCode(code: number, role: Role): string {
  return PROGRAM_ERRORS[code]?.[role] ?? GENERIC_ERROR;
}

export function isNetworkError(e: unknown): boolean {
  const msg = e instanceof Error ? e.message : String(e ?? "");
  return /network request failed|failed to fetch|fetch failed|networkerror|timed? ?out|ECONN|ENOTFOUND|load failed/i.test(msg);
}

export function extractProgramErrorCode(text: string): number | null {
  const byNumber = /Error Number: (\d+)/.exec(text);
  if (byNumber) return Number(byNumber[1]);
  const custom = /"Custom":\s?(\d+)/.exec(text);
  if (custom) return Number(custom[1]);
  const hex = /custom program error: 0x([0-9a-f]+)/i.exec(text);
  if (hex) return parseInt(hex[1], 16);
  return null;
}

export function translateError(e: unknown, role: Role): string {
  if (e instanceof UserError) return e.userMessage;
  const text = e instanceof Error ? `${e.message}` : String(e ?? "");
  const code = extractProgramErrorCode(text);
  if (code !== null && code >= 6000) return messageForCode(code, role);
  // Before the "cancel" check below: a session that died is not the user cancelling.
  if (/CancellationException|ERROR_SESSION_CLOSED|ERROR_SESSION_TIMEOUT/i.test(text)) {
    return "La wallet se cerró antes de firmar. Intenta de nuevo.";
  }
  if (/cancel|declined|rejected by user|user rejected|ERROR_AUTHORIZATION_FAILED|not authorized|authorization request (failed|declined)|request declined/i.test(text)) {
    return role === "guardian" ? "Cancelaste la firma." : "No confirmaste con tu huella. Intenta de nuevo.";
  }
  if (/insufficient lamports|no record of a prior credit|prior credit|insufficient funds for (fee|rent)|InsufficientFundsForRent/i.test(text)) {
    return LOW_FEE_MESSAGE[role];
  }
  if (code === 1) return role === "guardian" ? "No tienes suficientes USDC." : "No hay suficiente dinero en tu monedero.";
  if (/ERROR_WALLET_NOT_FOUND|no wallet|Found no installed wallet/i.test(text)) {
    return "No encontramos una wallet compatible en este teléfono.";
  }
  if (/\b429\b|too many requests/i.test(text)) return "La red está ocupada. Espera unos segundos e intenta de nuevo.";
  if (isNetworkError(e)) return "Sin conexión. Intenta de nuevo.";
  if (/blockhash not found|block height exceeded|expired/i.test(text)) return "Tardó demasiado. Intenta de nuevo.";
  return GENERIC_ERROR;
}

// Raw detail of an unknown error, for the development console only (never shown to the user).
export function describeError(e: unknown): string {
  if (e === null || typeof e !== "object") return String(e);
  const err = e as { name?: string; code?: unknown; message?: string; data?: unknown; logs?: string[] };
  const parts = [`${err.name ?? "Error"}`, err.code !== undefined ? `code=${String(err.code)}` : "", err.message ?? ""];
  if (err.data !== undefined) parts.push(`data=${JSON.stringify(err.data)}`);
  if (err.logs?.length) parts.push(`logs=${err.logs.join(" | ")}`);
  return parts.filter(Boolean).join(" · ");
}
