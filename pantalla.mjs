// Lo que se ve. Nada de aquí lee ni envía: con el mismo estado y el mismo tamaño, pinta lo mismo.
import { stripVTControlCharacters } from "node:util";
import { pintaDialogo } from "./dialogo.mjs";
import { ANCHO_LOGO, estilo, logo } from "./rotulo.mjs";
import { ancho, color, corta, entre, envuelve, lienzo, negrita, RESTO, sobre, suave } from "./terminal.mjs";

const REPOS_MAX = 3, ALTO_LOGO = 7, { dorado, crema, malva, azul, naranja, verde, celeste } = color, clave = (t) => dorado(negrita(t));

const compacta = new Intl.NumberFormat("es-ES", { notation: "compact", maximumSignificantDigits: 3 });
const cifra = (n) => compacta.format(n).replace(/\s/g, " ");
const hora = (d) => new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit" }).format(new Date(d));
/** La de ahora mismo, con segundos. */
const reloj24 = (d) => new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(d));
const dia = (d) => new Intl.DateTimeFormat("es-ES", { weekday: "long" }).format(new Date(d));
const llena = (t, w) => `${t}${" ".repeat(Math.max(0, w - ancho(t)))}`;
/** Una fila de ficha: el nombre a la izquierda y lo que vale al lado; si es muy estrecho, debajo. */
const ficha = (nombre, ls, w) => (w >= 34 ? ls.map((x, n) => `${llena(n ? "" : suave(nombre), 14)}${x}`) : [suave(nombre), ...ls.map((x) => `  ${x}`)]);
/** Trozos ya con color, uno detrás de otro, en las líneas que hagan falta. */
function seguidos(trozos, w, entreMedias) {
  const ls = [""];
  for (const t of trozos) {
    if (ls.at(-1) && ancho(ls.at(-1)) + ancho(entreMedias) + ancho(t) > w) ls.push("");
    ls[ls.length - 1] += `${ls.at(-1) && entreMedias}${t}`;
  }
  return ls;
}
/** Un texto a cada lado. Si no caben los dos, solo el de la izquierda. */
const lados = (a, b, w) => (ancho(a) + ancho(b) + 1 > w ? a : `${a}${" ".repeat(w - ancho(a) - ancho(b))}${b}`);
/** Lo que va en los bordes y en la barra: trozos separados por puntos. Uno que sea `[tecla, texto]` se puede pinchar. */
function pistas(trozos) {
  const zonas = [];
  let t = "", x = 0;
  for (const p of trozos.filter(Boolean)) {
    if (t) (t += suave(" · ")), (x += 3);
    const s = Array.isArray(p) ? `${clave(p[0])} ${p[1]}` : p, w = ancho(s);
    if (Array.isArray(p)) zonas.push({ x, w, v: p[0] });
    t += s;
    x += w;
  }
  return { t, w: x, zonas };
}
/** Las que quepan; se caen por la izquierda. */
const quepan = (trozos, w) => {
  let l = trozos.filter(Boolean);
  while (l.length && pistas(l).w > w) l = l.slice(1);
  return pistas(l);
};
const cuandoEs = (d, ahora) => `${dia(d) !== dia(ahora) || Math.abs(Date.parse(d) - ahora) > 86_400_000 ? `el ${dia(d)} ` : ""}a las ${hora(d)}`;
/** Gira mientras se lee o se envía. */
const giro = (reloj) => dorado("▖▘▝▗"[Math.floor(reloj / 120) % 4]);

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
/** Lo que se lee aquí y, con la fase abierta, se envía. Va entero en la ayuda. */
export const QUE_SE_ENVIA = [
  "Qué se envía: tokens y peticiones de cada herramienta y modelo por día, y de cada herramienta por hora, con un número al azar de este ordenador. El primer día cuenta entero, también lo de antes de empezar. Nunca lo que escribes, las respuestas, tu código ni nombres de archivos.",
  "Quién lo ve: tu equipo, con tu nombre, y la organización. En las pantallas del evento, solo la suma de todo el mundo.",
  "Cuándo: nada más abrir y cada 2 minutos, mientras esto esté abierto.",
  "Cómo apagarlo: con la tecla [c]. Se queda apagado hasta que la pulses otra vez. Lo que ya se haya enviado se borra en la web, en «Terminal».",
];
/** Siempre a la vista mientras se lea y se envíe: aquí la frase más larga que quepa. */
const soloCifras = (w) => [suave(["Se envían solo cifras, nunca lo que escribes", "Solo cifras, nunca lo que escribes", "Solo se envían cifras"].find((x) => x.length + 13 <= w) ?? "Solo cifras"), ["?", "detalles"]];

/** Con la elección sin abrir, la web dice que hay track, pero no cuál. */
const conTrack = (q) => q.con_track ?? !!q.track, elTrack = (q) => q.track ?? (conTrack(q) ? "Asignado, se verá al abrir la elección" : "Sin elegir");
const abierta = (e) => e.datos?.entrega.estado === "abierta" && !!e.datos.equipo && conTrack(e.datos.equipo);
/** Por qué no sirve ahora una tecla que cambia algo. */
export function porQueNo(e, k) {
  const { datos: d, repo } = e, q = d?.equipo;
  if (!["p", "e", "r", "t"].includes(k)) return "";
  if (!d) return "Aún no han llegado los datos de la web.";
  if (!q) return "Aún no tienes equipo. Se crea en la web.";
  const { estado, abre_at } = d.entrega;
  if (estado === "cerrada") return "La entrega ya está cerrada.";
  if (k === "t") return "La elección de track no está abierta.";
  if (estado === "antes") return `La entrega aún no está abierta${abre_at ? `: se abre ${cuandoEs(abre_at, Date.parse(d.ahora) || Date.now())}` : ""}.`;
  if (!conTrack(q)) return q.tracks?.length ? "Tu equipo aún no tiene track. Elígelo con [t]." : "Tu equipo aún no tiene track, y la elección no está abierta.";
  if (k === "r") return q.repositorios.length >= REPOS_MAX ? `Tu equipo ya tiene ${REPOS_MAX} repositorios, que es el máximo.` : repo ? `${repo} ya está en tu equipo.` : "Esta carpeta no tiene un repositorio de GitHub.";
  return k === "p" ? "" : q.proyecto ? "Ya está entregado. Para corregirlo, pulsa [p]." : "Primero escribe el proyecto, con [p].";
}
/** Las teclas que sirven ahora, con su nombre largo y el corto. Sin el corto, solo se cuenta en la ayuda. */
export function teclas(e) {
  const { datos: d, repo, config } = e, q = d?.equipo, t = [];
  if (q?.tracks?.length) t.push(["t", conTrack(q) ? "Cambiar de track" : "Elegir track", "track"]);
  if (abierta(e)) {
    if (repo && q.repositorios.length < REPOS_MAX && !q.repositorios.some((r) => r.toLowerCase() === repo.toLowerCase())) t.push(["r", `Añadir ${repo}`, "repositorio"]);
    t.push(["p", "Proyecto", "proyecto"]);
    if (q.proyecto && !q.proyecto.entregado_at) t.push(["e", "Entregar", "entregar"]);
  }
  if (d && d.consumo.estado !== "cerrada") t.push(["c", encendido(config) ? "Apagar el consumo" : "Encender el consumo", encendido(config) ? "" : "encender IA"]);
  if (e.codigo === 401 || !config.clave) t.push(["k", "Poner tu clave", "clave"]);
  return [...t, ["?", "Ayuda", "ayuda"], ["q", "Salir", "salir"]];
}

