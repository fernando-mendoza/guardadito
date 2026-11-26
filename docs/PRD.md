# Guardadito — Product Requirements Document (PRD)

- **Versión:** 1.0 (2026-11-23)
- **Estado:** aprobado para construir el MVP
- **Documento hermano:** `TDD.md` (diseño técnico). Si los dos se contradicen en algo técnico, **manda el TDD**; en algo de producto, **manda este PRD**.

---

## 0. Cómo usar este documento (para el agente constructor)

1. Lee este PRD completo y después el TDD completo, **antes** de escribir código.
2. Todo lo marcado **DEBE** es obligatorio para el MVP. **PUEDE** es opcional y se hace solo si sobra tiempo. **NO** está prohibido o fuera del alcance.
3. **No inventes requisitos.** Si algo no está aquí ni en el TDD, elige la opción más simple que cumpla los criterios de aceptación y anótala en `docs/DECISIONS.md` (fecha, decisión, motivo).
4. Hay acciones que **no** te tocan; están en §12. Prepáralas y déjalas documentadas, pero no las ejecutes.

---

## 1. Resumen

**Guardadito** es una app Android para familias que se mandan dinero entre países: un hijo o hija que trabaja en EE. UU. le manda dinero a su mamá o papá en México.

El dinero (USDC en Solana) llega a una **bóveda**, un programa on-chain con reglas que nadie se puede saltar:

- La mamá recibe **"lo del día"**, hasta un tope diario, en su **monedero**. Ahí lo gasta libremente.
- **Lo que pase del tope** necesita la aprobación del hijo, que firma con huella desde su wallet.
- **Un destinatario nuevo** espera 24 h antes de poder recibir pagos desde la bóveda.
- **El hijo puede congelar** la bóveda con un botón de pánico.
- **El hijo no puede sacar el dinero.** Es de la mamá.

Frase del producto: **"Nadie puede sacar el dinero de mamá: ni el estafador, ni el hijo."**

## 2. Problema

- En México, la estafa telefónica a adultos mayores es común. La típica es "tu hijo está detenido o tuvo un accidente, deposita ya".
- Cuando la remesa ya está en la cuenta de la mamá, **una sola llamada basta para vaciarla**.
- No existe ni una pausa ni un segundo par de ojos entre la llamada y la transferencia.
- El hijo que mandó el dinero se entera cuando ya es tarde.

## 3. Usuarios y roles

La misma app sirve para los dos roles. El rol se elige la primera vez que se abre.

| Rol | Persona | Contexto | Necesita |
|---|---|---|---|
| **Guardián** | Hijo o hija de 25–45 años en EE. UU. | usa el celular todo el día; puede tener Phantom, Solflare o un Seeker | mandar dinero, poner reglas y enterarse de lo raro para aprobarlo o rechazarlo con huella |
| **Protegido** | Mamá o papá de 55–80 años en México | poca experiencia con tecnología; letra chica y menús profundos lo confunden | ver cuánto tiene, sacar lo del día, pagarle a gente de confianza y pedir más **sin fricción** |

**Regla de diseño para el protegido:**
- letra grande (mínimo 20 sp en el cuerpo y 32 sp en los montos);
- máximo 3 acciones principales por pantalla;
- sin jerga cripto ("wallet", "SOL", "token", "firma", "blockchain"; ver el glosario de §10).

## 4. Propuesta de valor

| Para | Valor |
|---|---|
| Guardián | "El dinero que le mandas a tu mamá llega a una cuenta con reglas. Lo normal sale al instante; lo raro espera tu huella." |
| Protegido | "Tu dinero está guardadito. Sacas lo del día cuando quieras; si alguien te presiona por más, tu hijo lo revisa." |

## 5. Objetivos del MVP y métricas de éxito

Es un MVP para el **Dev3pack Global Hackathon** (Solana). Los tracks son Solana Best App Overall, Solana Mobile y Pollar, y la **entrega es el domingo 29-nov-2026**.

**El MVP se considera terminado cuando se cumplen todos estos criterios:**

