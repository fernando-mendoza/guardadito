# Guardadito

Bóveda familiar con reglas, sobre Solana. Un hijo o hija (el **guardián**) protege el dinero que le manda a su mamá o papá (el **protegido**): tope diario, espera para contactos nuevos, solicitudes que el guardián aprueba y un botón para congelar. El guardián nunca puede retirar el dinero.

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

- Programa desplegado en devnet. 74 pruebas automáticas (programa y dominio), sin red.
- App probada en dos teléfonos Android con Phantom: 8 de los 10 pasos del guion de la demo comprobados en la cadena.
- Falta: el resto del guion, el monedero con Pollar, el sitio con `assetlinks.json` y la entrega al dApp Store.

## Requisitos

- Node 24 y pnpm 10
- Docker (para compilar el programa sin instalar Rust ni Anchor)
- Una cuenta de Expo y un teléfono Android (la app usa Mobile Wallet Adapter, así que no corre en Expo Go)

## Programa

```bash
cd anchor
./docker/anchor.sh build      # compila dentro del contenedor
pnpm install
pnpm test                     # 74 tests locales, sin red (programa + dominio de la app)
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
