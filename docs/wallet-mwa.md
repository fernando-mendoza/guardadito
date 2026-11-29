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

Dentro de la sesión no se guarda nada en el teléfono, no se usa ningún temporizador y no se espera a la red. Solo llamadas a la wallet, con una excepción acotada: una lectura del blockhash con límite nativo de 3 segundos (ver "El blockhash se pide antes, se renueva al autorizar…").

Por qué (visto en teléfono y comprobado en el código de las librerías):

- Mientras la wallet está al frente, la actividad de la app está en pausa. React Native no ejecuta los temporizadores de una app en pausa (`JavaTimerManager`: al pausar quita la llamada por cuadro, y `doFrame` no hace nada si está en pausa y no hay una tarea en segundo plano). Un `setTimeout` puesto en ese momento no corre hasta que la persona vuelve a la app.
- La librería de MWA arranca una tarea en segundo plano al abrir la sesión, que mantendría vivos los temporizadores, pero su función en JavaScript termina al instante y la tarea se cierra enseguida. En la práctica no los mantiene.
- Las llamadas a la wallet sí tienen límite: la librería nativa corta cada una a los 90 segundos y la asociación a los 10.

El fallo que originó la regla: la app pedía el blockhash **después** de `authorize`. El RPC rechazó esa petición (`429`), el reintento esperaba un temporizador, y el temporizador no corría. Phantom se quedó abierta después de "Connect", sin nada que firmar, hasta que la persona volvió a la app; ahí corrieron los reintentos, fallaron y salió "La red está ocupada". Lo mismo podía pasar sin `429`: la fila de peticiones también espera con un temporizador entre una petición y otra.

En desarrollo, cada sesión mide esto en el teléfono: si un temporizador de 250 ms tarda más de un segundo, la consola escribe `[mwa] reloj: un temporizador de 250 ms tardó … ms`.

### El blockhash se pide antes, se renueva al autorizar y tiene edad máxima

Una transacción vale 150 bloques desde que se leyó su blockhash. Cuánto tiempo es eso depende de la red: **medido en devnet el 29-nov-2026, un bloque cada 250 ms, o sea unos 38 segundos** (121 bloques en 30.3 s). Con bloques de 400 ms sería un minuto, que es el número que suele citarse.

1. La app lee el blockhash **antes** de abrir la wallet (`prepareTx`). Si la red no responde, la persona se entera en la app y la wallet no se abre.
2. Justo cuando la wallet termina de autorizar, la app lee **otro blockhash, más nuevo**, y lo pone en la transacción (`infrastructure/solana/freshBlockhash.ts`). Así el tiempo que la persona pasó en "Connect" (de 5 a 14 segundos medidos) no cuenta contra la vigencia.
3. Si esa segunda lectura falla, la transacción sigue con el blockhash del paso 1. En ese caso, si ya tiene más de 20 segundos, la app no pide la firma: cierra la sesión y dice "Pasó mucho tiempo antes de firmar. Inténtalo de nuevo." (`infrastructure/solana/blockhashAge.ts`).
4. Si caduca después de firmar, el envío falla con `Blockhash not found` y el mensaje es "Tardó demasiado. Intenta de nuevo.". La transacción caducada no se puede cobrar después.

La lectura del paso 2 es la **única** petición de red permitida dentro de la sesión, y cumple la regla de arriba de otra forma:

- no usa temporizadores: su límite de 3 segundos es el tiempo de espera nativo de `XMLHttpRequest`, que corre aunque la app esté en pausa;
- no pasa por la fila de peticiones (la fila espera con temporizadores);
- nunca lanza un error ni espera más de ese límite: ante cualquier fallo devuelve "no hay blockhash nuevo".

Que una petición de red sí se completa con la wallet al frente está medido (28-nov: 48 respuestas en 54 segundos, sin huecos). En teléfono, la segunda lectura tardó de 0.2 a 0.6 segundos.

Historia: primero el blockhash se pedía después de autorizar, por la fila de peticiones; cuando el RPC rechazaba esa petición, el reintento esperaba un temporizador detenido y la wallet quedaba colgada. Luego se pidió solo antes de abrir la wallet; con eso la transacción caducaba cuando la wallet tardaba en mostrar la hoja. La forma actual tiene las dos lecturas.

### La transacción lleva su propio presupuesto de cómputo