| # | Criterio | Cómo se verifica |
|---|---|---|
| S1 | Programa desplegado en **devnet**, con la dirección en el README | `solana program show <PROGRAM_ID> --url devnet` responde |
| S2 | Tests del programa en verde, **uno o más por cada regla** de §7 (casos permitidos y prohibidos) | `pnpm test:program` termina en 0 |
| S3 | **APK de release firmado** que instala y corre en Android (arm64-v8a) | `apksigner verify` OK + se instala en un emulador o teléfono |
| S4 | El guardián conecta su wallet por **Mobile Wallet Adapter** y firma todo con ella | demo |
| S5 | La mamá entra con **Google vía Pollar** y su monedero es la wallet que Pollar le administra | demo |
| S6 | La demo de punta a punta de §9 corre completa en devnet | video |
| S7 | Sitio público con **Términos** y **Privacidad** en HTTPS (requisito del dApp Store) | 3 URLs con 200 |
| S8 | Repo con README (idea, flujo, cómo se integra Pollar, setup, direcciones) | revisión |

## 6. Alcance

### 6.1 Dentro del MVP (DEBE)

1. **Programa Anchor**, con todas las instrucciones del TDD §4.
2. **Emparejamiento por QR.** La mamá muestra un código y el hijo lo escanea con la cámara para crear la bóveda.
3. **Protegido:**
   - saldo de la bóveda y del monedero;
   - "Sacar lo del día";
   - "Pagar" (a un contacto desde la bóveda, o a cualquiera desde el monedero);
   - "Pedir más";
   - "Agregar contacto";
   - mis contactos;
   - historial.
4. **Guardián:**
   - conectar su wallet;
   - crear la bóveda;
   - depositar;
   - bandeja de pendientes (solicitudes y contactos en espera) con aprobar, rechazar, activar y cancelar;
   - agregar contacto de confianza;
   - ajustar reglas;
   - congelar y descongelar;
   - recargar SOL a la mamá;
   - historial.
5. **Avisos dentro de la app** que se actualizan solos mientras está abierta (websocket más polling).
6. **Sitio estático:** inicio, términos y privacidad.
7. **README, script del video y build de release.**

### 6.2 Fuera del MVP (NO)

- Pasar de USDC a pesos (off-ramp) o comprar USDC con pesos o tarjeta (on-ramp). Es el siguiente paso después del MVP; la evaluación de una opción y lo que hay que resolver antes están en `docs/entrada-y-salida-en-pesos.md`.
- iOS: Mobile Wallet Adapter no existe en iOS.
- Mainnet: **todo es devnet**.
- Push notifications reales (FCM) y cualquier backend propio.
- Varios guardianes, recuperación social, rotar la llave de la mamá o cambiar su monedero.
- Detectar llamadas de estafa con IA o voz.
- Fee payer propio o patrocinio de comisiones de la bóveda. Pollar sí patrocina las del monedero.
- Nombres `.skr`, SKR token y Seeker Genesis Token.
- Varias bóvedas por par guardián/protegido.
- Idiomas además de español (México).

### 6.3 Opcional (PUEDE, solo si sobra tiempo y en este orden)

1. Botón **Seeker Connect** (`@solana-mobile/seeker-connect-react-native`) como alternativa de conexión en dispositivos Seeker.
2. Mostrar `.skr` del guardián si existe.
3. Animaciones de "dinero guardado" en el saldo.

## 7. Reglas del producto (las hace cumplir el programa, no la app)

| # | Regla | Detalle |
|---|---|---|
| R1 | **Tope diario** | La mamá puede mover hasta `daily_cap` por **día local de CDMX (UTC−6)**, sumando "sacar lo del día" y "pagar a contacto". El día empieza a las 00:00 de CDMX. |
| R2 | **Contacto nuevo espera** | Un contacto que agrega la mamá queda **en espera** `hold_secs` (24 h por defecto; 120 s en la demo). Mientras espera no puede recibir pagos. El guardián puede **activarlo ya** o **cancelarlo**. |
| R3 | **Contacto de confianza** | Un contacto que agrega el guardián queda activo al instante. Igual solo la mamá puede iniciar un pago hacia él. |
| R4 | **Pedir más** | Si la mamá necesita más que lo que le queda del día, crea una **solicitud** (monto + destino: su monedero o un contacto activo). La solicitud solo se ejecuta si el guardián la aprueba. Aprobada, **no consume** el tope del día. |
| R5 | **Congelar** | El guardián congela la bóveda. Mientras dure, nada sale: ni lo del día, ni pagos, ni aprobaciones. **Se vence sola** a los `freeze_secs` (7 días por defecto; 300 s en la demo) o cuando el guardián la descongele. |
| R6 | **El guardián no retira** | Ninguna instrucción permite que el guardián mande fondos a una dirección elegida por él. Solo aprueba solicitudes que creó la mamá, hacia destinos que eligió ella. |
| R7 | **Destinos fijos** | El monedero de la mamá y su llave se fijan al crear la bóveda y **no se cambian** en el MVP. |
| R8 | **Cualquiera deposita** | Cualquier wallet puede depositar USDC en la bóveda; en la práctica, el guardián. |
| R9 | **Reglas ajustables** | El guardián puede cambiar `daily_cap`, `hold_secs` y `freeze_secs` dentro de los límites del TDD. No puede cambiar el monedero ni la llave de la mamá. |

