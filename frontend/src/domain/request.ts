export type RequestStatus = "pending" | "approved" | "rejected" | "cancelled";
export type Role = "guardian" | "protegido";

export const REQUEST_STATUS_BY_CODE: RequestStatus[] = ["pending", "approved", "rejected", "cancelled"];

export function requestStatusLabel(status: RequestStatus, role: Role): string {
  if (role === "protegido") {
    return {
      pending: "Esperando a tu hijo/a",
      approved: "Aprobada y pagada",
      rejected: "No aprobada",
      cancelled: "Cancelada",
    }[status];
  }
  return { pending: "Pendiente", approved: "Aprobada", rejected: "Rechazada", cancelled: "Cancelada" }[status];
}

export function canCancelRequest(status: RequestStatus): boolean {
  return status === "pending";
}

// --- What the protegido is told when the guardian answers ---

export type AnsweredRequest = { id: bigint; status: RequestStatus; amount: bigint; destination: string; resolvedAt: bigint };
export type RequestOutcome = AnsweredRequest & { status: "approved" | "rejected" };

const OUTCOME_WINDOW_SECS = 86_400n;

// Answers of the last 24 h that the protegido has not acknowledged yet, newest first.
// A request she cancelled herself is not news to her.
export function unseenOutcomes(requests: AnsweredRequest[], seenIds: string[], now: bigint): RequestOutcome[] {
  const seen = new Set(seenIds);
  return requests
    .filter((r): r is RequestOutcome => r.status === "approved" || r.status === "rejected")
    .filter((r) => !seen.has(r.id.toString()) && now - r.resolvedAt <= OUTCOME_WINDOW_SECS)
    .sort((a, b) => Number(b.resolvedAt - a.resolvedAt));
}

// `amount` comes formatted ("$5.00"); `contactLabel` is null when the money went to her own monedero.
export function outcomeMessage(status: "approved" | "rejected", amount: string, contactLabel: string | null): { title: string; text: string } {
  if (status === "approved") {
    return {
      title: "Tu hijo/a aprobó tu solicitud",
      text: contactLabel ? `Ya se le pagaron ${amount} a ${contactLabel}.` : `Ya tienes ${amount} en tu monedero.`,
    };
  }
  return {
    title: "Tu hijo/a no aprobó tu solicitud",
    text: `Pedías ${amount} para ${contactLabel ?? "tu monedero"}. No se movió dinero.`,
  };
}