Toda transacción que arma la app empieza con dos instrucciones de `ComputeBudget`: límite de 400,000 unidades y precio de 1 micro-lamport por unidad (menos de un lamport en total). Ver "Resuelto: la hoja para firmar llegaba tarde".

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

## Resuelto: la hoja para firmar llegaba tarde

Visto del 25 al 29 de noviembre de 2026 con Phantom en modo de pruebas (devnet). Arreglado el 29-nov y comprobado en teléfono con el APK de desarrollo.

**Qué veía la persona:** aprobaba "Connect" y Phantom quedaba en su pantalla de inicio. La hoja "Confirm transaction" aparecía de 40 a 50 segundos después, con los avisos "There was a problem estimating the fee" y "Couldn't fetch network fee". Al confirmar, la app decía "Tardó demasiado". No se movía dinero.

**Eran dos problemas encadenados:**

1. **La wallet tardaba en mostrar la hoja.** La transacción no declaraba comisión de prioridad ni límite de cómputo. Al agregar las dos instrucciones de `ComputeBudget` (`prepareTx` en `infrastructure/solana/tx.ts`), la espera desapareció. La explicación más probable es que la wallet, cuando la transacción no las trae, intenta calcular una comisión por su cuenta, y que ese cálculo falla en devnet después de una espera larga. Eso está **inferido del antes y el después**, no confirmado con el código de la wallet.
2. **La transacción caducaba durante esa espera.** En devnet un blockhash dura unos 38 segundos (bloques de 250 ms, medido), no un minuto. Con 5 a 14 segundos de "Connect" y 40 a 50 de espera, toda firma llegaba vencida: `Transaction simulation failed: Blockhash not found`. Para esto la app ahora renueva el blockhash al autorizar (sección "El blockhash se pide antes, se renueva al autorizar…").

**Mediciones (tiempo entre pedir la firma y recibirla, incluye el toque de la persona):**

| Cuándo | Qué tenía la app | Tiempo | Resultado |
|---|---|---|---|
| 28-nov y 29-nov, 6 intentos | Sin presupuesto de cómputo | 39.9, 40.9, 43.0, 46.3, 42.0, 49.7 s | Los 6 caducaron |
| 29-nov 00:54 | Sin presupuesto de cómputo, con blockhash renovado (0.5 s) | 49.7 s | Caducó: la espera sola ya pasa de 38 s |
| 29-nov 01:02 a 01:04, 3 firmas | Con presupuesto de cómputo y blockhash renovado | 14.4, 11.2, 11.4 s | Las 3 confirmadas en la cadena |

**Lo que se creyó antes y no era la causa de la espera:** que la wallet y la app agotaban juntas el cupo del RPC público. La medición del 28-nov sigue en pie (con la wallet al frente la red hizo de 55 a 77 peticiones cada 10 segundos), pero sacar a la app del RPC público no acortó la espera: con la app en otro RPC, la hoja tardó 46.3 y 49.7 segundos. Tampoco era que la app se congelara en segundo plano (diagnóstico de latidos del 28-nov: 48 respuestas en 54 segundos).

**Después, con el APK independiente:** el `v0.2` (commit `ed3bc49`, con este arreglo y la app en el RPC público) se instaló y se probó en teléfono el 29-nov, y funciona. De esa prueba no hay tiempos medidos: el APK independiente no escribe en la consola de desarrollo.

**Sin probar todavía:** otra wallet (Solflare, la de un Seeker).

## Pendiente

- Cerrar el punto abierto de arriba: RPC propio para la app y repetir la firma.
- Probar `signTransactions` con Solflare y con la wallet de un Seeker. Si alguna no lo ofrece, usar `signAndSendTransactions` como alternativa (es la petición obligatoria de MWA 2.0).
- Probar el caso con `assetlinks.json` válido.
- `signAndSendTransactions` no llegó a probarse en una sesión sana.
- Probar en teléfono el flujo nuevo (blockhash antes de abrir la wallet), incluido tardar más de 45 segundos en "Connect".

## Diferencia con el TDD

El TDD §6.8 describe la firma con `@wallet-ui/react-native-kit`. La app usa `@solana/web3.js` 1.x con `@solana-mobile/mobile-wallet-adapter-protocol-web3js`, y este documento describe lo que hay.