**Riesgo máximo ante una estafa = lo que hay en el monedero + lo que queda del tope del día.** Esto se dice tal cual en el README y en el pitch.

## 8. Historias de usuario y criterios de aceptación

Formato: **H#**. Cada criterio de aceptación (CA) es verificable en la demo o en los tests.

### Onboarding y emparejamiento

**H1 — Elegir rol.** Como usuario nuevo, quiero elegir "Soy el que manda el dinero" o "Soy el que lo recibe" para ver la app que me toca.
- CA1: la primera pantalla muestra las dos opciones con ícono y texto grande.
- CA2: el rol queda guardado y la app abre directo en ese rol las siguientes veces.
- CA3: en Ajustes se puede "Cambiar de rol", con confirmación; borra el estado local de ese rol, pero **no** la llave de la mamá.

**H2 — La mamá entra con Google.** Como protegido, quiero entrar con mi cuenta de Google, sin contraseñas nuevas ni palabras secretas.
- CA1: un solo botón: "Entrar con Google".
- CA2: al volver del login, la app tiene la dirección Solana del monedero que administra Pollar.
- CA3: si el login falla, el mensaje dice "No pudimos entrar. Intenta de nuevo." y deja reintentar.

**H3 — La llave de la mamá.** Como protegido, quiero que mi teléfono me proteja con mi huella sin que yo tenga que entender llaves.
- CA1: después del login, la app crea una llave del dispositivo, protegida con biometría o PIN del teléfono, y la guarda.
- CA2: si el teléfono no tiene bloqueo de pantalla, la app explica en una línea cómo activarlo y no sigue hasta que lo active.
- CA3: la llave nunca se muestra, ni se exporta, ni sale del teléfono.

**H4 — Mostrar el código para emparejar.** Como protegido, quiero mostrarle un código a mi hijo para que conecte su cuenta con la mía.
- CA1: la pantalla muestra un QR grande con el texto "Pídele a tu hijo o hija que escanee este código".
- CA2: el QR lleva la dirección de la llave del dispositivo, la del monedero y un nombre (por defecto "Mamá", editable).
- CA3: la pantalla detecta sola cuando la bóveda ya existe, en ≤ 15 s, y pasa a la pantalla principal.

**H5 — Conectar la wallet del guardián.** Como guardián, quiero conectar mi wallet del teléfono.
- CA1: el botón "Conectar mi wallet" abre MWA (Phantom, Solflare, Seed Vault o Mock MWA Wallet).
- CA2: después se ve la dirección abreviada (`AbCd…WxYz`) y el saldo de USDC y SOL de devnet.
- CA3: "Desconectar" está en Ajustes.

**H6 — Crear la bóveda.** Como guardián, quiero escanear el código de mi mamá y crear su bóveda con reglas.
- CA1: "Escanear código" abre la cámara y lee el QR de H4. Un QR inválido muestra "Este código no es de Guardadito".
- CA2: el formulario trae precargado: nombre, tope diario (50 USDC), espera de contactos nuevos (24 h) y duración del congelamiento (7 días). Un interruptor **"Modo demo"** cambia la espera a 2 min y el congelamiento a 5 min.
- CA3: "Crear bóveda" pide **una sola firma** en la wallet. Esa transacción crea la bóveda y manda 0.05 SOL de devnet a la llave de la mamá para sus comisiones.
- CA4: si ya existe una bóveda para ese par, la app la abre en lugar de crear otra.

### Protegido (mamá)