/** La cuenta atrás de la entrega: lo que falta y para qué, o nada si no hay hora. */
function plazo({ estado, abre_at, cierra_at }, ahora) {
  if (estado === "abierta" && cierra_at) return { que: "Se cierra en", queda: Date.parse(cierra_at) - ahora, prisa: Date.parse(cierra_at) - ahora < 3_600_000 };
  // Sin hora de cierre no hay cuenta atrás: cuenta lo que lleva abierta.
  if (estado === "abierta" && abre_at) return { que: "Lleva abierta", queda: ahora - Date.parse(abre_at), sube: true };
  if (estado === "antes" && abre_at) return { que: "Se abre en", queda: Date.parse(abre_at) - ahora };
  if (estado === "cerrada") return { que: "Cerrada", queda: 0, sube: true };
}

/** Las herramientas de IA que tienen su símbolo y su color, siempre los mismos. Las demás comparten el malva. */
const HERRAMIENTAS = { claude: ["◆", naranja, "Claude Code"], codex: ["■", verde, "Codex CLI"], gemini: ["◇", celeste, "Gemini CLI"], opencode: ["□", crema, "OpenCode"] };
const deHerramienta = (k) => (Object.hasOwn(HERRAMIENTAS, k) ? HERRAMIENTAS[k] : ["●", malva, k]), signo = (k) => deHerramienta(k)[1](negrita(deHerramienta(k)[0]));
const tokens = (p) => p.entrada + p.salida + (p.razonamiento ?? 0), cache = (p) => p.cache_leida + p.cache_escrita;
const entero = new Intl.NumberFormat("es-ES", { useGrouping: "always" }).format;
const suma = (l, f) => l.reduce((n, x) => n + f(x), 0);
const HORA = 3_600_000, ACTIVA_MS = 5 * 60_000, NUEVO_MS = 10 * 60_000, RECIEN_MS = 8000, ESCALON = "▁▂▃▄▅▆▇█";

/** Una medida: `n` de `total` en `w` casillas, de un color a otro. */
function medida(n, total, w, a = "ciruelaClara", b = "dorado") {
  const llenas = Math.min(w, n > 0 ? Math.max(1, Math.round((n / Math.max(1, total)) * w)) : 0);
  return `${Array.from({ length: llenas }, (_, x) => entre(a, b, x / Math.max(1, w - 1))("■")).join("")}${color.hueco(RESTO.repeat(Math.max(0, w - llenas)))}`;
}
/** Una tabla. Cada columna: su nombre, lo que ocupa, cuándo se cae (de más a menos), su texto en cada fila, y si es texto o cifra. Lo que sobre se
 * reparte, y el pico es para la `flexible`. */
function tabla(columnas, filas, w, flexible = 0) {
  let cs = columnas;
  const ocupa = () => suma(cs, (c) => c[1]);
  while (ocupa() > w && cs.some((c) => c[2])) {
    const cae = Math.max(...cs.map((c) => c[2]));
    cs = cs.filter((c) => c[2] !== cae);
  }
  // Las cifras, a la derecha; los textos, a la izquierda.
  const sobra = w - ocupa(), algo = Math.floor(sobra / cs.length), mide = (c) => c[1] + algo + (c === columnas[flexible] ? sobra - algo * cs.length : 0), pinta = (c, t) => (c[4] ? llena(t, mide(c)) : `${" ".repeat(Math.max(0, mide(c) - ancho(t)))}${t}`);
  return [cs.map((c) => pinta(c, suave(c[0]))).join(""), ...filas.map((f) => cs.map((c) => pinta(c, c[3](f, mide(c)))).join(""))];
}
const tablaDePersonas = (ps, w) => {
  const total = suma(ps, tokens), nombre = Math.min(24, w - 18, 2 + Math.max(...ps.map((p) => ancho(p.nombre) + (p.yo ? 5 : 0))));
  return ps.map((p) => `${llena((p.yo ? clave : crema)(corta(`${p.nombre}${p.yo ? " (tú)" : ""}`, nombre - 1)), nombre)}${medida(tokens(p), total, w - nombre - 15, "ciruelaClara", p.yo ? "dorado" : "malva")}${negrita(cifra(tokens(p)).padStart(9))}${suave(`${Math.round((100 * tokens(p)) / Math.max(1, total))} %`.padStart(6))}`);
};
/** Lo de las últimas 8 horas de una herramienta, en 8 casillas. */
function ultimas8(horas, ahora) {
  const h = Math.floor(ahora / HORA), vs = Array.from({ length: 8 }, (_, n) => horas?.[new Date((h - 7 + n) * HORA).toISOString().slice(0, 13)] ?? 0), mayor = Math.max(...vs);
  return mayor ? vs.map((v) => (v ? ESCALON[Math.min(7, Math.floor((v / mayor) * 7.99))] : " ")).join("") : "";
}
/** Los tokens de cada hora, desde la primera con gasto hasta ahora: una columna por hora, más clara cuanto más arriba, y la de ahora en dorado. */
function grafica(horas, w, alto, ahora) {
  const en = new Map(horas.map((h) => [Date.parse(`${h.tramo}:00:00Z`), h.tokens])), fin = Math.max(Math.floor(ahora / HORA) * HORA, ...en.keys());
  const n = Math.min(24, Math.max(6, (fin - Math.min(...en.keys())) / HORA + 1)), ini = fin - (n - 1) * HORA, mayor = Math.max(1, ...en.values()), de = (k) => Math.floor((k * w) / n);
  const filas = Array.from({ length: alto }, (_, y) => Array.from({ length: n }, (_, k) => {
    const v = en.get(ini + k * HORA) ?? 0, a = de(k + 1) - de(k), hueco = a > 2 ? 1 : 0, puntos = v ? Math.max(1, Math.round((v / mayor) * alto * 8)) - (alto - 1 - y) * 8 : 0;
    return `${(k === n - 1 ? dorado : entre("ciruelaClara", "malva", (alto - y - 0.5) / alto))((puntos > 0 ? ESCALON[Math.min(7, puntos - 1)] : " ").repeat(a - hueco))}${" ".repeat(hueco)}`;
  }).join(""));
  // Una hora escrita cada tantas, para que no se toquen. La última es ahora.
  const salto = [1, 2, 3, 4, 6, 12, 24].find((s) => (s * w) / n >= 6) ?? 24, x = Math.min(de(n - 1), w - 5);
  let eje = "";
  for (let k = 0; k < n - 1; k += salto) {
    const t = `${new Date(ini + k * HORA).getHours()} h`;
    if (de(k) + t.length < x) eje = llena(eje, de(k)) + t;
  }
  return [lados(negrita("Tokens por hora"), `${suave("máximo")} ${dorado(cifra(mayor))}`, w), ...filas, `${llena(suave(eje), x)}${clave("ahora")}`];
}

