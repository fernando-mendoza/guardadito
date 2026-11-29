# Pruebas en teléfono

Qué se probó en teléfonos reales, cómo se comprobó, qué falló y cómo quedó. Este documento es la bitácora de la prueba manual que pide el TDD §8.3 con el guion del PRD §9.

Última actualización: 28 de noviembre de 2026.

## Montaje

| Pieza | Qué se usó |
|---|---|
| Teléfonos | Dos Android en la misma red Wi-Fi: A (guardián) y B (protegido) |
| App | APK de desarrollo (perfil `development` de `frontend/eas.json`) con recarga en vivo |
| Red | Solana devnet, RPC público (`api.devnet.solana.com`) |
| Wallet del guardián | Phantom en devnet, por Mobile Wallet Adapter |
| Firma del protegido | Llave del dispositivo, protegida con huella |
| Monedero del protegido | La misma llave del dispositivo: plan B del TDD §10.2, sin Pollar |
| Reglas de la bóveda | Tope diario de 5 USDC y modo demo (espera de 2 min, congelamiento de 5 min) |
| Moneda | USDC de devnet (faucet de Circle) |

## Cómo se comprobó cada paso

La pantalla no cuenta como prueba. Después de cada paso se consultó la cadena:

- `getSignaturesForAddress` de la bóveda: la transacción existe, sin error y finalizada.
- Saldos de token de la bóveda y del destino: el dinero se movió por el monto esperado.
- La cuenta de la bóveda decodificada: contador de solicitudes y gasto del día.

Esta regla salió de un fallo real: un depósito que la app mostró como fallido había llegado a la cadena (hallazgo 7).

## Guion del PRD §9: estado

Los montos son menores que los del guion porque el faucet entrega poco USDC.

| Paso | Qué dice el guion | Estado | Qué se hizo y se vio en la cadena |
|---|---|---|---|
| 1 | B elige su rol, crea su llave y muestra el QR | Hecho, con variante | Sin entrada con Google: la llave del dispositivo es también el monedero (plan B) |
| 2 | A conecta su wallet, escanea el QR y crea la bóveda | Hecho | Primera transacción firmada con Phantom. Costó cuatro arreglos (hallazgos 1 a 4) |
| 3 | A deposita | Hecho | Dos depósitos: 10 y 1 USDC. Bóveda en 11 |
| 4 | B saca lo del día con huella | Hecho | Retiro de 1 USDC. Bóveda en 10, monedero en 1. Primera firma con la llave del dispositivo |
| 5 | B paga desde su monedero | Falta | — |
| 6 | B agrega el contacto "Farmacia"; A lo activa | Hecho | Contacto en espera de 2 min; A lo activó desde Pendientes. Después B le pagó 1 USDC: bóveda en 9 |
| 7 | B pide más; A aprueba | Hecho | Solicitud de 5 USDC con 3 disponibles ese día. A aprobó: bóveda en 4, el contacto recibió 5. El gasto del día no cambió: lo aprobado no consume el tope |
| 8 | B agrega al estafador; A lo cancela | Hecho | B agregó "Licenciado" (en espera). A lo canceló desde Pendientes 48 segundos después: la cuenta del contacto se cerró y ya no aparece en la lista de B. La bóveda no se movió |
| 9 | A congela; B ve la pausa | Hecho | A congeló con una firma. B vio el aviso de pausa con la hora de fin (5 minutos después), "Hoy puedes sacar $0.00" y "Sacar lo del día" deshabilitado. En la cadena: la transacción existe, sin error y finalizada. El teléfono de A tardó en mostrarlo (hallazgo 13) |
| 10 | A descongela; historial en los dos | Falta | El historial sí mostró los eventos de los pasos anteriores en los dos teléfonos |

Reglas del programa confirmadas en la cadena con dinero de devnet:

- Un contacto nuevo no recibe pagos hasta que pasa la espera o el guardián lo activa.
- El guardián puede cancelar un contacto durante la espera y el contacto deja de existir.
- El tope diario limita los retiros y los pagos del protegido.
- Una solicitud aprobada paga por encima del tope y no lo consume.
- Las dos firmas conviven sobre la misma bóveda: huella en un teléfono, wallet en el otro.
- El guardián congela la bóveda con una firma y el protegido lo ve en su pantalla.

## Hallazgos

Cada fila es un fallo visto en teléfono. "Probado" dice si el arreglo se volvió a comprobar en teléfono.

