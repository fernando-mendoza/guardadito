# Guardadito — Technical Design Document (TDD)

- **Versión:** 1.0 (2026-11-23)
- **Documento hermano:** `PRD.md`. Las historias H# y las reglas R# vienen de ahí.

Regla para el agente constructor:
- Este documento define **qué** construir y **con qué contratos**.
- Si una API de una librería no coincide con lo escrito aquí (las librerías cambian), **manda la documentación oficial enlazada en §12**. Adapta el código, conserva el contrato y anota el cambio en `docs/DECISIONS.md`.

---

## 0. Cómo quedó construido (leer primero)

Este documento es el **diseño original** (23-nov-2026). La app que está en el repo cumple los contratos de las secciones 4 a 9, pero se apartó del diseño en los puntos de esta tabla. **Donde esta tabla y el resto del documento no coinciden, manda esta tabla y el código.**

| Tema | El diseño decía | Cómo quedó |
|---|---|---|
| Punto de partida | Crear el proyecto con la plantilla `expo-kit-anchor` de Solana Mobile | **No se creó con la plantilla.** Es un proyecto Expo propio al que se le agregaron las librerías oficiales de Mobile Wallet Adapter |
| Wallet del guardián | `@wallet-ui/react-native-kit` (camino `@solana/kit`) | `@solana-mobile/mobile-wallet-adapter-protocol` y `-protocol-web3js` 3.0.2, con `@solana/web3.js` 1.x. Detalle en `docs/wallet-mwa.md` |
| Cliente del programa | Generado con Codama desde el IDL | Escrito a mano en `frontend/src/program/`. Un test compara sus discriminadores contra el IDL |
| Carpetas | App en la raíz (`app/`, `src/`) | App en `frontend/` (`frontend/app/`, `frontend/src/`); programa en `anchor/` |
| Pruebas | `jest-expo` para la app y vitest para el programa | Todo en `anchor/tests` con vitest + LiteSVM: el programa y el código puro de la app. Sin jest |
| Polyfills | `react-native-quick-crypto` + nitro modules | No hacen falta con `@solana/web3.js` 1.x. Se usan `react-native-get-random-values`, `buffer` y `web-streams-polyfill` |
| Monedero de la mamá | Wallet que administra Pollar, con login de Google | El adaptador de Pollar está en `frontend/src/infrastructure/pollar/` y se activa con `EXPO_PUBLIC_POLLAR_API_KEY`. **Sin esa llave, que es como se probó en teléfonos, el monedero es la llave del dispositivo** (plan B de §10.2). El camino con Pollar no está probado en teléfono |
| Wallet de prueba | No existía | Llave de devnet dentro de la app para la vista previa (web), donde no se puede abrir una wallet. En un APK instalado de entrega no se ofrece |
| Lecturas a la red | Sin límites previstos | Fila de peticiones, lecturas por dirección y resultado inmediato tras firmar. Detalle en `docs/rpc.md` |
| Sitio (`web/`) y `docs/DECISIONS.md`, `DEMO.md`, `VIDEO-SCRIPT.md` | Parte del repo | No existen todavía. Las decisiones están en `docs/wallet-mwa.md`, `docs/rpc.md` y `docs/pruebas-en-telefono.md` |
| Versiones | Expo SDK ≥ 54 | Expo SDK 58, React Native 0.88, Anchor 1.2.2 |

Qué se probó de verdad en teléfonos y qué falta: `docs/pruebas-en-telefono.md`.

---

## 1. Arquitectura general

```
┌──────────────────────────── App Android (Expo, un solo APK) ───────────────────────────┐
│                                                                                         │
│  Rol GUARDIÁN                                  Rol PROTEGIDO                            │
│  firma con MWA (Phantom/Solflare/Seed Vault)   firma la bóveda con LLAVE DEL DISPOSITIVO │
│                                                (expo-secure-store + biometría)          │
│                                                usa su MONEDERO = wallet Pollar (Google)  │
└───────────────┬───────────────────────────────────────┬──────────────────┬──────────────┘
                │ txs firmadas por MWA                   │ txs firmadas      │ sendPayment()
                ▼                                        ▼ localmente        ▼ (fees patrocinados)
        ┌───────────────────────── Solana devnet ──────────────────────┐   ┌──────────┐
        │  Programa `guardadito` (Anchor)                              │   │  Pollar  │
        │   Vault PDA ── ATA USDC (autoridad = Vault PDA)               │   │  API     │
        │   Contact PDAs · Request PDAs · eventos (logs)               │   └──────────┘
        └──────────────────────────────────────────────────────────────┘
```

- **Sin backend propio.** La app lee la cadena por RPC/websocket y escribe con transacciones.
- **Tres "identidades" en juego:**
  1. `guardian`: wallet del hijo, firma por MWA.
  2. `protegido`: llave ed25519 generada en el teléfono de la mamá. Firma las instrucciones de la bóveda y paga sus comisiones y rentas con SOL que le manda el guardián.
  3. `monedero`: wallet Solana que Pollar administra para la mamá. **Solo recibe** de la bóveda y **gasta** vía `sendPayment()` de Pollar.
- **Por qué hay dos llaves para la mamá:** las wallets administradas por Pollar solo hacen transferencias; no pueden firmar instrucciones de un programa propio. Por eso la bóveda necesita la llave del dispositivo.

## 2. Stack y versiones

> Diseño original. Lo que se usa en realidad está en §0.

| Capa | Tecnología | Versión / nota |
|---|---|---|
| Programa | Rust + **Anchor** | la estable vigente al instalar (a la fecha de este doc, la doc de Anchor muestra `anchor-cli 1.2.x` y `solana-cli 4.1.x`). **Fijar** la versión en `Anchor.toml` (`[toolchain] anchor_version`) y anotarla en el README |
| Tests del programa | TypeScript + **LiteSVM** (`litesvm`, npm) + `@solana/kit` + **vitest** | LiteSVM permite mover el reloj (`getClock`/`setClock`) |
| Cliente TS | **Codama** (`codama`, `@codama/renderers-js`) → cliente `@solana/kit` | se regenera desde el IDL; **nunca** se edita a mano |
| App | **Expo SDK ≥ 54**, React Native, TypeScript estricto, **expo-router** | development build (`expo-dev-client`); **Expo Go no sirve** |
| Wallet guardián | `@wallet-ui/react-native-kit` (MWA, camino `@solana/kit`) | Android only |
| Polyfills | `react-native-quick-crypto` + `react-native-nitro-modules` (MWA/kit); `react-native-get-random-values` + `react-native-polyfill-globals` (Pollar) | orden en §6.1 |
| Monedero | `@pollar/core` + `@pollar/react-native` **0.12.x** | `expo-secure-store` como storage; `expo-web-browser` para OAuth |
| Llave de la mamá | `expo-secure-store` (`requireAuthentication: true`), `expo-local-authentication`, `expo-crypto` (bytes aleatorios) | |
| QR | `expo-camera` (escáner), `react-native-qrcode-svg` + `react-native-svg` (mostrar) | |
| Estado / datos | `@tanstack/react-query` (caché, polling) + `zustand` (rol y sesión local) | |
| Tests de la app | `jest-expo` para `src/domain` y `src/application` | |
| Lint/format | ESLint (config de Expo) + Prettier | |
| Build | **EAS Build**, perfil `dapp-store` → APK | |
| Gestor de paquetes | **pnpm** (obligatorio; no uses npm, yarn ni bun) | `.npmrc` con `node-linker=hoisted` (React Native/Expo lo necesita con pnpm) |
| Sitio | HTML + CSS estático (sin framework) en `web/` | |

## 3. Estructura del repositorio

> Diseño original. **La app no se creó con esta plantilla** y las carpetas quedaron distintas: ver §0.

El diseño preveía partir de la plantilla oficial **`expo-kit-anchor`** de Solana Mobile, que trae Expo + MWA kit + Anchor + Codama, y renombrar `hello_world` → `guardadito`.

