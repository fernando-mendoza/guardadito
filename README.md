<p align="center"><img src="assets/brand/logo.png" alt="Logo de Guardadito" width="120"></p>

# Guardadito

Bóveda familiar con reglas, sobre Solana. Un hijo o hija (el **guardián**) protege el dinero que le manda a su mamá o papá (el **protegido**): tope diario, espera para contactos nuevos, solicitudes que el guardián aprueba y un botón para congelar. El guardián nunca puede retirar el dinero.

<p align="center"><img src="assets/brand/banner.png" alt="Guardadito: a family vault with rules, on Solana" width="720"></p>

<p align="center">
  <img src="assets/screenshots/01-elegir-rol.png" alt="Pantalla para elegir el rol" width="240">
  <img src="assets/screenshots/02-protegido-huella.png" alt="Pantalla del protegido: tu teléfono te protege" width="240">
  <img src="assets/screenshots/03-guardian-conectar.png" alt="Pantalla del guardián: conecta tu wallet" width="240">
</p>
<p align="center"><sub>Pantallas de la app, tomadas de su vista web. En el teléfono, el guardián conecta Phantom o Solflare.</sub></p>

> Estado: en construcción para un hackathon. Solo **devnet**. No usar con dinero real.

## Estructura

| Carpeta | Qué hay |
|---|---|
| `anchor/` | Programa `guardadito` (Anchor, Rust) y sus tests (LiteSVM + vitest) |
| `frontend/` | App Android (Expo + expo-router, TypeScript) |
| `docs/` | Documentación; ver la tabla de abajo |

## Documentación

| Documento | Para qué |
|---|---|
| `docs/PRD.md` | Qué hace el producto: reglas, historias de usuario y guion de la demo |
| `docs/TDD.md` | Diseño técnico: programa, app, pruebas y entrega |
| `docs/wallet-mwa.md` | Cómo firma el guardián con su wallet, qué exige la wallet y cómo leer un fallo |
| `docs/rpc.md` | Cómo consulta la app a la red: límite de peticiones, lecturas por dirección y resultado inmediato |
| `docs/pruebas-en-telefono.md` | Qué se probó en teléfonos reales, qué falló, cómo quedó y qué falta |
| `docs/entrada-y-salida-en-pesos.md` | Fuera del MVP: evaluación de una opción para fondear y retirar en pesos, y qué resolver antes de retomarlo |
| `anchor/DEPLOY.md` | Cómo desplegar el programa en devnet |

## Estado

- Programa desplegado en devnet: `8dfQbuBEjtueYsf7EFt89oQAR9HCWut6d5jYurGLPDwj`. 101 pruebas automáticas (programa y código puro de la app), sin red.
- App probada en dos teléfonos Android con Phantom: 8 de los 10 pasos del guion de la demo comprobados en la cadena (`docs/pruebas-en-telefono.md`).
- APK independiente (no necesita servidor de desarrollo): versión `v0.2` en [Releases](../../releases/latest). **Instalado y probado en un teléfono Android el 29-nov: funciona.**
- **Firma con Phantom en devnet, arreglada en `main` el 29-nov:** la hoja para firmar tardaba de 40 a 50 segundos y la transacción caducaba. Ahora cada transacción declara su comisión de prioridad y el blockhash se renueva al autorizar; comprobado en teléfono con el APK de desarrollo (3 firmas seguidas) y después con el APK `v0.2` instalado. El `v0.2` trae este arreglo; **el `v0.1` es anterior y no lo trae.** Detalle y mediciones: `docs/wallet-mwa.md`, "Resuelto: la hoja para firmar llegaba tarde".
- Falta: los pasos 5 y 10 del guion, probar con otras wallets, el sitio con `assetlinks.json` y la entrega al dApp Store.

## Qué usa de Solana y del teléfono

| Pieza | Cómo se usa | Dónde está |
|---|---|---|
| Programa propio (Anchor) | Guarda el USDC de la bóveda y hace cumplir las reglas: tope diario, espera de contactos nuevos, solicitudes, congelar | `anchor/programs/guardadito/` |
| Mobile Wallet Adapter | El guardián conecta su wallet y firma cada transacción. La app arma y envía la transacción; la wallet solo firma | `frontend/src/infrastructure/signers/mwa.ts` |
| Huella del teléfono | La llave del protegido vive en el almacén seguro del teléfono y cada firma pide huella o PIN | `frontend/src/infrastructure/signers/deviceKeySigner.ts` |
| Cámara | El guardián escanea el QR del protegido para emparejar los dos teléfonos | `frontend/app/guardian/scan.tsx` |
| Pollar | Adaptador para que el monedero del protegido sea una wallet administrada con entrada de Google. Se activa con `EXPO_PUBLIC_POLLAR_API_KEY`. **No está probado en teléfono**: las pruebas se hicieron sin esa llave, con la llave del dispositivo como monedero | `frontend/src/infrastructure/pollar/` |