const tablaDeRecientes = (l, w, reloj) => {
  const luce = (x, t) => (reloj - x.cuando < RECIEN_MS ? clave(t) : t);
  return tabla([
    ["Hora", 7, 0, (x) => luce(x, suave(hora(x.cuando))), true],
    ["Modelo", 17, 0, (x, n) => `${signo(x.herramienta)} ${luce(x, corta(x.modelo, n - 3))}`, true],
    ["Entrada", 9, 1, (x) => cifra(x.entrada)], ["Salida", 9, 0, (x) => cifra(x.salida)], ["Caché", 9, 2, (x) => suave(cifra(x.cache))],
  ], l, w, 1);
};

/** Lo que hace falta para entregar, y si ya está. */
const pasos = (q) => [["track", conTrack(q)], ["repositorio", !!q.repositorios.length], ["título", !!q.proyecto?.titulo], ["descripción", !!q.proyecto?.descripcion], ["entregado", !!q.proyecto?.entregado_at]];
const listaDePasos = (q, w) => seguidos(pasos(q).map(([t, hay]) => (hay ? `${verde(negrita("✓"))} ${t}` : naranja(`○ ${t}`))), w, "  ");
const comoVa = (p) => (p?.entregado_at ? verde(`entregado a las ${hora(p.entregado_at)}`) : naranja("sin entregar"));
/** Lo mismo en una frase. */
const queFalta = (e, corto) => {
  const q = e.datos.equipo, { estado } = e.datos.entrega;
  if (!q) return suave("Aún no tienes equipo.");
  if (q.proyecto?.entregado_at) return `${verde(negrita(corto ? "✓ Entregado" : "✓ Entregado."))}${estado !== "abierta" ? "" : corto ? suave(" · se corrige con [p]") : suave(" Se puede corregir con [p] hasta el cierre.")}`;
  if (estado === "cerrada") return naranja(negrita("Se cerró sin entregar."));
  const falta = pasos(q).filter(([t, hay]) => !hay && t !== "entregado").map(([t]) => t);
  if (falta.length) return `${naranja(negrita("Os falta:"))} ${falta.join(", ")}`;
  return `${naranja(negrita(corto ? "Os falta entregar" : "Os falta entregar."))}${corto || estado !== "abierta" ? "" : suave(" Se puede corregir hasta el cierre.")}`;
};
const RECIENTES = "Lo último que has gastado";
/** Cada suceso: su símbolo, su color y cómo se llama. */
const SUCESO = { abierta: ["○", dorado, "PR abierta"], fusionada: ["▲", verde, "PR fusionada"], cerrada: ["▼", naranja, "PR cerrada"] }, COMMIT = ["●", azul, "commit"];
export const claveDeSuceso = (s) => [s.repo, s.tipo, s.numero ?? s.titulo, s.cuando, s.estado].join("|");

/** Cada panel: su título, el corto para las pestañas, su color, sus líneas para un ancho dado, y lo que dice su borde de arriba. A las líneas les llega
 * `h`, las filas que tienen, si ya se saben; `solo`, si se ve ese panel y nada más; y `esquina`, si va al lado del rótulo. Pueden llevar `porCada`, las
 * líneas de cada elemento, para poder contarlos, y `pinchar`, las teclas que van dentro. */