```bash
pnpm dlx solana-mobile@latest create guardadito   # elegir la plantilla: expo-kit-anchor
```

Si la plantilla no está disponible, usa `expo-kit-minimal` y agrega la carpeta `anchor/` con la misma forma.

Estructura final (los nombres son obligatorios):

```
guardadito/
├── .npmrc                         # node-linker=hoisted
├── .env.example                   # §7 (sin valores reales)
├── app.json                       # name Guardadito, slug guardadito, scheme "guardadito", android.package "app.guardadito"
├── eas.json                       # perfiles development / preview / dapp-store (§11)
├── index.js                       # polyfills + expo-router/entry (§6.1)
├── polyfill.js
├── package.json                   # "main": "./index.js"; scripts en §3.1
├── tsconfig.json                  # strict; paths "@project/anchor" -> ./anchor/src, "@/*" -> ./src/*
├── app/                           # expo-router: SOLO rutas (presentation)
│   ├── _layout.tsx                # providers (§6.2)
│   ├── index.tsx                  # redirige según rol
│   ├── onboarding/role.tsx
│   ├── protegido/                 # (§6.4)
│   └── guardian/                  # (§6.5)
├── src/
│   ├── domain/                    # TS puro: sin imports de React, Solana ni Expo
│   │   ├── money.ts               # baseUnits <-> display, formato $1,234.50
│   │   ├── dailyBudget.ts         # réplica exacta de la regla R1 del programa
│   │   ├── contact.ts             # estado: pending/active + tiempo restante
│   │   ├── request.ts             # estados y transiciones
│   │   ├── freeze.ts              # isFrozen(now, frozenUntil)
│   │   ├── pairing.ts             # parse/serialize del QR (§6.3) + validación
│   │   ├── history.ts             # evento -> texto por rol
│   │   └── errors.ts              # código de error del programa -> mensaje por rol
│   ├── application/
│   │   ├── ports.ts               # interfaces (§6.6)
│   │   └── usecases/*.ts          # un archivo por caso de uso (§6.7)
│   ├── infrastructure/
│   │   ├── solana/rpc.ts          # cliente kit (rpc + rpcSubscriptions)
│   │   ├── solana/vaultGateway.ts # lecturas: gPA, fetch*, eventos
│   │   ├── solana/txBuilder.ts    # arma mensajes con el cliente Codama
│   │   ├── solana/events.ts       # decodificador de eventos Anchor (§4.6)
│   │   ├── signers/mwaGuardianSigner.ts
│   │   ├── signers/deviceKeySigner.ts
│   │   ├── pollar/monedero.ts     # adaptador Pollar (§5)
│   │   └── config.ts              # lee EXPO_PUBLIC_* y valida
│   └── presentation/
│       ├── components/            # BigAmount, BigButton, NumPad, AddressInput, QRScanner, Banner…
│       ├── hooks/                 # useVault, usePending, useHistory, useRole…
│       └── theme.ts               # colores y tipografías (PRD §10)
├── anchor/
│   ├── Anchor.toml
│   ├── Cargo.toml
│   ├── codama.mjs                 # idl: target/idl/guardadito.json -> anchor/src/client/js
│   ├── programs/guardadito/src/
│   │   ├── lib.rs                 # declare_id + entrypoints
│   │   ├── state.rs               # Vault, Contact, Request, enums
│   │   ├── constants.rs           # semillas y límites (§4.3)
│   │   ├── errors.rs              # §4.5
│   │   ├── events.rs              # §4.6
│   │   ├── time.rs                # local_day(), is_frozen()
│   │   └── instructions/          # un archivo por instrucción (§4.4)
│   ├── src/
│   │   ├── index.ts               # re-exporta el cliente generado + helpers PDA
│   │   └── client/js/generated/   # Codama (no editar)
│   ├── scripts/
│   │   ├── deploy-devnet.md       # pasos manuales
│   │   └── seed-devnet.ts         # crea una bóveda de prueba (opcional)
│   └── tests/                     # LiteSVM + vitest (§8.1)
├── web/                           # sitio estático (§11.3)
│   ├── index.html · terminos.html · privacidad.html · styles.css · assets/
└── docs/
    ├── PRD.md · TDD.md · DECISIONS.md · DEMO.md · VIDEO-SCRIPT.md
```

**Regla de capas:**
- `presentation` (y `app/`) → `application` → `domain`.
- `infrastructure` implementa los puertos de `application`.
- `domain` no importa nada externo.
- ESLint DEBE prohibirlo con `no-restricted-imports`.

### 3.1 Scripts de `package.json` (raíz)

| Script | Hace |
|---|---|
| `android` | `expo run:android` (development build) |
| `start` | `expo start --dev-client` |
| `anchor:build` | `cd anchor && anchor build` |
| `codama:js` | `cd anchor && codama run js` (o `node codama.mjs`, según la plantilla) |
| `test:program` | `anchor:build` + vitest sobre `anchor/tests` |
| `test:app` | `jest` (dominio y aplicación) |
| `lint` / `typecheck` | ESLint / `tsc --noEmit` |
| `anchor:deploy:devnet` | `cd anchor && anchor deploy --provider.cluster devnet` |

## 4. Programa on-chain `guardadito`

### 4.1 Convenciones

- Mint: USDC **devnet** de Circle, `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU` (6 decimales). El programa es **agnóstico al mint**: el mint se guarda en la bóveda al crearla, y todas las cuentas de token se validan contra él.
- Usa **`anchor_spl::token_interface`** + `transfer_checked`, para que funcione tanto con SPL Token como con Token-2022.
- Todas las cuentas de token son **ATAs** (`associated_token`).
- La de la bóveda: `associated_token::authority = vault` (el dueño es una PDA).
- Toda la aritmética usa `checked_*` y devuelve `MathOverflow` si falla.
- El tiempo sale de `Clock::get()?.unix_timestamp`.

### 4.2 Cuentas

`#[account]` con `#[derive(InitSpace)]`. **El orden de los campos es obligatorio**, porque la app filtra con `memcmp` usando estos offsets (se suman los 8 bytes del discriminador).

**Vault**
- Semillas: `[b"vault", guardian.key(), protegido.key()]`.

| Campo | Tipo | Offset | Nota |
|---|---|---|---|
| guardian | Pubkey | 8 | |
| protegido | Pubkey | 40 | llave del dispositivo de la mamá |
| monedero | Pubkey | 72 | wallet Pollar de la mamá |
| mint | Pubkey | 104 | |
| daily_cap | u64 | 136 | unidades base |
| hold_secs | i64 | 144 | |
| freeze_secs | i64 | 152 | |
| tz_offset_secs | i32 | 160 | −21600 (CDMX), fijo |
| day_index | i64 | | día local del último gasto |
| spent_today | u64 | | |
| frozen_until | i64 | | 0 = no congelada |
| request_count | u64 | | semilla de la siguiente Request |
| name | String (`#[max_len(24)]`) | | "Mamá"; solo para mostrar |
| bump | u8 | | |

**Contact**
- Semillas: `[b"contact", vault.key(), address.key()]`.

| Campo | Tipo | Offset |
|---|---|---|
| vault | Pubkey | 8 |
| address | Pubkey | 40 |
| active_at | i64 | 72 |
| added_by | `Role` (u8: 0 = Guardian, 1 = Protegido) | 80 |
| rent_payer | Pubkey | 81 |
| label | String (`#[max_len(32)]`) | 113 |
| bump | u8 | |

**Request**
- Semillas: `[b"request", vault.key(), id.to_le_bytes()]`.

| Campo | Tipo | Offset |
|---|---|---|
| vault | Pubkey | 8 |
| id | u64 | 40 |
| amount | u64 | 48 |
| destination | Pubkey | 56 | dueño (wallet) del destino: monedero o `contact.address` |
| status | `RequestStatus` (u8: 0 = Pending, 1 = Approved, 2 = Rejected, 3 = Cancelled) | 88 |
| created_at | i64 | 89 |
| resolved_at | i64 | 97 |
| bump | u8 | 105 |

