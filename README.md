# ⚽ Pasión Argentina

Sitio web de una sola página (onepage) para seguir en tiempo real el fútbol argentino:
**Liga Profesional**, **Copa Argentina**, **Copa Libertadores** y **Copa Sudamericana**.

Trabajo Final del curso de JavaScript.


## Secciones

1. **Header**: título y barra de navegación (con menú hamburguesa en celulares).
2. **Contenido principal**: tarjetas con información de cada torneo.
3. **Sección API**: partidos de la semana (en vivo, próximos y finalizados) y tablas de posiciones.
4. **Formulario**: suscripción a alertas con validación en JavaScript.
5. **Footer**: autor, contacto, enlaces rápidos, año actual y botón "Volver arriba".

## Estilo

Diseño inspirado en ESPN: tipografías **Barlow Condensed** e **Inter** (Google Fonts), negro y rojo,
tarjetas de partidos y tablas de posiciones adaptadas al celular. Todo está en `css/styles.css`.

## API utilizada

API pública de ESPN. **No requiere clave**, así que no hay ninguna clave subida al repositorio.

| Dato | Endpoint |
|------|----------|
| Partidos | `https://site.api.espn.com/apis/site/v2/sports/soccer/{liga}/scoreboard?dates=AAAAMMDD` |
| Tabla | `https://site.api.espn.com/apis/v2/sports/soccer/{liga}/standings` |

Códigos de liga: `arg.1` (Liga Profesional), `arg.copa` (Copa Argentina),
`conmebol.libertadores`, `conmebol.sudamericana`.

## Qué se usó de JavaScript

- **Funciones reutilizables**: `obtenerDatos()`, `obtenerPartidos()`, `obtenerTabla()`, `crearTarjetaPartido()`, `crearTablaGrupo()`.
- **Bucles**: `forEach` / `for...of` para recorrer los partidos y las tablas.
- **Asincronía**: `fetch` con `async/await`, spinner de carga y mensaje de error.
- **Condicionales**: validación de campos obligatorios y formato de correo con expresión regular.
- **Eventos**: pestañas por torneo, filtros (en vivo / próximos / finalizados), buscador de equipos,
  menú desplegable, contador de caracteres, botón volver arriba y actualización automática cada 60 s.

## Estructura

```
├── index.html
├── css/
│   └── styles.css
├── js/
│   └── app.js
└── README.md
```

## Autor

Nahuel D'Aurizio