**H7 — Ver mi dinero.** Como protegido, quiero ver cuánto tengo.
- CA1: arriba, en grande, **"Guardado: $X"** (bóveda). Abajo: **"En tu monedero: $Y"** y **"Hoy puedes sacar: $Z"**.
- CA2: si la bóveda está congelada, aparece un aviso fijo: "Tu guardadito está en pausa hasta {fecha y hora}. Tu hijo/a lo pausó para protegerte."
- CA3: los montos se muestran en dólares con 2 decimales (`$1,234.50`), y se actualizan solos.

**H8 — Sacar lo del día.** Como protegido, quiero pasar a mi monedero lo que puedo usar hoy.
- CA1: el botón "Sacar lo del día" propone el máximo disponible y permite bajarlo con un teclado numérico grande.
- CA2: al confirmar se pide huella o PIN (la llave del dispositivo) y el dinero llega al monedero.
- CA3: si ya no queda nada del día, el botón aparece deshabilitado con "Ya sacaste todo lo de hoy. Mañana puedes sacar más, o pide más."

**H9 — Pagar.** Como protegido, quiero pagarle a alguien.
- CA1: "Pagar" muestra dos opciones: **"A un contacto"** (sale de la bóveda y cuenta contra lo del día) y **"Desde mi monedero"** (vía Pollar; sale lo que haya en el monedero).
- CA2: "A un contacto" solo lista contactos **activos**. Los que están en espera aparecen en gris con "Disponible en {tiempo}".
- CA3: "Desde mi monedero" pide una dirección (pegar o escanear un QR) y un monto. Antes de confirmar avisa: **"Ojo: si alguien te está presionando por teléfono, cuelga y llama a tu hijo/a."**
- CA4: al terminar, la pantalla de éxito muestra el monto, el destino y la hora.

**H10 — Agregar contacto.** Como protegido, quiero agregar a alguien a quien le pago seguido (la renta, la farmacia).
- CA1: se pide nombre (≤ 32 caracteres) y dirección (pegar o escanear QR).
- CA2: al guardar, el contacto queda "En espera" con una cuenta regresiva, y el guardián lo ve en su bandeja.
- CA3: la dirección se valida antes de firmar: debe ser una dirección Solana válida, distinta de la bóveda y del monedero.

**H11 — Pedir más.** Como protegido, quiero pedirle a mi hijo más de lo que puedo sacar hoy.
- CA1: se pide monto y destino ("A mi monedero" o un contacto activo).
- CA2: la solicitud aparece en "Mis solicitudes" con estado: **Esperando a tu hijo/a**, **Aprobada y pagada**, **No aprobada** o **Cancelada**.
- CA3: la mamá puede cancelar una solicitud mientras esté en espera.
- CA4: cuando el guardián responde, la pantalla de inicio de la mamá muestra un aviso que no se quita solo. Si aprobó: "Tu hijo/a aprobó tu solicitud" y a dónde llegó el dinero. Si rechazó: "Tu hijo/a no aprobó tu solicitud" y "No se movió dinero". El aviso se quita con **Entendido** y no vuelve a salir. Solo se avisan respuestas de las últimas 24 horas. (Agregado tras la prueba en teléfono: la mamá no sabía que se había pagado.)

**H12 — Historial (protegido).** Como protegido, quiero ver qué pasó con mi dinero.
- CA1: una lista en orden de más nuevo a más viejo, con un ícono, texto simple ("Sacaste $20 a tu monedero") y fecha relativa ("hace 5 min").
- CA2: cubre todos los eventos de la bóveda (TDD §4.6).

### Guardián (hijo)

**H13 — Depositar.** Como guardián, quiero mandarle dinero a la bóveda.
- CA1: monto en USDC, más un botón "Todo".
- CA2: una sola firma en la wallet; el saldo de la bóveda se actualiza.
- CA3: si el guardián no tiene USDC de devnet, la app muestra el enlace al faucet de Circle (TDD §9).

