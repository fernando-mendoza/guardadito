# Guardadito

Bóveda familiar con reglas en Solana (devnet). Fuente de verdad del producto: `docs/PRD.md` y `docs/TDD.md`.

## Estructura

- `anchor/` — programa Anchor `guardadito` + tests LiteSVM/vitest (`anchor/tests`, importan código de `frontend/src`)
- `frontend/` — app Expo (Android), capas en `src/`: `domain`, `program` (cliente a mano), `application`, `infrastructure`, `presentation`; rutas en `app/`

## Comandos

- Programa: `cd anchor && ./docker/anchor.sh build` · tests `pnpm test` (necesitan `anchor/target/`)
- App: `cd frontend && pnpm install && pnpm typecheck` · `pnpm lint`
- Builds: EAS en la nube, perfiles `development` (dev client), `preview` y `dapp-store` (todos APK)

## Reglas

- Siempre **pnpm** (`node-linker=hoisted` en `frontend/.npmrc`)
- `android.package` = `app.guardadito`: no cambiarlo nunca
- Nunca commitear llaves: `anchor/target/`, `*-keypair.json`, `.env`, keystores
- Solo devnet. La app no tiene backend propio
- Expo Go no sirve (MWA es nativo): probar con el APK de desarrollo
- El repo se hará público: nada de datos personales ni de infraestructura privada en código, docs o commits