| # | Qué vio la persona | Causa | Arreglo | Probado | Detalle |
|---|---|---|---|---|---|
| 1 | "Algo salió mal" al crear la bóveda | La wallet rechazó reutilizar el permiso guardado porque el sitio de la app no publica `assetlinks.json` | El permiso no se reutiliza por defecto | Sí | `wallet-mwa.md` |
| 2 | Phantom se queda con la pantalla borrosa | La app siguió en la misma sesión después del rechazo | Sesión nueva tras un rechazo | Sí | `wallet-mwa.md` |
| 3 | "Tardó demasiado" después de firmar | La transacción se armó antes de abrir la wallet y su blockhash caducó | El blockhash se pide dentro de la sesión, después de conectar | Sí | `wallet-mwa.md` |
| 4 | Phantom muestra "Connect" sin nombre y no deja firmar | Se probó quitar el `uri` de identidad; la wallet rechaza firmar sin él | El `uri` se manda siempre | Sí | `wallet-mwa.md` |
| 5 | El APK no empaquetaba | `web-streams-polyfill` 4 no resuelve en el empaquetador de Android | Versión 3 | Sí | `frontend/package.json` |
| 6 | "Depositar" no terminaba nunca | El RPC público rechazó peticiones (`429`): dos teléfonos comparten el límite por IP | Fila de peticiones con prioridad para lo que espera una firma | Sí | `rpc.md` |
| 7 | Un depósito se mostró como fallido y había llegado | La consulta que confirmaba el resultado recibió un `429` | Un error al consultar el estado no es un fallo: la app sigue preguntando | Sí | `rpc.md` |
| 8 | El botón decía "Deposi" y "tar" en dos líneas | El texto no se ajustaba al ancho | El texto se achica antes de partirse | Sí | `BigButton.tsx` |
| 9 | Al aprobar, la solicitud siguió en Pendientes cerca de un minuto | Cada refresco escaneaba el programa tres veces (`getProgramAccounts`) y el RPC rechazó los escaneos en cadena | Lecturas por dirección; la tarjeta sale al confirmarse la firma y queda un aviso fijo | Sí, al cancelar un contacto | `rpc.md` |
| 10 | La mamá no supo que su solicitud se pagó hasta abrir el Historial | No había aviso | Aviso fijo en su inicio, con "Entendido" | Sí | `rpc.md` |
| 11 | "Activar ya" en dos líneas | Dos palabras en un botón de medio ancho | El botón dice "Activar" | Sí | `pending.tsx` |
| 12 | Al cancelar un contacto, el botón se quedó girando varios segundos cuando la cancelación ya estaba en la cadena | La consulta de confirmación recibió un `429` y la fila esperó 8 segundos antes de repetirla | La confirmación llega por dos vías y gana la primera (consulta o aviso en vivo); lo urgente espera como máximo 1 segundo tras un `429`; el botón dice en qué paso va | Sí, al congelar: la firma se confirmó en 0.67 segundos por el aviso en vivo mientras la consulta recibía un `429`. Los textos del botón no se confirmaron a la vista | `rpc.md` |
| 13 | Después de congelar, el teléfono del guardián siguió mostrando "Congelar ahora" y la bóveda en verde; el del protegido ya mostraba la pausa | La pantalla esperaba a la siguiente lectura y el RPC la rechazó (`429`, espera de 8 segundos) | La pantalla cambia al confirmarse la firma, con lo que la app ya sabe. El aviso en vivo de la cuenta de la bóveda trae su estado nuevo y se usa sin leer. Una lectura atrasada no deshace el cambio | **No** | `rpc.md` |
| 14 | Varias veces: después de tocar "Connect", Phantom se quedó abierta sin pedir la firma. Al volver a la app salió "La red está ocupada" | Tres causas encadenadas. (1) La app gastaba más peticiones de las que el RPC público permite por red (unas 35 cada 10 segundos) y el RPC castiga con 10 a 13 segundos de rechazo total. (2) El blockhash se pedía dentro de la sesión con la wallet, y esa petición cayó en el castigo. (3) El reintento esperaba un temporizador, y los temporizadores no corren mientras la wallet está al frente | La transacción se prepara antes de abrir la wallet; dentro de la sesión solo hay llamadas a la wallet. La fila de peticiones respeta el límite medido y espera el castigo completo en vez de insistir. El botón dice "Preparando…" y "Red ocupada, espera…" | Sí: **no bastó**. La app ya no pide nada a la red durante la sesión, pero la firma siguió llegando tarde (hallazgo 16) | `wallet-mwa.md`, `rpc.md` |
| 15 | (No se vio; se encontró al medir) El historial pedía una transacción por petición y el RPC solo permite 10 lecturas de transacción cada 10 segundos | Abrir el historial en los dos teléfonos habría disparado el castigo | El historial llega de 5 en 5, en una petición, cada 6 segundos mientras falte | **No** | `rpc.md` |
| 16 | Con el arreglo 14 puesto: después de "Connect", Phantom queda en su pantalla de inicio. La hoja para firmar aparece de 40 a 50 segundos después, con "Couldn't fetch network fee", y al confirmar la app dice "Tardó demasiado" | **Dos causas, medidas el 29-nov.** (1) La transacción no declaraba comisión de prioridad ni límite de cómputo, y la wallet tardaba de 40 a 50 s en mostrar la hoja (lo más probable: intenta calcular la comisión por su cuenta y falla en devnet; inferido del antes y el después). (2) En devnet un blockhash dura unos 38 s (bloques de 250 ms), así que la firma siempre llegaba vencida (`Blockhash not found`). Lo que se creyó el 28-nov (wallet y app agotando juntas el cupo del RPC público) no era la causa de la espera: con la app en otro RPC la hoja tardó lo mismo | Toda transacción lleva sus instrucciones de `ComputeBudget` (`tx.ts`); el blockhash se renueva justo al autorizar, con límite nativo de 3 s (`freshBlockhash.ts`); si no se pudo renovar, la edad máxima baja de 45 a 20 s | **Sí**, 29-nov, APK de desarrollo con Phantom: 3 firmas del guardián seguidas, hoja en pocos segundos (11 a 14 s contando el toque), las 3 confirmadas. **Sí**, 29-nov, APK independiente `v0.2` instalado (usa el RPC público): funciona, según la prueba del autor; no quedó registro de tiempos porque el APK independiente no escribe en la consola de desarrollo | `wallet-mwa.md`, "Resuelto: la hoja para firmar llegaba tarde" |

