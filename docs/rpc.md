# La app y el RPC de devnet

Cómo consulta la app a la red y qué pasa cuando el servidor rechaza peticiones. Lo marcado como "medido" se observó con dos teléfonos en la misma red contra el RPC público de devnet (noviembre de 2026).

Código: `frontend/src/infrastructure/solana/rpc.ts`, `rateLimit.ts`, `discovery.ts`, `vaultGateway.ts`, `confirm.ts` y `tx.ts`; `frontend/src/application/vaultExpectations.ts`.

## El problema (medido)

El RPC público limita por dirección IP. Dos teléfonos en la misma red comparten ese límite. Con una bóveda creada, cada teléfono refrescaba unas diez consultas a la vez y el servidor respondió:

```
429 Connection rate limits exceeded
```

Fueron 128 rechazos en media hora. El efecto visible fue un botón "Depositar" que no terminaba nunca.

Un caso importante: un depósito **sí llegó a la cadena**, pero la consulta que confirmaba el resultado recibió un 429 y la app lo presentó como fallo. Una persona que repite la operación en ese momento deposita dos veces.

## Los límites reales del RPC público (medidos)

Medido el 25 de noviembre de 2026 contra `api.devnet.solana.com`, con peticiones de prueba y leyendo las cabeceras `x-ratelimit-*` de sus respuestas. Los límites son **por dirección IP**: dos teléfonos en la misma red Wi-Fi los comparten.

| Límite | Valor medido | Qué pasa al rebasarlo |
|---|---|---|
| Peticiones HTTP | 40 cada 10 segundos. Por una sola conexión pasan 40 y la 41 falla; con una conexión nueva por petición fallaron a partir de la 34 a 37 | **Castigo:** el servidor responde `429 Connection rate limits exceeded` a todo lo que venga de esa IP durante 10 a 13 segundos. `Retry-After: 10` |
| Llamadas por método | `getTransaction`, `getProgramAccounts`, `getSignatureStatuses` y `getSignaturesForAddress`: 10 cada 10 s. `sendTransaction`: 20. `getMultipleAccounts` y `getAccountInfo`: 50. `getLatestBlockhash`: 100. `getBalance` y `getTokenAccountBalance`: 150 | Esa llamada falla con `429 Too many requests for a specific RPC call` |
| Conexiones websocket | 5 a la vez | La sexta no abre (`ws error`) |
| Suscripciones por websocket | Sin límite visible (7 en una conexión, aceptadas) | — |

Un lote JSON-RPC (varias llamadas en una petición HTTP) cuenta como **una** petición para el primer límite, pero cada llamada cuenta para el límite de su método. Las que lo rebasan vuelven con error en su casilla y las demás salen bien.

Dos consecuencias que explican casi todos los fallos vistos en teléfono:

- **Una firma con dos teléfonos rebasaba el límite.** Entre las peticiones de la firma, los refrescos de después en un teléfono y el aviso en vivo en el otro, se juntaban 35 a 40 peticiones en unos segundos. Eso disparaba el castigo.
- **Durante el castigo no sirve insistir.** Un reintento a 1 segundo recibe otro `429`. Cuatro reintentos a 1 segundo no alcanzan a salir de un castigo de 10.

## Qué hace la app

Código de la fila: `rateLimit.ts`; sus números están en `rpc.ts`.

