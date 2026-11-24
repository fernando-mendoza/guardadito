export type RequestStatus = "pending" | "approved" | "rejected" | "cancelled";
export type Role = "guardian" | "protegido";

export const REQUEST_STATUS_BY_CODE: RequestStatus[] = ["pending", "approved", "rejected", "cancelled"];

export function requestStatusLabel(status: RequestStatus, role: Role): string {
  if (role === "protegido") {
    return {
      pending: "Esperando a tu hijo/a",
      approved: "Aprobada",
      rejected: "Rechazada",
      cancelled: "Cancelada",
    }[status];
  }
  return { pending: "Pendiente", approved: "Aprobada", rejected: "Rechazada", cancelled: "Cancelada" }[status];
}

export function canCancelRequest(status: RequestStatus): boolean {
  return status === "pending";
}