**H14 — Bandeja de pendientes.** Como guardián, quiero ver lo que necesita mi atención.
- CA1: la pestaña "Pendientes" lista las solicitudes y los contactos en espera, con un contador en la pestaña.
- CA2: solicitud → **Aprobar** o **Rechazar**, cada una con una firma en la wallet. Se muestra: monto, destino (nombre del contacto o "su monedero") y hace cuánto se pidió.
- CA3: contacto en espera → **Activar** o **Cancelar**, con una firma.
- CA4: mientras la app está abierta, un pendiente nuevo aparece en ≤ 15 s sin recargar.
- CA5: si la bóveda está congelada, "Aprobar" aparece deshabilitado con "Descongela primero".
- CA6: al confirmarse la firma, el pendiente sale de la lista en ese momento y queda un aviso con lo que hizo el guardián ("Aprobaste 5.00 USDC para Farmacia. El dinero ya salió de la bóveda."). El aviso sigue visible hasta que el guardián sale de la pestaña. (Agregado tras la prueba en teléfono: la solicitud seguía como pendiente cerca de un minuto.)

**H15 — Congelar.** Como guardián, quiero congelar todo si sospecho algo.
- CA1: botón rojo grande en la pantalla principal: **"Congelar ahora"**, con confirmación ("Nada saldrá de la bóveda por 7 días o hasta que la descongeles").
- CA2: una firma. La mamá ve el aviso de H7-CA2 en ≤ 15 s.
- CA3: si ya está congelada, el botón cambia a "Descongelar".
- CA4: al confirmarse la firma, la pantalla del guardián muestra el estado nuevo (bóveda congelada o no) sin esperar a la siguiente consulta.

**H16 — Contacto de confianza.** Como guardián, quiero agregar un contacto que se active al instante (por ejemplo, el doctor).
- CA1: mismo formulario que H10; queda activo de inmediato.

**H17 — Ajustar reglas.** Como guardián, quiero cambiar el tope diario y las esperas.
- CA1: el formulario se valida con los límites del TDD §4.3 y se guarda con una firma.

**H18 — Recargar SOL a la mamá.** Como guardián, quiero que a mi mamá no le falte para las comisiones.
- CA1: la pantalla de la bóveda muestra el SOL de la llave de la mamá. Debajo de 0.01 SOL aparece la alerta "A tu mamá le queda poco para comisiones" con el botón "Recargar 0.05 SOL" (una firma).
- CA2: del lado de la mamá, debajo de 0.005 SOL, las acciones de la bóveda muestran "Pídele a tu hijo/a que recargue tu saldo para comisiones".

**H19 — Historial (guardián).** Igual que H12, con textos para el guardián ("Mamá sacó $20").

### Transversales

**H20 — Errores comprensibles.** Ningún error muestra un stack trace ni un código crudo. Cada error del programa (TDD §4.5) tiene un mensaje en español para cada rol.

**H20b — Una firma nunca parece trabada.** Mientras una acción con firma está en curso, el botón muestra en qué paso va: "Preparando…", "Esperando tu wallet…" o "Esperando tu huella…", "Enviando…" y "Confirmando…". Si la red está saturada dice "Red ocupada, espera…". (Agregado tras la prueba en teléfono: un botón que solo gira parece trabado.)

**H20c — La wallet nunca se queda abierta sin nada que firmar.** La app prepara la transacción antes de abrir la wallet. Si la red no responde, el error sale en la app y la wallet no se abre. Si la persona tarda más de 45 segundos en conectar, la app no pide la firma y dice "Pasó mucho tiempo antes de firmar. Inténtalo de nuevo." (Agregado tras la prueba en teléfono: Phantom se quedó abierta después de "Connect".)

**H21 — Sin conexión.** Si no hay red, se muestra "Sin conexión. Reintentando…", la app sigue mostrando el último saldo conocido y deshabilita las acciones.

**H22 — Accesibilidad.**
- Áreas táctiles de 48 dp o más.
- Contraste AA.
- Todos los botones con `accessibilityLabel`.
- El protegido respeta la escala de fuente del sistema sin romper el layout.

## 9. Guion de la demo de punta a punta (debe correr completo)

Dispositivo A: guardián con MWA. Dispositivo B: protegido. Todo en devnet, con el **Modo demo** activado (espera de 2 min, congelamiento de 5 min).

