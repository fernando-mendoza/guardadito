# Entrada y salida en pesos

Cómo podría entrar dinero a Guardadito desde pesos (el hijo fondea) y salir a pesos (la mamá retira). Está **fuera del MVP** (PRD §6.2). Este documento guarda la evaluación de una opción, P2PKit, y lo que hay que resolver antes de retomarlo.

Evaluado: 25 de noviembre de 2026. Decisión: **no integrarlo en el hackathon; revisarlo después.**

## Qué falta hoy

- El hijo necesita tener USDC en una wallet de Solana antes de depositar. Conseguirlo es problema suyo.
- La mamá recibe USDC en su monedero. Para gastarlo en pesos necesita a alguien que se lo cambie.

Una entrada y una salida en pesos cerrarían los dos extremos: SPEI → bóveda, y monedero → cuenta de banco.

## P2PKit

Sitio: `https://p2pkit.com`. Guía de integración y términos en el mismo sitio. Contratos de ejemplo: `github.com/p2pdotme/payment-integrators`. Paquetes: `@p2pdotme/widgets` y `@p2pdotme/sdk`.

**Cómo se evaluó:** se leyó el texto del sitio y de su guía de integración, y la configuración de países que trae el código del sitio. **No se probó el producto**, ni su demo, ni se habló con el equipo. Todo lo de esta sección es lo que el sitio decía ese día.

### Qué es

Un kit para que una app cobre en moneda local y reciba USDC, y para pagar en moneda local a partir de USDC. Funciona sobre el protocolo de P2P.me:

1. La persona paga en su moneda con el método local (transferencia, QR).
2. El protocolo le asigna un "socio local" (un comerciante de su red) que recibe ese pago.
3. Cuando el socio confirma que recibió, la orden se liquida en la cadena: la app recibe USDC.
4. La salida es al revés: la app entrega USDC y un socio le paga a la persona en su banco.

El sitio dice que la app nunca toca la moneda local y que cobra una comisión por transacción, con precio por cotización.

### Qué dice el sitio, punto por punto

| Tema | Qué dice | Qué significa para Guardadito |
|---|---|---|
| Cadena | Todo se liquida en USDC sobre **Base**. Para otras cadenas, incluida Solana, mueve el USDC con CCTP de Circle | La bóveda vive en Solana: cada entrada llevaría un puente. La red de pruebas es Base Sepolia, no devnet de Solana |
| Salida a moneda local | La guía dice que la persona convierte "USDC que tiene en Base" | El USDC de la mamá está en Solana: habría que llevarlo a Base antes de venderlo |
| Países | "En vivo en Brasil, Argentina e India", por UPI, PIX y QR | México no está en la lista pública |
| México | El código del sitio trae una entrada para México (MXN, SPEI, CLABE) marcada como alfa y desactivada | Interpretación nuestra: está previsto y no está abierto. Hay que preguntarlo |
| Integración | Dos capas: un contrato propio en Base ("integrator", en Solidity, a partir de su plantilla) y componentes de interfaz para React 18 con un firmante EVM (Privy, viem o wagmi) | Guardadito no tiene nada en EVM. La mamá firma con una llave de Solana guardada en el teléfono: necesitaría además una cuenta en Base |
| Aprobación | Para producción el contrato debe estar en la lista de permitidos del protocolo: primero una orden completa en Base Sepolia, después una revisión del equipo y firmas de dos multisig | El plazo no depende de nosotros |
| Probar sin contrato | Hay un contrato de demostración en Base Sepolia, con un bot que hace de socio y comisiones de red pagadas | Sirve para ver el flujo antes de escribir Solidity |
| Topes | Los integradores nuevos empiezan con topes bajos que suben con la reputación. Las integraciones de referencia usan 50 por transacción y 10 transacciones por persona al día | Montos chicos al inicio. La unidad del tope no se pudo leer |
| Tiempo de una orden | La compra muestra una cuenta regresiva de 5 minutos para pagar. La salida llega "en minutos" | Depende de que haya un socio disponible para ese monto |
| Disputas | Chat de disputa por orden, dentro del componente | Hay un camino si un pago se atora, y alguien tendría que atenderlo |
| Antifraude | Revisión opcional con huella del dispositivo y señales de comportamiento (FingerprintJS, SEON) | Datos del teléfono de la persona saldrían a terceros: habría que decirlo en el aviso de privacidad |
| Cumplimiento | "Sus licencias, la verificación de clientes (KYC/AML), sanciones, impuestos y protección de datos son suyas" | La obligación legal queda en Guardadito, no en el proveedor |

