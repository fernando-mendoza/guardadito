// Revisión de seguridad: ataques que el programa debe rechazar (S1–S6) y lo que la app no debe
// creer de la cadena (H1, H2).
import { generateKeyPairSigner, lamports } from "@solana/kit";
import { describe, expect, it } from "vitest";

import type { VaultState } from "../../frontend/src/application/ports";
import { findProtegidoVault } from "../../frontend/src/application/usecases/findProtegidoVault";
import { decodeVault, parseEventsFromLogs } from "../../frontend/src/program";
import { client, Harness, USDC } from "./harness";

const E = { Unauthorized: 6000, DailyCapExceeded: 6002, ContactNotActive: 6004, InvalidDestination: 6006 };

async function funded(h: Harness) {
  const kp = await generateKeyPairSigner();
  h.svm.airdrop(kp.address, lamports(10_000_000_000n));
  return kp;
}

describe("seguridad: ataques rechazados", () => {
  it("S1 el tope diario es uno solo para retiros y pagos a contactos", async () => {
    const h = await Harness.create();
    const doctor = (await generateKeyPairSigner()).address;
    await h.ok(h.guardian, [h.addTrustedIx(doctor)]);
    await h.ok(h.protegido, [h.withdrawIx(30n * USDC)]);
    await h.fails(h.protegido, [h.payIx(doctor, 21n * USDC)], E.DailyCapExceeded);
    await h.ok(h.protegido, [h.payIx(doctor, 20n * USDC)]);
    await h.fails(h.protegido, [h.withdrawIx(1n)], E.DailyCapExceeded);
  });

  it("S2 la llave del protegido no puede mandar el retiro a otro monedero", async () => {
    const h = await Harness.create();
    const ladron = (await generateKeyPairSigner()).address;
    const ix = client.withdrawDaily({ protegido: h.protegido.address, vault: h.vault, mint: h.mint, monedero: ladron, amount: USDC });
    await h.fails(h.protegido, [ix], E.InvalidDestination);
  });

  it("S3 un contacto de OTRA bóveda no sirve para pagar ni para pedir desde esta", async () => {
    const h = await Harness.create();
    const atacante = await funded(h);
    const destino = (await generateKeyPairSigner()).address;
    // Bóveda del atacante con el mismo protegido, y un contacto "de confianza" ahí.
    const suBoveda = client.vaultPda(atacante.address, h.protegido.address);
    await h.ok(atacante, [h.createVaultIx({ guardian: atacante.address, fundingLamports: 0n })]);
    await h.ok(atacante, [client.addContactTrusted({ guardian: atacante.address, vault: suBoveda, address: destino, label: "x" })]);
    // En la bóveda real ese contacto no existe.
    const res = await h.send(h.protegido, [h.payIx(destino, USDC)]);
    expect(res.constructor.name).toBe("FailedTransactionMetadata");
    expect(h.tokenBalance(destino)).toBe(0n);
    expect(h.tokenBalance(h.vault)).toBe(100n * USDC);
  });

  it("S4 un tercero no puede activar ni cancelar contactos, ni rechazar o cancelar solicitudes", async () => {
    const h = await Harness.create();
    const farmacia = (await generateKeyPairSigner()).address;
    await h.ok(h.protegido, [h.addContactIx(farmacia)]);
    const { id, ix } = h.requestIx(h.monedero, 10n * USDC, false);
    await h.ok(h.protegido, [ix]);
    const s = h.stranger.address;
    await h.fails(h.stranger, [client.activateContact({ guardian: s, vault: h.vault, address: farmacia })], E.Unauthorized);
    await h.fails(h.stranger, [client.cancelContact({ guardian: s, vault: h.vault, address: farmacia, rentPayer: h.protegido.address })], E.Unauthorized);
    await h.fails(h.stranger, [client.rejectRequest({ guardian: s, vault: h.vault, requestId: id })], E.Unauthorized);
    await h.fails(h.stranger, [client.cancelRequest({ protegido: s, vault: h.vault, requestId: id })], E.Unauthorized);
    // El protegido tampoco puede saltarse la espera activando su propio contacto.
    await h.fails(h.protegido, [client.activateContact({ guardian: h.protegido.address, vault: h.vault, address: farmacia })], E.Unauthorized);
  });

  it("S5 el protegido no puede registrar como contacto al guardián, al monedero, a sí mismo ni a la bóveda", async () => {
    const h = await Harness.create();
    for (const a of [h.guardian.address, h.monedero, h.protegido.address, h.vault]) {
      await h.fails(h.protegido, [h.addContactIx(a)], E.InvalidDestination);
    }
  });

  it("S6 una solicitud aprobada no se puede cobrar dos veces", async () => {
    const h = await Harness.create();
    const { id, ix } = h.requestIx(h.monedero, 60n * USDC, false);
    await h.ok(h.protegido, [ix]);
    await h.ok(h.guardian, [h.approveIx(id, h.monedero, false)]);
    const again = await h.send(h.guardian, [h.approveIx(id, h.monedero, false)]);
    expect(again.constructor.name).toBe("FailedTransactionMetadata");
    expect(h.tokenBalance(h.monedero)).toBe(60n * USDC);
  });
});

