# Firma del guardián con Mobile Wallet Adapter

Cómo firma el guardián, qué exige la wallet y cómo diagnosticar un fallo. Todo lo que dice "medido" se observó en un teléfono Android con Phantom en devnet (noviembre de 2026), no sale de la documentación.

Código: `frontend/src/infrastructure/signers/mwa.ts` y `mwaGuardianSigner.ts`.

## Flujo de una firma

1. **Antes de abrir la wallet**, la app pide el blockhash y arma la transacción. El botón dice "Preparando…". Si la red no responde, el error sale aquí, dentro de la app, y la wallet no se abre.
2. La app abre **una sesión** con la wallet y dentro de ella solo hace dos llamadas:
   - `authorize`: la wallet muestra "Connect" (o nada, si acepta un permiso guardado).
   - `signTransactions`: la wallet muestra "Confirm transaction" y devuelve la transacción firmada.
3. Ya de vuelta en la app, se guarda el permiso, se envía la transacción con el RPC propio (`sendSignedTx`) y se espera la confirmación.

Código: `infrastructure/signers/mwaGuardianSigner.ts` (pasos 1 y 3) y `infrastructure/signers/mwa.ts` (paso 2).

### Regla: dentro de la sesión no se espera nada que no sea la wallet

Dentro de la sesión no se consulta la red, no se guarda nada en el teléfono y no se usa ningún temporizador. Solo llamadas a la wallet.

Por qué (visto en teléfono y comprobado en el código de las librerías):

- Mientras la wallet está al frente, la actividad de la app está en pausa. React Native no ejecuta los temporizadores de una app en pausa (`JavaTimerManager`: al pausar quita la llamada por cuadro, y `doFrame` no hace nada si está en pausa y no hay una tarea en segundo plano). Un `setTimeout` puesto en ese momento no corre hasta que la persona vuelve a la app.
- La librería de MWA arranca una tarea en segundo plano al abrir la sesión, que mantendría vivos los temporizadores, pero su función en JavaScript termina al instante y la tarea se cierra enseguida. En la práctica no los mantiene.
- Las llamadas a la wallet sí tienen límite: la librería nativa corta cada una a los 90 segundos y la asociación a los 10.

El fallo que originó la regla: la app pedía el blockhash **después** de `authorize`. El RPC rechazó esa petición (`429`), el reintento esperaba un temporizador, y el temporizador no corría. Phantom se quedó abierta después de "Connect", sin nada que firmar, hasta que la persona volvió a la app; ahí corrieron los reintentos, fallaron y salió "La red está ocupada". Lo mismo podía pasar sin `429`: la fila de peticiones también espera con un temporizador entre una petición y otra.

En desarrollo, cada sesión mide esto en el teléfono: si un temporizador de 250 ms tarda más de un segundo, la consola escribe `[mwa] reloj: un temporizador de 250 ms tardó … ms`.

### El blockhash se pide antes y tiene edad máxima

Un blockhash vive cerca de 60 segundos. Como ahora se pide antes de abrir la wallet, el tiempo que la persona pasa en "Connect" y "Confirm" corre contra ese minuto.

- Si al terminar `authorize` el blockhash tiene más de 45 segundos, la app no pide la firma: cierra la sesión y dice "Pasó mucho tiempo antes de firmar. Inténtalo de nuevo." (`infrastructure/solana/blockhashAge.ts`).
- Si caduca después de firmar, el envío falla con `Blockhash not found` y el mensaje es "Tardó demasiado. Intenta de nuevo.". La transacción caducada no se puede cobrar después.

En las pruebas, "Connect" más "Confirm" tomaron menos de 15 segundos. Con `assetlinks.json` publicado será un solo toque.

Una versión anterior de este documento decía lo contrario ("el blockhash se pide después de autorizar"). Se cambió porque aquella vez la demora venía de sesiones fallidas y repetidas, no de la persona, y porque una petición de red dentro de la sesión puede dejar la wallet colgada.

### La wallet firma y la app envía

Así la red es siempre la de la app y un fallo trae los logs del programa. `signTransactions` es opcional en MWA 2.0; ver "Pendiente".

