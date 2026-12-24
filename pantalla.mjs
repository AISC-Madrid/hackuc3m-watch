// Lo que se ve. Nada de aquí lee ni envía: con el mismo estado y el mismo tamaño, pinta lo mismo.
import { pintaDialogo } from "./dialogo.mjs";
import { ANCHO_LOGO, estilo, logo } from "./rotulo.mjs";
import { ancho, azul, ciruela, corta, envuelve, etiqueta, hueso, lienzo, linea, malva, malvaHonda, negrita, papel, suave, urgente } from "./terminal.mjs";

const REPOS_MAX = 3, ALTO_LOGO = 7;

const compacta = new Intl.NumberFormat("es-ES", { notation: "compact", maximumSignificantDigits: 3 });
const cifra = (n) => compacta.format(n).replace(/\s/g, " ");
const hora = (d) => new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit" }).format(new Date(d));
const dia = (d) => new Intl.DateTimeFormat("es-ES", { weekday: "long" }).format(new Date(d));
const llena = (t, w) => `${t}${" ".repeat(Math.max(0, w - ancho(t)))}`;
/** Una fila de tabla: el nombre a la izquierda y lo que vale al lado; si es muy estrecho, debajo. */
const ficha = (nombre, valores, w, como = (x) => x) => {
  const col = w >= 34 ? 14 : 2, ls = valores.flatMap((v) => envuelve(v, w - col));
  return [...(col === 2 ? [suave(nombre)] : []), ...ls.map((x, n) => `${col === 2 ? "  " : llena(n ? "" : suave(nombre), col)}${como(x)}`)];
};
/** Con la hora en su columna. */
const conHora = (h, ls) => ls.map((x, n) => `${llena(n ? "" : suave(h), 8)}${x}`);

export function cuenta(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000)), d = Math.floor(s / 86400);
  const reloj = [Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, "0")).join(":");
  return d ? `${d} d ${reloj}` : reloj;
}
export function haceCuanto(ms) {
  const m = Math.floor(ms / 60_000);
  return m < 1 ? "ahora" : m < 60 ? `hace ${m} min` : `hace ${Math.floor(m / 60)} h`;
}

/** Las cifras de la cuenta atrás en grande: tres filas de alto, con medios bloques. */
const CIFRAS = { 0: "75557", 1: "26227", 2: "71747", 3: "71717", 4: "55711", 5: "74717", 6: "74757", 7: "71111", 8: "75757", 9: "75717", d: "11757", ":": "01010" };
function enGrande(t) {
  return [0, 2, 4].map((y) => [...t].map((x) => {
    if (x === " ") return " ";
    const n = x === ":" ? 1 : 3, punto = (fila, i) => (CIFRAS[x][fila] ?? 0) & (1 << (n - 1 - i));
    return Array.from({ length: n }, (_, i) => " ▀▄█"[(punto(y, i) ? 1 : 0) + (punto(y + 1, i) ? 2 : 0)]).join("");
  }).join(" "));
}

/** El repositorio de GitHub de una dirección de git, sin el usuario ni la clave que pueda llevar dentro. */
export const repoDeGit = (remoto) => remoto.trim().match(/(?:^|@|\/\/)github\.com[:/]([a-z\d][a-z\d-]*\/[\w.-]+?)(?:\.git)?\/?$/i)?.[1] ?? "";

/** El consumo viene encendido: solo está apagado si alguien lo ha apagado. */
export const encendido = (config) => config.consumo !== false;
/** Hay que enseñar qué se envía antes de que salga nada. */
export const faltaAviso = (e) => encendido(e.config) && !e.config.avisado && e.datos?.consumo.estado === "abierta";
const AVISO = [
  ["Se va a contar lo que gastas en IA. Para que no se envíe nada, pulsa [c].", negrita],
  "Qué se envía: tokens y peticiones de cada herramienta y modelo por día, y de cada herramienta por hora, con un número al azar de este ordenador. El primer día cuenta entero, también lo de antes de empezar. Nunca lo que escribes, las respuestas, tu código ni nombres de archivos.",
  "Quién lo ve: tu equipo, con tu nombre, y la organización. En las pantallas del evento, solo la suma de todo el mundo.",
];

