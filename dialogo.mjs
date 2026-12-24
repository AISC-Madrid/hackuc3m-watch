// Las preguntas: un cuadro con texto, campos, una lista y botones. Todo va con teclado y con ratón, y cabe en cualquier tamaño.
import { ancho, ciruela, corta, envuelve, etiqueta, letras, limpioParrafos, negrita, suave, tramos } from "./terminal.mjs";
import { estilo } from "./rotulo.mjs";

export const campo = (k, nombre, valor = "", mas = {}) => ({ k, nombre, valor, pos: letras(valor).length, ...mas });

/** Escribe o pega donde está el cursor. En un campo de una línea, los saltos pasan a ser espacios. */
export function mete(c, texto) {
  const ls = letras(c.valor), t = limpioParrafos(texto), antes = ls.slice(0, c.pos).join("") + (c.varias ? t : t.replace(/\s*\n\s*/g, " "));
  c.valor = antes + ls.slice(c.pos).join("");
  c.pos = letras(antes).length;
}

/** Cambia el campo si la tecla es para escribir. Devuelve si lo era. */
export function edita(c, tecla, max = 80) {
  const ls = letras(c.valor), va = (n) => ((c.pos = Math.min(Math.max(n, 0), ls.length)), true);
  const quita = (a, b) => {
    c.valor = [...ls.slice(0, a), ...ls.slice(b)].join("");
    c.pos = a;
    return true;
  };
  const palabraAtras = () => {
    let n = c.pos;
    while (n && /\s/.test(ls[n - 1])) n--;
    while (n && !/\s/.test(ls[n - 1])) n--;
    return n;
  };
  const filas = tramos(ls, max), y = filas.findLastIndex(([a]) => a <= c.pos), [ini, fin] = filas[y];
  const otraFila = (n) => {
    if (!filas[n]) return false;
    const [a, b] = filas[n], hasta = filas[n + 1]?.[0] === b ? b - 1 : b;
    return va(Math.min(a + c.pos - ini, hasta));
  };
  switch (tecla) {
    case "izquierda": return va(c.pos - 1);
    case "derecha": return va(c.pos + 1);
    case "palabra-izquierda": return va(palabraAtras());
    case "palabra-derecha": {
      const n = ls.findIndex((x, i) => i > c.pos && /\s/.test(x));
      return va(n < 0 ? ls.length : n);
    }
    case "inicio": case "ctrl-a": return va(ini);
    case "fin": case "ctrl-e": return va(filas[y + 1]?.[0] === fin ? fin - 1 : fin);
    case "arriba": return otraFila(y - 1);
    case "abajo": return otraFila(y + 1);
    case "borra": return c.pos ? quita(c.pos - 1, c.pos) : true;
    case "suprime": return quita(c.pos, c.pos + 1);
    case "ctrl-w": return quita(palabraAtras(), c.pos);
    case "ctrl-u": return quita(ini, c.pos);
    case "intro": return c.varias ? (mete(c, "\n"), true) : false;
  }
  if (letras(tecla).length !== 1) return false;
  mete(c, tecla);
  return true;
}

/** Por dónde pasa el tabulador: los campos, la lista y los botones. */
const paradas = (d) => [...(d.campos ?? []).map((c) => ["campo", c]), ...(d.opciones ? [["lista"]] : []), ...d.botones.map((b) => ["boton", b])];
export const campoVivo = (d) => { const [tipo, c] = paradas(d)[d.foco]; return tipo === "campo" ? c : null; };

/** Una tecla en el cuadro. Devuelve `{ valor }` si con eso se cierra; nulo es no hacer nada. Cualquier cuadro se cierra así con Esc y, si no se está
 * escribiendo, con `q`; y con el ratón, en la [×] o fuera. */
