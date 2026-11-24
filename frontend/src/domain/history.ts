// Vault event -> simple text per role (PRD H12/H19).
import { formatUsd, formatUsdc } from "./money";
import type { Role } from "./request";

export interface HistoryEvent {
  kind: string;
  ts: bigint;
  signature: string;
  data: Record<string, unknown>;
}

export interface HistoryContext {
  name: string; // "Mamá"
  guardian: string;
  monedero: string;
  labelFor: (address: string) => string | undefined;
  requestAmount: (id: bigint) => bigint | undefined;
}

export type HistoryIcon = "create" | "in" | "out" | "contact" | "check" | "close" | "request" | "pause" | "play" | "rules";

const big = (v: unknown): bigint => (typeof v === "bigint" ? v : BigInt(String(v ?? 0)));
const str = (v: unknown): string => String(v ?? "");

export function describeEvent(ev: HistoryEvent, role: Role, ctx: HistoryContext): { icon: HistoryIcon; text: string } {
  const d = ev.data;
  const money = (v: unknown) => (role === "protegido" ? formatUsd(big(v)) : formatUsdc(big(v)));
  const label = (addr: unknown) => d.label ? str(d.label) : ctx.labelFor(str(addr)) ?? "un contacto";
  const dest = (addr: unknown) =>
    str(addr) === ctx.monedero ? (role === "protegido" ? "tu monedero" : "su monedero") : label(addr);
  const reqAmount = () => {
    const a = ctx.requestAmount(big(d.id));
    return a !== undefined ? ` de ${money(a)}` : "";
  };
  const isP = role === "protegido";
  switch (ev.kind) {
    case "VaultCreated":
      return { icon: "create", text: isP ? "Se creó tu guardadito" : `Creaste la bóveda de ${ctx.name}` };
    case "Deposited":
      return {
        icon: "in",
        text: isP
          ? `Recibiste ${money(d.amount)} en tu guardadito`
          : str(d.from) === ctx.guardian
            ? `Depositaste ${money(d.amount)}`
            : `Llegaron ${money(d.amount)} a la bóveda`,
      };
    case "WithdrawnDaily":
      return { icon: "out", text: isP ? `Sacaste ${money(d.amount)} a tu monedero` : `${ctx.name} sacó ${money(d.amount)}` };
    case "ContactAdded":
      return {
        icon: "contact",
        text: d.by_guardian
          ? isP
            ? `Tu hijo/a agregó a ${label(d.address)}`
            : `Agregaste a ${label(d.address)} (de confianza)`
          : isP
            ? `Agregaste a ${label(d.address)}`
            : `${ctx.name} agregó a ${label(d.address)}`,
      };
    case "ContactActivated":
      return { icon: "check", text: isP ? `${label(d.address)} ya está disponible` : `Activaste a ${label(d.address)}` };
    case "ContactCancelled":
      return { icon: "close", text: isP ? `Se quitó a ${label(d.address)}` : `Cancelaste a ${label(d.address)}` };
    case "PaidContact":
      return {
        icon: "out",
        text: isP ? `Le pagaste ${money(d.amount)} a ${label(d.address)}` : `${ctx.name} le pagó ${money(d.amount)} a ${label(d.address)}`,
      };
    case "RequestCreated":
      return {
        icon: "request",
        text: isP ? `Pediste ${money(d.amount)} para ${dest(d.destination)}` : `${ctx.name} pidió ${money(d.amount)} para ${dest(d.destination)}`,
      };
    case "RequestApproved":
      return { icon: "check", text: isP ? `Tu hijo/a aprobó tu solicitud${reqAmount()}` : `Aprobaste la solicitud${reqAmount()}` };
    case "RequestRejected":
      return { icon: "close", text: isP ? `Tu hijo/a no aprobó tu solicitud${reqAmount()}` : `Rechazaste la solicitud${reqAmount()}` };
    case "RequestCancelled":
      return { icon: "close", text: isP ? `Cancelaste tu solicitud${reqAmount()}` : `${ctx.name} canceló su solicitud${reqAmount()}` };
    case "Frozen":
      return { icon: "pause", text: isP ? "Tu guardadito se puso en pausa" : "Congelaste la bóveda" };
    case "Unfrozen":
      return { icon: "play", text: isP ? "Tu guardadito ya no está en pausa" : "Descongelaste la bóveda" };
    case "RulesUpdated":
      return {
        icon: "rules",
        text: isP ? `Ahora puedes sacar hasta ${money(d.daily_cap)} al día` : `Cambiaste las reglas (tope ${money(d.daily_cap)})`,
      };
    default:
      return { icon: "rules", text: ev.kind };
  }
}

export function relativeTime(ts: bigint, now: bigint): string {
  const diff = now - ts;
  if (diff < 60n) return "justo ahora";
  if (diff < 3_600n) return `hace ${diff / 60n} min`;
  if (diff < 86_400n) return `hace ${diff / 3_600n} h`;
  const days = diff / 86_400n;
  return days === 1n ? "hace 1 día" : `hace ${days} días`;
}
