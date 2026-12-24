# HackUC3M Watch

La web interna de HackUC3M en tu terminal: los avisos de la organización, la cuenta atrás de la entrega y tu equipo, con sus últimos commits y PR, siempre a la vista. También sirve para elegir track, añadir el repositorio y entregar, y cuenta lo que gasta tu equipo en IA.

## Abrirlo

Hacen falta Node 22 o superior y git. En la carpeta de vuestro proyecto, con la dirección que sale en «Terminal», en la web:

```sh
npx -y --allow-git=root github:AISC-Madrid/hackuc3m-watch https://la-direccion-de-la-web
```

La primera vez pide tu clave, que se crea en esa misma página. `--allow-git=root` hace falta desde npm 12: permite descargar este programa de GitHub.

| Tecla | Qué hace |
|---|---|
| `t` | Elige o cambia el track del equipo |
| `r` | Añade a tu equipo el repositorio de GitHub de la carpeta |
| `p` | Escribe el título, los enlaces y la descripción del proyecto |
| `e` | Entrega |
| `c` | Apaga o enciende el consumo de IA |
| `k` | Pone otra clave, si la tuya ya no vale |
| `?` | Enseña la ayuda |
| `q` | Sale |

Abajo solo salen las que sirven en cada momento; si pulsas `t`, `r`, `p` o `e` cuando no se puede, te dice por qué. `c` se ve en la ayuda, y abajo cuando el consumo está apagado.

**Moverse:** `Tab` o los números del 1 al 6 cambian de panel, las flechas lo desplazan e `Intro` lo amplía. En una ventana pequeña se ve un panel, y los demás quedan en pestañas. Las preguntas salen dentro del programa: `Tab` pasa de un sitio a otro, `Intro` elige, y `Esc` o `q` cierran sin hacer nada (`q` no, mientras escribes).

**Con el ratón:** pincha en los paneles, las pestañas, las teclas (también las de los bordes), las listas y los botones, y usa la rueda para desplazar. Una pregunta se cierra en su [×] o pinchando fuera. Mientras está abierto, para copiar texto hay que seleccionarlo con `Mayús` pulsada (en Mac, `Opción` o `Fn`, según el terminal).

**Símbolos:** cada herramienta de IA tiene el suyo: `◆` Claude Code, `■` Codex CLI, `◇` Gemini CLI, `□` OpenCode y `●` las demás. En la actividad, `●` es un commit, `○` una PR abierta, `▲` una fusionada y `▼` una cerrada; lo de tu equipo lleva una marca a la izquierda.

**Colores:** con la variable `NO_COLOR`, sale sin colores. En un terminal de 256 colores, usa los más parecidos; si no tiene Unicode, dibuja los paneles con letras normales.

## El consumo de IA viene encendido

- **Qué se envía:** cuántos tokens y peticiones, por día con cada herramienta y modelo, y por hora con cada herramienta. Y un número al azar de tu ordenador, por si usas dos. El primer día cuenta entero, también lo de antes de empezar el evento.
- **Qué no se envía:** lo que escribes, las respuestas, tu código ni nombres de archivos o carpetas.
- **Quién lo ve:** tu equipo, con tu nombre, y la organización. En las pantallas del evento, solo la suma de todo el mundo.
- **Cuándo:** nada más abrir el programa y cada 2 minutos, solo mientras está abierto. En tu ordenador se mira cada 30 segundos, para que lo veas antes. En pantalla siempre pone que solo se envían cifras, y todo esto está en la ayuda, con `?`. Antes de que la organización abra el consumo, se lee para enseñártelo a ti, pero no se envía.
- **Lo que solo ves tú:** «Tú», «Estado», «Última» y «Lo último que has gastado» salen de los registros de este ordenador.
- **Apagarlo:** con la tecla `c`, y se queda apagado al volver a abrirlo. Para que ya arranque apagado, pon antes la variable `HACKUC3M_CONSUMO=0`. Lo demás sigue funcionando.
- **Borrar lo enviado:** en «Terminal», en la web, con «Borrar mis datos».

Los registros los lee en tu ordenador [tokscale](https://github.com/junhoyeo/tokscale) 4.27.2 (licencia MIT), que se descarga junto con este programa. Se usa siempre con `--offline`, para que no se conecte a nada. Cursor no se cuenta.

## Qué guarda

En la carpeta `.hackuc3m-watch` de tu usuario: tu clave, el número al azar y las notas de tokscale. La clave está sin cifrar; en Mac y Linux solo la puede leer tu usuario. Para quitarlo todo, borra esa carpeta. Si la clave se te escapa, anúlala en la web.

## Cómo habla con la web

Todo va a `/terminal`, con `Authorization: Bearer <clave>`. Los `POST` llevan JSON.

| Ruta | Envía | Recibe |
|---|---|---|
| `GET /terminal` | | `ahora`, `persona`, `avisos`, `entrega`, `equipo`, `consumo` (con `herramientas` y `horas` del equipo), `actividad` de todos los equipos |
| `POST /terminal/consumo` | `maquina`, `filas` (500 como máximo) | `guardadas`, `descartadas` |
| `POST /terminal/track` | `track`: su `id` | `aviso` |
| `POST /terminal/repositorios` | `repositorio` | `repositorios`, `comprobado` |
| `POST /terminal/proyecto` | `version`, `entregar`, y lo que cambie de `titulo`, `descripcion`, `demo` y `video` | `aviso`, `version` |

Las filas del consumo son totales: cada una sustituye a la anterior, no se suma.

```js
{ tipo: "dia", tramo: "AAAA-MM-DD", herramienta, modelo, entrada, salida, razonamiento, cache_leida, cache_escrita, peticiones }
{ tipo: "hora", tramo: "AAAA-MM-DDTHH", herramienta, entrada, salida, cache_leida, cache_escrita, peticiones } // en UTC
```

Un error es `{ "error": "texto para enseñar" }`.

## Sin probar todavía

- El programa entero en Windows y Mac. Las pruebas automáticas solo comprueban ahí que arranca tokscale y que las cifras salen bien.
- El ratón en Windows y en el terminal que trae Mac.
- Herramientas distintas de Claude Code.

## Cambiarlo

```sh
npm ci
npm test
node hackuc3m-watch.mjs http://localhost:3000
```

`hackuc3m-watch.mjs` es el programa, `consumo.mjs` lee y prepara las cifras, `pantalla.mjs` pinta los paneles, `dialogo.mjs` las preguntas, `terminal.mjs` tiene los colores, las casillas, el teclado y el ratón, y `rotulo.mjs` es el logo. No usa ninguna librería para pintar.
