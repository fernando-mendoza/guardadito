# Firma del guardián con Mobile Wallet Adapter

Cómo firma el guardián, qué exige la wallet y cómo diagnosticar un fallo. Todo lo que dice "medido" se observó en un teléfono Android con Phantom en devnet (noviembre de 2026), no sale de la documentación.

Código: `frontend/src/infrastructure/signers/mwa.ts` y `mwaGuardianSigner.ts`.

## Flujo de una firma

Cada firma abre **una sesión** con la wallet y hace tres cosas dentro de ella:

1. `authorize`: la wallet muestra "Connect" (o nada, si acepta un permiso guardado).
2. La app arma la transacción **en ese momento**, con un blockhash recién pedido.
3. `signTransactions`: la wallet muestra "Confirm transaction" y devuelve la transacción firmada.

Después la app envía la transacción con su propio RPC (`sendSignedTx`) y espera la confirmación.

Dos decisiones que no son obvias:

- **El blockhash se pide después de autorizar.** Un blockhash vive cerca de 60 segundos. Si la transacción se arma antes de abrir la wallet, caduca mientras la persona desbloquea y conecta, y el envío falla con `Blockhash not found`.
- **La wallet firma y la app envía.** Así la red es siempre la de la app y un fallo trae los logs del programa. `signTransactions` es opcional en MWA 2.0; ver "Pendiente".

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

## Cómo diagnosticar un fallo

La app nunca muestra el error crudo a la persona. En un build de desarrollo lo escribe en la consola:

- `[tx:<rol>] …`: el error real de un envío, con nombre, código y logs del programa.
- `[action:<rol>] …`: un error que no pasó por el envío.
- `[mwa] …`: qué paso de la sesión con la wallet falló.

El servidor de desarrollo (`pnpm start --dev-client`) imprime esas líneas en la máquina de quien desarrolla. Los cambios de TypeScript llegan al teléfono con recarga en vivo: no hace falta generar otro APK para probar un arreglo.

Después de un intento, conviene confirmar en la cadena si la transacción llegó, en vez de fiarse de la pantalla.

## Pendiente

- Probar `signTransactions` con Solflare y con la wallet de un Seeker. Si alguna no lo ofrece, usar `signAndSendTransactions` como alternativa (es la petición obligatoria de MWA 2.0).
- Probar el caso con `assetlinks.json` válido.
- `signAndSendTransactions` no llegó a probarse en una sesión sana.

## Diferencia con el TDD

El TDD §6.8 describe la firma con `@wallet-ui/react-native-kit`. La app usa `@solana/web3.js` 1.x con `@solana-mobile/mobile-wallet-adapter-protocol-web3js`, y este documento describe lo que hay.
