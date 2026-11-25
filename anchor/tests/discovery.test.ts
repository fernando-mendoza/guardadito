// Reading accounts by address instead of scanning the program (docs/rpc.md).
import { describe, expect, it } from "vitest";

import { createKeyCache, requestIdsToRead } from "../../frontend/src/infrastructure/solana/discovery";
import { outcomeMessage, unseenOutcomes, type AnsweredRequest } from "../../frontend/src/domain/request";

describe("lista de direcciones conocidas", () => {
  it("recuerda la lista hasta que caduca", () => {
    let t = 0;
    const cache = createKeyCache(1_000, () => t);
    expect(cache.get("v")).toBeNull();
    cache.set("v", ["a", "b"]);
    t = 1_000;
    expect(cache.get("v")).toEqual(["a", "b"]);
    t = 1_001;
    expect(cache.get("v")).toBeNull();
  });

  it("agrega una dirección nueva sin duplicarla", () => {
    const cache = createKeyCache(1_000, () => 0);
    cache.set("v", ["a"]);
    cache.add("v", "b");
    cache.add("v", "b");
    expect(cache.get("v")).toEqual(["a", "b"]);
  });

  it("recuerda una lista vacía: sin contactos también es una respuesta", () => {
    const cache = createKeyCache(1_000, () => 0);
    cache.set("v", []);
    expect(cache.get("v")).toEqual([]);
    cache.add("v", "a");
    expect(cache.get("v")).toEqual(["a"]);
  });

  it("no inventa una lista al agregar si no hay una vigente", () => {
    let t = 0;
    const cache = createKeyCache(1_000, () => t);
    cache.add("v", "a");
    expect(cache.get("v")).toBeNull();
    cache.set("v", ["a"]);
    t = 5_000;
    cache.add("v", "b");
    expect(cache.get("v")).toBeNull();
  });

  it("no comparte el arreglo con quien lo guardó", () => {
    const cache = createKeyCache(1_000, () => 0);
    const mine = ["a"];
    cache.set("v", mine);
    cache.add("v", "b");
    expect(mine).toEqual(["a"]);
  });

  it("clear obliga a buscar de nuevo", () => {
    const cache = createKeyCache(1_000, () => 0);
    cache.set("v", ["a"]);
    cache.clear();
    expect(cache.get("v")).toBeNull();
  });
});

describe("solicitudes a leer por id", () => {
  it("la primera vez pide las dos primeras", () => {
    expect(requestIdsToRead(0n)).toEqual([0n, 1n]);
  });

  it("pide todas las conocidas más un margen", () => {
    expect(requestIdsToRead(3n)).toEqual([0n, 1n, 2n, 3n, 4n]);
  });

  it("si no caben en una llamada, se queda con las más recientes", () => {
    const ids = requestIdsToRead(200n);
    expect(ids).toHaveLength(99);
    expect(ids[0]).toBe(103n);
    expect(ids[98]).toBe(201n);
  });
});

describe("aviso a la mamá cuando el hijo responde", () => {
  const NOW = 1_000_000n;
  const req = (id: bigint, status: AnsweredRequest["status"], resolvedAt: bigint): AnsweredRequest => ({ id, status, amount: 5_000_000n, destination: "dest", resolvedAt });

  it("avisa de lo aprobado y lo rechazado, lo más reciente primero", () => {
    const out = unseenOutcomes([req(0n, "approved", NOW - 100n), req(1n, "rejected", NOW - 10n)], [], NOW);
    expect(out.map((o) => o.id)).toEqual([1n, 0n]);
  });

  it("no avisa de lo pendiente ni de lo que ella canceló", () => {
    expect(unseenOutcomes([req(0n, "pending", 0n), req(1n, "cancelled", NOW - 10n)], [], NOW)).toEqual([]);
  });

  it("no repite lo que ya vio", () => {
    expect(unseenOutcomes([req(0n, "approved", NOW - 10n)], ["0"], NOW)).toEqual([]);
  });

  it("no avisa de respuestas de hace más de un día", () => {
    expect(unseenOutcomes([req(0n, "approved", NOW - 86_401n)], [], NOW)).toEqual([]);
    expect(unseenOutcomes([req(0n, "approved", NOW - 86_400n)], [], NOW)).toHaveLength(1);
  });

  it("dice a dónde llegó el dinero", () => {
    expect(outcomeMessage("approved", "$5.00", "Farmacia")).toEqual({ title: "Tu hijo/a aprobó tu solicitud", text: "Ya se le pagaron $5.00 a Farmacia." });
    expect(outcomeMessage("approved", "$5.00", null).text).toBe("Ya tienes $5.00 en tu monedero.");
  });

  it("al rechazar aclara que no se movió dinero", () => {
    const m = outcomeMessage("rejected", "$5.00", null);
    expect(m.title).toBe("Tu hijo/a no aprobó tu solicitud");
    expect(m.text).toBe("Pedías $5.00 para tu monedero. No se movió dinero.");
  });
});