### 4.3 Constantes y límites (`constants.rs`)

```rust
pub const SECONDS_PER_DAY: i64 = 86_400;
pub const TZ_OFFSET_CDMX: i32 = -21_600;          // UTC-6, sin horario de verano
pub const MIN_HOLD_SECS: i64 = 60;                 // demo: 120
pub const MAX_HOLD_SECS: i64 = 30 * 86_400;
pub const MIN_FREEZE_SECS: i64 = 60;               // demo: 300
pub const MAX_FREEZE_SECS: i64 = 30 * 86_400;
pub const MAX_NAME_LEN: usize = 24;
pub const MAX_LABEL_LEN: usize = 32;
pub const MAX_PROTEGIDO_FUNDING_LAMPORTS: u64 = 1_000_000_000; // 1 SOL de devnet como tope
```

Reglas de validación:
- `daily_cap > 0`;
- `MIN_HOLD_SECS ≤ hold_secs ≤ MAX_HOLD_SECS`;
- `MIN_FREEZE_SECS ≤ freeze_secs ≤ MAX_FREEZE_SECS`;
- longitud de `name` y de `label` en bytes UTF-8.

**Funciones de tiempo (`time.rs`). DEBEN replicarse exactamente en `src/domain/dailyBudget.ts` y `src/domain/freeze.ts`:**

```rust
pub fn local_day(now: i64, tz_offset: i32) -> i64 {
    (now + tz_offset as i64).div_euclid(SECONDS_PER_DAY)
}
pub fn remaining_today(v: &Vault, now: i64) -> u64 {
    if local_day(now, v.tz_offset_secs) == v.day_index { v.daily_cap.saturating_sub(v.spent_today) } else { v.daily_cap }
}
pub fn consume_today(v: &mut Vault, now: i64, amount: u64) -> Result<()> {
    let today = local_day(now, v.tz_offset_secs);
    if today != v.day_index { v.day_index = today; v.spent_today = 0; }
    let new_spent = v.spent_today.checked_add(amount).ok_or(GuardaditoError::MathOverflow)?;
    require!(new_spent <= v.daily_cap, GuardaditoError::DailyCapExceeded);
    v.spent_today = new_spent;
    Ok(())
}
pub fn is_frozen(v: &Vault, now: i64) -> bool { now < v.frozen_until }
```

### 4.4 Instrucciones

Notación de cuentas:
- `mut` = mutable;
- `signer` = firma;
- `init` = se crea;
- programas: `system_program`, `token_program` (Interface), `associated_token_program`.

**Ninguna instrucción del guardián tiene más de un firmante** (requisito de MWA: la wallet debe ser el único firmante).

---

**1. `create_vault(name: String, daily_cap: u64, hold_secs: i64, freeze_secs: i64, protegido_funding_lamports: u64)`**
- Firma: `guardian` (payer).
- Cuentas:
  - `guardian` (mut, signer)
  - `protegido` (mut, UncheckedAccount: recibe SOL)
  - `monedero` (UncheckedAccount)
  - `mint` (InterfaceAccount<Mint>)
  - `vault` (init, PDA)
  - `vault_token` (init, ATA mint/vault)
  - `system_program`, `token_program`, `associated_token_program`
- Valida:
  - límites de §4.3;
  - `protegido != guardian`, `monedero != guardian`, `monedero != protegido`;
  - `protegido_funding_lamports ≤ MAX_PROTEGIDO_FUNDING_LAMPORTS`.
- Efecto:
  - inicializa la bóveda (`tz_offset_secs = TZ_OFFSET_CDMX`, `day_index = local_day(now)`, `spent_today = 0`, `frozen_until = 0`, `request_count = 0`);
  - si `protegido_funding_lamports > 0`, `system_program::transfer` guardian → protegido.
- Evento: `VaultCreated`.

**2. `deposit(amount: u64)`**
- Firma: `depositor` (cualquiera).
- Cuentas:
  - `depositor` (signer)
  - `vault`
  - `mint` (== vault.mint)
  - `depositor_token` (mut, ATA mint/depositor)
  - `vault_token` (mut)
  - `token_program`
- Valida: `amount > 0`.
- Efecto: `transfer_checked` depositor → vault_token. **Permitido aunque esté congelada.**
- Evento: `Deposited`.

**3. `withdraw_daily(amount: u64)`** (R1)
- Firma: `protegido`.
- Cuentas:
  - `protegido` (mut, signer, == vault.protegido)
  - `vault` (mut)
  - `mint`
  - `vault_token` (mut)
  - `monedero` (UncheckedAccount, == vault.monedero)
  - `monedero_token` (mut, `init_if_needed`, ATA mint/monedero, payer = protegido)
  - `system_program`, `token_program`, `associated_token_program`
- Valida:
  - `amount > 0`;
  - `!is_frozen`;
  - `consume_today(amount)`;
  - saldo suficiente (`InsufficientFunds`).
- Efecto: `transfer_checked` firmado por la PDA de la bóveda → monedero_token.
- Evento: `WithdrawnDaily`.

**4. `add_contact(label: String)`** (R2)
- Firma: `protegido`.
- Cuentas:
  - `protegido` (mut, signer)
  - `vault`
  - `address` (UncheckedAccount)
  - `contact` (init, PDA, payer = protegido)
  - `system_program`
- Valida:
  - longitud del label;
  - `address ∉ {vault, monedero, protegido, guardian}` (`InvalidDestination`).
- Efecto: `active_at = now + hold_secs`, `added_by = Protegido`, `rent_payer = protegido`. **Permitido aunque esté congelada.**
- Evento: `ContactAdded`.

**5. `add_contact_trusted(label: String)`** (R3)
- Firma: `guardian`.
- Igual que `add_contact`, pero `active_at = now`, `added_by = Guardian` y `rent_payer = guardian`.
- Evento: `ContactAdded`.

**6. `activate_contact()`**
- Firma: `guardian`.
- Cuentas: `guardian` (signer), `vault`, `contact` (mut, contact.vault == vault).
- Valida: `now < contact.active_at`; si no, `ContactAlreadyActive`.
- Efecto: `active_at = now`.
- Evento: `ContactActivated`.

**7. `cancel_contact()`**
- Firma: `guardian`.
- Cuentas: `guardian` (signer), `vault`, `contact` (mut, `close = rent_payer`), `rent_payer` (mut, == contact.rent_payer).
- Efecto: cierra el contacto; la renta vuelve a quien la pagó. Funciona esté activo o en espera.
- Evento: `ContactCancelled`.

**8. `pay_contact(amount: u64)`** (R1 + R2)
- Firma: `protegido`.
- Cuentas:
  - `protegido` (mut, signer)
  - `vault` (mut)
  - `mint`
  - `vault_token` (mut)
  - `contact` (contact.vault == vault)
  - `destination` (UncheckedAccount, == contact.address)
  - `destination_token` (mut, `init_if_needed`, ATA mint/destination, payer = protegido)
  - programas
- Valida:
  - `amount > 0`;
  - `!is_frozen`;
  - `now ≥ contact.active_at` (`ContactNotActive`);
  - `consume_today(amount)`;
  - saldo.
- Efecto: transfer vault → destination_token.
- Evento: `PaidContact`.

**9. `create_request(amount: u64)`** (R4)
- Firma: `protegido`.
- Cuentas:
  - `protegido` (mut, signer)
  - `vault` (mut)
  - `request` (init, PDA con `vault.request_count`, payer = protegido)
  - `destination` (UncheckedAccount)
  - `contact` (Option<Account<Contact>>)
  - `system_program`
- Valida:
  - `amount > 0`;
  - si `destination == vault.monedero`, no se requiere `contact`;
  - si no, `contact` DEBE venir con `contact.vault == vault`, `contact.address == destination` y `now ≥ active_at`; si falla, `InvalidDestination` / `ContactNotActive`.