const abierta = (e) => e.datos?.entrega.estado === "abierta" && !!e.datos.equipo?.track;
/** Las teclas que sirven ahora, con su nombre largo y el corto. */
export function teclas(e) {
  const { datos: d, repo, config } = e, q = d?.equipo, t = [];
  if (q?.tracks?.length) t.push(["t", q.track ? "Cambiar de track" : "Elegir track", "Track"]);
  if (abierta(e)) {
    if (repo && q.repositorios.length < REPOS_MAX && !q.repositorios.some((r) => r.toLowerCase() === repo.toLowerCase())) t.push(["r", `Añadir ${repo}`, "Repositorio"]);
    t.push(["p", "Proyecto", "Proyecto"]);
    if (q.proyecto && !q.proyecto.entregado_at) t.push(["e", "Entregar", "Entregar"]);
  }
  if (d?.consumo.estado === "abierta") t.push(["c", encendido(config) ? "Apagar el consumo" : "Encender el consumo", encendido(config) ? "Apagar IA" : "Encender IA"]);
  if (e.codigo === 401) t.push(["k", "Poner otra clave", "Clave"]);
  return [...t, ["?", "Ayuda", "Ayuda"], ["q", "Salir", "Salir"]];
}

/** La cuenta atrás de la entrega: lo que falta y para qué, o nada si no hay hora. */
function plazo({ estado, abre_at, cierra_at }, ahora) {
  if (estado === "abierta" && cierra_at) return { que: "Se cierra en", queda: Date.parse(cierra_at) - ahora, prisa: Date.parse(cierra_at) - ahora < 3_600_000 };
  if (estado === "antes" && abre_at) return { que: "Se abre en", queda: Date.parse(abre_at) - ahora };
}

/** Las herramientas de IA más comunes, con su nombre y su color, siempre el mismo. Las demás salen con el nombre que les da el lector. */
const HERRAMIENTAS = { claude: ["Claude Code", malva], codex: ["Codex CLI", azul], gemini: ["Gemini CLI", hueso], copilot: ["Copilot CLI", malvaHonda], opencode: ["OpenCode", ciruela] };
const tokens = (p) => p.entrada + p.salida + (p.razonamiento ?? 0);

/** Una tabla: quién, cuánto, su barra y la caché si cabe. */
function tabla(filas, w, cabeza) {
  const mayor = Math.max(1, ...filas.map((f) => f.n)), cache = w >= 56 ? 11 : 0, nombre = Math.min(Math.max(12, w - cache - 21), 2 + Math.max(cabeza.length, ...filas.map((f) => ancho(f.quien))));
  const barra = Math.max(0, w - nombre - 9 - cache - 2);
  return [
    suave(`${llena(cabeza, nombre)}${"tokens".padStart(9)}  ${" ".repeat(barra)}${cache ? "caché".padStart(cache) : ""}`),
    ...filas.map((f) => `${llena((f.yo ? negrita : (x) => x)(corta(f.quien, nombre - 1)), nombre)}${cifra(f.n).padStart(9)}  ${llena(f.como("▄".repeat(f.n ? Math.max(1, Math.round((f.n / mayor) * barra)) : 0)), barra)}${cache ? suave(cifra(f.cache).padStart(cache)) : ""}`),
  ];
}

