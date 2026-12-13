# Closet de Lucas — contexto para continuar con otra IA

Última actualización: 13/12/2026. Pega este archivo completo al inicio de la conversación con ChatGPT, Gemini u otra IA.

## 1. Cómo está armado el sistema

- **Todo el sistema está en un solo archivo:** `index.html` (unas 7.800 líneas: HTML, CSS y JavaScript juntos). No hay paso de compilación.
- **Otros archivos:** `sw.js` (solo avisos push; NO guarda caché), `manifest.json`, `_headers` (seguridad de Cloudflare), íconos y `logo.jpg`.
- **Base de datos:** Supabase. El sitio de prueba usa una base distinta de la real. La elección se hace en `index.html`, en la línea con `ES_SITIO_PRUEBA`.
  - Producción: `mqgzvrzopvdlvswevvfm.supabase.co`
  - Preproducción: `rindtvaucljwpjpukern.supabase.co`
- **Publicación:** Cloudflare Pages publica solo cuando se sube a GitHub (`marcelovile-hash/closetdelucas`):
  - rama `main` → **producción** (closetdelucas.pages.dev)
  - rama `dev` → **preproducción** (dev.closetdelucas.pages.dev)
- **`.github/workflows/mantener-activo.yml`:** consulta Supabase una vez al día para que el plan gratis no se pause.

## 2. Reglas de trabajo (acordadas con el dueño)

1. **Todo cambio va primero a `dev`.** Pasa a `main` solo cuando el dueño lo haya probado y lo pida. Subir directo a producción fue una excepción única.
2. **`main` y `dev` deben tener el mismo código** después de cada paso a producción.
3. **Hasta ahora no se ha cambiado la estructura de la base de datos:** todo fue solo código.
4. **Textos en español de Bolivia, simples.** Los botones deben ser discretos: el dueño rechazó un botón grande con texto («✏️ Editar») y pidió un lapicito pequeño.
5. **Este archivo (`CONTEXTO-PARA-IA.md`) NO debe subirse a `main` ni a `dev`.** Cloudflare publica la raíz del repositorio, así que cualquiera podría leerlo en internet.

## 3. Cómo se agrupan los pedidos de un cliente

- `getCustomerGroupKey(o)` arma la clave con los **últimos 8 dígitos del celular** más el **destino** (`getOrderDestLabel`).
- **No se agrupa por nombre.** Si dos pedidos tienen el mismo celular y distinto nombre, salen juntos con el aviso «Mismo celular, distinto nombre».
- **Por qué un mismo cliente puede salir en dos tarjetas:** el celular está mal escrito, o el destino está escrito distinto. Fuera de Santa Cruz, el destino se compara letra por letra, incluidas mayúsculas y espacios. Esa debilidad sigue pendiente (sección 6).
- **Dónde se dibujan las tarjetas:**
  - `groupedBucketHtml`: todos los filtros menos «Entregados».
  - Una función aparte para «Entregados», cerca de la línea 4360.
  - `renderSingleOrderCardHtml`: cuando se usa la búsqueda.

## 4. Cambios del 13/12/2026, en orden

Todos están en `main` y en `dev`.

| Commit | Qué hace |
|---|---|
| `eaecc5a` | Ventana «📱 Corregir celular» de un pedido (`openEditPhoneModal`, `saveOrderPhoneCloud`, `#editPhoneModal`). Ofrece corregir también los otros pedidos con el mismo número viejo, incluidos los entregados. Hace `update` en la tabla `orders` y verifica con `.select("id")` que de verdad se guardó. |
| `008b590` | El botón pasa a estar a la vista, al lado del número en la tarjeta del cliente (`phoneEditBtnHtml`). |
| `cc29a99` | El botón se cambia por un lapicito SVG pequeño (clase CSS `.phone-edit`), sin texto ni borde, para que el destino no se baje de línea. |
| `d5b4959` | Regla del celular y revisión por el cliente (detalle abajo). |

**Regla del celular** (`d5b4959`):

- `phoneProblem(normed)`: un número de Bolivia debe tener **exactamente 8 dígitos y empezar con 5, 6 o 7**. Uno de otro país debe empezar con «+» y tener de 8 a 15 dígitos. Devuelve el texto del error, o vacío si el número está bien.
- `normPhone(v)`: limpia el número (quita guiones; «+591 78500700» queda como `78500700`).
- La regla se aplica en tres lugares:
  - la compra del cliente (`checkoutProblems`),
  - la venta manual del panel (2 lugares, cerca de las líneas 7438 y 7504),
  - el lapicito.
- La venta manual ahora conserva el «+» de los números extranjeros (antes lo borraba).
- `confirmCheckoutPhone()`: antes de crear el pedido, el cliente ve «Te escribiremos por este número: 📱 7850 0700, ¿Está bien escrito?». Se pregunta una sola vez por número (variable `phoneCheckedOk`).
- `bigConfirm(msg, opts)` ahora acepta `{ yes, no }` con los textos de los botones. Sin `opts` funciona igual que antes.

## 5. Pendientes inmediatos

- **Corregir a Osman Arias en producción:** tocar el lapicito al lado de su número, escribir `72691003` y dejar marcada la casilla «corregir también…». Es la primera vez que esto se guarda en la base real: confirmar que no da error.
- **Mirar el primer pedido real con la regla nueva:** que aparezca la confirmación del número y que el cliente pueda terminar su compra.

## 6. Ideas pendientes (no hechas)

- **Comparar el destino de forma flexible** dentro de `getCustomerGroupKey` / `getOrderDestLabel`: sin mayúsculas, tildes ni espacios sobrantes (con `normDestSearch`, como ya se hace con Santa Cruz). Así los pedidos de un mismo cliente no se separarían por cómo se escribió la ciudad.
- **Reforzar la regla en la base de datos:** la regla del celular hoy solo existe en la página. Un pedido creado por otra vía no la cumpliría. Se podría agregar un `CHECK` o validarlo en la función RPC que crea pedidos (el parámetro `p_customer_phone`). Esto cambia la base de datos: probarlo antes en la base de preproducción.

## 7. Cómo probar sin tocar la tienda real

- Usar preproducción (dev.closetdelucas.pages.dev), que tiene su propia base de datos.
- Para pruebas automáticas con Playwright se puede abrir `index.html` como archivo y reemplazar `window.supabase` por uno falso. Así se llaman directamente funciones como `phoneProblem`, `groupedBucketHtml` u `openEditPhoneModal`.