- Efecto: `status = Pending`, `created_at = now`, `request_count += 1`. **Permitido aunque esté congelada.**
- Evento: `RequestCreated`.

**10. `cancel_request()`**
- Firma: `protegido`.
- Cuentas: `protegido` (signer), `vault`, `request` (mut).
- Valida: `status == Pending` (`RequestNotPending`).
- Efecto: `status = Cancelled`, `resolved_at = now`.
- Evento: `RequestCancelled`.

**11. `approve_request()`** (R4, R6)
- Firma: `guardian`.
- Cuentas:
  - `guardian` (mut, signer)
  - `vault`
  - `mint`
  - `vault_token` (mut)
  - `request` (mut)
  - `destination` (UncheckedAccount, == request.destination)
  - `destination_token` (mut, `init_if_needed`, payer = guardian)
  - `contact` (Option<Account<Contact>>)
  - programas
- Valida:
  - `status == Pending`;
  - `!is_frozen`;
  - si `destination != vault.monedero`, `contact` DEBE venir, existir y estar activo; si lo cancelaron después de la solicitud, la aprobación falla con `ContactNotActive`;
  - saldo.
- Efecto:
  - transfer vault → destination_token por `request.amount`;
  - `status = Approved`, `resolved_at = now`;
  - **no toca `spent_today`**.
- Evento: `RequestApproved`.

**12. `reject_request()`**
- Firma: `guardian`.
- Valida: `status == Pending`.
- Efecto: `status = Rejected`, `resolved_at = now`.
- Evento: `RequestRejected`.

**13. `freeze()`** (R5)
- Firma: `guardian`.
- Efecto: `frozen_until = now + freeze_secs` (si ya está congelada, extiende desde ahora).
- Evento: `Frozen { until }`.

**14. `unfreeze()`**
- Firma: `guardian`.
- Valida: `is_frozen` (`NotFrozen`).
- Efecto: `frozen_until = 0`.
- Evento: `Unfrozen`.

**15. `update_rules(daily_cap: u64, hold_secs: i64, freeze_secs: i64)`** (R9)
- Firma: `guardian`.
- Valida: los límites de §4.3.
- Efecto: actualiza los tres campos. No toca `spent_today` (si el tope baja por debajo de lo gastado, lo que queda del día es 0).
- Evento: `RulesUpdated`.

**Recargar SOL a la mamá (H18)** no es una instrucción del programa: es un `SystemProgram.transfer` guardian → protegido, armado en la app.

**Control de acceso:** toda instrucción con `guardian` o `protegido` usa `has_one = guardian` o `has_one = protegido` sobre `vault`, y las PDAs se validan con `seeds` + `bump`. Error de firmante: `Unauthorized` (`constraint = … @ GuardaditoError::Unauthorized`).

### 4.5 Errores (`#[error_code]`, en este orden)

| # | Código | Mensaje protegido (UI) | Mensaje guardián (UI) |
|---|---|---|---|
| 6000 | Unauthorized | "Esta acción no es tuya." | "Esta wallet no es la guardiana de esta bóveda." |
| 6001 | Frozen | "Tu guardadito está en pausa." | "La bóveda está congelada. Descongélala primero." |
| 6002 | DailyCapExceeded | "Eso pasa de lo que puedes sacar hoy. Pide más a tu hijo/a." | "Excede el tope diario." |
| 6003 | ZeroAmount | "Escribe un monto." | "Escribe un monto." |
| 6004 | ContactNotActive | "Ese contacto todavía está en espera." | "El contacto no está activo." |
| 6005 | ContactAlreadyActive | — | "Ese contacto ya está activo." |
| 6006 | InvalidDestination | "Esa dirección no se puede usar." | "Destino inválido." |
| 6007 | RequestNotPending | "Esa solicitud ya se resolvió." | "Esa solicitud ya se resolvió." |
| 6008 | InsufficientFunds | "No hay suficiente guardado." | "La bóveda no tiene saldo suficiente." |
| 6009 | InvalidRules | — | "Revisa los valores: fuera de rango." |
| 6010 | NameTooLong | "El nombre es muy largo." | "El nombre es muy largo." |
| 6011 | NotFrozen | — | "La bóveda no está congelada." |
| 6012 | MathOverflow | "Algo salió mal. Intenta de nuevo." | ídem |

Los mensajes viven en `src/domain/errors.ts`. Los errores que no son del programa (red, wallet que cancela, comisión insuficiente) tienen su propio mensaje:
- MWA cancelado: "Cancelaste la firma."
- Sin SOL: protegido, ver PRD H18-CA2; guardián, "Te falta SOL de devnet para la comisión".

### 4.6 Eventos (`events.rs`) e historial

```rust
#[event] pub struct VaultCreated     { pub vault: Pubkey, pub guardian: Pubkey, pub protegido: Pubkey, pub monedero: Pubkey, pub daily_cap: u64, pub ts: i64 }
#[event] pub struct Deposited        { pub vault: Pubkey, pub from: Pubkey, pub amount: u64, pub ts: i64 }
#[event] pub struct WithdrawnDaily   { pub vault: Pubkey, pub amount: u64, pub spent_today: u64, pub ts: i64 }
#[event] pub struct ContactAdded     { pub vault: Pubkey, pub address: Pubkey, pub label: String, pub active_at: i64, pub by_guardian: bool, pub ts: i64 }
#[event] pub struct ContactActivated { pub vault: Pubkey, pub address: Pubkey, pub ts: i64 }
#[event] pub struct ContactCancelled { pub vault: Pubkey, pub address: Pubkey, pub ts: i64 }
#[event] pub struct PaidContact      { pub vault: Pubkey, pub address: Pubkey, pub amount: u64, pub ts: i64 }
#[event] pub struct RequestCreated   { pub vault: Pubkey, pub id: u64, pub amount: u64, pub destination: Pubkey, pub ts: i64 }
#[event] pub struct RequestApproved  { pub vault: Pubkey, pub id: u64, pub ts: i64 }
#[event] pub struct RequestRejected  { pub vault: Pubkey, pub id: u64, pub ts: i64 }
#[event] pub struct RequestCancelled { pub vault: Pubkey, pub id: u64, pub ts: i64 }
#[event] pub struct Frozen           { pub vault: Pubkey, pub until: i64, pub ts: i64 }
#[event] pub struct Unfrozen         { pub vault: Pubkey, pub ts: i64 }
#[event] pub struct RulesUpdated     { pub vault: Pubkey, pub daily_cap: u64, pub hold_secs: i64, pub freeze_secs: i64, pub ts: i64 }
```

Se emiten con `emit!`, no con `emit_cpi!`: alcanza y es más simple.

**Leer el historial (app):**
1. `getSignaturesForAddress(vaultPda, { limit: 50 })`.
2. `getTransaction(sig, { maxSupportedTransactionVersion: 0 })` para cada firma, en paralelo con un máximo de 5 a la vez y con caché por firma en react-query.
3. De `meta.logMessages`, tomar las líneas que empiezan con `"Program data: "` **escritas mientras corre el programa de Guardadito** (entre su `Program <id> invoke` y su `success`), decodificar el base64 y separar:
   - cualquier programa puede escribir una línea con los bytes de un evento y nombrar la bóveda en su transacción; esas líneas no cuentan;
   - los primeros 8 bytes son el discriminador, `sha256("event:<NombreEvento>")[0..8]`;
   - el resto es el struct en Borsh.
4. Decodificar con los codecs de `@solana/kit` (`getStructCodec`, `getAddressCodec`, `getU64Codec`, `getI64Codec`, `getBooleanCodec`, `addCodecSizePrefix(getUtf8Codec(), getU32Codec())` para los String).

Todo esto va en `infrastructure/solana/events.ts`. Si el cliente Codama ya genera los codecs de eventos, úsalos.

Test obligatorio: los discriminadores calculados en TS deben coincidir con los del IDL (`idl.events[].discriminator`).

## 5. Pollar (monedero de la mamá)