export const PANELES = {
  entrega: ["Entrega", "Entrega", "dorado", (e, w, ahora, { alto, esquina, solo, basico }) => {
    const { abre_at, cierra_at, estado } = e.datos.entrega, q = e.datos.equipo, p = plazo(e.datos.entrega, ahora), reloj = p && cuenta(p.queda), grande = p && !basico && enGrande(reloj);
    // Según se acerca, cambia de color.
    const como = !p || p.sube || estado !== "abierta" || p.queda > 6 * HORA ? crema : p.queda > HORA ? dorado : naranja;
    const parte = estado === "abierta" && !!abre_at && !!cierra_at && Math.min(1, Math.max(0, p.queda / (Date.parse(cierra_at) - Date.parse(abre_at)))), queda = `${Math.round(100 * parte)} %`;
    const tiempo = (w) => (parte === false ? (p?.sube ? suave(corta(estado === "cerrada" ? "Cerrada: ya no se puede cambiar nada." : "Lleva abierta. Aún no tiene hora de cierre.", w)) : "") : `${medida(1 - parte, 1, w - 11 - queda.length)}${suave(`  queda el ${queda}`)}`);
    const primera = p ? como(negrita(reloj)) : negrita({ antes: "Aún no está abierta", abierta: "Abierta", cerrada: "Cerrada" }[estado]), frase = queFalta(e, true);
    const suyo = q ? [negrita(q.proyecto?.titulo || (q.proyecto ? "Sin título" : "Sin proyecto todavía")), e.sinGuardar ? naranja("cambios sin guardar") : q.proyecto ? comoVa(q.proyecto) : ""] : ["", ""];
    const x = grande && grande[0].length + 3, puede = abierta(e) && teclas(e).filter(([k]) => k === "e" || k === "p").reverse().map(([k]) => [k, k === "e" ? "entregar" : "editar"]);
    if (grande && (esquina || alto >= 24) && w >= x + 16) {
      // En la esquina, lo demás va debajo; en la franja, todo al lado.
      const titulo = negrita(corta(stripVTControlCharacters(suyo[0]), w - x)), lado = esquina ? [titulo, suyo[1], ""] : [seguidos([titulo, suyo[1]].filter(Boolean), w - x, suave(" · "))[0], tiempo(w - x), ancho(queFalta(e)) > w - x ? frase : queFalta(e)];
      const l = grande.map((g, n) => `${como(g)}   ${lado[n]}`), t = quepan(puede || [], w - x), sitio = esquina ? 0 : w - x - t.w;
      if (esquina) l.push(tiempo(w), queFalta(e));
      return Object.assign(l, { pinchar: esquina || ancho(lado[2]) + 2 <= sitio ? [{ ...t, x: x + sitio, y: 2 }] : [] });
    }
    if (esquina) return [primera, ...suyo, "", queFalta(e)];
    if (w < 60) return [p ? `${suave(p.que)} ${primera}` : primera, ...(ancho(frase) > w ? envuelve(stripVTControlCharacters(frase), w) : [frase]), ...(solo && q ? [...seguidos(suyo.filter(Boolean), w, suave(" · ")), ...listaDePasos(q, w)] : [])];
    const m = parte === false ? 0 : Math.min(30, w - ancho(primera) - ancho(frase) - queda.length - 5);
    return [`${p?.sube ? `${suave(p.que)} ` : ""}${primera}  ${m > 5 ? `${medida(1 - parte, 1, m)} ${suave(queda)}  ` : ""}${frase}`];
  }, (e, ahora) => {
    const f = e.datos.entrega;
    if (f.estado === "cerrada" && f.cierra_at) return [`${suave("cerrada desde las ")}${negrita(hora(f.cierra_at))}`];
    if (f.estado === "abierta" && !f.cierra_at) return [suave("sin hora de cierre")];
    const cuando = f.estado === "abierta" ? f.cierra_at : f.estado === "antes" && f.abre_at;
    return [cuando && `${suave(`se ${f.estado === "abierta" ? "cierra" : "abre"} ${cuandoEs(cuando, ahora).replace(hora(cuando), "")}`)}${negrita(hora(cuando))}`];
  }],
  equipo: ["Equipo", "Equipo", "azul", ({ datos: { equipo: q } }, w) => {
    if (!q) return envuelve("Aún no tienes equipo. Se crea en la web.", w);
    const col = w >= 34 ? w - 14 : w - 2, p = q.proyecto, n = q.personas.length;
    return [
      ...ficha("Equipo", seguidos([clave(corta(q.nombre, col)), suave(`${n} ${n === 1 ? "persona" : "personas"}`)], col, suave(" · ")), w),
      ...ficha("Track", envuelve(elTrack(q), col).map(conTrack(q) ? crema : naranja), w), ...ficha("Personas", envuelve(q.personas.join(", "), col), w),
      ...ficha("Repositorios", q.repositorios.length ? seguidos([...q.repositorios.map((r) => celeste(corta(r, col))), suave(`${q.repositorios.length} de ${REPOS_MAX}`)], col, suave(" · ")) : [naranja("Ninguno")], w),
      ...ficha("Proyecto", p ? seguidos([corta(p.titulo || "Sin título", col), comoVa(p)], col, suave(" · ")) : [suave("Aún no hay")], w),
      ...listaDePasos(q, w),
    ];
  }, (e) => { const t = teclas(e).find(([k]) => k === "t"); return [t && ["t", t[1].toLowerCase()]]; }],
  consumo: ["Consumo de IA", "IA", "malva", (e, w, ahora, { h, alto, solo }) => {
    const { estado, personas: ps, herramientas: hs = [], horas = [] } = e.datos.consumo, mias = e.mias ?? {}, reloj = e.reloj ?? ahora;
    const l = [], di = (t, como = suave) => l.push(...envuelve(t, w).map(como));
    if (estado === "cerrada") di("Ya no se guarda más.");
    else if (!encendido(e.config)) di("Apagado: no se envía nada. Pulsa [c] para encenderlo.", naranja);
    else if (e.contando) di(e.contando, e.gira ? dorado : naranja);
    else if (estado === "antes") di("Aún no se envía nada: de momento solo lo ves tú.");
    // Lo de este ordenador sale en cuanto se lee, aunque la web aún no lo tenga.
    const solas = Object.keys(mias).filter((k) => !hs.some((x) => x.clave === k)).map((k) => ({ clave: k, nombre: deHerramienta(k)[2], peticiones: mias[k].peticiones, cache: mias[k].cache, n: null, mia: mias[k] }));
    if (!ps.length && !solas.length) {
      if (!l.length) di(e.leido ? "Aún no hay gasto: ni en los registros de este ordenador ni en tu equipo." : "Aún no ha llegado nada.");
    } else {
      const de = (x) => (Object.hasOwn(mias, x.clave) ? mias[x.clave] : null), activa = (m) => m.sube && reloj - m.sube < ACTIVA_MS, yo = suma(Object.values(mias), (m) => m.n);
      const total = { total: true, peticiones: suma(ps, (p) => p.peticiones) || suma(solas, (x) => x.peticiones), n: ps.length ? suma(ps, tokens) : null, cache: suma(ps, cache) || suma(solas, (x) => x.cache) };
      const filas = [...hs.map((x) => ({ ...x, n: tokens(x), cache: cache(x), mia: de(x) })), ...solas, total], num = (t, f) => (f.total ? clave(t) : t);
      l.push(...tabla([
        ["Herramienta", 15, 0, (f, n) => (f.total ? clave("Total") : `${signo(f.clave)} ${corta(f.nombre, n - 3)}`), true],
        ["Estado", 12, 4, (f) => (f.total ? "" : !f.mia ? suave("  equipo") : activa(f.mia) ? verde("● activa") : suave("○ en reposo")), true],
        ["Peticiones", 11, 2, (f) => num(entero(f.peticiones), f)],
        ["Tú", 9, 1, (f) => (f.total ? (yo ? num(cifra(yo), f) : "") : f.mia ? negrita(cifra(f.mia.n)) : "")],
        ["Equipo", 9, 0, (f) => (f.n === null ? "" : num(cifra(f.n), f))],
        ["Caché", 9, 3, (f) => suave(cifra(f.cache))],
        ["Última", 8, 5, (f) => (!f.mia ? "" : f.mia.sube ? (activa(f.mia) ? verde : suave)(haceCuanto(reloj - f.mia.sube).replace("hace ", "")) : f.mia.hora ? suave(desdeHora(f.mia.hora, ahora)) : "")],
        ["Tus 8 h", 11, 6, (f) => (f.mia ? deHerramienta(f.clave)[1](ultimas8(f.mia.horas, ahora)) : "")],
      ], filas, w));
      // Lo que no cabe entero no se pone: está todo al ampliar.
      const cabe = (n) => solo || h === undefined || l.length + n <= h, aire = cabe(ps.length + 1) ? 1 : 0, rec = solo && e.recientes?.length ? e.recientes.length + 3 : 0;
      if (ps.length && cabe(ps.length + aire)) l.push(...(aire ? [""] : []), ...(solo ? [negrita("Quién gasta")] : []), ...tablaDePersonas(ps, w));
      if (horas.length && cabe(5)) {
        if (cabe(6)) l.push("");
        l.push(...grafica(horas, w, Math.min(16, Math.max(h === undefined && alto >= 36 ? 5 : 3, (h ?? 0) - l.length - 2 - rec)), ahora));
      }
    }
    if (solo && e.recientes?.length) l.push("", negrita(RECIENTES), ...tablaDeRecientes(e.recientes, w, reloj));
    return l;
  }, (e, ahora) => {
    const { estado, abre_at } = e.datos.consumo;
    return [estado === "abierta" && abre_at && suave(`desde ${cuandoEs(abre_at, ahora).replace("a las", "las")}`), estado === "cerrada" ? suave("cerrado") : !encendido(e.config) ? naranja("○ apagado") : e.gira ? `${giro(e.reloj)} ${suave("leyendo")}` : `${verde("●")} ${suave("midiendo")}`];
  }],
  avisos: ["Avisos", "Avisos", "dorado", ({ datos: d }, w, ahora) => {
    if (!d.avisos.length) return envuelve("Nada nuevo. Si llega un aviso, sonará un pitido.", w).map(suave);
    return d.avisos.flatMap((a, n) => {
      const nuevo = ahora - Date.parse(a.creado_at) < NUEVO_MS, ls = envuelve(a.texto, w - 7).map((t, k) => `${k ? " ".repeat(7) : `${clave(hora(a.creado_at))}  `}${nuevo ? negrita(t) : t}`), marca = `  ${sobre("dorado")(" nuevo ")}`;
      if (nuevo) ancho(ls.at(-1)) + 9 <= w ? (ls[ls.length - 1] += marca) : ls.push(`     ${marca}`);
      return n ? ["", ...ls] : ls;
    });
  }, ({ datos: d }, ahora) => {
    const n = d.avisos.length, nuevos = d.avisos.filter((a) => ahora - Date.parse(a.creado_at) < NUEVO_MS).length;
    return [nuevos && clave(`${nuevos} ${nuevos === 1 ? "nuevo" : "nuevos"}`), n && suave(`${n} ${n === 1 ? "aviso" : "avisos"}`)];
  }],
  actividad: ["Actividad", "Actividad", "verde", (e, w, ahora, { h }) => {
    const { equipo: q, actividad } = e.datos, l = q?.actividad?.sin_leer ? envuelve("Alguno de vuestros repositorios no se puede leer: comprueba que es público.", w).map((t) => naranja(negrita(t))) : [];
    const sucesos = actividad ?? (q?.actividad?.ultimos ?? []).map((s) => ({ ...s, equipo: q.nombre })), antes = l.length;
    if (!sucesos.length) return [...l, suave("Aún no hay commits ni PR.")];
    const dos = h === undefined || h - antes >= 6;
    for (const s of sucesos) {
      const [simbolo, como, que] = SUCESO[s.estado] ?? COMMIT, suya = s.equipo === q?.nombre, marca = suya ? dorado("▌") : " ", nombre = (n) => (suya ? clave : negrita)(corta(s.equipo, n)), hace = haceCuanto(ahora - Date.parse(s.cuando));
      const titulo = `${s.numero ? `#${s.numero} ` : ""}${s.titulo}`, luce = e.reloj - e.frescos?.get(claveDeSuceso(s)) < RECIEN_MS ? clave : crema;
      if (dos) {
        // Si no cabe todo, se cae primero quién, luego el repositorio y luego qué.
        const linea = (...mas) => [`${marca}${como(negrita(simbolo))} ${nombre(w - 3)}`, ...mas.filter(Boolean)].join(suave(" · ")), q = como(que), r = suave(s.repo.split("/")[1]), t = suave(hace);
        l.push([linea(q, r, suave(s.autor), t), linea(q, r, t), linea(q, t), linea(t)].find((x) => ancho(x) <= w) ?? linea(), `${marca}  ${luce(corta(titulo, w - 3))}`);
      } else {
        const t = hace.replace("hace ", ""), izq = `${marca}${como(negrita(simbolo))} ${nombre(Math.floor(w * 0.3))}  `;
        l.push(lados(`${izq}${luce(corta(titulo, w - ancho(izq) - ancho(t) - 2))}`, suave(t), w));
      }
    }
    return Object.assign(l, { porCada: dos ? 2 : 1, antes });
  }, ({ datos: d }) => [suave("lo nuevo arriba"), suave(d.actividad ? "todos los equipos" : "vuestro equipo")]],
  recientes: [RECIENTES, "", "naranja", (e, w) => {
    const apagado = !encendido(e.config) || e.datos.consumo.estado === "cerrada";
    return e.recientes?.length ? tablaDeRecientes(e.recientes, w, e.reloj) : envuelve(apagado ? "Ahora no se está mirando lo que gastas." : "Aún nada. Aquí sale lo que vayas gastando.", w).map(suave);
  }, () => [suave("cada 30 s"), suave("en este ordenador")]],
};
/** Los de las pestañas. «Lo último que has gastado» solo tiene panel si hay sitio; si no, sale al ampliar el consumo. */
export const ORDEN = ["entrega", "equipo", "consumo", "avisos", "actividad"];
const NUMERO = [...ORDEN, "recientes"];
/** La última hora con gasto, que es lo que se sabe de antes de abrir. */
const desdeHora = (tramo, ahora) => {
  const n = Math.floor(ahora / HORA) - Date.parse(`${tramo}:00:00Z`) / HORA;
  return n < 1 ? "< 1 h" : `${n} h`;
};

