# Sistema de diseño — EcoSur Manager

Fuente de verdad: [`mobile/src/theme/index.ts`](../mobile/src/theme/index.ts). Ningún componente debe usar colores, tamaños o sombras escritos a mano.

## Dirección visual

- **Producto**: herramienta de gestión para servicios técnicos (aires acondicionados y paneles solares).
- **Estilo**: plano y accesible, con elevación sutil. Es la recomendación para "Home Services / HVAC" del dataset de *ui-ux-pro-max*.
- **Identidad**: verde bosque (energía limpia, confianza) y ámbar solar como acento de aviso. Se evitan degradados, sombras exageradas y elementos decorativos.

## Tokens en tres capas

| Capa | Objeto | Ejemplo | Uso |
|---|---|---|---|
| Primitivos | `palette` | `green700: '#15803D'` | Solo dentro de `theme/` |
| Semánticos | `colors`, `toneColors` | `colors.brand`, `colors.textMuted`, `colors.danger` | Pantallas y componentes |
| Componente | `component` | `component.button.height`, `component.tabBar.active` | Componentes base |

### Escalas

| Token | Valores |
|---|---|
| `spacing` | 2 · 4 · 8 · 12 · 16 · 24 · 32 · 48 (ritmo de 4 pt) |
| `radius` | 8 · 12 · 16 · 20 · pill |
| `typography` | display 28 · title 22 · subtitle 18 · body 16 · muted 14 · small 12 · label 13 · overline 12 · money 16 · moneyLarge 28 |
| `elevation` | none · sm · md · lg (iOS/web: sombra; Android: `elevation`) |
| `motion` | fast 120 ms · base 200 ms · slow 280 ms · escala al presionar 0.98 |
| `layout` | ancho máximo 760 px; margen lateral de 16 px en teléfono y 24 px a partir de 768 px |
| `TOUCH` | 48 (altura mínima táctil) |

### Tipografía

- **Plus Jakarta Sans** (600/700/800) para títulos e importes grandes.
- **Inter** (400/500/600/700) para texto, etiquetas y cifras, con números tabulares en importes.
- Ambas se cargan con `@expo-google-fonts` en `app/_layout.tsx`. Si no cargan, la app usa la fuente del sistema.
- `Text` traduce `fontWeight` a la familia correcta, porque Android ignora `fontWeight` con fuentes personalizadas.

### Contraste (verificado)

Todos los pares texto/fondo cumplen WCAG AA (≥ 4.5:1). Por ejemplo: texto principal 16.9:1, texto suave sobre superficie 5.1:1, verde de marca sobre blanco 5.0:1, ámbar sobre ámbar suave 4.7:1 y texto tenue sobre verde bosque 10.7:1.

## Componentes (`mobile/src/components/ui`)

| Componente | Notas |
|---|---|
| `Screen`, `ContentWidth`, `useContentLayout` | Márgenes adaptables y ancho máximo en tablet/escritorio |
| `Text` | Variantes de `typography` |
| `Button` | primary · secondary · danger · ghost; 48 px; escala y color al presionar; estado deshabilitado y "cargando" |
| `IconButton`, `Fab` | Área táctil ≥ 44 px, siempre con `accessibilityLabel` |
| `Card`, `ListGroup`, `ListItem` | Grupos redondeados; `ListItem` acepta `leading` (ícono o avatar) y `divider` |
| `DetailHeader` | Encabezado de pantallas de detalle: dato principal, estado e importe (sin repetir el título de la barra) |
| `Badge` | Punto + texto: el estado no depende solo del color |
| `IconBadge`, `Avatar` | Ancla visual en listas y menús |
| `KeyValue` | `stacked` para textos largos (direcciones, notas) |
| `TextField` / `FormText` | Foco visible (borde verde de 2 px), error con ícono, `secureToggle` para contraseñas |
| `Segmented`, `FilterChips`, `ChoiceChips`, `SelectField`, `DateField` | Selección en lugar de texto libre |
| `Banner`, `EmptyState`, `ErrorState`, `Loading` | Estados de la pantalla con ícono y acción |
| `ToastHost` + `toast()` | Confirmaciones breves de éxito, anunciadas al lector de pantalla |
| `TextPromptDialog`, `confirm()` | Confirmación y motivo en acciones importantes o destructivas |

## Reglas

1. Usa los tokens semánticos; nunca `#hex` ni `rgba()` fuera de `theme/`. Para verificarlo: `node ~/.claude/skills/design-system/scripts/validate-tokens.cjs --dir mobile/src`. Solo debe reportar `theme/index.ts`.
2. Una acción principal (botón verde) por pantalla; las demás, `secondary` o `ghost`.
3. Las acciones destructivas usan `danger`, van separadas y piden confirmación.
4. Todo control con solo ícono lleva `accessibilityLabel`.
5. Toda acción que guarda algo confirma con `toast()` o la opción `success` de `useAction`.
6. En JSX, condiciona con booleanos: `{!!texto && <Text>…</Text>}`. Un texto vacío (`''`) o un `0` sin `!!` hace fallar React Native (regla `rendering-no-falsy-and` de vercel-react-native-skills).
7. Las imágenes se muestran con `expo-image` (caché en memoria y disco), y los formateadores `Intl` se crean una sola vez fuera de los componentes.

## Revisión visual

`scripts/screenshots.mjs` captura 18 pantallas de la versión web con Microsoft Edge sin ventana. No requiere dependencias:

```powershell
$env:SHOT_EMAIL="tu@correo"; $env:SHOT_PASSWORD="..."; node scripts/screenshots.mjs capturas 390     # teléfono
$env:SHOT_HEIGHT="900"; node scripts/screenshots.mjs capturas-escritorio 1280                          # escritorio
```

El script reporta errores de consola por pantalla. Requiere `npm run dev` corriendo; también acepta `SHOT_APP` y `SHOT_API` para usar otras direcciones.