1. **Presupuesto por teléfono: 16 peticiones cada 10 segundos.** Las consultas de fondo paran en 11; las otras 5 quedan para lo que espera una firma. Dos teléfonos suman 32, bajo el límite.
2. **Una sola fila**: como máximo 3 peticiones en vuelo y 250 ms entre un inicio y otro.
3. **Lo urgente pasa primero**: `sendTransaction`, `simulateTransaction`, `getLatestBlockhash` y `getSignatureStatuses` se adelantan a las consultas de fondo.
4. **Tras un `429`, la fila entera espera el castigo**: `Retry-After` más 2.5 segundos (12.5 en total), con tope de 15. No sale nada en ese rato, ni lo urgente. Después lo urgente sale primero. El reintento propio de `@solana/web3.js` está apagado.
5. **Pocos reintentos**: una consulta de fondo se repite una vez (el sondeo vuelve a preguntar solo); una urgente, dos.
6. **El botón lo dice**: si lo que espera una firma queda detenido por el castigo o por el presupuesto, el botón muestra "Red ocupada, espera…".
7. **Consultas de fondo cada 10 segundos** (historial cada 40), como dice el TDD §6.10. Cada refresco lee cuentas por dirección; ver la sección siguiente.
8. **Un reintento por consulta** en TanStack Query, en vez de tres.
9. **Una consulta de estado que falla no es una transacción que falla** (`confirmSignature`): la app sigue preguntando hasta 60 segundos. Solo la cadena puede decir que una transacción falló.
10. **Sin duplicados**: el segundo refresco tras una acción y el del aviso en vivo no repiten una lectura que ya va en camino.
11. **El historial llega por partes**: 5 transacciones nuevas por refresco, en una sola petición HTTP, y el refresco es cada 6 segundos mientras falte alguna. Lo ya leído se guarda mientras la app está abierta.

La firma del guardián no depende de la fila mientras la wallet está abierta: el blockhash se pide antes. Ver `wallet-mwa.md`.

Historia de los números anteriores, para no repetirlos: 4 inicios por segundo por teléfono (pensado para 100 peticiones cada 10 segundos, que no es el límite real), reintentos a 8 segundos (más cortos que el castigo) y reintentos urgentes a 1 segundo (todos caían dentro del castigo).

## Leer por dirección, no escanear el programa

Segundo problema (medido): con la fila puesta, casi todos los rechazos eran de `getProgramAccounts`, la consulta que escanea todas las cuentas del programa. El RPC público la limita más que a las demás. La app la usaba tres veces en cada refresco (bóveda, contactos, solicitudes) y cada rechazo esperaba 8 segundos antes de reintentar, hasta cuatro veces.

El efecto visible: el guardián aprobó una solicitud, la transacción quedó en la cadena en segundos, y su pantalla siguió mostrando la solicitud como pendiente cerca de un minuto. Antes de abrir la wallet la app también esperaba una de esas consultas.

Qué hace la app ahora (`discovery.ts` y `vaultGateway.ts`):

| Dato | Cómo se lee | Cuándo se escanea |
|---|---|---|
| Bóveda | `getMultipleAccounts` con la dirección conocida | La primera vez y cada 60 segundos |
| Solicitudes | `getMultipleAccounts`: la bóveda más las solicitudes derivadas de `(bóveda, id)` | Nunca. El contador de la bóveda dice cuántas hay y las cuentas no se cierran |
| Contactos | `getMultipleAccounts` con las direcciones conocidas | La primera vez y cada 30 segundos |
| Un contacto concreto | `getAccountInfo` de su dirección derivada | Nunca |

Peticiones por refresco de un teléfono, con una bóveda (calculado del código, no medido):

| Consulta | Peticiones | Cada cuánto |
|---|---|---|
| Bóveda y su saldo | 2 | 10 s |
| Contactos | 1 | 10 s |
| Solicitudes | 1 | 10 s |
| SOL de la cuenta que firma | 1 | 10 s |
| Saldo de USDC (wallet del guardián o monedero) | 1 | 10 s |
| SOL del protegido (solo en el inicio del guardián, para avisar si le falta) | 1 | 10 s |
| Historial | 1, más 1 por cada 5 transacciones que la app no ha visto | 40 s (6 s mientras falten) |
| Escaneo de bóvedas | 1 | 60 s |
| Escaneo de contactos | 1 | 30 s |

Son 6 o 7 peticiones cada 10 segundos por teléfono y 3 escaneos por minuto. Antes eran 3 escaneos en cada refresco.

La app aprende direcciones nuevas sin escanear:

- Al crear una bóveda o agregar un contacto, el caso de uso avisa al lector (`noteVault`, `noteContact`).
- Cuando el otro teléfono agrega un contacto, la dirección viene en el evento `ContactAdded` de la conexión en vivo.
- Un contacto cancelado es una cuenta cerrada: vuelve vacía y sale de la lista.
- Deslizar para refrescar en "Pendientes" fuerza un escaneo (`rescan`).

La conexión en vivo es una sola por bóveda para toda la app y solo atiende eventos de esa bóveda. En el RPC público se cae seguido (`ws error` en la consola), así que el sondeo de 10 segundos es el camino confiable y la conexión en vivo es una mejora cuando funciona. Cada evento recibido escribe `[live] …` en la consola de desarrollo.

## La pantalla no espera a la red

Después de una firma, la app muestra el resultado con lo que ya sabe:

- **Guardián, "Pendientes"**: la tarjeta desaparece al confirmarse la transacción y queda un aviso verde fijo con lo que hizo ("Aprobaste 5.00 USDC para Farmacia. El dinero ya salió de la bóveda."). El aviso se quita al salir de la pestaña.
- **Protegido, inicio**: cuando el guardián responde una solicitud aparece un aviso fijo ("Tu hijo/a aprobó tu solicitud. Ya se le pagaron $5.00 a Farmacia.") con el botón "Entendido". Lo ya visto se recuerda en el teléfono; solo se avisan respuestas de las últimas 24 horas.
- **Guardián, inicio**: al confirmarse "Congelar ahora" o "Descongelar", la bóveda cambia de color y el botón cambia en ese momento.
- **Los dos teléfonos**: el aviso en vivo de la cuenta de la bóveda trae su estado nuevo (pausa, gasto del día, reglas). La app lo pone en pantalla sin hacer una lectura.
- Tras cada acción propia la app refresca dos veces, al momento y 2.5 segundos después: el RPC son varios servidores y el primero en responder puede no tener todavía la transacción.

Cuarto problema (medido): el guardián congeló la bóveda, la firma se confirmó en menos de un segundo, y su pantalla siguió mostrando "Congelar ahora". Las lecturas de después recibieron `429` y esperaron 8 segundos. El teléfono del protegido, que recibió el aviso en vivo, mostró la pausa antes.

Una lectura atrasada no deshace lo que la app ya mostró (`vaultExpectations.ts`):

- Después de una firma propia la app recuerda 15 segundos qué campos de la bóveda cambió. Después de un aviso en vivo, 5 segundos.
- Si en ese plazo llega una lectura que no coincide, la app la toma por atrasada y conserva esos campos. El resto de la lectura (el saldo, por ejemplo) sí se usa.
- En cuanto una lectura coincide, las siguientes pasan sin tocar. Pasado el plazo manda la red.

`showVaultChange` en `presentation/hooks/queries.ts` hace las dos cosas: ajusta la caché de las consultas de bóveda y registra lo esperado.

El aviso al protegido depende de que su teléfono consulte la red: llega en unos 10 segundos con la app abierta. No hay notificaciones con la app cerrada.

Los cuatro avisos de "Pendientes" (aprobar, rechazar, activar, cancelar) usan el mismo mecanismo: `settle` en `frontend/app/guardian/(tabs)/pending.tsx` ajusta la caché de la consulta y guarda el aviso. El del protegido vive en `useRequestOutcomes` (`presentation/hooks/outcomes.ts`) y sus textos en `outcomeMessage` (`domain/request.ts`).

## Confirmar una transacción enviada

Tercer problema (medido): el guardián canceló un contacto y el botón se quedó girando varios segundos. La cancelación ya estaba en la cadena y el aviso en vivo ya había llegado, pero la consulta de confirmación recibió un `429` y la fila esperó 8 segundos antes de repetirla.

Qué hace la app ahora (`confirm.ts`, cableado en `tx.ts`):