La app es Expo + React Native nativa. **No se creó con la plantilla `solana-mobile create`**: es un proyecto Expo propio con las librerías oficiales de Mobile Wallet Adapter (`@solana-mobile/mobile-wallet-adapter-protocol` 3.0.2). Las diferencias con el diseño original están en `docs/TDD.md` §0.

## Probar la conexión y la firma (un solo teléfono)

Hace falta un teléfono Android con una wallet compatible con Mobile Wallet Adapter (Phantom o Solflare) puesta en **devnet**, con al menos 0.06 SOL de devnet (https://faucet.solana.com).

1. Descarga el APK de [Releases](../../releases/latest) (`v0.2`), instálalo y ábrelo.
2. Elige **"Soy el que manda el dinero"**.
3. Toca **"Conectar mi wallet"** y aprueba en la wallet. Esa es la conexión.
4. En "Escanear código", copia este código de ejemplo y toca **"Pegar código"**:
   ```
   {"v":1,"t":"guardadito-pair","p":"77zkYm4yTBXkDUfejv7nGYDqhybmMJQFywEY4zGs7jSu","m":"77zkYm4yTBXkDUfejv7nGYDqhybmMJQFywEY4zGs7jSu","n":"Mama"}
   ```
5. Toca **"Crear bóveda"** y aprueba en la wallet ("Connect" y luego "Confirm"). Esa es la firma: crea la bóveda en devnet.
6. Opcional: deposita USDC de devnet (https://faucet.circle.com, red Solana Devnet) y toca **"Congelar ahora"**.

El código de ejemplo usa una dirección sin dueño: sirve para crear la bóveda y firmar, pero nadie puede retirar de ella. Para el flujo completo hacen falta dos teléfonos: en el segundo se elige "Soy el que lo recibe" y el primero escanea su QR.

La wallet muestra avisos de identidad ("could not be verified") y pide dos toques por firma hasta que exista el sitio con `assetlinks.json` (`docs/wallet-mwa.md`).

## In English

Guardadito is a family vault with rules on Solana (devnet only). A son or daughter (the **guardian**) protects the money they send to a parent (the **protected** person): a daily cap, a waiting period for new contacts, requests the guardian approves, and a freeze button. The guardian can never withdraw.

- Native Android app (Expo + React Native) plus an Anchor program. The guardian connects and signs with Mobile Wallet Adapter; the protected person signs with a key stored on the phone behind the fingerprint.
- It was **not** scaffolded with `solana-mobile create`; it is a plain Expo project using the official Mobile Wallet Adapter libraries.
- The standalone APK is in [Releases](../../releases/latest) (`v0.2`).
- To try connect and sign with one phone: follow the six steps above (wallet on devnet with 0.06 SOL, choose "Soy el que manda el dinero", connect, paste the sample pairing code, create the vault).
- Signing with Phantom on devnet used to fail (the sign sheet took 40 to 50 seconds and the transaction expired). Fixed on `main` on Nov 29 and checked on a phone, first with the development build and then with the `v0.2` APK installed. `v0.2` includes the fix; `v0.1` predates it.
- What was actually tested on phones, and what is still open: `docs/pruebas-en-telefono.md` (Spanish).

## Requisitos

- Node 24 y pnpm 10
- Docker (para compilar el programa sin instalar Rust ni Anchor)
- Una cuenta de Expo y un teléfono Android (la app usa Mobile Wallet Adapter, así que no corre en Expo Go)

## Programa

```bash
cd anchor
./docker/anchor.sh build      # compila dentro del contenedor
pnpm install
pnpm test                     # 101 tests locales, sin red (programa + dominio de la app)
```

Despliegue en devnet: ver `anchor/DEPLOY.md`.

## App

```bash
cd frontend
cp .env.example .env          # completar EXPO_PUBLIC_PROGRAM_ID
pnpm install
pnpm typecheck
pnpm dlx eas-cli build -p android --profile development   # una vez: APK de desarrollo
pnpm start --dev-client       # después: recarga en vivo desde el teléfono
```

El guardián firma con una wallet de Solana instalada en el teléfono (Phantom o Solflare, en devnet). Qué exige la wallet y cómo leer un fallo: `docs/wallet-mwa.md`.

Cuando algo falla en el teléfono, la causa está en la consola del servidor de desarrollo, no en la pantalla. Las líneas que escribe la app están en `docs/pruebas-en-telefono.md`.

## Licencia

MIT. Ver `LICENSE`.
