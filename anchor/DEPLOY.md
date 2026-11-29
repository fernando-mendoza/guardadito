# Desplegar el programa `guardadito` en devnet

Program ID: `8dfQbuBEjtueYsf7EFt89oQAR9HCWut6d5jYurGLPDwj`

La app lee esa dirección de `EXPO_PUBLIC_PROGRAM_ID` (`frontend/.env`).

No hace falta instalar Rust, Solana ni Anchor: todo corre en un contenedor
(`docker/Dockerfile`, Anchor 1.2.2) a través de `./docker/anchor.sh`.

## Llaves (fuera del repo)

| Llave | Dónde vive | Para qué |
|---|---|---|
| Programa | `anchor/target/deploy/guardadito-keypair.json` (gitignored) | fija el Program ID |
| Deployer | `~/.config/guardadito-solana/id.json` | paga el despliegue y es la autoridad de actualización |

Si clonas el repo en otra máquina no tendrás la llave del programa: corre
`./docker/anchor.sh build` y luego `./docker/anchor.sh keys sync` para generar
un ID propio, y actualiza `Anchor.toml` (`[programs.devnet]`) y `EXPO_PUBLIC_PROGRAM_ID`.

## Pasos

```bash
cd anchor
./docker/anchor.sh build
pnpm install && pnpm test                      # 101 tests, sin red

./docker/anchor.sh -- solana address           # dirección del deployer
# Fondear con ~3 SOL de devnet en https://faucet.solana.com
./docker/anchor.sh -- solana balance --url devnet

./docker/anchor.sh deploy --provider.cluster devnet
./docker/anchor.sh -- solana program show 8dfQbuBEjtueYsf7EFt89oQAR9HCWut6d5jYurGLPDwj --url devnet
```

## Después de desplegar

- USDC de prueba: https://faucet.circle.com → *Solana Devnet* → dirección de la wallet del guardián.
- SOL de prueba para el guardián: https://faucet.solana.com.