/** Reparte `alto` filas: a cada uno su mínimo, luego por turnos hasta lo que quiere, y lo que sobre, al que `crece`. */
function reparte(alto, quiere, minimo, crece) {
  const h = quiere.map((q, k) => Math.min(q, minimo[k]));
  let queda = alto - suma(h, (x) => x);
  while (queda > 0 && h.some((a, k) => a < quiere[k])) for (const k of h.keys()) if (queda > 0 && h[k] < quiere[k]) h[k]++, queda--;
  if (crece >= 0) h[crece] += queda;
  return h;
}
/** Dónde va cada panel en `c` × `alto`, según lo que tenga dentro. Ancho: el reparto que menos hueco deje. Estrecho: uno debajo de otro, y se caen lo último, la gráfica y el equipo. Nulo si ni así: se ve uno, y los demás en pestañas.
 * `mide(id, ancho, alto)`: las líneas que tiene, y con `alto`, hasta dónde crece. Sin `conEntrega`, es que ya está al lado del rótulo. */
export function colocar(c, alto, mide, conEntrega = true) {
  // Se pregunta muchas veces por lo mismo, y medir es escribir la caja entera.
  const sabe = new Map(), natural = (id, w, h) => {
    const k = `${id} ${w} ${h}`;
    if (!sabe.has(k)) sabe.set(k, mide(id, w, h));
    return sabe.get(k);
  };
  const quiere = (id, w) => natural(id, w - 4) + 2;
  if (c < 96 || alto < 20) {
    const minimo = { entrega: Math.min(4, quiere("entrega", c)), equipo: quiere("equipo", c), consumo: 9, avisos: 4, recientes: 5, actividad: 4 };
    for (const [ids, consumo] of [[["entrega", "equipo", "consumo", "avisos", "recientes", "actividad"], quiere("consumo", c)], [ORDEN, 9], [ORDEN.filter((id) => id !== "equipo"), 9]]) {
      const min = ids.map((id) => (id === "consumo" ? consumo : minimo[id]));
      if (suma(min, (x) => x) > alto) continue;
      const h = reparte(alto, ids.map((id) => quiere(id, c)), min, ids.indexOf("consumo"));
      return ids.map((id, k) => ({ id, x: 0, w: c, h: h[k], y: suma(h.slice(0, k), (x) => x) }));
    }
    return null;
  }
  const util = (id, w) => (id === "consumo" ? natural(id, w - 4, 99) + 2 : quiere(id, w)), pide = (id, w) => Math.min(quiere(id, w), DE_SOBRA[id] ?? Infinity);
  const izq = Math.round(c * 0.55), suma2 = (col, w, f) => suma(col, (p) => f(p, w)), par = (f) => (p, w) => (typeof p === "string" ? f(p, w) : Math.max(suma2(p[0], izq, f), suma2(p[1], c - izq, f)));
  const vacia = (id, w) => id !== "entrega" && util(id, w) <= 4;
  /** Una columna de paneles, y de parejas de columnas. Si algo no llega a su mínimo, nulo. */
  const apila = (col, x, y, w, h, minimo, dentro = false) => {
    const min = col.map((p) => par(minimo)(p, w));
    if (suma(min, (n) => n) > h) return null;
    const quieren = col.map((p) => par(pide)(p, w)), lleno = (p) => (typeof p === "string" ? !vacia(p, w) : p.flat().some(lleno)), conIA = col.findIndex((p) => lleno(p) && p.toString().includes("consumo"));
    // Lo que sobra es para el consumo, que tiene la gráfica, o para el último con algo dentro. Las vacías y el equipo no crecen, salvo para cuadrar una fila.
    const sobra = h - suma(quieren, (n) => n), hs = reparte(h, quieren, min, conIA >= 0 ? conIA : sobra <= 2 ? col.length - 1 : col.findLastIndex((p) => lleno(p) && (dentro || !p.toString().includes("equipo") || p.flat().some((q) => q !== "equipo" && lleno(q)))));
    const cajas = col.map((p, k) => {
      const yy = y + suma(hs.slice(0, k), (n) => n);
      if (typeof p === "string") return [{ id: p, x, y: yy, w, h: hs[k] }];
      const [a, b] = [apila(p[0], x, yy, izq, hs[k], minimo, true), apila(p[1], x + izq, yy, c - izq, hs[k], minimo, true)];
      return a && b && [...a, ...b];
    });
    return cajas.every(Boolean) ? cajas.flat() : null;
  };
  // Las casillas sin nada, que en una caja vacía cuentan el triple, y las que faltan por ver.
  const mal = (cajas) => suma(cajas, (b) => b.w * (Math.max(0, b.h - util(b.id, b.w)) * (vacia(b.id, b.w) ? 3 : 1) + Math.max(0, pide(b.id, b.w) - b.h))) + c * alto - suma(cajas, (b) => b.w * b.h);
  const sinEquipo = (col) => col.filter((p) => p !== "equipo").map((p) => (typeof p === "string" ? p : p.map(sinEquipo)));
  for (const quita of [(col) => col, sinEquipo])
    // La gráfica va antes que ver más de lo demás.
    for (const ia of [quiere, () => MINIMO.consumo]) {
      const minimo = (id, w) => (id === "consumo" ? ia(id, w) : Math.min(quiere(id, w), MINIMO[id] ?? Infinity));
      const todas = REPARTOS.map((r) => apila([...(conEntrega ? ["entrega"] : []), ...quita(r)], 0, 0, c, alto, minimo)).filter(Boolean);
      // Por poca diferencia no se cambia: vale el que va antes.
      if (todas.length) return todas.find((r) => mal(r) <= Math.min(...todas.map(mal)) + c * alto * 0.05);
    }
  return null;
}
/** Las maneras de repartir una ventana ancha. Una pareja son dos columnas, una al lado de otra. Con todo lleno gana la primera; con cajas vacías, la que
 * las junte y deje el sitio a las que tienen algo. */
