# Guardadito

Bóveda familiar con reglas en Solana (devnet). Fuente de verdad del producto: `docs/PRD.md` y `docs/TDD.md`. Firma con la wallet y su diagnóstico: `docs/wallet-mwa.md`. Límites del RPC, lecturas por dirección y resultado inmediato: `docs/rpc.md`. Qué se probó en teléfono y qué falta: `docs/pruebas-en-telefono.md`.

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
- Antes de tocar la firma del guardián, leer `docs/wallet-mwa.md`: la wallet rechaza peticiones según la identidad de la app; el blockhash se pide antes de abrir la sesión y se renueva al autorizar
- **Dentro de la sesión con la wallet solo van llamadas a la wallet**: nada de almacenamiento, temporizadores ni esperas de red. Con la wallet al frente la app está en pausa y sus temporizadores no corren; la wallet se queda abierta sin nada que firmar. Única excepción: la lectura del blockhash de `freshBlockhash.ts`, con límite nativo de 3 segundos y sin pasar por la fila
- **Toda transacción lleva sus instrucciones de `ComputeBudget`** (`prepareTx`): sin ellas Phantom tarda de 40 a 50 segundos en mostrar la hoja para firmar en devnet
- **Una transacción no dura un minuto**: en devnet se midieron bloques de 250 ms, o sea unos 38 segundos de vigencia. No diseñar nada que dependa de más
- No subir el ritmo de peticiones sin medir: el RPC público permite 40 por red cada 10 segundos y castiga con 10 a 13 segundos de rechazo total (`docs/rpc.md`)
- Un error en el teléfono se diagnostica con las líneas `[tx:…]` y `[mwa]` del servidor de desarrollo, no con el mensaje de la pantalla
- Después de enviar una transacción, un error al consultar su estado no significa que falló: verificar en la cadena antes de repetir (`docs/rpc.md`)
- No agregar lecturas con `getProgramAccounts` al refresco: el RPC público las rechaza. Leer por dirección (`docs/rpc.md`)
- Después de una firma, la pantalla muestra el resultado con lo que ya sabe; no espera a la siguiente consulta
- Un arreglo de algo visto en teléfono se anota en `docs/pruebas-en-telefono.md`, con "Probado: No" hasta volver a comprobarlo en teléfono
- Si cambia un texto o un comportamiento de una historia, actualizar el PRD en el mismo commit
- El repo se hará público: nada de datos personales ni de infraestructura privada en código, docs o commits