- **Dos vías, gana la primera.** Consulta `getSignatureStatuses` y a la vez escucha el aviso en vivo de esa firma (`onSignature`). Si la consulta está atorada en la fila, el aviso en vivo confirma sin esperarla. Si la conexión en vivo está caída, la consulta sola alcanza.
- **Pregunta sin gastar el límite**: cada 1.5 segundos los primeros 9 segundos, después cada 2.5. El RPC permite 10 de estas consultas cada 10 segundos por IP; a 0.5 segundos un solo teléfono lo rebasaba.
- **El fallo solo lo declara la cadena**, por cualquiera de las dos vías. Una consulta que da error cuenta como "todavía no sé".
- **El botón dice el paso**: "Preparando…", "Esperando tu wallet…" o "Esperando tu huella…", después "Enviando…" y "Confirmando…"; y "Red ocupada, espera…" si la fila está detenida (`application/txProgress.ts`; lo muestra `BigButton` mientras está en carga).

En desarrollo, cada firma escribe cuánto tardó: `21:04:05 [tiempo] envío 420 ms, confirmación 1300 ms (aviso en vivo)`. Medido en teléfono: envío 1.2 segundos y confirmación 0.67 por el aviso en vivo.

## Para la demo

La app está ajustada para caber en el RPC público con dos teléfonos en la misma red, pero con poco margen: cualquier otro programa de esa red que use el mismo RPC gasta del mismo límite. Para grabar el video o presentar, usar un RPC propio de devnet y cambiar `EXPO_PUBLIC_RPC_URL` y `EXPO_PUBLIC_WS_URL`. Con un RPC de límites más altos conviene subir los números de `rpc.ts`. Esas variables se compilan dentro de la app: cualquier clave que lleve la URL queda a la vista de quien abra el APK.

**Escaneos en otro RPC (`EXPO_PUBLIC_SCAN_RPC_URL`, opcional).** Hay proveedores que no atienden `getProgramAccounts` en su plan gratuito (visto el 29-nov-2026: responde `400`, "not available on the Free tier"). Con esta variable los escaneos van a otro RPC, por ejemplo el público, y todo lo demás al de `EXPO_PUBLIC_RPC_URL`. Sin ella, todo va al mismo. Los escaneos son pocos (uno por lista, cada 60 segundos como mucho), pero el RPC público limita ese método a 10 cada 10 segundos por red y los rechazó varias veces en la prueba del 29-nov; la app los repite sola.

**Un RPC propio no arregló la firma tardía.** Se probó el 29-nov: con la app fuera del RPC público, la wallet siguió tardando lo mismo en mostrar la hoja. La causa era otra (`wallet-mwa.md`, "Resuelto: la hoja para firmar llegaba tarde").

## Cómo ver los rechazos

En un build de desarrollo, cada 429 escribe una línea en la consola del servidor de desarrollo:

```
21:04:05 [rpc] 429 en getMultipleAccounts (intento 1), la fila espera 12500 ms
```

Para medir los límites desde una computadora en la misma red: pedir `getHealth` con `curl -D -` y leer las cabeceras `x-ratelimit-*`.

## Pruebas

- `anchor/tests/rateLimit.test.ts` cubre la fila con un reloj manual: espaciado, máximo en vuelo, prioridad, presupuesto de fondo y urgente por ventana, castigo tras un `429` (nada sale, lo urgente pasa primero al terminar), `Retry-After`, rendición y fallo de red.
- `anchor/tests/confirm.test.ts` cubre la confirmación con un reloj manual: consulta, consulta que falla, fallo de la cadena, aviso en vivo que gana a una consulta atorada, sin conexión en vivo, y tiempo agotado. También los textos del botón y la edad máxima del blockhash.
- `anchor/tests/vaultExpectations.test.ts` cubre lo que la app ya sabe de la bóveda: lectura atrasada, lectura que coincide, caducidad, otras bóvedas y la corrección por el aviso en vivo.
- `anchor/tests/discovery.test.ts` cubre la lista de direcciones conocidas, los ids de solicitud a leer y el aviso al protegido.

La lectura por dirección contra la red no tiene prueba automática: se comprobó a mano en devnet que la bóveda, una solicitud y un contacto se leen y decodifican con las direcciones derivadas.