1. B: elige "Soy el que lo recibe" → entra con Google → la app crea su llave → muestra el QR.
2. A: elige "Soy el que manda" → conecta su wallet → escanea el QR → crea la bóveda con tope de $20 → firma.
3. A: deposita $100 → firma. B ve "Guardado: $100".
4. B: "Sacar lo del día" $20 → huella → "En tu monedero: $20" y "Hoy puedes sacar: $0".
5. B: "Desde mi monedero" le paga $5 a una dirección cualquiera vía Pollar, sin comisión para ella.
6. B: agrega el contacto "Farmacia" → queda en espera. A lo ve en Pendientes → **Activar**.
7. B: "Pedir más" $50 a "Farmacia". A lo ve en Pendientes → **Aprobar** con huella en su wallet → la Farmacia recibe $50. B ve en su inicio el aviso "Tu hijo/a aprobó tu solicitud".
8. **La estafa:** B agrega el contacto "Licenciado" (el estafador) → queda en espera. A lo ve → **Cancelar**.
9. A: **Congelar ahora**. B ve el aviso de pausa; "Sacar lo del día" queda bloqueado.
10. A: Descongelar. Historial en los dos dispositivos.

## 10. Contenido y tono

- Español de México, de **tú**, cálido y directo. Sin tecnicismos para el protegido.
- **Glosario de pantalla** (DEBE usarse así):

| Concepto técnico | Protegido ve | Guardián ve |
|---|---|---|
| Bóveda / vault | "Tu guardadito" / "Guardado" | "La bóveda de {nombre}" |
| Wallet Pollar | "Tu monedero" | "Su monedero" |
| USDC | "$" o "dólares" | "USDC" |
| Firma con la llave del dispositivo | "Confirma con tu huella" | — |
| Firma MWA | — | "Firma en tu wallet" |
| SOL para comisiones | "Saldo para comisiones" | "SOL para comisiones" |
| Contacto pending | "En espera" | "Esperando ({tiempo})" |
| Freeze | "En pausa" | "Congelada" |

- **Marca:**
  - nombre: Guardadito;
  - colores sugeridos: verde "ahorro" `#1F8A5B` como primario, crema `#FFF8EC` como fondo y rojo `#C8372D` solo para congelar y peligro;
  - ícono: una alcancía o un monedero con un pequeño escudo, plano, con fondo sólido (sin transparencia).

## 11. Requisitos no funcionales

| Tema | Requisito |
|---|---|
| Plataforma | Android 10 o superior, arm64-v8a. Un solo APK con los dos roles. |
| Red | Solana **devnet** únicamente, configurable por variable de entorno (TDD §7). |
| Rendimiento | Pantalla principal con datos en ≤ 3 s con red normal; una acción firmada confirma en ≤ 30 s en devnet. |
| Seguridad | Las llaves nunca se escriben en logs. La llave de la mamá solo vive en almacenamiento seguro con autenticación. Ningún secreto en el repo. |
| Privacidad | Sin analytics, sin trackers, sin backend propio. Los datos on-chain son públicos (se dice en Privacidad). |
| Open source | Repo público con licencia **MIT**. |
| Calidad | TypeScript estricto; lint sin errores; tests del programa y del dominio en verde. |

## 12. Lo que NO hace el agente constructor (lo hace el dueño del producto)

1. Comprar o configurar el dominio y desplegar el sitio en producción. El constructor deja `web/` listo para desplegar con instrucciones.
2. Crear la wallet de publicación del dApp Store, mintear el App NFT y enviar la app a revisión.
3. Generar o guardar el keystore de producción, y cualquier credencial o API key real. El constructor usa variables de entorno y deja `.env.example`.
4. Publicar el repo, grabar el video final y enviar el proyecto al hackathon.
5. Gastar dinero real: SOL de mainnet o servicios de pago.

## 13. Hitos (con fechas límite)

| Hito | Contenido | Fecha límite |
|---|---|---|
| M0 | Spike: app Expo vacía con MWA + Pollar + polyfills, corriendo en un development build (TDD §10.1) | lun 23-nov |
| M1 | Programa completo, tests en verde y desplegado en devnet | mar 24-nov |
| M2 | **Candidato a envío:** onboarding, emparejamiento, depósito, sacar lo del día, congelar, sitio y APK de release | **mié 25-nov, mediodía** |
| M3 | El resto de las historias (H9–H19) | vie 27-nov |
| M4 | Pulido, errores, accesibilidad, README, script del video, APK final | sáb 28-nov |

## 14. Preguntas abiertas (no bloquean; resuélvelas según el TDD §10)

1. ¿Pollar acepta el mint de USDC de devnet de Circle en `sendPayment`? → Spike M0. Si no, aplica el plan B (TDD §10.2).
2. ¿La API key de prueba de Pollar crea wallets Solana en devnet? → Spike M0.