**Verificado en `@pollar/core` 0.12.0:**
- login con Google crea una wallet Solana administrada;
- `sendPayment({ chain: 'SOLANA', destination, amount, mint })` usa montos **enteros en unidades base, como string**, con fees patrocinadas, y crea la token account del destino.

**No verificado** (lo resuelve el spike M0):
- que funcione en devnet con la API key de prueba;
- que acepte el mint de USDC de Circle.

### 5.1 Configuración

```ts
// infrastructure/pollar/monedero.ts (esquema)
import { createSecureStoreAdapter } from '@pollar/core/adapters/expo';
import * as WebBrowser from 'expo-web-browser';
const storage = await createSecureStoreAdapter();         // crear ANTES de montar el provider
const config: PollarClientConfig = {
  apiKey: env.POLLAR_API_KEY,                              // EXPO_PUBLIC_POLLAR_API_KEY (pub_testnet_…)
  storage,
  oauthRedirectUri: 'guardadito://auth',                   // registrar el mismo URI en el dashboard de Pollar
  openAuthUrl: async ({ getUrl, redirectUri }) => {
    const url = await getUrl();
    if (url) await WebBrowser.openAuthSessionAsync(url, redirectUri);
  },
};
// <PollarProvider config={config}> solo envuelve el árbol del rol PROTEGIDO (app/protegido/_layout.tsx).
// El objeto `config` debe ser estable (useMemo / estado): si cambia, Pollar reinicia el cliente.
```

### 5.2 Uso

| Necesidad | Llamada |
|---|---|
| Login | `usePollar().login({ provider: 'google' })` |
| ¿Hay sesión? | `usePollar().isAuthenticated` |
| Dirección Solana del monedero | `usePollar().getClient().getWallets().find(w => w.chain === 'SOLANA')?.address`. Si no hay ninguna, llamar `createWallet()` y volver a leer. Si sigue vacía, mostrar el error "No pudimos crear tu monedero" y registrarlo |
| Saldo USDC del monedero | **por RPC propio** (`getTokenAccountBalance` del ATA mint/monedero); no depender del balance de Pollar |
| Pagar desde el monedero | `getClient().sendPayment({ chain: 'SOLANA', destination, amount: baseUnits.toString(), mint: env.USDC_MINT })` → `SubmitOutcome`: `success`/`pending` = OK (mostrar `hash`); `error` = mostrar `message`/`details`; `cosign_pending` = tratarlo como error ("Tu monedero pide una confirmación extra; intenta de nuevo"), fuera de alcance |
| Logout | `usePollar().logout()`, solo desde Ajustes → "Cambiar de rol" |

### 5.3 Puerto

```ts
export interface Monedero {
  login(): Promise<void>;
  address(): Promise<string | null>;
  pay(destination: string, amountBaseUnits: bigint): Promise<{ signature: string }>;
  logout(): Promise<void>;
}
```

El README DEBE incluir una sección "Cómo se integra Pollar" (lo exige el track) con este diagrama y una lista de las llamadas.

## 6. App

### 6.1 Polyfills (`index.js` y `polyfill.js`)

```js
// index.js — orden obligatorio
import './polyfill';            // react-native-quick-crypto install()
import 'react-native-get-random-values';
import 'react-native-polyfill-globals/auto';
import 'expo-router/entry';
```

```js
// polyfill.js
import { install } from 'react-native-quick-crypto';
install();
```

**Prueba del spike (M0):** en un development build Android, sin errores, deben correr seguidos:
1. `generateKeyPairSigner()` de kit;
2. conectar MWA;
3. `login` de Pollar.

Si `react-native-get-random-values` choca con quick-crypto (que ya provee `getRandomValues`), quítalo y documéntalo en `DECISIONS.md`.

### 6.2 Providers (`app/_layout.tsx`)

```
QueryClientProvider
└── MobileWalletProvider (cluster = createSolanaDevnet({ url: env.RPC_URL }),
                          identity = { name: 'Guardadito', uri: 'https://guardadito.app', icon: 'favicon.png' })
    └── Stack (expo-router)
        ├── onboarding/*
        ├── guardian/*           (usa useMobileWallet)
        └── protegido/_layout    (aquí, y solo aquí, PollarProvider)
```

`identity.uri` DEBE ser HTTPS absoluto. `icon` es relativo a esa URI, así que `web/` DEBE servir `/favicon.png`.

### 6.3 Emparejamiento (QR)

- **Payload**: texto UTF-8 con el JSON `{"v":1,"t":"guardadito-pair","p":"<protegido>","m":"<monedero>","n":"<nombre>"}`. `p` y `m` son direcciones base58 válidas; `n` tiene de 1 a 24 caracteres.
- `domain/pairing.ts` exporta `serializePairing` y `parsePairing`. `parsePairing` devuelve `Result` con el error `INVALID_QR`. Tiene tests.
- **Mostrar:** `react-native-qrcode-svg`, tamaño ≥ 260 dp, con margen blanco.
- **Escanear:** `CameraView` de `expo-camera` con `barcodeScannerSettings={{ barcodeTypes: ['qr'] }}`. Pide permiso de cámara con un texto que explique para qué.
- **Detección del lado de la mamá:** cada 5 s, `getProgramAccounts(programId)` con los filtros
  - `memcmp(offset 0, discriminador de Vault)`;
  - `memcmp(offset 40, protegido)`.
- **La bóveda queda fijada en el teléfono de la mamá** la primera vez que se detecta (`findProtegidoVault`): después se lee por dirección. Cualquiera puede crear otra bóveda con la misma dirección de protegido sin su firma; la app la ignora. Se olvida al borrar el rol (H1-CA3).

### 6.4 Rutas del protegido (`app/protegido/`)

| Ruta | Historia | Contenido |
|---|---|---|
| `login.tsx` | H2 | botón "Entrar con Google" |
| `setup-key.tsx` | H3 | crea la llave del dispositivo |
| `pair.tsx` | H4 | QR + espera de la bóveda |
| `index.tsx` | H7 | saldos + 3 botones grandes: **Sacar lo del día**, **Pagar**, **Pedir más**. Debajo, enlaces: Contactos, Mis solicitudes, Historial |
| `withdraw.tsx` | H8 | |
| `pay/index.tsx`, `pay/contact.tsx`, `pay/monedero.tsx` | H9 | |
| `contacts/index.tsx`, `contacts/new.tsx` | H10 | |
| `requests/index.tsx`, `requests/new.tsx` | H11 | |
| `history.tsx` | H12 | |
| `settings.tsx` | H1-CA3 | nombre, cambiar de rol, versión |

### 6.5 Rutas del guardián (`app/guardian/`)

| Ruta | Historia | Contenido |
|---|---|---|
| `connect.tsx` | H5 | |
| `scan.tsx` | H6 | |
| `create.tsx` | H6 | formulario con el interruptor "Modo demo" |
| `index.tsx` | — | resumen de la bóveda: saldo, lo que queda hoy a la mamá, SOL de la mamá, **Congelar** (rojo), Depositar |
| `pending.tsx` | H14 | pestaña con contador |
| `deposit.tsx` | H13 | |
| `contacts/index.tsx`, `contacts/new.tsx` | H16 | |
| `rules.tsx` | H17 | |
| `history.tsx` | H19 | |
| `settings.tsx` | — | desconectar wallet, cambiar de rol |

Navegación del guardián: tabs (**Inicio · Pendientes · Contactos · Historial**).
Navegación del protegido: stack simple con botones grandes, sin tabs.

### 6.6 Puertos (`application/ports.ts`)