## Observado y sin arreglar

| Qué | Por qué queda así |
|---|---|
| Aviso rojo "This app's identity could not be verified" y amarillo "This domain is new" en Phantom | Falta publicar el sitio con `assetlinks.json`. Lista de pasos en `wallet-mwa.md` |
| Dos toques por firma del guardián ("Connect" y "Confirm") | Misma causa: sin `assetlinks.json` la wallet no acepta el permiso guardado |
| Phantom muestra el USDC de devnet como "Unknown" al firmar | Es de la wallet en devnet; no depende de la app |
| La conexión en vivo con el RPC público se cae a ratos (`ws error`) | Cuando está arriba sí avisa: los dos teléfonos recibieron el evento de la cancelación del paso 8. El refresco cada 10 segundos cubre las caídas. En desarrollo el recuadro rojo de ese error ya no sale en pantalla; la línea sigue en la consola del servidor |
| El diálogo de huella del sistema tapa parte de la pantalla | Es el diálogo de Android; esperado |
| Cuando el aviso en vivo confirma una firma, la consulta que quedó en la fila se reintenta hasta 3 veces más | Son peticiones de sobra justo cuando la pantalla refresca. No tiene efecto visible; queda como mejora |
| El recuadro "ws error" y la conexión en vivo que se cae | El RPC público acepta 5 conexiones en vivo por red. En desarrollo, cada recarga de código podía dejar una abierta; ya se cierra la anterior. Si vuelve a pasar: cerrar la app por completo en los dos teléfonos y abrirla |
| Con la wallet al frente, los temporizadores de la app no corren | Medido en teléfono: un temporizador de 250 ms tardó 30, 47 y 94 segundos, lo que duró la wallet al frente. Por eso dentro de la sesión no se espera nada con temporizador |
| Si no se pudo renovar el blockhash al autorizar y la persona tardó más de 20 segundos en "Connect", la app no pide la firma y dice "Pasó mucho tiempo antes de firmar" | En devnet un blockhash dura unos 38 segundos (medido). Es preferible a firmar algo que ya no va a pasar. Con `assetlinks.json` será un solo toque. Este caso no se ha visto en teléfono |
| El aviso al protegido solo llega con la app abierta | Una notificación con la app cerrada necesita un módulo nativo y otro APK; fuera del MVP |

