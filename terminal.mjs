// Lo que hace falta para pintar por casillas y para entender el teclado y el ratón. No sabe nada del hackathon.
import { StringDecoder } from "node:string_decoder";
import { stripVTControlCharacters } from "node:util";
import { estilo } from "./rotulo.mjs";

// La paleta de HackUC3M (DESIGN.md de la web), y el tono más parecido para los terminales de 256 colores.
const PALETA = {
  papel: ["255;252;240", 230], crema: ["243;240;223", 255], tinta: ["44;20;37", 235], tintaFloja: ["112;95;100", 242], apagado: ["168;145;159", 247], hueco: ["88;68;80", 239], sombra: ["63;44;22", 236],
  ciruela: ["126;58;107", 96], ciruelaClara: ["158;103;140", 132], malva: ["215;156;196", 182], dorado: ["233;185;92", 179], azul: ["157;185;214", 146], naranja: ["238;129;82", 209], verde: ["86;197;150", 78], celeste: ["116;174;240", 111],
};
const DE_256 = Object.fromEntries(Object.values(PALETA)), NIVEL = [0, 95, 135, 175, 215, 255];
/** El color de los 256 que más se parece, para los intermedios de un degradado. */
function de256(rgb) {
  const [r, g, b] = rgb.split(";").map((v) => NIVEL.reduce((m, x, n) => (Math.abs(x - v) < Math.abs(NIVEL[m] - v) ? n : m), 0));
  return (DE_256[rgb] ??= 16 + 36 * r + 6 * g + b);
}
const letra = (c) => `38;2;${PALETA[c][0]}`, fondo = (c) => `48;2;${PALETA[c][0]}`;
export const color = Object.fromEntries(Object.keys(PALETA).map((c) => [c, estilo(letra(c))]));
export const { papel, ciruela } = color;
/** El color a `t`, de 0 a 1, del camino entre otros dos. */
export function entre(a, b, t) {
  const [p, q] = [a, b].map((c) => PALETA[c][0].split(";").map(Number));
  return estilo(`38;2;${p.map((v, n) => Math.round(v + (q[n] - v) * t)).join(";")}`);
}
/** `suave` es lo secundario: su color depende de dónde se pinte. `etiqueta`, lo elegido en una pregunta. `sobre`, tinta sobre un color: lo que destaca. */
export const negrita = estilo(1), suave = estilo(2), etiqueta = estilo(`${letra("crema")};${fondo("ciruela")}`);
export const sobre = (c) => estilo(`${letra("tinta")};${fondo(c)};1`);
/** Los sitios donde se pinta: su texto, su fondo y su color secundario. */
const SITIOS = {
  pantalla: ["crema", "tinta", "apagado"], hoja: ["tinta", "crema", "tintaFloja"], atras: ["tintaFloja", "tinta", "tintaFloja"],
  sombra: ["sombra", "sombra", "sombra"],
};

/** Nada de lo que llega de fuera puede mover el cursor ni cambiar los colores del terminal. Se queda lo que une dos emojis en uno. */
export const limpio = (t) => stripVTControlCharacters(t).replace(/(?:\p{Cc}|(?!\u200d)\p{Cf})+/gu, " ");
/** Lo mismo, sin juntar los párrafos. */
export const limpioParrafos = (t) => t.replace(/\r\n?/g, "\n").split("\n").map(limpio).join("\n");

const SEG = new Intl.Segmenter("es", { granularity: "grapheme" });
/** Un texto, en las letras que se ven: un emoji o una letra con su acento son una sola. */
export const letras = (t) => (/^[\x20-\x7e]*$/.test(t) ? [...t] : Array.from(SEG.segment(t), (s) => s.segment));
const ANCHA = /[\u1100-\u115f\u2e80-\u303e\u3041-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6\u{20000}-\u{3fffd}]|\p{Emoji_Presentation}|\ufe0f/u;
const casillas = (letra) => (ANCHA.test(letra) ? 2 : 1);
/** Las casillas que ocupa en el terminal. */
export const ancho = (t) => letras(stripVTControlCharacters(t)).reduce((n, x) => n + casillas(x), 0);