const REPARTOS = [
  [[["equipo", "consumo"], ["avisos", "recientes"]], "actividad"],
  [[["equipo", "consumo"], ["avisos", "recientes", "actividad"]]],
  [[["equipo"], ["avisos"]], "consumo", [["actividad"], ["recientes"]]],
  [[["equipo"], ["avisos", "recientes"]], "consumo", "actividad"],
  [[["equipo"], ["avisos"]], "consumo", "recientes", "actividad"],
  [[["equipo", "actividad"], ["avisos", "recientes"]], "consumo"],
  [[["equipo"], ["avisos", "recientes", "actividad"]], "consumo"],
];
/** Lo menos que ocupa cada panel, si tiene más, y lo que le basta aunque tenga más: el resto se ve al desplazarlo o al ampliarlo. */
const MINIMO = { entrega: 5, consumo: 9, avisos: 4, recientes: 5, actividad: 5 }, DE_SOBRA = { recientes: 18, actividad: 16 };

/** La barra de abajo, en las filas que hagan falta. Si cabe en una, a la izquierda va cuándo se envió y cuándo se vuelve a leer. */
function barraDeTeclas(e, c) {
  if (e.dialogo) return [{ x: 1, ...pistas([suave(corta(e.dialogo.ayuda ?? "", c - 2))]) }];
  const filas = [[]];
  for (const [k, , t] of teclas(e)) {
    if (!t) continue;
    if (filas.at(-1).length && pistas([...filas.at(-1), [k, t]]).w > c - 2) filas.push([]);
    filas.at(-1).push([k, corta(t, c - 6)]);
  }
  if (filas.length > 1) return filas.map((f) => ({ x: 1, ...pistas(f) }));
  const p = pistas(filas[0]), der = { ...p, x: Math.max(1, c - 1 - p.w) };
  if (!e.proxima || !encendido(e.config) || !e.datos || e.datos.consumo.estado === "cerrada") return [der];
  const falta = Math.max(0, e.proxima - e.reloj), s = Math.ceil(falta / 1000), luego = `${suave("próxima lectura en")} ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  const enviado = e.enviado && `${verde(negrita("✓"))} enviado ${suave(hora(e.enviado))}`;
  const izq = e.gira ? [e.gira, e.gira.split(" ")[0]].map((t) => [`${giro(e.reloj)} ${t}`]) : [[enviado, `${luego} ${medida(1 - falta / e.cada, 1, 8)}`], [enviado, luego], [enviado || luego]];
  return [{ ...der, izq: izq.map(pistas).find((x) => x.w + 4 <= der.x)?.t }];
}

/**
 * Devuelve las líneas, y para el programa: `zonas` donde se puede pinchar, `scroll` ya dentro de sus límites, los `paneles` que se
 * ven, el que tiene el `foco` y el `cursor` si se está escribiendo.
 */
export function pintar(e, columnas, filas, ahora, modo) {
  // Un poco de aire alrededor, si la ventana lo permite.
  const lados = columnas >= 144 ? 2 : columnas >= 70 ? 1 : 0, encima = filas >= 38 ? 1 : 0, p = pintaDentro(e, columnas - 2 * lados, filas - encima, ahora, modo);
  const mueve = (z) => z && { ...z, x: z.x + lados, y: z.y + encima };
  return { ...p, lineas: p.lienzo.lineas(modo, lados, encima), zonas: p.zonas.map(mueve), cursor: mueve(p.cursor) };
}
function pintaDentro(e, c, f, ahora, modo) {
  const l = lienzo(c, f), d = e.datos, { ampliado = false } = e, zonas = [], scroll = { ...e.scroll };
  const barra = barraDeTeclas(e, c), pie = e.nota ? envuelve(e.nota, c - 2).slice(0, 4).map((x) => clave(x)) : [], alto = () => f - pie.length - barra.length;
  let paneles = ORDEN, foco = e.foco;
  const zona = (x, y, w, h, t, v, id) => zonas.push({ x, y, w, h, t, v, id });
  const ponPistas = (x, y, p, id) => {
    l.pon(x, y, p.t);
    for (const z of p.zonas) zona(x + z.x, y, z.w, 1, "tecla", z.v, id);
  };

  // Arriba, el rótulo, y a su lado la entrega si cabe. Debajo, qué es esto, la hora y cuánto lleva abierto.
  const conLogo = c > ANCHO_LOGO + 1 && f >= 32 && modo?.color !== false && !modo?.basico, esquina = conLogo && c - ANCHO_LOGO - 2 >= 56;
  const mal = e.codigo === 401 ? "la clave no vale" : e.fallo ? "sin conexión" : d ? "" : e.config.clave ? "conectando…" : "sin clave", min = Math.floor(((e.reloj ?? 0) - (e.abierto ?? 0)) / 60_000);
  const lleva = min < 1 ? "recién abierto" : `abierto ${min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`}`, son = negrita(reloj24(ahora));
  const derecha = pistas([...(mal ? [naranja(`○ ${mal}`), son] : c >= 96 ? [`${verde("●")} ${suave("en directo")}`, son] : [`${verde("●")} ${son}`]), c >= 60 && suave(lleva)]).t;
  if (conLogo) logo(e.tinta).forEach((x, n) => l.pon(1, n, x));
  l.pon(1, conLogo ? ALTO_LOGO : 0, lados(conLogo ? pistas([negrita("HackUC3M Watch"), suave("la web interna en tu terminal")]).t : clave("HACK UC3M ’27"), derecha, c - 2));
  let y = conLogo ? ALTO_LOGO + 1 : 1;
  if (e.fallo) for (const x of envuelve(`${e.fallo}${d ? ` Lo de abajo es de las ${hora(e.visto)}.` : ""}`, c - 2)) l.pon(1, y++, naranja(negrita(x)));

  // Con el panel del consumo a la vista, la frase va en su borde; si no, encima de la barra.
  const seCuenta = encendido(e.config) && d?.consumo.estado !== "cerrada", alPie = () => {
    if (!seCuenta) return;
    pie.push(pistas(soloCifras(c - 2)).t);
    zona(0, f - barra.length - 1, c, 1, "tecla", "?");
  };
  if (!d) alPie();

  if (d) {
    const lineas = (id, w, mas) => PANELES[id][3](e, w, ahora, { alto: alto() - y, basico: modo?.basico, ...mas });
    const todos = colocar(c, alto() - y, (id, w, h) => lineas(id, w, { h }).length, !esquina), cajas = ampliado ? null : todos;
    if (cajas) paneles = NUMERO.filter((id) => (esquina && id === "entrega") || cajas.some((b) => b.id === id));
    if (!paneles.includes(foco)) foco = cajas ? "actividad" : foco ? "consumo" : "entrega";
    if (!cajas && (foco !== "consumo" || alto() - y < 4)) alPie();
    // Un aviso recién llegado se ilumina un minuto, sin mover de sitio a nadie.
    const suena = (id) => id === "avisos" && ahora < e.suena;
    const pintaCaja = (b, solo = false) => {
      const [nombre, , tono, , arriba] = PANELES[b.id], vivo = b.id === foco || suena(b.id), borde = vivo ? (t) => color[tono](negrita(t)) : color[tono], h = b.h - 2;
      const todo = lineas(b.id, b.w - 4, { h, solo, esquina: b.esquina }), tope = Math.max(0, todo.length - h), desde = (scroll[b.id] = Math.min(scroll[b.id] ?? 0, tope));
      l.marco(b.x, b.y, b.w, b.h, borde);
      zona(b.x, b.y, b.w, b.h, "panel", b.id);
      const rotulo = corta(b.id === "equipo" ? d.persona : nombre, b.w - 8);
      l.pon(b.x + 2, b.y, ` ${clave(NUMERO.indexOf(b.id) + 1)} ${(vivo ? sobre(tono) : negrita)(rotulo)} `, b.w - 4);
      const enBorde = (y, p) => {
        if (!p.w) return;
        l.pon(b.x + b.w - 4 - p.w, y, " ".repeat(p.w + 2));
        ponPistas(b.x + b.w - 3 - p.w, y, p, b.id);
      };
      const { porCada: por, antes = 0, pinchar = [] } = todo, ve = Math.max(0, desde - antes), sitio = b.w - 6, amplia = b.id === foco && todos && !b.esquina && ["Intro", solo ? "reducir" : "ampliar"];
      enBorde(b.y, quepan(arriba(e, ahora), b.w - ancho(rotulo) - 10));
      enBorde(b.y + b.h - 1, quepan([
        ...(b.id === "consumo" && seCuenta ? soloCifras(sitio - (amplia && sitio > 50 ? 16 : 0)) : []),
        tope && por && suave(`${Math.floor(ve / por) + 1}–${Math.floor((desde + h - antes) / por)} de ${(todo.length - antes) / por}`),
        tope && (desde < tope ? ["↓", "más"] : ["↑", "al principio"]), (b.id !== "consumo" || sitio > 50) && amplia,
      ], sitio));
      todo.slice(desde, desde + h).forEach((t, k) => l.pon(b.x + 2, b.y + 1 + k, t, b.w - 4));
      for (const p of pinchar) if (p.y >= desde && p.y < desde + h) ponPistas(b.x + 2 + p.x, b.y + 1 + p.y - desde, p, b.id);
      l.barra(b.x + b.w - 1, b.y + 1, h, todo.length, desde, (t) => color[tono](negrita(t)));
    };
    if (esquina) pintaCaja({ id: "entrega", x: ANCHO_LOGO + 2, y: 0, w: c - ANCHO_LOGO - 2, h: ALTO_LOGO, esquina });
    if (cajas) for (const b of cajas) pintaCaja({ ...b, y: b.y + y });
    else {
      // Pestañas: con número si caben.
      const nombres = ORDEN.map((id, n) => [id, `${n + 1} ${PANELES[id][1]}`, PANELES[id][1]]), mide = (n, sobra) => nombres.reduce((s, x) => s + ancho(x[n]) + sobra, 0);
      const n = mide(1, 3) <= c ? 1 : 2, aire = mide(n, 3) <= c ? 1 : 0;
      let x = aire;
      for (const t of nombres) {
        const s = `${" ".repeat(aire)}${t[n]}${" ".repeat(aire)}`, tono = PANELES[t[0]][2];
        l.pon(x, y, suena(t[0]) || t[0] === foco ? sobre(tono)(s) : color[tono](s));
        zona(x, y, s.length, 1, "panel", t[0]);
        x += s.length + (aire ? 1 : 2);
      }
      const b = { id: foco, x: 0, y: y + 1, w: c, h: alto() - y - 1 };
      if (b.h >= 3) pintaCaja(b, true);
    }
  }

  const ponPie = () => {
    pie.forEach((x, n) => l.pon(1, alto() + n, x));
    barra.forEach((p, n) => {
      if (p.izq) l.pon(1, f - barra.length + n, p.izq);
      ponPistas(p.x, f - barra.length + n, p);
    });
  };
  ponPie();
  let hecho = null;
  if (e.dialogo) {
    l.apaga();
    ponPie();
    // Con una pregunta, solo sirve la pregunta.
    zonas.length = 0;
    hecho = pintaDialogo(l, e.dialogo, f < 40 ? 0 : y, alto());
    zonas.push(...hecho.zonas);
    scroll.dialogo = hecho.scroll;
  }
  return { lienzo: l, zonas, scroll, paneles, foco, cursor: hecho?.cursor ?? null, max: hecho?.max ?? 80 };
}