export function pulsa(d, tecla, max) {
  const p = paradas(d), [tipo, x] = p[d.foco], mueve = (n) => void (d.foco = (d.foco + n + p.length) % p.length);
  const rueda = (n) => {
    d.sigue = false;
    d.scroll = Math.max(0, (d.scroll ?? 0) + n);
  };
  if (tecla === "pagina-arriba") return rueda(-5);
  if (tecla === "pagina-abajo") return rueda(5);
  d.sigue = true;
  d.error = "";
  if (tecla === "esc") return { valor: null };
  if (tecla === "tab") return mueve(1);
  if (tecla === "tab-atras") return mueve(-1);
  if (tecla === "ctrl-s" && d.campos) return { valor: d.botones[0][1] };
  if (tipo === "campo") {
    if (edita(x, tecla, max)) return;
    if (tecla === "intro") return d.campos.length === 1 ? { valor: d.botones[0][1] } : mueve(1);
    if (tecla === "abajo") return mueve(1);
    if (tecla === "arriba" && d.foco) return mueve(-1);
    return;
  }
  if (tecla.toLowerCase() === "q") return { valor: null };
  const atajo = d.botones.find((b) => b[2] === tecla.toLowerCase());
  if (atajo) return { valor: atajo[1] };
  if (tipo === "lista") {
    const ir = { arriba: d.sel - 1, abajo: d.sel + 1, inicio: 0, fin: d.opciones.length - 1 }[tecla] ?? (/^[1-9]$/.test(tecla) ? tecla - 1 : d.sel);
    d.sel = Math.min(Math.max(ir, 0), d.opciones.length - 1);
    if (tecla === "intro") return { valor: d.botones[0][1] };
    return;
  }
  if (tecla === "intro" || tecla === " ") return { valor: x[1] };
  if (tecla === "derecha") return mueve(1);
  if (tecla === "izquierda") return mueve(-1);
  if (tecla === "arriba" || tecla === "abajo") {
    // Sin nada más por donde pasar, las flechas mueven el texto.
    if (d.campos || d.opciones) mueve(tecla === "abajo" ? 1 : -1);
    else rueda(tecla === "abajo" ? 1 : -1);
  }
}

/** Un clic en una de las zonas que devuelve `pintaDialogo`, o fuera de todas. */
export function pincha(d, zona, x) {
  if (!zona || zona.t === "cierra") return { valor: null };
  d.sigue = false;
  d.error = "";
  const p = paradas(d);
  if (zona.t === "boton") return { valor: zona.v[1] };
  if (zona.t === "opcion") {
    // El primero la señala; el segundo la elige.
    if (d.sel === zona.v) return { valor: d.botones[0][1] };
    d.sel = zona.v;
    d.foco = p.findIndex(([t]) => t === "lista");
  }
  if (zona.t === "campo") {
    const { c, ini, fin } = zona.v, ls = letras(c.valor);
    let n = ini, w = 0;
    while (n < fin && (w += ancho(c.oculto ? "•" : ls[n])) <= x - zona.x) n++;
    c.pos = n;
    d.foco = p.findIndex(([, y]) => y === c);
  }
}