/** Cada panel: su título, el corto para las pestañas y sus líneas para un ancho dado. */
export const PANELES = {
  entrega: ["Entrega", "Entrega", ({ datos: d }, w, ahora) => {
    const { estado, abre_at, cierra_at } = d.entrega, q = d.equipo, p = q?.proyecto, cuando = { antes: abre_at, abierta: cierra_at }[estado];
    const fecha = cuando && `${Date.parse(cuando) - ahora > 20 * 3_600_000 ? `el ${dia(cuando)} ` : ""}a las ${hora(cuando)}`;
    const l = envuelve({ antes: fecha ? `Se abre ${fecha}` : "Aún no está abierta", abierta: fecha ? `Abierta. Se cierra ${fecha}` : "Abierta", cerrada: "Cerrada" }[estado], w).map(negrita);
    if (!q) return l;
    l.push("", ...ficha("Proyecto", [p ? p.titulo || "Sin título" : "Aún no hay"], w));
    if (p?.entregado_at) return [...l, ...ficha("Estado", [`Entregado a las ${hora(p.entregado_at)}`], w, (x) => malva(negrita(x)))];
    if (p) l.push(...ficha("Estado", ["Borrador, sin entregar"], w));
    const falta = [["track", q.track], ["repositorio", q.repositorios.length], ["título", p?.titulo], ["descripción", p?.descripcion]].filter(([, hay]) => !hay).map(([t]) => t);
    return estado === "cerrada" ? l : [...l, ...ficha("Falta", [falta.join(", ") || "Solo entregar"], w)];
  }],
  avisos: ["Avisos", "Avisos", ({ datos: d }, w, ahora) => {
    if (!d.avisos.length) return envuelve("Nada nuevo. Cuando la organización mande un aviso, saldrá aquí y sonará un pitido.", w).map(suave);
    // Los de los últimos minutos, en negrita.
    return d.avisos.flatMap((a, n) => [...(n ? [""] : []), ...conHora(hora(a.creado_at), envuelve(a.texto, w - 8).map(ahora - Date.parse(a.creado_at) < 600_000 ? (x) => papel(negrita(x)) : (x) => x))]);
  }],
  equipo: ["Equipo", "Equipo", ({ datos: { equipo: q } }, w) => {
    if (!q) return envuelve("Aún no tienes equipo. Se crea en la web.", w);
    return [...envuelve(q.nombre, w).map(negrita), "", ...ficha("Track", [q.track ?? "Sin elegir"], w), ...ficha("Personas", q.personas, w), ...ficha("Repositorios", q.repositorios.length ? q.repositorios : ["Ninguno"], w)];
  }],
  github: ["Lo último en GitHub", "GitHub", ({ datos: { equipo: q } }, w, ahora) => {
    const { ultimos = [], sin_leer } = q?.actividad ?? {}, l = [];
    if (sin_leer) l.push(...envuelve("Alguno de vuestros repositorios no se puede leer: comprueba que es público.", w).map(negrita), "");
    for (const s of ultimos) {
      const pr = s.estado && { abierta: hueso, fusionada: malva, cerrada: malvaHonda }[s.estado](`PR ${s.estado}`);
      const detras = [s.autor, q.repositorios.length > 1 && s.repo.split("/")[1]].filter(Boolean).join(", "), texto = `${s.numero ? `#${s.numero} ` : ""}${s.titulo}`;
      l.push(...conHora(haceCuanto(ahora - Date.parse(s.cuando)).replace("hace ", ""), [corta(texto, w - 8), `${pr ? `${pr}  ` : ""}${suave(corta(detras, w - 8 - (pr ? ancho(pr) + 2 : 0)))}`]));
    }
    return l.length ? l : envuelve(q?.repositorios.length ? "Aún no hay commits ni PR." : "Cuando añadáis un repositorio, aquí saldrán vuestros commits y PR.", w).map(suave);
  }],
  consumo: ["Consumo de IA", "IA", (e, w) => {
    const c = e.datos.consumo, ps = c.personas;
    const estado = c.estado !== "abierta" ? (c.estado === "cerrada" ? "Ya no se guarda más." : "Aún no se cuenta.") : !encendido(e.config) ? "Apagado: no se envía nada." : !e.config.avisado ? "Aún no se ha enviado nada." : e.contando || (e.enviado ? `Último envío a las ${hora(e.enviado)}.` : "Encendido.");
    const l = envuelve(estado, w).map(suave);
    if (ps.length) {
      const suma = (f) => ps.reduce((n, p) => n + f(p), 0);
      l.push("", ...tabla(ps.map((p) => ({ quien: `${p.nombre}${p.yo ? " (tú)" : ""}`, yo: p.yo, n: tokens(p), cache: p.cache_leida + p.cache_escrita, como: p.yo ? malva : malvaHonda })), w, "Persona"));
      l.push("", ...envuelve(`En total, ${cifra(suma(tokens))} tokens y ${cifra(suma((p) => p.peticiones))} peticiones.`, w));
    } else if (c.estado !== "antes") l.push("", suave("Aún no ha llegado nada."));
    const mias = Object.entries(e.propio ?? {}).sort((a, b) => b[1].n - a[1].n);
    if (mias.length) l.push("", ...tabla(mias.map(([k, x]) => {
      const [quien, como] = Object.hasOwn(HERRAMIENTAS, k) ? HERRAMIENTAS[k] : [k, linea];
      return { quien, ...x, como };
    }), w, "Este ordenador"));
    return l;
  }],
};
export const ORDEN = ["entrega", "equipo", "avisos", "consumo", "github"];

