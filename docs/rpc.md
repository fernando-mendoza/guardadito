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

## Qué hace la app

1. **Una sola fila para todas las peticiones** (`rateLimit.ts`): como máximo 3 en vuelo y 4 inicios por segundo. Un refresco de todas las consultas se vuelve una fila corta en vez de una ráfaga.
2. **Lo urgente pasa primero**: `sendTransaction`, `simulateTransaction`, `getLatestBlockhash` y `getSignatureStatuses` se adelantan a las consultas de fondo.
3. **Un 429 se reintenta en silencio**, hasta 4 veces, respetando `Retry-After` con un tope de 8 segundos. El reintento propio de `@solana/web3.js` está apagado para no sumar tráfico.
4. **Consultas de fondo cada 10 segundos** (historial cada 40), como dice el TDD §6.10. Es sostenible porque cada refresco lee cuentas por dirección; ver la sección siguiente.
5. **Un reintento por consulta** en TanStack Query, en vez de tres.
6. **Una consulta de estado que falla no es una transacción que falla** (`confirmSignature`): la app sigue preguntando hasta 60 segundos. Solo la cadena puede decir que una transacción falló. Si el tiempo se acaba, el mensaje pide revisar el saldo antes de repetir.
7. **Lo urgente no espera un `Retry-After` largo**: tras un `429`, una petición urgente se repite como máximo 1 segundo después (`urgentMaxBackoffMs`). Las de fondo siguen con el tope de 8.

Después del cambio (medido): 2 rechazos en la misma prueba, los dos resueltos por la fila sin que la persona viera un error.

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
| Historial | 1, más 1 por cada transacción que la app no ha visto | 40 s |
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
- **Pregunta seguido al principio**: cada 0.5 segundos los primeros 6 segundos, después cada 1.5.
- **El fallo solo lo declara la cadena**, por cualquiera de las dos vías. Una consulta que da error cuenta como "todavía no sé".
- **El botón dice el paso**: "Esperando tu wallet…" o "Esperando tu huella…", después "Enviando…" y "Confirmando…" (`application/txProgress.ts`; lo muestra `BigButton` mientras está en carga).

En desarrollo, cada firma escribe cuánto tardó: `[tiempo] envío 420 ms, confirmación 1300 ms (aviso en vivo)`.

## Para la demo

El RPC público sigue siendo compartido con todo el mundo. Para grabar el video o presentar, usar un RPC propio de devnet y cambiar `EXPO_PUBLIC_RPC_URL` y `EXPO_PUBLIC_WS_URL`. Esas variables se compilan dentro de la app: cualquier clave que lleve la URL queda a la vista de quien abra el APK.

## Cómo ver los rechazos

En un build de desarrollo, cada 429 escribe una línea en la consola del servidor de desarrollo:

```
[rpc] 429 en getProgramAccounts (intento 1), espero 8000 ms
```

## Pruebas

- `anchor/tests/rateLimit.test.ts` cubre la fila con un reloj manual: espaciado, máximo en vuelo, prioridad, reintentos, `Retry-After`, rendición y fallo de red.
- `anchor/tests/confirm.test.ts` cubre la confirmación con un reloj manual: consulta, consulta que falla, fallo de la cadena, aviso en vivo que gana a una consulta atorada, sin conexión en vivo, y tiempo agotado.
- `anchor/tests/vaultExpectations.test.ts` cubre lo que la app ya sabe de la bóveda: lectura atrasada, lectura que coincide, caducidad, otras bóvedas y la corrección por el aviso en vivo.
- `anchor/tests/discovery.test.ts` cubre la lista de direcciones conocidas, los ids de solicitud a leer y el aviso al protegido.

La lectura por dirección contra la red no tiene prueba automática: se comprobó a mano en devnet que la bóveda, una solicitud y un contacto se leen y decodifican con las direcciones derivadas.