### Por qué no ahora

1. **No opera en México**, que es el único mercado del MVP.
2. **Otra cadena.** Añade un contrato en Solidity, un puente en cada movimiento y una cuenta EVM para cada persona.
3. **Depende de una aprobación externa** antes de producción.
4. **Los componentes son para web.** En la app habría que meterlos en una vista web o rehacer la interfaz sobre su SDK.
5. **Obligaciones legales** sin resolver: ofrecer cambio a pesos en México necesita revisión legal antes de escribir código.

Estimación gruesa: más de una semana de trabajo, sin contar la aprobación ni la revisión legal.

### Qué tiene de bueno

- No pide a la persona tener cripto ni otra app: paga como ya paga.
- El socio local evita depender de un banco o de un procesador de tarjetas.
- Las cifras de volumen y disputas se publican en la cadena.
- Trae las dos direcciones (entrada y salida) con el mismo contrato.

## Cómo encajaría en Guardadito

| Flujo | Camino | Qué habría que construir |
|---|---|---|
| El hijo fondea | Pesos por SPEI → USDC en Base → puente → wallet del hijo en Solana → "Depositar" como hoy | Pantalla "Comprar USDC" para el guardián, contrato en Base y el puente de llegada |
| La mamá retira a su banco | Monedero en Solana → puente a Base → venta → SPEI a su CLABE | Cuenta EVM para la mamá, puente de salida, captura de la CLABE, estados de la orden y disputa en lenguaje simple |

El programa de Guardadito no cambia: las reglas de la bóveda (tope diario, contactos, espera, congelamiento) aplican antes de que el dinero salga al monedero. La salida a pesos empieza desde el monedero, que ya es dinero libre de la mamá.

Riesgo de producto a cuidar: una salida a pesos es justo lo que un estafador le pediría a la mamá. Si se agrega, la CLABE de destino debería tratarse como un contacto: con espera y con aviso al guardián.

## Antes de retomarlo

Preguntas para el proveedor:

1. ¿Cuándo abre México con SPEI, y con qué topes?
2. ¿Puede la entrada entregar USDC directo en una dirección de Solana sin que la persona tenga cuenta en Base?
3. ¿La salida puede empezar desde USDC en Solana?
4. ¿Cuánto cuesta por transacción en montos de 5 a 200 dólares?
5. ¿Cuánto tarda la aprobación del contrato?
6. ¿Quién atiende una disputa y en qué idioma?

Preguntas propias:

1. ¿Qué exige la ley mexicana a una app que ofrece cambio entre pesos y USDC?
2. ¿Se puede hacer sin backend propio y sin guardar datos personales?

## Qué debe cumplir cualquier opción

Sirve para comparar P2PKit con otros proveedores de entrada y salida:

| Criterio | Mínimo |
|---|---|
| México | Opera con SPEI hoy |
| Cadena | Entrega y recibe USDC en Solana, sin puente a cargo de la persona |
| App | Tiene SDK para React Native o un flujo web que abre desde Android |
| Pruebas | Tiene un modo de pruebas sin dinero real |
| Legal | El proveedor carga con la verificación de identidad, o queda claro qué le toca a Guardadito |
| Persona mayor | La mamá puede completar el retiro sin entender de cadenas ni de wallets |

## Cómo repetir la evaluación

1. Abrir el sitio y su guía de integración: la lista de países está en las preguntas frecuentes.
2. Revisar si México aparece como mercado en vivo.
3. Probar el contrato de demostración en Base Sepolia con los componentes de `@p2pdotme/widgets`.
4. Comparar contra la tabla de criterios de arriba.