## Verificación de identidad (Digital Asset Links)

La app se presenta ante la wallet con `{ name, uri, icon }`. El `uri` es `EXPO_PUBLIC_APP_URL`.

La wallet comprueba que ese sitio reconoce a la app. Para eso el sitio debe servir:

```
https://<sitio>/.well-known/assetlinks.json
```

con el `package` de Android (`app.guardadito`) y la huella SHA-256 del certificado con el que se firmó el APK:

```json
[
  {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {
      "namespace": "android_app",
      "package_name": "app.guardadito",
      "sha256_cert_fingerprints": ["<HUELLA SHA-256 DEL CERTIFICADO>"]
    }
  }
]
```

La huella se lee en las credenciales de Android del proyecto en EAS. Todos los perfiles de build usan el mismo certificado.

### Qué hace Phantom según el caso (medido)

| Identidad que manda la app | Petición | Resultado |
|---|---|---|
| `uri` sin `assetlinks.json` | `authorize` nueva | Aviso rojo "This app's identity could not be verified". Deja conectar y firmar (con aviso amarillo "This domain is new") |
| `uri` sin `assetlinks.json` | `authorize` con `auth_token` guardado | Rechazada siempre: `-1 / authorization request failed` |
| Igual, y se sigue en la misma sesión | cualquier otra | La wallet se queda con la pantalla borrosa; la sesión termina en `CancellationException` |
| Sin `uri` | `signTransactions` | Rechazada sin mostrar nada: `-3 / sign request declined` |
| `uri` con `assetlinks.json` válido | todas | Sin probar todavía. Se espera: sin avisos y permiso reutilizable |

### Consecuencia en la app

- El `uri` se manda siempre.
- El permiso guardado (`auth_token`) **no** se reutiliza por defecto: cada firma pide dos toques, "Connect" y "Confirm".
- Con `EXPO_PUBLIC_MWA_REAUTH=1` la app reutiliza el permiso (un toque por firma). Activarlo solo cuando el sitio ya sirva `assetlinks.json`.
- Si aun así la wallet rechaza el permiso, la app cierra esa sesión y abre otra con una autorización nueva. No continúa en la sesión rechazada.

### Lista para la entrega

1. Publicar el sitio en HTTPS con `/.well-known/assetlinks.json` y `/favicon.png`.
2. Poner `EXPO_PUBLIC_MWA_REAUTH=1` en el perfil `base` de `frontend/eas.json`.
3. Generar un APK nuevo y comprobar en teléfono: sin aviso rojo y un solo toque en la segunda firma.

## Errores de la wallet y su mensaje

La traducción vive en `frontend/src/domain/errors.ts` (`translateError`) y está cubierta en `anchor/tests/domain.test.ts`.

| Texto que llega | Qué significa | Mensaje al guardián |
|---|---|---|
| `-1/authorization request failed` | Rechazó conectar, o la wallet rechazó el permiso guardado | "Cancelaste la firma." |
| `-3/sign request declined` | Rechazó firmar, o la wallet no aceptó la identidad | "Cancelaste la firma." |
| `java.util.concurrent.CancellationException` | La sesión se cerró sin respuesta | "La wallet se cerró antes de firmar. Intenta de nuevo." |
| `Blockhash not found` | La transacción caducó antes de enviarse | "Tardó demasiado. Intenta de nuevo." |
| (no llega a la wallet) | El blockhash ya tenía más de 45 segundos al terminar "Connect" | "Pasó mucho tiempo antes de firmar. Inténtalo de nuevo." |
| `429` al preparar | El RPC rechazó el blockhash tres veces seguidas; la wallet no se abrió | "La red está ocupada. Espera unos segundos e intenta de nuevo." |

## Cómo diagnosticar un fallo

La app nunca muestra el error crudo a la persona. En un build de desarrollo lo escribe en la consola:

- `[tx:<rol>] …`: el error real de un envío, con nombre, código y logs del programa.
- `[action:<rol>] …`: un error que no pasó por el envío.
- `[mwa] …`: qué paso de la sesión con la wallet falló.
- `[mwa] paso 1: la wallet abrió la sesión a los X ms` y `[mwa] paso 2: la wallet autorizó a los X ms`: una línea por paso, en el momento. Si una sesión se queda detenida, la última línea dice dónde.
- `[mwa] sesión: autorizar X ms, firmar Y ms`: cuánto tardó cada respuesta de la wallet. Incluye lo que tarda la persona.
- `[mwa] reloj: …`: confirma en ese teléfono que los temporizadores se detienen con la wallet al frente.

Todas las líneas llevan la hora (`21:04:05 [rpc] …`): el orden entre dos líneas es lo que separa la causa de la consecuencia.

El servidor de desarrollo (`pnpm start --dev-client`) imprime esas líneas en la máquina de quien desarrolla. Los cambios de TypeScript llegan al teléfono con recarga en vivo: no hace falta generar otro APK para probar un arreglo.

Después de un intento, conviene confirmar en la cadena si la transacción llegó, en vez de fiarse de la pantalla.

## Abierto: la hoja para firmar llega tarde

Visto el 25 y el 28 de noviembre de 2026 con Phantom en modo de pruebas (devnet), ya con el flujo de arriba (nada de red dentro de la sesión). **Causa medida; arreglo pendiente.**

- Qué ve la persona: aprueba "Connect" y Phantom queda en su pantalla de inicio, con el saldo sin cargar. La hoja "Confirm transaction" aparece hasta un minuto después, con los avisos "There was a problem estimating the fee" y "Couldn't fetch network fee". Al volver, la app dice "Tardó demasiado".
- Qué midió la app (28-nov): la sesión abrió en 1.6 segundos, la wallet autorizó a los 7.5 y la app pidió la firma en ese instante. La respuesta de la firma tardó 47 segundos. La espera es de la wallet, no de la app.
- **La app no se congela en segundo plano.** Un diagnóstico temporal le hizo pedir una respuesta por segundo a la computadora de desarrollo durante toda la sesión, sin temporizadores: llegaron 48 en 54 segundos, sin huecos.
- **Lo que pasa:** la wallet en modo de pruebas usa el mismo RPC público que la app, desde la misma dirección IP. Con la wallet al frente y la app en pausa, la red hizo entre 55 y 77 peticiones cada 10 segundos (el límite es 40) y el RPC rechazó todo mientras la wallet estuvo abierta. Medido con los contadores `x-ratelimit-*` del propio RPC, leídos desde otra computadora de la misma red (`docs/rpc.md`). Al cerrar la wallet, el uso bajó a 3 en 20 segundos.
- Consecuencia: la wallet no logra calcular la comisión ni simular, muestra la hoja tarde, la firma llega con el blockhash por caducar y el envío de la app cae en el castigo que dejó la wallet (`429` y luego `Blockhash not found`). No se mueve dinero.
- Sin medir todavía: cuántas peticiones hace la wallet sola al abrirse. De eso depende si basta con sacar a la app del RPC público.
- Arreglo previsto: que la app use un RPC propio (`EXPO_PUBLIC_RPC_URL` y `EXPO_PUBLIC_WS_URL`). Así la app no gasta el cupo público de la red, y sus envíos no caen en el castigo que provoque la wallet. En la red principal las wallets usan su propia infraestructura y este cruce no existe.

## Pendiente

- Cerrar el punto abierto de arriba: RPC propio para la app y repetir la firma.
- Probar `signTransactions` con Solflare y con la wallet de un Seeker. Si alguna no lo ofrece, usar `signAndSendTransactions` como alternativa (es la petición obligatoria de MWA 2.0).
- Probar el caso con `assetlinks.json` válido.
- `signAndSendTransactions` no llegó a probarse en una sesión sana.
- Probar en teléfono el flujo nuevo (blockhash antes de abrir la wallet), incluido tardar más de 45 segundos en "Connect".

## Diferencia con el TDD

El TDD §6.8 describe la firma con `@wallet-ui/react-native-kit`. La app usa `@solana/web3.js` 1.x con `@solana-mobile/mobile-wallet-adapter-protocol-web3js`, y este documento describe lo que hay.
