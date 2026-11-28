// T1–T26 (TDD §8.1). Each rule of PRD §7 has allowed and forbidden cases.
import { generateKeyPairSigner } from "@solana/kit";
import { describe, expect, it } from "vitest";

import { localDay, remainingToday, TZ_OFFSET_CDMX } from "../../frontend/src/domain/dailyBudget";
import { ACCOUNT_DISCRIMINATORS, EVENT_DISCRIMINATORS, INSTRUCTION_DISCRIMINATORS, parseEventsFromLogs } from "../../frontend/src/program";
import { client, Harness, IDL, T0, USDC } from "./harness";

const E = {
  Unauthorized: 6000,
  Frozen: 6001,
  DailyCapExceeded: 6002,
  ContactNotActive: 6004,
  ContactAlreadyActive: 6005,
  InvalidDestination: 6006,
  RequestNotPending: 6007,
  InvalidRules: 6009,
  NameTooLong: 6010,
  NotFrozen: 6011,
  AccountNotInitialized: 3012,
};

describe("guardadito", () => {
  it("T1 create_vault válido: campos correctos + el protegido recibe los lamports", async () => {
    const h = await Harness.create({ createVault: false });
    const before = h.lamports(h.protegido.address);
    const res = await h.ok(h.guardian, [h.createVaultIx()]);
    const v = h.vaultState();
    expect(v.guardian).toBe(h.guardian.address);
    expect(v.protegido).toBe(h.protegido.address);
    expect(v.monedero).toBe(h.monedero);
    expect(v.mint).toBe(h.mint);
    expect(v.dailyCap).toBe(50n * USDC);
    expect(v.holdSecs).toBe(120n);
    expect(v.freezeSecs).toBe(300n);
    expect(v.tzOffsetSecs).toBe(TZ_OFFSET_CDMX);
    expect(v.dayIndex).toBe(localDay(T0, TZ_OFFSET_CDMX));
    expect(v.spentToday).toBe(0n);
    expect(v.frozenUntil).toBe(0n);
    expect(v.requestCount).toBe(0n);
    expect(v.name).toBe("Mamá");
    expect(h.lamports(h.protegido.address) - before).toBe(50_000_000n);
    expect(parseEventsFromLogs(res.logs(), client.programId).map((e) => e.name)).toContain("VaultCreated");
  });

  it("T2 create_vault inválido: hold < 60, daily_cap 0, nombre de 25 bytes", async () => {
    const h = await Harness.create({ createVault: false });
    await h.fails(h.guardian, [h.createVaultIx({ holdSecs: 59n })], E.InvalidRules);
    await h.fails(h.guardian, [h.createVaultIx({ dailyCap: 0n })], E.InvalidRules);
    await h.fails(h.guardian, [h.createVaultIx({ freezeSecs: 31n * 86_400n })], E.InvalidRules);
    await h.fails(h.guardian, [h.createVaultIx({ name: "a".repeat(25) })], E.NameTooLong);
  });

  it("T3 deposit: sube el saldo de vault_token", async () => {
    const h = await Harness.create({ deposit: null });
    expect(h.tokenBalance(h.vault)).toBe(0n);
    const res = await h.ok(h.guardian, [h.depositIx(100n * USDC)]);
    expect(h.tokenBalance(h.vault)).toBe(100n * USDC);
    expect(parseEventsFromLogs(res.logs(), client.programId)[0].name).toBe("Deposited");
  });

  it("T4 withdraw_daily ≤ tope: llega al monedero (se crea su ATA)", async () => {
    const h = await Harness.create();
    await h.ok(h.protegido, [h.withdrawIx(20n * USDC)]);
    expect(h.tokenBalance(h.monedero)).toBe(20n * USDC);
    expect(h.tokenBalance(h.vault)).toBe(80n * USDC);
    expect(h.vaultState().spentToday).toBe(20n * USDC);
  });

  it("T5 withdraw_daily que excede lo que queda: DailyCapExceeded", async () => {
    const h = await Harness.create();
    await h.ok(h.protegido, [h.withdrawIx(30n * USDC)]);
    await h.fails(h.protegido, [h.withdrawIx(21n * USDC)], E.DailyCapExceeded);
    await h.ok(h.protegido, [h.withdrawIx(20n * USDC)]);
    expect(remainingToday(h.vaultState(), h.now())).toBe(0n);
  });

  it("T6 el tope se reinicia al cambiar el día local (00:00 CDMX + 1 s)", async () => {
    const h = await Harness.create();
    await h.ok(h.protegido, [h.withdrawIx(50n * USDC)]);
    await h.fails(h.protegido, [h.withdrawIx(1n * USDC)], E.DailyCapExceeded);
    h.setTime(BigInt(Date.UTC(2026, 10, 26, 6, 0, 1) / 1000)); // 26-nov 00:00:01 CDMX
    await h.ok(h.protegido, [h.withdrawIx(50n * USDC)]);
  });

  it("T7 frontera de día: 23:59:59 vs 00:00:00 CDMX son días distintos", async () => {
    const h = await Harness.create();
    const before = BigInt(Date.UTC(2026, 10, 26, 5, 59, 59) / 1000);
    const after = BigInt(Date.UTC(2026, 10, 26, 6, 0, 0) / 1000);
    expect(localDay(before, TZ_OFFSET_CDMX)).not.toBe(localDay(after, TZ_OFFSET_CDMX));
    h.setTime(before);
    await h.ok(h.protegido, [h.withdrawIx(50n * USDC)]);
    await h.fails(h.protegido, [h.withdrawIx(1n * USDC)], E.DailyCapExceeded);
    h.setTime(after);
    await h.ok(h.protegido, [h.withdrawIx(30n * USDC)]);
  });

  it("T8 add_contact → pay_contact inmediato: ContactNotActive", async () => {
    const h = await Harness.create();
    const shop = (await generateKeyPairSigner()).address;
    await h.ok(h.protegido, [h.addContactIx(shop)]);
    expect(h.contactState(shop)!.activeAt).toBe(T0 + 120n);
    await h.fails(h.protegido, [h.payIx(shop, 5n * USDC)], E.ContactNotActive);
  });

  it("T9 warp hold_secs → pay_contact permitido y consume el tope", async () => {
    const h = await Harness.create();
    const shop = (await generateKeyPairSigner()).address;
    await h.ok(h.protegido, [h.addContactIx(shop)]);
    h.warp(120n);
    await h.ok(h.protegido, [h.payIx(shop, 10n * USDC)]);
    expect(h.tokenBalance(shop)).toBe(10n * USDC);
    expect(h.vaultState().spentToday).toBe(10n * USDC);
  });

  it("T10 activate_contact (guardián) → pay_contact permitido", async () => {
    const h = await Harness.create();
    const shop = (await generateKeyPairSigner()).address;
    await h.ok(h.protegido, [h.addContactIx(shop)]);
    await h.ok(h.guardian, [client.activateContact({ guardian: h.guardian.address, vault: h.vault, address: shop })]);
    await h.ok(h.protegido, [h.payIx(shop, 5n * USDC)]);
    await h.fails(h.guardian, [client.activateContact({ guardian: h.guardian.address, vault: h.vault, address: shop })], E.ContactAlreadyActive);
  });

  it("T11 cancel_contact → la renta vuelve a quien la pagó; pay_contact falla", async () => {
    const h = await Harness.create();
    const scam = (await generateKeyPairSigner()).address;
    await h.ok(h.protegido, [h.addContactIx(scam, "Licenciado")]);
    const rent = h.lamports(client.contactPda(h.vault, scam));
    const before = h.lamports(h.protegido.address);
    await h.ok(h.guardian, [client.cancelContact({ guardian: h.guardian.address, vault: h.vault, address: scam, rentPayer: h.protegido.address })]);
    expect(h.contactState(scam)).toBeNull();
    expect(h.lamports(h.protegido.address) - before).toBe(rent);
    h.warp(200n);
    await h.fails(h.protegido, [h.payIx(scam, 1n * USDC)], E.AccountNotInitialized);
  });

  it("T12 add_contact_trusted → pay_contact inmediato permitido", async () => {
    const h = await Harness.create();
    const doctor = (await generateKeyPairSigner()).address;
    await h.ok(h.guardian, [h.addTrustedIx(doctor)]);
    expect(h.contactState(doctor)!.addedBy).toBe("guardian");
    await h.ok(h.protegido, [h.payIx(doctor, 15n * USDC)]);
    expect(h.tokenBalance(doctor)).toBe(15n * USDC);
  });

  it("T13 create_request al monedero → approve: transfiere y spent_today sin cambios", async () => {
    const h = await Harness.create();
    await h.ok(h.protegido, [h.withdrawIx(10n * USDC)]);
    const { id, ix } = h.requestIx(h.monedero, 60n * USDC, false);
    await h.ok(h.protegido, [ix]);
    expect(h.requestState(id).status).toBe("pending");
    await h.ok(h.guardian, [h.approveIx(id, h.monedero, false)]);
    expect(h.requestState(id).status).toBe("approved");
    expect(h.tokenBalance(h.monedero)).toBe(70n * USDC);
    expect(h.vaultState().spentToday).toBe(10n * USDC);
  });

  it("T14 create_request a contacto en espera: ContactNotActive", async () => {
    const h = await Harness.create();
    const shop = (await generateKeyPairSigner()).address;
    await h.ok(h.protegido, [h.addContactIx(shop)]);
    await h.fails(h.protegido, [h.requestIx(shop, 5n * USDC, true).ix], E.ContactNotActive);
    await h.fails(h.protegido, [h.requestIx(shop, 5n * USDC, false).ix], E.ContactNotActive);
  });

  it("T15 reject_request → approve: RequestNotPending", async () => {
    const h = await Harness.create();
    const { id, ix } = h.requestIx(h.monedero, 5n * USDC, false);
    await h.ok(h.protegido, [ix]);
    await h.ok(h.guardian, [client.rejectRequest({ guardian: h.guardian.address, vault: h.vault, requestId: id })]);
    expect(h.requestState(id).status).toBe("rejected");
    await h.fails(h.guardian, [h.approveIx(id, h.monedero, false)], E.RequestNotPending);
  });

  it("T16 cancel_request (protegido) → approve: RequestNotPending", async () => {
    const h = await Harness.create();
    const { id, ix } = h.requestIx(h.monedero, 5n * USDC, false);
    await h.ok(h.protegido, [ix]);
    await h.ok(h.protegido, [client.cancelRequest({ protegido: h.protegido.address, vault: h.vault, requestId: id })]);
    expect(h.requestState(id).status).toBe("cancelled");
    await h.fails(h.guardian, [h.approveIx(id, h.monedero, false)], E.RequestNotPending);
  });

  it("T17 freeze → withdraw / pay / approve: Frozen (los tres)", async () => {
    const h = await Harness.create();
    const doctor = (await generateKeyPairSigner()).address;
    await h.ok(h.guardian, [h.addTrustedIx(doctor)]);
    const { id, ix } = h.requestIx(h.monedero, 5n * USDC, false);
    await h.ok(h.protegido, [ix]);
    await h.ok(h.guardian, [client.freeze({ guardian: h.guardian.address, vault: h.vault })]);
    expect(h.vaultState().frozenUntil).toBe(T0 + 300n);
    await h.fails(h.protegido, [h.withdrawIx(1n * USDC)], E.Frozen);
    await h.fails(h.protegido, [h.payIx(doctor, 1n * USDC)], E.Frozen);
    await h.fails(h.guardian, [h.approveIx(id, h.monedero, false)], E.Frozen);
  });

  it("T18 freeze → deposit / add_contact / create_request permitidos", async () => {
    const h = await Harness.create();
    await h.ok(h.guardian, [client.freeze({ guardian: h.guardian.address, vault: h.vault })]);
    await h.ok(h.guardian, [h.depositIx(5n * USDC)]);
    await h.ok(h.protegido, [h.addContactIx((await generateKeyPairSigner()).address)]);
    await h.ok(h.protegido, [h.requestIx(h.monedero, 5n * USDC, false).ix]);
    expect(h.tokenBalance(h.vault)).toBe(105n * USDC);
  });

  it("T19 freeze → warp freeze_secs: withdraw permitido (se vence solo)", async () => {
    const h = await Harness.create();
    await h.ok(h.guardian, [client.freeze({ guardian: h.guardian.address, vault: h.vault })]);
    h.warp(299n);
    await h.fails(h.protegido, [h.withdrawIx(1n * USDC)], E.Frozen);
    h.warp(1n);
    await h.ok(h.protegido, [h.withdrawIx(1n * USDC)]);
  });

  it("T20 unfreeze permitido de inmediato; unfreeze sin congelar: NotFrozen", async () => {
    const h = await Harness.create();
    await h.fails(h.guardian, [client.unfreeze({ guardian: h.guardian.address, vault: h.vault })], E.NotFrozen);
    await h.ok(h.guardian, [client.freeze({ guardian: h.guardian.address, vault: h.vault })]);
    await h.ok(h.guardian, [client.unfreeze({ guardian: h.guardian.address, vault: h.vault })]);
    expect(h.vaultState().frozenUntil).toBe(0n);
    await h.ok(h.protegido, [h.withdrawIx(1n * USDC)]);
  });

  it("T21 R6: el guardián intenta withdraw_daily / pay_contact firmando él: Unauthorized", async () => {
    const h = await Harness.create();
    const doctor = (await generateKeyPairSigner()).address;
    await h.ok(h.guardian, [h.addTrustedIx(doctor)]);
    await h.fails(h.guardian, [h.withdrawIx(1n * USDC, h.guardian.address)], E.Unauthorized);
    await h.fails(h.guardian, [h.payIx(doctor, 1n * USDC, h.guardian.address)], E.Unauthorized);
  });

  it("T22 R6: approve con un destination distinto al de la solicitud: error de constraint", async () => {
    const h = await Harness.create();
    const { id, ix } = h.requestIx(h.monedero, 5n * USDC, false);
    await h.ok(h.protegido, [ix]);
    await h.fails(h.guardian, [h.approveIx(id, h.guardian.address, false)], E.InvalidDestination);
    await h.fails(h.guardian, [h.approveIx(id, h.stranger.address, false)], E.InvalidDestination);
    expect(h.requestState(id).status).toBe("pending");
  });

  it("T23 un tercero intenta freeze / approve / update_rules: Unauthorized", async () => {
    const h = await Harness.create();
    const { id, ix } = h.requestIx(h.monedero, 5n * USDC, false);
    await h.ok(h.protegido, [ix]);
    const s = h.stranger.address;
    await h.fails(h.stranger, [client.freeze({ guardian: s, vault: h.vault })], E.Unauthorized);
    await h.fails(h.stranger, [h.approveIx(id, h.monedero, false, s)], E.Unauthorized);
    await h.fails(h.stranger, [client.updateRules({ guardian: s, vault: h.vault, dailyCap: 1n, holdSecs: 60n, freezeSecs: 60n })], E.Unauthorized);
  });

  it("T24 update_rules fuera de rango: InvalidRules; dentro de rango: OK", async () => {
    const h = await Harness.create();
    const g = h.guardian.address;
    await h.fails(h.guardian, [client.updateRules({ guardian: g, vault: h.vault, dailyCap: 0n, holdSecs: 120n, freezeSecs: 300n })], E.InvalidRules);
    await h.fails(h.guardian, [client.updateRules({ guardian: g, vault: h.vault, dailyCap: 1n, holdSecs: 30n * 86_400n + 1n, freezeSecs: 300n })], E.InvalidRules);
    await h.ok(h.guardian, [client.updateRules({ guardian: g, vault: h.vault, dailyCap: 20n * USDC, holdSecs: 86_400n, freezeSecs: 7n * 86_400n })]);
    const v = h.vaultState();
    expect([v.dailyCap, v.holdSecs, v.freezeSecs]).toEqual([20n * USDC, 86_400n, 7n * 86_400n]);
  });

  it("T25 aprobar una solicitud a un contacto que se canceló después: ContactNotActive", async () => {
    const h = await Harness.create();
    const shop = (await generateKeyPairSigner()).address;
    await h.ok(h.guardian, [h.addTrustedIx(shop, "Farmacia")]);
    const { id, ix } = h.requestIx(shop, 50n * USDC, true);
    await h.ok(h.protegido, [ix]);
    await h.ok(h.guardian, [client.cancelContact({ guardian: h.guardian.address, vault: h.vault, address: shop, rentPayer: h.guardian.address })]);
    await h.fails(h.guardian, [h.approveIx(id, shop, false)], E.ContactNotActive);
  });

  it("T26 discriminadores en TS = IDL (instrucciones, cuentas y eventos)", () => {
    for (const ix of IDL.instructions) {
      expect(Array.from(INSTRUCTION_DISCRIMINATORS[ix.name as keyof typeof INSTRUCTION_DISCRIMINATORS])).toEqual(ix.discriminator);
    }
    for (const acc of IDL.accounts) {
      expect(Array.from(ACCOUNT_DISCRIMINATORS[acc.name as keyof typeof ACCOUNT_DISCRIMINATORS])).toEqual(acc.discriminator);
    }
    expect(IDL.events.length).toBe(Object.keys(EVENT_DISCRIMINATORS).length);
    for (const ev of IDL.events) expect(Array.from(EVENT_DISCRIMINATORS[ev.name])).toEqual(ev.discriminator);
  });

  it("Demo PRD §9 completa (Farmacia aprobada con $50)", async () => {
    const h = await Harness.create({ createVault: false });
    await h.ok(h.guardian, [h.createVaultIx({ dailyCap: 20n * USDC })]);
    await h.ok(h.guardian, [h.depositIx(100n * USDC)]);
    await h.ok(h.protegido, [h.withdrawIx(20n * USDC)]);
    const farmacia = (await generateKeyPairSigner()).address;
    await h.ok(h.protegido, [h.addContactIx(farmacia, "Farmacia")]);
    await h.ok(h.guardian, [client.activateContact({ guardian: h.guardian.address, vault: h.vault, address: farmacia })]);
    const { id, ix } = h.requestIx(farmacia, 50n * USDC, true);
    await h.ok(h.protegido, [ix]);
    await h.ok(h.guardian, [h.approveIx(id, farmacia, true)]);
    expect(h.tokenBalance(farmacia)).toBe(50n * USDC);
    expect(h.tokenBalance(h.vault)).toBe(30n * USDC);
  });
});