describe("seguridad: la app no confía en lo que cualquiera puede escribir", () => {
  it("H1 una bóveda creada después a nombre del protegido no reemplaza a la emparejada", async () => {
    const h = await Harness.create();
    const atacante = await funded(h);
    const falsa = client.vaultPda(atacante.address, h.protegido.address);
    // Se puede crear sin la firma del protegido, con el mismo nombre.
    await h.ok(atacante, [h.createVaultIx({ guardian: atacante.address, name: "Mamá", fundingLamports: 0n })]);
    expect(decodeVault(new Uint8Array(h.account(falsa)!.data)).protegido).toBe(h.protegido.address);

    const state = (address: string) => ({ address, ...decodeVault(new Uint8Array(h.account(address)!.data)), balance: 0n }) as unknown as VaultState;
    let scan = h.vault;
    let pinned: string | null = null;
    const deps = {
      reader: { get: async (a: string) => state(a), findByProtegido: async () => state(scan) },
      pin: { get: () => pinned, set: async (v: string) => void (pinned = v) },
    };
    // Al emparejar solo existe la real: se queda fijada.
    expect((await findProtegidoVault(deps, h.protegido.address))!.address).toBe(h.vault);
    // Después el escaneo devuelve primero la falsa: la app sigue en la real.
    scan = falsa;
    expect((await findProtegidoVault(deps, h.protegido.address))!.address).toBe(h.vault);
    // Una lectura que no encuentra la fijada no abre la puerta a la falsa.
    const get = deps.reader.get;
    deps.reader.get = async () => null as unknown as VaultState;
    await expect(findProtegidoVault(deps, h.protegido.address)).rejects.toThrow();
    expect(pinned).toBe(h.vault);
    deps.reader.get = get;
    // Una bóveda fijada que no es de esta llave (otra llave en el teléfono) no se usa.
    pinned = falsa;
    scan = h.vault;
    const otra = (await generateKeyPairSigner()).address;
    deps.reader.get = async (a: string) => ({ ...state(a), protegido: otra }) as VaultState;
    expect((await findProtegidoVault(deps, h.protegido.address))!.address).toBe(h.vault);
  });

  it("H2 el historial ignora eventos escritos por otro programa", async () => {
    const h = await Harness.create({ deposit: null });
    const res = await h.ok(h.guardian, [h.depositIx(5n * USDC)]);
    const logs = res.logs();
    expect(parseEventsFromLogs(logs, client.programId).map((e) => e.name)).toEqual(["Deposited"]);
    const linea = logs.find((l) => l.startsWith("Program data: "))!;
    const ajeno = (await generateKeyPairSigner()).address;
    // La misma línea, escrita por un programa ajeno: sola, y después de llamar al nuestro.
    expect(parseEventsFromLogs([`Program ${ajeno} invoke [1]`, linea, `Program ${ajeno} success`], client.programId)).toEqual([]);
    const anidado = [`Program ${ajeno} invoke [1]`, `Program ${client.programId} invoke [2]`, `Program ${client.programId} success`, linea, `Program ${ajeno} success`];
    expect(parseEventsFromLogs(anidado, client.programId)).toEqual([]);
  });

  it("H3 el texto que escribe un programa no abre ni cierra marcos al leer el historial", async () => {
    const h = await Harness.create({ deposit: null });
    const logs = (await h.ok(h.guardian, [h.depositIx(5n * USDC)])).logs();
    const linea = logs.find((l) => l.startsWith("Program data: "))!;
    const id = client.programId;
    const ajeno = (await generateKeyPairSigner()).address;
    // Un "Program log: success" dentro de nuestro programa no esconde el evento real.
    expect(parseEventsFromLogs([`Program ${id} invoke [1]`, "Program log: success", linea, `Program ${id} success`], id).map((e) => e.name)).toEqual(["Deposited"]);
    // Un "Program log: invoke [1]" tampoco lo esconde.
    expect(parseEventsFromLogs([`Program ${id} invoke [1]`, "Program log: invoke [1]", linea, `Program ${id} success`], id).map((e) => e.name)).toEqual(["Deposited"]);
    // Y un programa ajeno no consigue que su línea cuente escribiendo texto con nuestra dirección.
    const falso = [`Program ${ajeno} invoke [1]`, `Program log: Program ${id} invoke [2]`, linea, `Program ${ajeno} success`];
    expect(parseEventsFromLogs(falso, id)).toEqual([]);
  });
});