/** Dónde se parte un texto: de qué letra a qué letra va cada línea. Por los espacios, y si una palabra no cabe, por donde toque. */
export function tramos(ls, max) {
  const r = [];
  let ini = 0, w = 0, corte = 0;
  ls.forEach((x, i) => {
    if (x === "\n") {
      r.push([ini, i]);
      ini = corte = i + 1;
      w = 0;
      return;
    }
    const a = casillas(x);
    if (x !== " " && w + a > max && i > ini) {
      const hasta = corte > ini ? corte : i;
      r.push([ini, hasta]);
      ini = hasta;
      w = ls.slice(ini, i).reduce((n, y) => n + casillas(y), 0);
    }
    w += a;
    if (x === " ") corte = i + 1;
  });
  return [...r, [ini, ls.length]];
}
export function envuelve(texto, max) {
  const ls = letras(texto);
  return tramos(ls, Math.max(1, max)).map(([a, b]) => ls.slice(a, b).join("").trimEnd());
}
/** En una línea, con puntos suspensivos si no cabe. Solo para texto sin colores. */
export function corta(texto, max) {
  if (ancho(texto) <= max) return texto;
  let w = 1, r = "";
  for (const x of letras(texto)) {
    if ((w += casillas(x)) > max) break;
    r += x;
  }
  return max > 0 ? `${r}…` : "";
}