/** Lo pinta centrado entre `arriba` y `abajo`. */
export function pintaDialogo(l, d, arriba, abajo) {
  const w = Math.min(l.columnas - (l.columnas > 60 ? 4 : 0), d.ancho ?? 72), dentro = w - 4, vivo = paradas(d)[d.foco] ?? [];
  // Primero todo el contenido, línea a línea; luego se ve el trozo que quepa.
  const c = [], pon = (t, mas) => c.push({ t, ...mas });
  let mira = null, cursor = null;
  for (const x of d.lineas ?? []) pon(x);
  for (const t of d.texto ?? []) {
    const [texto, como] = Array.isArray(t) ? t : [t, (x) => x];
    if (c.length) pon("");
    for (const x of envuelve(texto, dentro)) pon(como(x));
  }
  for (const k of d.campos ?? []) {
    const suyo = vivo[1] === k, ls = letras(k.valor), filas = tramos(ls, dentro - 1), y = filas.findLastIndex(([a]) => a <= k.pos);
    if (c.length) pon("");
    pon(`${suyo ? ciruela(negrita(k.nombre)) : k.nombre}${k.pista ? `  ${suave(k.pista(k.valor))}` : ""}`);
    if (suyo) mira = [c.length - 1, c.length + y];
    filas.forEach(([ini, fin], n) => {
      const trozo = ls.slice(ini, fin), ve = k.oculto ? "•".repeat(trozo.length) : trozo.join("");
      if (suyo && n === y) cursor = [Math.min(dentro - 1, ancho(k.oculto ? "•".repeat(k.pos - ini) : trozo.slice(0, k.pos - ini).join(""))), c.length];
      pon(`${estilo(4)(ve)}${suave(estilo(4)(" ".repeat(Math.max(0, dentro - ancho(ve)))))}`, { zona: { t: "campo", v: { c: k, ini, fin } } });
    });
  }
  for (const [n, o] of (d.opciones ?? []).entries()) {
    const suya = d.sel === n, zona = { t: "opcion", v: n }, desde = c.length + 1;
    if (c.length) pon("");
    // La señalada, en una franja, y debajo lo que cuenta.
    for (const x of envuelve(o.titulo, dentro - 2)) pon(suya ? etiqueta(` ${x}${" ".repeat(Math.max(0, dentro - 1 - ancho(x)))}`) : ` ${x}`, { zona });
    if (o.nota) pon(suave(` ${corta(o.nota, dentro - 2)}`), { zona });
    if (suya && o.detalle) for (const x of envuelve(o.detalle, dentro - 2)) pon(` ${x}`, { zona });
    if (suya) mira = [n ? desde : 0, c.length - 1];
  }
  const error = d.error ? envuelve(d.error, dentro) : [];
  // Los botones, uno al lado de otro mientras quepan.
  const filas = [[]];
  let bx = 0;
  for (const b of d.botones) {
    const suyo = vivo[1] === b, t = suyo ? etiqueta(` ${b[0]} `) : `${suave("[")}${b[0]}${suave("]")}`, a = ancho(t);
    if (bx && bx + a > dentro) filas.push([]), (bx = 0);
    filas.at(-1).push({ x: bx, a, t, b });
    bx += a + 2;
  }
  const fijo = 2 + 1 + filas.length + (error.length && error.length + 1), sitio = abajo - arriba, hueco = Math.min(c.length, Math.max(1, sitio - fijo));
  const tope = c.length - hueco;
  let desde = Math.min(d.scroll ?? 0, tope);
  if (d.sigue !== false && mira) {
    if (cursor) mira = [cursor[1] - mira[0] < hueco ? Math.min(mira[0], cursor[1]) : cursor[1], cursor[1]];
    if (mira[1] >= desde + hueco) desde = mira[1] - hueco + 1;
    if (mira[0] < desde) desde = mira[0];
  }
  const aire = hueco + fijo < sitio - 2 ? 1 : 0, h = Math.min(sitio, hueco + fijo + aire), x = Math.floor((l.columnas - w) / 2), y = arriba + Math.max(0, Math.floor((sitio - h) / 2)), zonas = [{ x, y, w, h, t: "dentro" }];
  // Una hoja de papel sobre la pantalla, con su sombra.
  l.en("sombra");
  for (let n = 1; n <= h && y + n < abajo; n++) l.pon(x + 1, y + n, " ".repeat(w));
  l.en("hoja");
  l.marco(x, y, w, h, ciruela);
  l.pon(x + 2, y, ` ${ciruela(negrita(corta(d.titulo, w - 11)))} `);
  l.pon(x + w - 6, y, `${suave("[")}×${suave("]")}`);
  zonas.push({ x: x + w - 6, y, w: 3, h: 1, t: "cierra" });
  c.slice(desde, desde + hueco).forEach(({ t, zona }, n) => {
    l.pon(x + 2, y + 1 + aire + n, t, dentro);
    if (zona) zonas.push({ x: x + 2, y: y + 1 + aire + n, w: dentro, h: 1, t: zona.t, v: zona.v });
  });
  l.barra(x + w - 1, y + 1 + aire, hueco, c.length, desde, ciruela);
  error.forEach((t, n) => l.pon(x + 2, y + 2 + aire + hueco + n, ciruela(negrita(t)), dentro));
  filas.forEach((f, n) => {
    for (const b of f) {
      const by = y + h - 1 - filas.length + n;
      l.pon(x + 2 + b.x, by, b.t, dentro - b.x);
      zonas.push({ x: x + 2 + b.x, y: by, w: b.a, h: 1, t: "boton", v: b.b });
    }
  });
  l.en("pantalla");
  const cy = cursor && cursor[1] - desde;
  return { zonas, scroll: desde, max: dentro - 1, cursor: cursor && cy >= 0 && cy < hueco ? { x: x + 2 + cursor[0], y: y + 1 + aire + cy } : null };
}