## Falta probar

0. Con el APK independiente `v0.2` (perfil `preview`, commit `ed3bc49`, RPC público): **instalado y probado en teléfono el 29-nov, funciona.** Falta anotar qué pasos del guion se recorrieron con él. El `v0.1` (commit `b08bed7`) no trae el arreglo 16.
1. **El arreglo 16 con otra wallet**: repetir la firma del guardián con Solflare, la wallet de un Seeker o la wallet de prueba del emulador.
2. El arreglo 13: al congelar y al descongelar, la pantalla del guardián cambia al momento.
3. **Revisión de seguridad del 28-nov (sin probar en teléfono):** el teléfono del protegido se queda con la bóveda con la que se emparejó (abrir la app del protegido ya emparejada y ver que sigue mostrando su bóveda), y el historial solo cuenta eventos escritos por el programa (abrir Historial en los dos teléfonos y ver los mismos movimientos de antes).
4. Ver en el botón los textos "Preparando…", "Esperando tu wallet…", "Enviando…" y "Confirmando…".
5. El historial completo en los dos teléfonos a la vez (arreglo 15).
6. Pasos 5 y 10 del guion.
7. Firma del guardián con Solflare y con la wallet de un Seeker.
8. El caso con `assetlinks.json` publicado: sin avisos y un toque por firma.
9. El monedero con Pollar.
10. Un RPC propio de devnet en vez del público.

## Cómo repetir la prueba

1. Generar el APK de desarrollo e instalarlo en los dos teléfonos (`README.md`, sección App).
2. En el teléfono A, instalar Phantom, ponerla en devnet y fondearla con SOL y USDC de devnet.
3. Arrancar el servidor de desarrollo en la misma red (`pnpm start --dev-client`) y abrir la app en los dos teléfonos.
4. Seguir el guion del PRD §9, con el modo demo activado al crear la bóveda.
5. Después de cada paso, consultar la cadena como dice "Cómo se comprobó cada paso".
6. Si algo falla, buscar en la consola del servidor las líneas `[tx:…]`, `[action:…]`, `[mwa]`, `[rpc]` y `[live]`. El mensaje de la pantalla no dice la causa.
7. Después de cambiar código de la conexión con la red, cerrar la app por completo en los dos teléfonos y volver a abrirla.

## Qué registra la consola en desarrollo

| Línea | Qué significa | Dónde se escribe |
|---|---|---|
| `[tx:<rol>] …` | Error real de un envío: nombre, código y logs del programa | `application/usecases/shared.ts` |
| `[action:<rol>] …` | Error de una acción que no pasó por el envío | `presentation/hooks/useAction.ts` |
| `[mwa] …` | Paso de la sesión con la wallet que falló | `infrastructure/signers/mwa.ts` |
| `[rpc] 429 en <método> (intento N), la fila espera X ms` | El RPC rechazó una petición: toda la fila espera el castigo y después la repite | `infrastructure/solana/rpc.ts` |
| `[mwa] paso 1: …` y `[mwa] paso 2: …` | La wallet abrió la sesión; la wallet autorizó. Una línea por paso, en el momento | `infrastructure/signers/mwa.ts` |
| `[mwa] blockhash renovado en X ms (el anterior tenía Y ms)` | Al autorizar se leyó un blockhash más nuevo. Si dice `no se pudo renovar`, la transacción sigue con el anterior | `infrastructure/signers/mwaGuardianSigner.ts` |
| `[mwa] sesión: autorizar X ms, firmar Y ms` | Cuánto tardó cada pantalla de la wallet | `infrastructure/signers/mwa.ts` |
| `[mwa] reloj: un temporizador de 250 ms tardó X ms` | Los temporizadores estuvieron detenidos con la wallet al frente (esperado; ver `wallet-mwa.md`) | `infrastructure/signers/mwa.ts` |
| `[live] <eventos>` | Llegó un cambio de la bóveda por la conexión en vivo | `infrastructure/solana/vaultGateway.ts` |
| `[tiempo] envío X ms, confirmación Y ms (aviso en vivo o consulta)` | Cuánto tardó cada parte de una firma y qué vía la confirmó | `infrastructure/solana/tx.ts` |

Cada línea empieza con la hora (`21:04:05 [rpc] …`). Nada de esto se escribe en un build que no sea de desarrollo.
