# La app y el RPC de devnet

Cómo consulta la app a la red y qué pasa cuando el servidor rechaza peticiones. Lo marcado como "medido" se observó con dos teléfonos en la misma red contra el RPC público de devnet (noviembre de 2026).

Código: `frontend/src/infrastructure/solana/rpc.ts`, `rateLimit.ts` y `tx.ts`.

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
4. **Consultas de fondo cada 20 segundos** (historial cada 40). El TDD §6.10 dice 10; la conexión en vivo (`useVaultLive`) ya refresca en cada cambio, así que el sondeo es solo respaldo.
5. **Un reintento por consulta** en TanStack Query, en vez de tres.
6. **Una consulta de estado que falla no es una transacción que falla** (`confirmSignature`): la app sigue preguntando hasta 60 segundos. Solo la cadena puede decir que una transacción falló. Si el tiempo se acaba, el mensaje pide revisar el saldo antes de repetir.

Después del cambio (medido): 2 rechazos en la misma prueba, los dos resueltos por la fila sin que la persona viera un error.

## Para la demo

El RPC público sigue siendo compartido con todo el mundo. Para grabar el video o presentar, usar un RPC propio de devnet y cambiar `EXPO_PUBLIC_RPC_URL` y `EXPO_PUBLIC_WS_URL`. Esas variables se compilan dentro de la app: cualquier clave que lleve la URL queda a la vista de quien abra el APK.

## Cómo ver los rechazos

En un build de desarrollo, cada 429 escribe una línea en la consola del servidor de desarrollo:

```
[rpc] 429 en getProgramAccounts (intento 1), espero 8000 ms
```

## Pruebas

`anchor/tests/rateLimit.test.ts` cubre la fila con un reloj manual: espaciado, máximo en vuelo, prioridad, reintentos, `Retry-After`, rendición y fallo de red.
