# Guardadito

Bóveda familiar con reglas, sobre Solana. Un hijo o hija (el **guardián**) protege el dinero que le manda a su mamá o papá (el **protegido**): tope diario, espera para contactos nuevos, solicitudes que el guardián aprueba y un botón para congelar. El guardián nunca puede retirar el dinero.

> Estado: en construcción para un hackathon. Solo **devnet**. No usar con dinero real.

## Estructura

| Carpeta | Qué hay |
|---|---|
| `anchor/` | Programa `guardadito` (Anchor, Rust) y sus tests (LiteSVM + vitest) |
| `frontend/` | App Android (Expo + expo-router, TypeScript) |
| `docs/` | `PRD.md` (producto), `TDD.md` (diseño técnico), `wallet-mwa.md` (firma con la wallet) y `rpc.md` (límites del RPC) |

## Requisitos

- Node 24 y pnpm 10
- Docker (para compilar el programa sin instalar Rust ni Anchor)
- Una cuenta de Expo y un teléfono Android (la app usa Mobile Wallet Adapter, así que no corre en Expo Go)

## Programa

```bash
cd anchor
./docker/anchor.sh build      # compila dentro del contenedor
pnpm install
pnpm test                     # tests locales, sin red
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

## Licencia

MIT. Ver `LICENSE`.