const COLUMNAS = { 1: [ORDEN], 2: [["entrega", "equipo"], ["avisos", "consumo", "github"]], 3: [["entrega", "equipo"], ["avisos", "consumo"], ["github"]] };
/** Dónde va cada panel en `c` × `alto`. Comparten filete, así que se montan una casilla. Nulo si no caben todos: entonces se ve uno, y los demás en
 * pestañas. `natural(id, ancho)`: las líneas que tiene. */
export function colocar(c, alto, natural) {
  const n = c >= 150 ? 3 : c >= 76 ? 2 : 1;
  if (alto < (n === 1 ? 30 : 15)) return null;
  const columnas = COLUMNAS[n], paso = Math.floor((c - 1) / n);
  return columnas.flatMap((ids, i) => {
    const x = i * paso, w = (i === n - 1 ? c - 1 : x + paso) - x + 1, quiere = ids.map((id) => natural(id, w - 4) + 2), h = ids.map(() => 3);
    let queda = alto - 1 - 2 * ids.length;
    // Una fila a cada uno por turnos hasta que tengan lo suyo, y luego otra de aire; lo que sobre, al último.
    for (const aire of [0, 1]) while (queda > 0 && h.some((a, k) => a < quiere[k] + aire)) for (const k of h.keys()) if (queda > 0 && h[k] < quiere[k] + aire) h[k]++, queda--;
    h[h.length - 1] += queda;
    return ids.map((id, k) => ({ id, x, w, h: h[k], y: h.slice(0, k).reduce((a, b) => a + b - 1, 0) }));
  });
}

/** Las teclas de abajo: con el nombre largo si caben en una línea; si no, con el corto y en las que hagan falta. */
function barraDeTeclas(e, c, amplia) {
  if (e.dialogo) return [[{ x: 1, t: corta(e.dialogo.ayuda ?? "", c - 2) }]];
  const todas = [...teclas(e), ...(amplia ? [["Intro", e.ampliado ? "Reducir" : "Ampliar", e.ampliado ? "Reducir" : "Ampliar"]] : [])];
  const mide = (t, n) => ancho(t[0]) + 1 + ancho(t[n]), n = todas.reduce((s, t) => s + mide(t, 1) + 3, 0) <= c ? 1 : 2, entre = n === 1 ? 3 : 2, filas = [[]];
  let x = 1;
  for (const t of todas) {
    const w = mide(t, n);
    if (x > 1 && x + w > c) filas.push([]), (x = 1);
    filas.at(-1).push({ x, w, k: t[0], t: `${papel(negrita(t[0]))} ${corta(t[n], c - 6)}` });
    x += w + entre;
  }
  return filas;
}