```ts
export type Address = string; // base58
export interface VaultState { address: Address; guardian: Address; protegido: Address; monedero: Address; mint: Address;
  name: string; dailyCap: bigint; holdSecs: bigint; freezeSecs: bigint; tzOffsetSecs: number; dayIndex: bigint;
  spentToday: bigint; frozenUntil: bigint; requestCount: bigint; balance: bigint; }
export interface ContactState { address: Address; pda: Address; label: string; activeAt: bigint; addedBy: 'guardian'|'protegido'; }
export interface RequestState { pda: Address; id: bigint; amount: bigint; destination: Address;
  status: 'pending'|'approved'|'rejected'|'cancelled'; createdAt: bigint; resolvedAt: bigint; }
export type VaultEvent = { kind: string; ts: bigint; signature: string; data: Record<string, unknown> };

export interface VaultReader {
  findByGuardian(guardian: Address): Promise<VaultState[]>;
  findByProtegido(protegido: Address): Promise<VaultState | null>;
  get(vault: Address): Promise<VaultState | null>;
  contacts(vault: Address): Promise<ContactState[]>;       // por dirección; escaneo solo para descubrir (docs/rpc.md)
  contact(vault: Address, address: Address): Promise<ContactState | null>; // una cuenta, por su PDA
  requests(vault: Address): Promise<RequestState[]>;       // por PDA (vault, id) con id < requestCount; sin escaneo
  history(vault: Address): Promise<VaultEvent[]>;
  historyMissing(vault: Address): number; // transacciones que el último history() no alcanzó a leer
  solBalance(a: Address): Promise<bigint>;
  tokenBalance(owner: Address, mint: Address): Promise<bigint>;
  accountExists(a: Address): Promise<boolean>;
  // cuenta de la bóveda + logs del programa, filtrados por bóveda; onVault recibe la cuenta que trae el aviso
  subscribe(vault: Address, onChange: () => void, onVault?: (fields: VaultFields) => void): () => void;
  noteVault(guardian: Address, vault: Address): void;      // la app acaba de crear esta bóveda
  noteContact(vault: Address, address: Address): void;     // la app acaba de agregar (o vio agregar) este contacto
  rescan(): void;                                          // olvidar las direcciones conocidas y volver a escanear
}
export interface GuardianSigner {   // MWA
  address(): Address | null;
  connect(): Promise<Address>;
  disconnect(): Promise<void>;
  send(instructions: Instruction[]): Promise<string>;       // firma y envía; devuelve la firma
}
export interface ProtegidoSigner {  // llave del dispositivo
  exists(): Promise<boolean>;
  create(): Promise<Address>;
  address(): Promise<Address | null>;                      // no pide biometría (la pubkey se guarda aparte, sin auth)
  send(instructions: Instruction[]): Promise<string>;      // pide biometría, firma, envía, confirma
}
export interface Clock { now(): bigint }                   // segundos unix; inyectable en tests
```

### 6.7 Casos de uso (`application/usecases/`)

Uno por archivo, cada uno con una función pura que recibe los puertos.

Cada caso de uso DEBE:
1. validar los inputs con las reglas de dominio **antes** de firmar, para no gastar comisiones en errores evitables;
2. armar las instrucciones con el cliente Codama;
3. enviarlas por el signer que corresponda;
4. traducir los errores con `domain/errors.ts`.

Lista:
`createVault`, `deposit`, `withdrawDaily`, `addContact`, `addTrustedContact`, `activateContact`, `cancelContact`, `payContact`, `payFromMonedero`, `createRequest`, `cancelRequest`, `approveRequest`, `rejectRequest`, `freeze`, `unfreeze`, `updateRules`, `topUpProtegidoSol`.

### 6.8 Firma del guardián (MWA)

> **Lo que hay en el código es distinto.** La app firma con `@solana/web3.js` 1.x y `@solana-mobile/mobile-wallet-adapter-protocol-web3js`: la wallet firma y la app envía. El flujo real, lo que exige la wallet y los errores medidos en teléfono están en `docs/wallet-mwa.md`. Lo que sigue es el diseño original.

Se usa `useMobileWallet()` de `@wallet-ui/react-native-kit`:
- `connect`, `disconnect`, `account`;
- `client.rpc` y `client.rpcSubscriptions`;
- `signAndSendTransaction` o `sendTransactions`.

Patrón (de la receta oficial de Anchor + React Native):

```ts
const { value: latestBlockhash, context: { slot: minContextSlot } } = await client.rpc.getLatestBlockhash().send();
const signer = /* TransactionSendingSigner de la wallet, como en la plantilla expo-kit-anchor */;
const message = pipe(
  createTransactionMessage({ version: 0 }),
  (m) => setTransactionMessageFeePayerSigner(signer, m),
  (m) => setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, m),
  (m) => appendTransactionMessageInstructions(instructions, m),
);
assertIsTransactionMessageWithSingleSendingSigner(message);
const sigBytes = await signAndSendTransactionMessageWithSigners(message);
// luego: confirmar por polling de getSignatureStatuses hasta 'confirmed' (máx. 60 s)
```

- **La wallet es el único firmante.**
- **Recargar SOL a la mamá** usa `getTransferSolInstruction` de `@solana-program/system`.

### 6.9 Firma del protegido (llave del dispositivo)

- **Crear:**
  - 32 bytes aleatorios con `expo-crypto` (`getRandomBytes(32)`);
  - `createKeyPairSignerFromPrivateKeyBytes(seed)` de `@solana/kit` para obtener la dirección;
  - guardar la semilla en base64 con `SecureStore.setItemAsync('protegido-seed-v1', b64, { requireAuthentication: true, authenticationPrompt: 'Confirma con tu huella' })`;
  - guardar la **dirección** (pública) en `SecureStore` **sin** `requireAuthentication`, bajo `protegido-address-v1`.
- **Antes de crear:** `LocalAuthentication.hasHardwareAsync()` y `isEnrolledAsync()`, o al menos `getEnrolledLevelAsync() > NONE`. Si no hay bloqueo de pantalla, se aplica PRD H3-CA2.
- **Firmar:**
  - `getItemAsync('protegido-seed-v1', { requireAuthentication: true, authenticationPrompt })`, que muestra el diálogo del sistema;
  - reconstruir el signer;
  - `signTransactionMessageWithSigners`;
  - `sendTransaction` por `client.rpc` (encoding base64);
  - confirmar por polling;
  - **borrar** la semilla de memoria al terminar, poniendo el array en cero.
- **Fee payer:** la propia llave del protegido.
- **Antes de enviar:** si su SOL es menor a 0.005, no se envía y se aplica PRD H18-CA2.
- **Riesgo conocido:** si la mamá cambia sus huellas, Android invalida la llave y la semilla se pierde. En el MVP se acepta y se documenta. La recuperación queda fuera del alcance.

### 6.10 Datos y refresco

- react-query, con estas claves:
  - `['vault', addr]`;
  - `['contacts', vault]`;
  - `['requests', vault]`;
  - `['history', vault]`;
  - `['sol', addr]`;
  - `['token', owner, mint]`.
- `refetchInterval`: **10 s** con la app en primer plano; se pausa en segundo plano (`focusManager` + `AppState`). El historial refresca cada 40 s.
- **Además:** `VaultReader.subscribe` por websocket invalida las queries al instante. Si el websocket falla, queda el polling. Hay una sola suscripción por bóveda para toda la app. El aviso de la cuenta de la bóveda trae su estado nuevo y va a la caché sin leer.
- Después de toda transacción propia: `invalidateQueries`, dos veces (al momento y 2.5 s después).
- Congelar y descongelar ajustan la caché al confirmarse (`showVaultChange`); una lectura atrasada no deshace el cambio (`application/vaultExpectations.ts`, `docs/rpc.md`).
- **Presupuesto de peticiones.** 16 cada 10 segundos por teléfono (11 de fondo), y tras un `429` la fila espera el castigo completo. Los límites medidos del RPC público están en `docs/rpc.md`.
- **Firma del guardián.** La transacción se arma antes de abrir la wallet; dentro de la sesión no hay red ni temporizadores (`docs/wallet-mwa.md`).
- **Lecturas por dirección.** Un refresco no escanea el programa (`getProgramAccounts`): lee las cuentas con `getMultipleAccounts`. El RPC público rechaza los escaneos. Detalle y medición en `docs/rpc.md`.
- **Resultado inmediato.** Después de una firma, la pantalla muestra el resultado con lo que ya sabe (ajusta la caché de react-query y deja un aviso fijo); no espera a la siguiente consulta.
- **Confirmación de una firma:** consulta `getSignatureStatuses` y aviso en vivo de la firma a la vez; gana la primera (`docs/rpc.md`). El paso en curso se publica en `application/txProgress.ts` y lo muestra el botón.
- Todas las peticiones al RPC pasan por una fila con límite de ritmo y reintento ante `429` (`docs/rpc.md`).