/** Una pantalla de casillas: se pinta encima de lo que haya, y lo que se sale no se ve. */
export function lienzo(columnas, filas) {
  const casilla = Array.from({ length: filas }, () => Array.from({ length: columnas }, () => [" ", [], "pantalla"]));
  let sitio = "pantalla";
  /** `t` puede llevar colores (SGR) y nada más. */
  function pon(x, y, t, max = columnas) {
    const fila = casilla[y], fin = Math.min(columnas, x + max);
    if (!fila) return;
    let st = [];
    for (const parte of t.split(/(\x1b\[[\d;]*m)/)) {
      if (parte.startsWith("\x1b[")) {
        const c = parte.slice(2, -1);
        st = !c || c === "0" ? [] : [...st, c];
        continue;
      }
      for (const letra of letras(parte)) {
        const a = casillas(letra);
        if (x < 0 || x + a > fin) return;
        // Si se pisa media letra ancha, la otra media se borra.
        if (fila[x][0] === "") fila[x - 1] = [" ", ...fila[x - 1].slice(1)];
        if (fila[x + a]?.[0] === "") fila[x + a] = [" ", ...fila[x + a].slice(1)];
        fila[x] = [[...letra].slice(0, 8).join(""), st, sitio];
        if (a === 2) fila[x + 1] = ["", st, sitio];
        x += a;
      }
    }
  }
  return {
    columnas, filas, pon,
    /** Todo lo pintado hasta ahora, al fondo. */
    apaga: () => casilla.forEach((f) => f.forEach((c) => c.splice(1, 2, [], "atras"))),
    /** Lo que se pinte desde ahora va en ese sitio. */
    en: (s) => (sitio = s),
    marco(x, y, w, h, borde) {
      pon(x, y, borde(`╭${"─".repeat(w - 2)}╮`));
      for (let n = 1; n < h - 1; n++) pon(x, y + n, `${borde("│")}${" ".repeat(w - 2)}${borde("│")}`);
      pon(x, y + h - 1, borde(`╰${"─".repeat(w - 2)}╯`));
    },
    /** Por dónde va lo que se desplaza, en el borde de la derecha. */
    barra(x, y, h, total, desde, como) {
      if (total <= h) return;
      const t = Math.max(1, Math.round((h * h) / total)), s = Math.round((desde / (total - h)) * (h - t));
      for (let n = 0; n < t; n++) pon(x, y + s + n, como("┃"));
    },
    /** `lados` y `arriba`: el margen, que no cuenta en `columnas` ni en `filas`. */
    lineas: (modo = {}, lados = 0, arriba = 0) => {
      const aire = (n) => Array.from({ length: n }, () => [" ", [], "pantalla"]);
      return [...Array.from({ length: arriba }, () => aire(columnas + 2 * lados)), ...casilla.map((f) => [...aire(lados), ...f, ...aire(lados)])].map((f) => serie(f, modo));
    },
  };
}

/** Lo que falta por llenar de una medida: con colores es la misma casilla, apagada; sin ellos, un punto. */
export const RESTO = "▪";
/** Sin buen Unicode: las letras de siempre. */
const BASICO = {
  "╭": "+", "╮": "+", "╰": "+", "╯": "+", "─": "-", "│": "|", "┃": "#", "▌": "|", "█": "#", "▀": '"', "▄": "=", "▓": "#", "▒": "#", "░": ":", "■": "#", "·": ".", "…": ".", "–": "-", "’": "'", "↑": "^", "↓": "v", "•": "*", "←": "<", "→": ">", "×": "x",
  "◆": "*", "◇": "+", "□": "=", "●": "@", "○": "o", "▲": "^", "▼": "v", "✓": "x", "▁": "_", "▂": "_", "▃": "-", "▅": "=", "▆": "=", "▇": "#", "▖": "|", "▘": "/", "▝": "-", "▗": "\\",
};
const SEGURA = /^[\x20-\x7e\xa1-\xff─-╿▀-▟■…’]$/;
function serie(fila, { color = true, millones = true, basico = false }) {
  let r = "", antes = "";
  fila.forEach(([signo, codigos, sitio], x) => {
    if (signo === "") return;
    const [texto, base, otro] = SITIOS[sitio];
    let st = color
      ? [letra(texto), fondo(base), ...codigos.map((c) => (c === "2" ? letra(otro) : c))].join(";")
      // Sin colores, el fondo de color pasa a ser texto invertido.
      : codigos.map((c) => (/^[1-9]$/.test(c) ? c : /(^|;)48;/.test(c) ? "7" : "")).filter(Boolean).join(";");
    if (!millones) st = st.replace(/([34]8);2;(\d+;\d+;\d+)/g, (_, k, rgb) => `${k};5;${de256(rgb)}`);
    if (st !== antes) r += `\x1b[0${st && `;${st}`}m`;
    antes = st;
    if (signo === RESTO) signo = color && !basico ? "■" : "·";
    r += basico ? (BASICO[signo] ?? signo) : signo;
    // Cada terminal mide los emojis a su manera: después de uno se dice en qué columna se sigue, y los bordes no bailan.
    if (!SEGURA.test(signo)) r += `\x1b[${x + casillas(signo) + 1}G`;
  });
  return `${r}\x1b[0m`;
}

const TECLAS = {
  "\r": "intro", "\n": "intro", "\t": "tab", "\x7f": "borra", "\b": "borra", "\x1b[Z": "tab-atras",
  "\x1b[A": "arriba", "\x1b[B": "abajo", "\x1b[C": "derecha", "\x1b[D": "izquierda", "\x1bOA": "arriba", "\x1bOB": "abajo", "\x1bOC": "derecha", "\x1bOD": "izquierda",
  "\x1b[H": "inicio", "\x1b[F": "fin", "\x1bOH": "inicio", "\x1bOF": "fin", "\x1b[1~": "inicio", "\x1b[4~": "fin", "\x1b[7~": "inicio", "\x1b[8~": "fin",
  "\x1b[3~": "suprime", "\x1b[5~": "pagina-arriba", "\x1b[6~": "pagina-abajo", "\x1b[1;5C": "palabra-derecha", "\x1b[1;5D": "palabra-izquierda", "\x1bf": "palabra-derecha", "\x1bb": "palabra-izquierda", "\x1bOM": "intro",
};
/** Entiende lo que manda el terminal, aunque llegue a trozos: `{ tecla }`, `{ pega }` o `{ raton, x, y }`. */
export function lector(oye) {
  const dec = new StringDecoder("utf8");
  let b = "", id;
  return (trozo) => {
    clearTimeout(id);
    b += dec.write(trozo);
    while (b) {
      let m;
      if (b.startsWith("\x1b[200~")) {
        const fin = b.indexOf("\x1b[201~");
        if (fin < 0) return;
        const pega = b.slice(6, fin);
        b = b.slice(fin + 6);
        oye({ pega });
      } else if ((m = /^\x1b\[<(\d+);(\d+);(\d+)([Mm])/.exec(b))) {
        b = b.slice(m[0].length);
        // Fuera Mayús, Alt y Ctrl (4, 8 y 16). Solo el botón de la izquierda, al pulsar, y la rueda.
        const raton = { 0: "clic", 64: "rueda-arriba", 65: "rueda-abajo" }[m[1] & ~28];
        if (raton && m[4] === "M") oye({ raton, x: m[2] - 1, y: m[3] - 1 });
      } else if ((m = /^\x1b(?:\[[\d;?<]*[@-~]|O[A-Za-z]|[^[O\x1b])/.exec(b))) {
        b = b.slice(m[0].length);
        if (TECLAS[m[0]]) oye({ tecla: TECLAS[m[0]] });
      } else if (b[0] === "\x1b") {
        if (b[1] === "\x1b") {
          b = b.slice(1);
          oye({ tecla: "esc" });
          continue;
        }
        // Escape a secas, o el principio de otra tecla: se sabe enseguida.
        id = setTimeout(() => {
          b = "";
          oye({ tecla: "esc" });
        }, 50);
        return;
      } else {
        const [letra] = letras(b.startsWith("\r\n") ? "\r" : b.slice(0, 64)), n = letra.charCodeAt(0);
        b = b.slice(b.startsWith("\r\n") ? 2 : letra.length);
        oye({ tecla: TECLAS[letra] ?? (n < 32 ? `ctrl-${String.fromCharCode(n + 96)}` : letra) });
      }
    }
  };
}