/**
 * Devuelve las líneas, y para el programa: `zonas` donde se puede pinchar, `scroll` ya dentro de sus límites, el `cursor` si se está escribiendo y
 * `aviso`: si se ve entero qué se envía.
 */
export function pintar(e, c, f, ahora, modo) {
  const l = lienzo(c, f), d = e.datos, { foco = "entrega", ampliado = false } = e, zonas = [], scroll = { ...e.scroll };
  let barra = barraDeTeclas(e, c, d), y = 0;
  const alto = () => f - pie.length - barra.length;
  let pie = e.nota ? envuelve(e.nota, c - 2).slice(0, 4).map((x) => malva(negrita(x))) : [];
  const zona = (x, y, w, h, t, v) => zonas.push({ x, y, w, h, t, v });

  // Arriba: el rótulo, lo que queda y quién eres.
  const conLogo = c > ANCHO_LOGO + 1 && f >= 32 && modo?.color !== false && !modo?.basico;
  const quien = e.codigo === 401 ? "La clave no vale" : e.fallo ? "Sin conexión" : d ? d.persona : e.config.clave ? "Conectando…" : "Sin clave";
  const p = d && plazo(d.entrega, ahora), derecha = (n, t) => l.pon(c - 1 - ancho(t), n, t), reloj = p && cuenta(p.queda), grande = p && enGrande(reloj);
  if (conLogo) {
    logo(e.tinta).forEach((x, n) => l.pon(1, n, x));
    y = ALTO_LOGO + 1;
  }
  if (conLogo && (!p || c >= ANCHO_LOGO + 5 + grande[0].length)) {
    if (c >= ANCHO_LOGO + 24) derecha(0, corta(quien, c - ANCHO_LOGO - 5));
    if (p) {
      const x = c - 1 - grande[0].length;
      l.pon(x, 2, suave(p.que));
      grande.forEach((t, n) => l.pon(x, 3 + n, p.prisa ? malva(t) : t));
    }
  } else {
    if (!conLogo) {
      l.pon(1, 0, negrita("HACK UC3M ’27"));
      y = 1;
    }
    const t = p ? `${c >= 60 ? `${suave(p.que)} ` : ""}${p.prisa ? urgente(` ${reloj} `) : negrita(reloj)}` : "", hueco = c - (conLogo ? 0 : 15) - ancho(t) - 5;
    derecha(conLogo ? ALTO_LOGO : 0, `${t}${!p || hueco >= 12 ? `${t && "   "}${corta(quien, hueco)}` : ""}`);
  }
  if (e.fallo) for (const x of envuelve(`${e.fallo}${d ? ` Lo de abajo es de las ${hora(e.visto)}.` : ""}`, c - 2)) l.pon(1, y++, negrita(x));

  // Si toca enseñar qué se envía y no cabe, se dice, y no sale nada.
  const toca = faltaAviso(e) && !e.dialogo, cuadro = { titulo: "Consumo de IA", ancho: 78, texto: AVISO, lineas: ["", `Primer envío en ${etiqueta(` ${Math.ceil(e.espera / 1000)} s `)}`], botones: [["Apagar el consumo", "c"]], foco: -1 };
  const cabe = toca && pintaDialogo(lienzo(c, f), cuadro, y, alto(), true);
  if (toca && !cabe) pie = envuelve("Agranda la ventana para leer qué se envía. Hasta entonces no sale nada.", c - 2).map(negrita);

  if (d) {
    const lineas = (id, w) => PANELES[id][2](e, w, ahora), todos = colocar(c, alto() - y, (id, w) => lineas(id, w).length), cajas = ampliado ? null : todos;
    if (!todos) barra = barraDeTeclas(e, c, false);
    const pintaCaja = (b, vivo) => {
      const h = b.h - 2, todo = lineas(b.id, b.w - 4);
      const desde = (scroll[b.id] = Math.min(scroll[b.id] ?? 0, Math.max(0, todo.length - h)));
      l.marco(b.x, b.y, b.w, b.h, vivo ? malva : ciruela);
      todo.slice(desde, desde + h).forEach((t, k) => l.pon(b.x + 2, b.y + 1 + k, t, b.w - 4));
      l.barra(b.x + b.w - 1, b.y + 1, h, todo.length, desde, vivo ? malva : malvaHonda);
      zona(b.x, b.y, b.w, b.h, "panel", b.id);
    };
    // El que tiene el foco, el último: su filete va entero en color. Los títulos, después de todos los filetes.
    const titulo = (b, vivo) => {
      const como = !vivo ? linea : modo?.color === false ? etiqueta : (t) => malva(negrita(t));
      l.pon(b.x + 2, b.y, ` ${como(`${ORDEN.indexOf(b.id) + 1} ${PANELES[b.id][0]}`)} `, b.w - 4);
      zona(b.x, b.y, b.w, 1, "panel", b.id);
    };
    if (cajas) {
      const en = cajas.map((b) => ({ ...b, y: b.y + y })).sort((a, b) => (a.id === foco) - (b.id === foco));
      for (const b of en) pintaCaja(b, b.id === foco);
      for (const b of en) titulo(b, b.id === foco);
    }
    else {
      // Pestañas: con número si caben.
      const nombres = ORDEN.map((id, n) => [id, `${n + 1} ${PANELES[id][1]}`, PANELES[id][1]]), mide = (n, sobra) => nombres.reduce((s, x) => s + ancho(x[n]) + sobra, 0);
      const n = mide(1, 3) <= c ? 1 : 2, aire = mide(n, 3) <= c ? 1 : 0;
      let x = aire;
      for (const t of nombres) {
        const s = `${" ".repeat(aire)}${t[n]}${" ".repeat(aire)}`;
        l.pon(x, y, t[0] === foco ? (aire ? etiqueta(s) : malva(negrita(estilo(4)(s)))) : suave(s));
        zona(x, y, s.length, 1, "panel", t[0]);
        x += s.length + (aire || 1) + (aire ? 0 : 1);
      }
      const b = { id: foco, x: 0, y: y + 1, w: c, h: alto() - y - 1 };
      if (b.h >= 3) pintaCaja(b, true), titulo(b, true);
    }
  }

  pie.forEach((x, n) => l.pon(1, alto() + n, x));
  const pintaBarra = (viva) => {
    l.en("barra");
    barra.forEach((fila, n) => {
      const by = f - barra.length + n;
      l.pon(0, by, " ".repeat(c));
      for (const b of fila) {
        l.pon(b.x, by, b.t);
        if (b.k && viva) zona(b.x, by, b.w, 1, "tecla", b.k);
      }
    });
    l.en("pantalla");
  };
  pintaBarra(true);
  let hecho = null;
  if (e.dialogo || cabe) {
    const abajo = alto();
    // La barra de abajo sigue sirviendo con el aviso del consumo; con una pregunta, solo sirve la pregunta.
    if (e.dialogo) zonas.length = 0;
    l.apaga();
    pie.forEach((x, n) => l.pon(1, abajo + n, x));
    pintaBarra(false);
    hecho = pintaDialogo(l, e.dialogo ?? cuadro, e.dialogo && f < 40 ? 0 : y, abajo);
    if (cabe) hecho.zonas.forEach((z) => zona(z.x, z.y, z.w, z.h, "tecla", "c"));
    else zonas.push(...hecho.zonas);
    if (e.dialogo) scroll.dialogo = hecho.scroll;
  }
  return { lineas: l.lineas(modo), zonas, scroll, cursor: hecho?.cursor ?? null, max: hecho?.max ?? 80, aviso: !!cabe };
}