### 6.11 Dominio: formato de dinero

- `toBaseUnits("12.5", 6) = 12_500_000n`. Hay que rechazar más de 6 decimales, negativos y valores vacíos.
- `formatUsd(12_500_000n) = "$12.50"`: separador de miles `,`, 2 decimales, truncando sin redondear hacia arriba.
- Los montos internos son siempre `bigint`; nunca `number`.

## 7. Configuración (`.env.example`)

```
EXPO_PUBLIC_RPC_URL=https://api.devnet.solana.com
EXPO_PUBLIC_WS_URL=wss://api.devnet.solana.com
EXPO_PUBLIC_PROGRAM_ID=<se llena después del deploy>
EXPO_PUBLIC_USDC_MINT=4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU
EXPO_PUBLIC_POLLAR_API_KEY=<pub_testnet_… del dashboard de Pollar>
EXPO_PUBLIC_APP_URL=https://guardadito.app
```

- `src/infrastructure/config.ts` valida todo al arrancar. Si falta algo, muestra una pantalla de error de configuración (solo en dev) en lugar de crashear.
- `.env` está en `.gitignore`.
- **Ningún** keypair (`*.json` de llaves, `id.json`, el keypair del programa) entra al repo. El `.gitignore` incluye `anchor/target/deploy/*-keypair.json` y `*.keystore`/`*.jks`.

## 8. Pruebas

### 8.1 Programa (LiteSVM + vitest, `anchor/tests/`)

**Setup:**
- `new LiteSVM()`;
- `addProgramFromFile(programId, 'target/deploy/guardadito.so')`;
- un mint de prueba de 6 decimales creado dentro del SVM (no se usa el de Circle);
- `airdrop` a guardián, protegido y depositante;
- tiempo con `const c = svm.getClock(); c.unixTimestamp = X; svm.setClock(c)`.

Helper `warp(seconds)`.

**Casos obligatorios (cada uno es un `it`):**

| # | Caso | Esperado |
|---|---|---|
| T1 | create_vault válido | bóveda con campos correctos + el protegido recibe los lamports |
| T2 | create_vault con hold_secs < 60 / daily_cap 0 / nombre de 25 bytes | InvalidRules / NameTooLong |
| T3 | deposit | saldo de vault_token sube |
| T4 | withdraw_daily ≤ tope | llega al monedero (se crea su ATA) |
| T5 | withdraw_daily que excede lo que queda | DailyCapExceeded |
| T6 | tope se reinicia al cambiar el día local (warp a las 00:00 CDMX + 1 s) | permitido de nuevo |
| T7 | **frontera de día**: 23:59:59 vs 00:00:00 CDMX (UTC 05:59:59 vs 06:00:00) | días distintos |
| T8 | add_contact → pay_contact inmediato | ContactNotActive |
| T9 | warp hold_secs → pay_contact | permitido; consume el tope |
| T10 | activate_contact (guardián) → pay_contact | permitido |
| T11 | cancel_contact → la renta vuelve a quien la pagó; pay_contact | la cuenta ya no existe → falla |
| T12 | add_contact_trusted → pay_contact inmediato | permitido |
| T13 | create_request al monedero → approve | transfiere; spent_today **sin cambios** |
| T14 | create_request a contacto en espera | ContactNotActive |
| T15 | reject_request → approve | RequestNotPending |
| T16 | cancel_request (protegido) → approve | RequestNotPending |
| T17 | freeze → withdraw / pay / approve | Frozen (los tres) |
| T18 | freeze → deposit / add_contact / create_request | permitidos |
| T19 | freeze → warp freeze_secs | withdraw permitido (se vence solo) |
| T20 | unfreeze | permitido de inmediato; unfreeze sin congelar → NotFrozen |
| T21 | **R6:** el guardián intenta withdraw_daily / pay_contact (firmando él) | Unauthorized |
| T22 | **R6:** approve con un `destination` distinto al de la solicitud | error de constraint |
| T23 | un tercero intenta freeze / approve / update_rules | Unauthorized |
| T24 | update_rules fuera de rango | InvalidRules; dentro de rango, OK |
| T25 | aprobar una solicitud a un contacto que se canceló después | ContactNotActive |
| T26 | discriminadores de eventos en TS = IDL | iguales |

### 8.2 Dominio (jest-expo)

> **Lo que hay en el código:** las pruebas de dominio corren con vitest dentro de `anchor/tests/` (`domain.test.ts`, `rateLimit.test.ts`, `discovery.test.ts`) e importan el código de `frontend/src`. Un solo comando corre todo: `cd anchor && pnpm test`.

Tests para:
- `money`: parse, format y bordes;
- `dailyBudget`: **mismos casos que T5–T7**, con la misma aritmética que Rust;
- `contact` (pendiente/activo, tiempo restante);
- `freeze`;
- `pairing`: válido, versión distinta, base58 inválido, nombre largo;
- `errors`: cada código tiene mensaje para los dos roles.

### 8.3 Manual (DEMO.md)

> **Bitácora de la prueba manual:** `docs/pruebas-en-telefono.md` (montaje, estado de cada paso del guion, hallazgos y lo que falta).

El guion del PRD §9, con capturas, en devnet, en dos dispositivos o emuladores.

**Wallet para la demo del guardián:** **Phantom o Solflare en devnet**. Mock MWA Wallet **no guarda la llave al cerrarse**: sirve para desarrollar, no para la demo, porque el guardián perdería su bóveda.

## 9. Entorno de desarrollo

1. Node LTS (≥ 20) + pnpm ≥ 10.
2. Rust (rustup), Solana CLI (Agave) y Anchor vía `avm`, siguiendo https://www.anchor-lang.com/docs/installation.
3. `solana config set --url devnet`. Keypair de desarrollo **nuevo y solo para devnet**, con fondos del faucet: `solana airdrop 2` o https://faucet.solana.com.
4. Java 17 + Android SDK + un emulador con **bloqueo de pantalla (PIN)** y huella simulada (`adb -e emu finger touch 1`).
5. **Mock MWA Wallet** (desarrollo):
   - `git clone https://github.com/solana-mobile/mock-mwa-wallet`;
   - abrir `android/build.gradle` en Android Studio;
   - elegir la configuración `fakewallet` y hacer Run.
6. Para probar con wallets reales: Phantom o Solflare de Play Store en el emulador o teléfono, en modo devnet.
7. **USDC de devnet:** https://faucet.circle.com → red Solana Devnet → la dirección del guardián. Da 20 USDC cada 2 h por dirección. Si el faucet no ofrece Solana, usar el plan B de §10.2.
8. EAS CLI (`pnpm dlx eas-cli`) con una cuenta de Expo propia del constructor.

## 10. Spike y plan B

### 10.1 Spike M0 (máximo 3 h; si falla algo, se aplica §10.2 y se sigue)

1. Crear el proyecto con la plantilla.
2. Agregar Pollar y los polyfills de §6.1.
3. `pnpm android` (development build).
4. Verificar en este orden, anotando cada resultado en `docs/DECISIONS.md`:
   - a) conectar MWA (Mock) y firmar un memo en devnet;
   - b) login con Google de Pollar y obtener la dirección **Solana**;
   - c) `sendPayment` de 0.01 USDC (devnet, mint de Circle) desde el monedero a otra dirección;
   - d) crear la llave del dispositivo con `requireAuthentication` y firmar una transferencia de 0 SOL.

### 10.2 Plan B (sin preguntar; documentarlo)

| Falla | Plan B |
|---|---|
| (b) o (c): Pollar no da wallet Solana en devnet o no acepta el mint | **El monedero pasa a ser la misma llave del dispositivo.** `create_vault` recibe `monedero = protegido` (quitar la validación `monedero != protegido` detrás de una feature `monedero-is-protegido` o permitirlo de forma general) y "Pagar desde mi monedero" se hace con un `transfer_checked` normal firmado por la llave. Se mantiene el login con Google de Pollar si (b) funciona, y se documenta que el track de Pollar queda parcial. |
| Faucet de Circle sin Solana devnet | Crear un mint propio "dUSDC" de 6 decimales con `spl-token create-token --decimals 6` y un script `anchor/scripts/mint-dusdc.ts` que emite a cualquier dirección; `EXPO_PUBLIC_USDC_MINT` apunta a ese mint. |
| La plantilla `expo-kit-anchor` no existe | `expo-kit-minimal` + `anchor init` dentro de `anchor/` + `codama.mjs` como en §3. |
| `requireAuthentication` falla en el emulador | Probar en un dispositivo físico; si no hay, usar `LocalAuthentication.authenticateAsync()` antes de leer la semilla sin `requireAuthentication` y documentarlo como deuda de seguridad. |

## 11. Build, sitio y entrega

### 11.1 `app.json` (campos clave)

- `expo.name`: "Guardadito"
- `slug`: "guardadito"
- `scheme`: "guardadito"
- `android.package`: **"app.guardadito"** (inmutable; no cambiar nunca)
- `android.permissions`: `CAMERA`, `USE_BIOMETRIC`
- `version`: "1.0.0"
- `android.versionCode`: 1, que **sube en cada APK que se entregue**
- `plugins`: `expo-router`, `expo-camera` (con texto de permiso), `expo-secure-store`, `expo-local-authentication` (con `faceIDPermission`) y los que pida la plantilla
- `android.buildArchs` / gradle: incluir `arm64-v8a`

### 11.2 `eas.json`

```json
{
  "cli": { "appVersionSource": "local" },
  "build": {
    "development": { "developmentClient": true, "distribution": "internal", "android": { "buildType": "apk" } },
    "preview":     { "distribution": "internal", "android": { "buildType": "apk" } },
    "dapp-store":  { "android": { "buildType": "apk" } }
  }
}
```

- Build de entrega: `eas build -p android --profile dapp-store` (nube) o `--local` (Linux/macOS con SDK + NDK).
- Verificar con `apksigner verify --print-certs <apk>`.
- **No** subir ningún keystore al repo.
- Los `EXPO_PUBLIC_*` de producción van como variables de entorno de EAS (`eas env`) o en un `.env` local que no se commitea.

### 11.3 Sitio (`web/`)

- `index.html`:
  - qué es Guardadito, con la frase del producto;
  - cómo funciona, en 3 pasos;
  - aviso: **"Prototipo en red de pruebas (devnet). No uses dinero real."**;
  - enlaces a Términos, Privacidad y el repo;
  - correo de soporte `hola@guardadito.app` (placeholder; el dueño lo confirma).
- `terminos.html`:
  - software experimental y de código abierto (MIT), sin garantía;
  - solo devnet;
  - no es un banco ni un servicio de envío de dinero;
  - no custodia fondos: los controla un programa en la cadena con las reglas descritas;
  - el usuario es responsable de sus llaves;
  - ley aplicable: México.
- `privacidad.html`:
  - no hay servidores propios, analytics ni trackers;
  - lo que se guarda en el teléfono: el rol, la llave del dispositivo cifrada y la sesión de Pollar;
  - lo que ve Pollar (login con Google: ver la política de Pollar) y lo que ve la wallet;
  - **todo lo que pasa en la cadena es público**;
  - cómo borrar los datos: desinstalar la app;
  - contacto.
- Servir `/favicon.png` (512×512), que se usa como ícono de MWA.
- HTML semántico, responsive, sin JS obligatorio. Listo para cualquier hosting estático (el dueño lo despliega).

### 11.4 Assets del dApp Store (el constructor los genera en `store/`)

- `icon-512.png`: 512×512, **sin transparencia**.
- `banner-1200x600.png`.
- 4–8 capturas reales del APK (1080×1920 o similar), cubriendo:
  - inicio de la mamá;
  - sacar lo del día;
  - pagar;
  - QR;
  - inicio del guardián;
  - Pendientes;
  - congelar;
  - historial.
- `listing.md`:
  - descripción corta (≤ 80 caracteres);
  - descripción larga (≤ 4000);
  - "What's New" de la versión.

### 11.5 README (obligatorio, en inglés y en español, o en inglés con el pitch en español)

Debe incluir:
1. qué es y el problema;
2. **cómo funciona** (diagrama §1 + reglas R1–R9);
3. **riesgo máximo ante una estafa**;
4. stack;
5. **Program ID en devnet** + enlace al explorer;
6. cómo se integra Mobile Wallet Adapter;
7. **cómo se integra Pollar** (§5);
8. setup paso a paso (§9);
9. cómo correr los tests;
10. cómo construir el APK;
11. guion de la demo;
12. limitaciones conocidas (devnet, llave de la mamá ligada a su biometría, sin push);
13. licencia MIT.

**Sin** datos personales de nadie: ni nombres, ni correos, ni rutas locales.

### 11.6 `docs/VIDEO-SCRIPT.md`

Guion de **≤ 2 min**, que es lo que permite el track más estricto:

| Tiempo | Contenido |
|---|---|
| 0:00–0:15 | el problema (la llamada de estafa) |
| 0:15–0:30 | la solución en una frase |
| 0:30–1:40 | la demo, pasos 2→9 del PRD §9, con cortes |
| 1:40–2:00 | la arquitectura (MWA + Pollar + programa) y el Program ID |

## 12. Referencias oficiales

- Solana Mobile, React Native:
  - https://docs.solanamobile.com/get-started/react-native/installation
  - …/setup
  - …/mobile-wallet-adapter
- Anchor + React Native (plantilla `expo-kit-anchor`): https://docs.solanamobile.com/recipes/solana-development/anchor/react-native
- APK para el dApp Store: https://docs.solanamobile.com/dapp-store/build-and-sign-an-apk · Envío: https://docs.solanamobile.com/dapp-store/submit-new-app
- Mock MWA Wallet: https://github.com/solana-mobile/mock-mwa-wallet
- Anchor: https://www.anchor-lang.com/docs/installation · LiteSVM: https://www.anchor-lang.com/docs/testing/litesvm y https://github.com/LiteSVM/litesvm
- Codama: https://github.com/codama-idl/codama · https://github.com/codama-idl/renderers-js
- Pollar: README de `@pollar/core` y `@pollar/react-native` en npm (0.12.x)
- USDC devnet: https://developers.circle.com/stablecoins/usdc-contract-addresses · faucet https://faucet.circle.com

## 13. Definición de terminado (checklist del constructor)

- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test:app` y `pnpm test:program` en verde (pegar la salida en `docs/DECISIONS.md`)
- [ ] T1–T26 implementados y pasando
- [ ] Programa desplegado en devnet; Program ID en `.env.example` (como comentario), README y `Anchor.toml`
- [ ] APK `dapp-store` construido, verificado con `apksigner` e instalado en un emulador
- [ ] Demo del PRD §9 completa en devnet, con capturas en `docs/DEMO.md`
- [ ] `web/` completo; `store/` con ícono, banner, capturas y `listing.md`
- [ ] README según §11.5; `docs/VIDEO-SCRIPT.md`
- [ ] Ningún secreto, keypair, keystore ni dato personal en el repo (revisar con `git grep -nE "BEGIN|PRIVATE|keypair|\\.jks|\\.keystore"` y a ojo)
- [ ] `docs/DECISIONS.md` con todo lo que se desvió de este TDD y por qué
