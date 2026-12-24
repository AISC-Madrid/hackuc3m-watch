// Lo que se ve. Nada de aquí lee ni envía: con el mismo estado y el mismo tamaño, pinta lo mismo.
import { pintaDialogo } from "./dialogo.mjs";
import { ANCHO_LOGO, estilo, logo } from "./rotulo.mjs";
import { ancho, color, corta, envuelve, etiqueta, lienzo, malva, negrita, papel, RESTO, suave, urgente } from "./terminal.mjs";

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
/** Un texto a cada lado. El de la izquierda se corta si hace falta. */
const lados = (a, b, w, comoA = (x) => x, comoB = suave) => {
  const izq = corta(a, w - ancho(b) - 2);
  return `${comoA(izq)}${" ".repeat(Math.max(1, w - ancho(izq) - ancho(b)))}${comoB(b)}`;
};
/** Cuándo pasa algo: con el día, si no es hoy. */
const cuandoEs = (d, ahora) => `${dia(d) !== dia(ahora) || Math.abs(Date.parse(d) - ahora) > 86_400_000 ? `el ${dia(d)} ` : ""}a las ${hora(d)}`;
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
/** Lo que se lee aquí y, con la fase abierta, se envía. Va entero en la ayuda. */
export const QUE_SE_ENVIA = [
  "Qué se envía: tokens y peticiones de cada herramienta y modelo por día, y de cada herramienta por hora, con un número al azar de este ordenador. El primer día cuenta entero, también lo de antes de empezar. Nunca lo que escribes, las respuestas, tu código ni nombres de archivos.",
  "Quién lo ve: tu equipo, con tu nombre, y la organización. En las pantallas del evento, solo la suma de todo el mundo.",
  "Cuándo: nada más abrir y cada 2 minutos, mientras esto esté abierto.",
  "Cómo apagarlo: con la tecla [c]. Se queda apagado hasta que la pulses otra vez. Lo que ya se haya enviado se borra en la web, en «Terminal».",
];
/** Siempre a la vista mientras se lea y se envíe: aquí la frase más larga que quepa. */
const soloCifras = (w) => {
  const frases = ["Se envían solo cifras, nunca lo que escribes", "Solo cifras, nunca lo que escribes", "Solo se envían cifras"];
  return `${suave(`${frases.find((x) => x.length + 13 <= w) ?? frases[2]} · `)}${negrita("?")}${suave(" detalles")}`;
};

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
  if (q?.tracks?.length) t.push(["t", conTrack(q) ? "Cambiar de track" : "Elegir track", "Track"]);
  if (abierta(e)) {
    if (repo && q.repositorios.length < REPOS_MAX && !q.repositorios.some((r) => r.toLowerCase() === repo.toLowerCase())) t.push(["r", `Añadir ${repo}`, "Repositorio"]);
    t.push(["p", "Proyecto", "Proyecto"]);
    if (q.proyecto && !q.proyecto.entregado_at) t.push(["e", "Entregar", "Entregar"]);
  }
  if (d && d.consumo.estado !== "cerrada") t.push(["c", encendido(config) ? "Apagar el consumo" : "Encender el consumo", encendido(config) ? "" : "Encender IA"]);
  if (e.codigo === 401 || !config.clave) t.push(["k", "Poner tu clave", "Clave"]);
  return [...t, ["?", "Ayuda", "Ayuda"], ["q", "Salir", "Salir"]];
}

/** La cuenta atrás de la entrega: lo que falta y para qué, o nada si no hay hora. */
function plazo({ estado, abre_at, cierra_at }, ahora) {
  if (estado === "abierta" && cierra_at) return { que: "Se cierra en", queda: Date.parse(cierra_at) - ahora, prisa: Date.parse(cierra_at) - ahora < 3_600_000 };
  if (estado === "antes" && abre_at) return { que: "Se abre en", queda: Date.parse(abre_at) - ahora };
}

/** Las herramientas de IA que tienen su símbolo y su color, siempre los mismos. Las demás comparten el malva. */
const HERRAMIENTAS = { claude: ["✶", "claude", "Claude Code"], codex: ["○", "codex", "Codex CLI"], gemini: ["◊", "gemini", "Gemini CLI"], opencode: ["□", "crema", "OpenCode"] };
const deHerramienta = (k) => (Object.hasOwn(HERRAMIENTAS, k) ? HERRAMIENTAS[k] : ["●", "malva", k]);
const tokens = (p) => p.entrada + p.salida + (p.razonamiento ?? 0), cache = (p) => p.cache_leida + p.cache_escrita;
const entero = new Intl.NumberFormat("es-ES", { useGrouping: "always" }).format;
const suma = (l, f) => l.reduce((n, x) => n + f(x), 0);

/** Una medida: `n` de `total` en `w` casillas. */
function medida(n, total, w, como) {
  const llenas = Math.min(w, n > 0 ? Math.max(1, Math.round((n / Math.max(1, total)) * w)) : 0);
  return `${como("■".repeat(llenas))}${color.tintaSuave(RESTO.repeat(Math.max(0, w - llenas)))}`;
}
/** Una tabla. Cada columna: su nombre, lo que ocupa, cuándo se cae (de más a menos) su texto en cada fila, y si es texto o cifra.
 * Lo que sobre se reparte, y el pico es para la `flexible`. */
function tabla(columnas, filas, w, flexible = 0) {
  let cs = columnas;
  const ocupa = () => suma(cs, (c) => c[1]);
  while (ocupa() > w && cs.some((c) => c[2])) {
    const cae = Math.max(...cs.map((c) => c[2]));
    cs = cs.filter((c) => c[2] !== cae);
  }
  // Las cifras, a la derecha; los textos, a la izquierda.
  const sobra = w - ocupa(), algo = Math.floor(sobra / cs.length), mide = (c) => c[1] + algo + (c === columnas[flexible] ? sobra - algo * cs.length : 0), pinta = (c, t) => (c[4] ? llena(t, mide(c)) : `${" ".repeat(Math.max(0, mide(c) - ancho(t)))}${t}`);
  return [suave(cs.map((c) => pinta(c, c[0])).join("")), ...filas.map((f) => cs.map((c) => pinta(c, c[3](f, mide(c)))).join(""))];
}
const tablaDePersonas = (ps, w) => {
  const total = suma(ps, tokens), nombre = Math.min(24, w - 16, 2 + Math.max(...ps.map((p) => ancho(p.nombre) + (p.yo ? 5 : 0))));
  return ps.map((p) => {
    const cola = `${cifra(tokens(p)).padStart(8)}${`${Math.round((100 * tokens(p)) / Math.max(1, total))} %`.padStart(6)}`;
    return `${llena((p.yo ? negrita : (x) => x)(corta(`${p.nombre}${p.yo ? " (tú)" : ""}`, nombre - 1)), nombre)}${medida(tokens(p), total, w - nombre - 14, color[p.yo ? "malva" : "malvaHonda"])}${cola}`;
  });
};

/** Los tokens de cada hora, desde la primera con gasto hasta ahora: `alto` filas de puntos braille, más claras cuanto más arriba, y las horas debajo. */
export function grafica(horas, w, alto, ahora) {
  const HORA = 3_600_000, en = new Map(horas.map((h) => [Date.parse(`${h.tramo}:00:00Z`), h.tokens])), fin = Math.max(Math.floor(ahora / HORA) * HORA, ...en.keys());
  const n = Math.min(24, Math.max(6, (fin - Math.min(...en.keys())) / HORA + 1)), ini = fin - (n - 1) * HORA, mayor = Math.max(1, ...en.values());
  // Cada casilla tiene 2 × 4 puntos. Una columna de puntos es de la hora que le toque.
  const alturas = Array.from({ length: w * 2 }, (_, x) => {
    const v = en.get(ini + Math.floor((x * n) / (w * 2)) * HORA) ?? 0;
    return v ? Math.max(1, Math.round((v / mayor) * alto * 4)) : 0;
  });
  const PUNTOS = [[0x40, 0x04, 0x02, 0x01], [0x80, 0x20, 0x10, 0x08]], TONOS = [color.ciruela, color.malvaHonda, color.malva, color.crema];
  const filas = Array.from({ length: alto }, (_, y) => {
    const suelo = (alto - 1 - y) * 4;
    const t = Array.from({ length: w }, (_, x) => String.fromCharCode(0x2800 + suma([0, 1], (i) => suma([0, 1, 2, 3], (k) => (alturas[x * 2 + i] > suelo + k ? PUNTOS[i][k] : 0))))).join("");
    return TONOS[Math.min(3, Math.floor(((alto - y - 0.5) / alto) * 4))](t);
  });
  // Una hora escrita cada tantas, para que no se toquen.
  const salto = [1, 2, 3, 4, 6, 12, 24].find((s) => (s * w) / n >= 6) ?? 24;
  let eje = "";
  for (let k = 0; k < n; k += salto) {
    const x = Math.floor((k * w) / n), t = `${new Date(ini + k * HORA).getHours()} h`;
    if (x + t.length <= w) eje = llena(eje, x) + t;
  }
  return [...filas, suave(eje)];
}

const tablaDeRecientes = (l, w) => tabla([
  ["Hora", 7, 0, (x) => suave(hora(x.cuando)), true],
  ["Herramienta", 14, 3, (x) => corta(deHerramienta(x.herramienta)[2], 12), true],
  ["Modelo", 15, 0, (x, n) => `${color[deHerramienta(x.herramienta)[1]](deHerramienta(x.herramienta)[0])} ${corta(x.modelo, n - 3)}`, true],
  ["Entrada", 9, 1, (x) => cifra(x.entrada)], ["Salida", 9, 0, (x) => cifra(x.salida)], ["Caché", 9, 2, (x) => suave(cifra(x.cache))],
], l, w, 2);

/** Lo que falta para poder entregar. */
const queFalta = (q) => [["track", conTrack(q)], ["repositorio", q.repositorios.length], ["título", q.proyecto?.titulo], ["descripción", q.proyecto?.descripcion]].filter(([, hay]) => !hay).map(([t]) => t).join(", ");
const nombreDeProyecto = (p) => (p ? `${p.titulo || "Sin título"}, ${p.entregado_at ? `entregado a las ${hora(p.entregado_at)}` : "sin entregar"}` : "Aún no hay");
const deQuien = (s) => [s.autor, s.repo.split("/")[1]].filter(Boolean).join(", ");
const RECIENTES = "Lo último que has gastado";
/** Cada panel: su título, el corto para las pestañas, su color, sus líneas para un ancho dado y lo que dice a la derecha del borde. A las líneas les
 * llega `h`, las filas que tienen, si ya se saben; `holgado`, si hay sitio para lo que adorna; y `solo`, si se ve ese panel y nada más. */
export const PANELES = {
  entrega: ["Entrega", "Entrega", "malvaHonda", ({ datos: d }, w, ahora, { holgado }) => {
    const { estado, abre_at, cierra_at } = d.entrega, q = d.equipo, p = plazo(d.entrega, ahora), falta = q && !q.proyecto?.entregado_at && estado !== "cerrada" && (queFalta(q) || "Solo entregar");
    const datos = q ? [["Proyecto", nombreDeProyecto(q.proyecto)], ...(falta ? [["Falta", falta]] : q.proyecto?.entregado_at && abierta({ datos: d }) ? [["Corregir", "con [p], hasta el cierre"]] : [])] : [];
    const reloj = p && cuenta(p.queda), grande = p && enGrande(reloj), como = p?.prisa ? malva : (x) => x;
    const tiempo = estado === "abierta" && !!abre_at && !!cierra_at && Math.min(1, Math.max(0, p.queda / (Date.parse(cierra_at) - Date.parse(abre_at)))), queda = `queda el ${Math.round(100 * tiempo)} %`;
    if (holgado && p && w >= grande[0].length + 50) {
      // Las cifras en grande, y lo demás al lado.
      const izq = grande[0].length + 4, lado = w - izq, l = datos.flatMap(([t, x]) => ficha(t, [corta(x, lado - 14)], lado));
      if (tiempo !== false) l.push(`${suave(llena("Tiempo", 14))}${medida(1 - tiempo, 1, lado - 16 - queda.length, malva)}  ${suave(queda)}`);
      return Array.from({ length: Math.max(3, l.length) }, (_, n) => `${llena(como(grande[n] ?? ""), izq)}${l[n] ?? ""}`);
    }
    const primera = p ? `${suave(p.que)} ${p.prisa ? urgente(` ${reloj} `) : negrita(reloj)}` : negrita({ antes: "Aún no está abierta", abierta: "Abierta", cerrada: "Cerrada" }[estado]);
    if (w < 60) return [primera, ...datos.flatMap(([t, x]) => ficha(t, [x], w))];
    const t = datos.map(([t, x]) => `${suave(t)} ${x}`).join("   ");
    return [tiempo === false ? primera : `${primera}   ${medida(1 - tiempo, 1, w - ancho(primera) - queda.length - 5, malva)}  ${suave(queda)}`, ...(ancho(t) <= w ? (t ? [t] : []) : datos.flatMap(([t, x]) => ficha(t, [x], w)))];
  }, ({ datos: { entrega: f } }, ahora) => (f.estado === "abierta" && f.cierra_at ? `se cierra ${cuandoEs(f.cierra_at, ahora)}` : f.estado === "antes" && f.abre_at ? `se abre ${cuandoEs(f.abre_at, ahora)}` : "")],
  equipo: ["Equipo", "Equipo", "azul", ({ datos: { equipo: q } }, w) => {
    if (!q) return envuelve("Aún no tienes equipo. Se crea en la web.", w);
    return [
      ...ficha("Equipo", [q.nombre], w, negrita), ...ficha("Track", [elTrack(q)], w), ...ficha("Proyecto", [nombreDeProyecto(q.proyecto)], w),
      ...ficha("Repositorios", [q.repositorios.join(", ") || "Ninguno"], w), ...ficha("Personas", [q.personas.join(", ")], w),
    ];
  }, () => ""],
  consumo: ["Consumo de IA", "IA", "malva", (e, w, ahora, { h, holgado, solo }) => {
    const { estado, personas: ps, herramientas: hs = [], horas = [] } = e.datos.consumo, mias = e.mias ?? {}, reloj = e.reloj ?? ahora;
    const dice = estado === "cerrada" ? "Ya no se guarda más." : !encendido(e.config) ? "Apagado: no se envía nada. Pulsa [c] para encenderlo." : e.contando || (estado === "antes" ? "Aún no se envía nada: de momento solo lo ves tú." : "");
    const l = dice ? envuelve(dice, w).map(suave) : [];
    // Lo de este ordenador sale en cuanto se lee, aunque la web aún no lo tenga.
    const solas = Object.keys(mias).filter((k) => !hs.some((x) => x.clave === k)).map((clave) => ({ clave, nombre: deHerramienta(clave)[2], peticiones: mias[clave].peticiones, cache: mias[clave].cache, n: null, mia: mias[clave] }));
    if (!ps.length && !solas.length) l.push(...(dice ? [] : envuelve(e.leido ? "Aún no hay gasto: ni en los registros de este ordenador ni en tu equipo." : "Aún no ha llegado nada.", w).map(suave)));
    else {
      const de = (x) => (Object.hasOwn(mias, x.clave) ? mias[x.clave] : null), activa = (m) => m.sube && reloj - m.sube < ACTIVA_MS;
      const total = { total: true, peticiones: suma(ps, (p) => p.peticiones) || suma(solas, (x) => x.peticiones), n: suma(ps, tokens), cache: suma(ps, cache) || suma(solas, (x) => x.cache) }, yo = suma(Object.values(mias), (m) => m.n);
      const filas = [...hs.map((x) => ({ ...x, n: tokens(x), cache: cache(x), mia: de(x) })), ...solas, total], num = (t, f) => (f.total ? negrita(t) : t);
      l.push(...tabla([
        ["Herramienta", 15, 0, (f, n) => (f.total ? negrita("Total") : `${color[deHerramienta(f.clave)[1]](deHerramienta(f.clave)[0])} ${corta(f.nombre, n - 3)}`), true],
        ["Estado", 11, 4, (f) => (!f.mia ? "" : activa(f.mia) ? malva("activa") : suave("en reposo")), true],
        ["Peticiones", 11, 2, (f) => num(entero(f.peticiones), f)],
        ["Tú", 9, 1, (f) => (f.total ? (yo ? num(cifra(yo), f) : "") : f.mia ? cifra(f.mia.n) : "")],
        ["Equipo", 9, 0, (f) => (f.n === null || (f.total && !ps.length) ? "" : num(cifra(f.n), f))],
        ["Caché", 9, 3, (f) => suave(cifra(f.cache))],
        ["Última", 8, 5, (f) => (f.mia ? suave(f.mia.sube ? haceCuanto(reloj - f.mia.sube).replace("hace ", "") : f.mia.hora ? desdeHora(f.mia.hora, ahora) : "") : "")],
      ], filas, w));
      // Lo que no cabe entero no se pone: está todo al ampliar.
      const cabe = (n) => solo || h === undefined || l.length + n <= h;
      if (ps.length && cabe(ps.length + 1)) l.push("", ...tablaDePersonas(ps, w));
      if (horas.length && cabe(6)) l.push("", lados("Tokens por hora", `máximo ${cifra(Math.max(...horas.map((x) => x.tokens)))}`, w, negrita), ...grafica(horas, w, Math.max(holgado && h === undefined ? 6 : 3, (h ?? 0) - l.length - 3 - (solo && e.recientes?.length ? e.recientes.length + 3 : 0)), ahora));
    }
    if (solo && e.recientes?.length) l.push("", negrita(RECIENTES), ...tablaDeRecientes(e.recientes, w));
    return l;
  }, (e, ahora) => (e.datos.consumo.estado !== "cerrada" && !encendido(e.config) ? "apagado" : e.datos.consumo.abre_at && e.datos.consumo.estado !== "antes" ? `desde ${cuandoEs(e.datos.consumo.abre_at, ahora).replace("a las", "las")}` : "")],
  avisos: ["Avisos", "Avisos", "hueso", ({ datos: d }, w, ahora) => {
    if (!d.avisos.length) return envuelve("Nada nuevo. Cuando la organización mande un aviso, saldrá aquí y sonará un pitido.", w).map(suave);
    // Los de los últimos minutos, en negrita.
    return d.avisos.flatMap((a, n) => [...(n ? [""] : []), ...conHora(hora(a.creado_at), envuelve(a.texto, w - 8).map(ahora - Date.parse(a.creado_at) < 600_000 ? (x) => papel(negrita(x)) : (x) => x))]);
  }, ({ datos: d }) => (d.avisos.length ? `${d.avisos.length} ${d.avisos.length === 1 ? "aviso" : "avisos"}` : "")],
  actividad: ["Actividad", "Actividad", "linea", ({ datos: { equipo: q, actividad } }, w, ahora) => {
    const l = q?.actividad?.sin_leer ? envuelve("Alguno de vuestros repositorios no se puede leer: comprueba que es público.", w).map(negrita) : [];
    const sucesos = actividad ?? (q?.actividad?.ultimos ?? []).map((s) => ({ ...s, equipo: q.nombre }));
    if (!sucesos.length) return [...l, suave("Aún no hay commits ni PR.")];
    // Una línea cada uno: cuándo, de qué equipo, qué y quién. En estrecho, sin lo último.
    const equipo = Math.min(Math.floor(w * 0.35), 22, 2 + Math.max(...sucesos.map((s) => ancho(s.equipo)))), ancha = w >= 90, quien = ancha ? 2 + Math.min(36, Math.max(...sucesos.map((s) => ancho(deQuien(s))))) : 0, que = w >= 64 ? 14 : 0, hueco = w - 8 - equipo - que - quien;
    for (const s of sucesos) {
      const como = s.estado ? { abierta: color.crema, fusionada: malva, cerrada: color.malvaHonda }[s.estado](`PR ${s.estado}`) : suave("commit");
      l.push(`${suave(llena(haceCuanto(ahora - Date.parse(s.cuando)).replace("hace ", ""), 8))}${llena((s.equipo === q?.nombre ? (x) => malva(negrita(x)) : color.linea)(corta(s.equipo, equipo - 2)), equipo)}${que ? llena(como, que) : ""}${llena(corta(`${s.numero ? `#${s.numero} ` : ""}${s.titulo}`, hueco), hueco)}${ancha ? `  ${suave(corta(deQuien(s), quien - 2).padStart(quien - 2))}` : ""}`);
    }
    return l;
  }, ({ datos: d }) => (d.actividad ? "todos los equipos" : "vuestro equipo")],
  recientes: [RECIENTES, "", "malva", (e, w) => {
    const apagado = !encendido(e.config) || e.datos.consumo.estado === "cerrada";
    return e.recientes?.length ? tablaDeRecientes(e.recientes, w) : envuelve(apagado ? "Ahora no se está mirando lo que gastas." : "Aquí sale lo que vayas gastando con esto abierto. Se mira cada 2 minutos.", w).map(suave);
  }, () => "en este ordenador"],
};
/** Los de las pestañas. «Lo último que has gastado» solo tiene panel si hay sitio; si no, sale al ampliar el consumo. */
export const ORDEN = ["entrega", "equipo", "consumo", "avisos", "actividad"];
const NUMERO = [...ORDEN, "recientes"], ACTIVA_MS = 5 * 60_000;
/** La última hora con gasto, que es lo que se sabe de antes de abrir. */
const desdeHora = (tramo, ahora) => {
  const n = Math.floor(ahora / 3_600_000) - Date.parse(`${tramo}:00:00Z`) / 3_600_000;
  return n < 1 ? "esta hora" : `${n} h`;
};

/** Reparte `alto` filas: a cada uno su mínimo, luego por turnos hasta lo que quiere, y lo que sobre, al que `crece`. */
function reparte(alto, quiere, minimo, crece) {
  const h = quiere.map((q, k) => Math.min(q, minimo[k]));
  let queda = alto - suma(h, (x) => x);
  while (queda > 0 && h.some((a, k) => a < quiere[k])) for (const k of h.keys()) if (queda > 0 && h[k] < quiere[k]) h[k]++, queda--;
  h[crece] += queda;
  return h;
}
/** Dónde va cada panel en `c` × `alto`. Ancho: la entrega arriba y la actividad abajo, enteras; en medio, equipo y consumo a la izquierda, y avisos y lo
 * último a la derecha. Estrecho: uno debajo de otro, y se caen lo último, la gráfica y el equipo. Nulo si ni así: se ve uno, y los demás en pestañas.
 * `natural(id, ancho)`: las líneas que tiene. */
export function colocar(c, alto, natural) {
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
  const izq = Math.round(c * 0.55), der = c - izq, suyo = quiere("equipo", izq), conEquipo = alto >= suyo + 19, eh = conEquipo ? suyo : 0;
  // La gráfica va antes que ver más actividad.
  const todoIA = eh + quiere("consumo", izq), [arriba, medio, abajo] = reparte(alto, [quiere("entrega", c), todoIA, quiere("actividad", c)], [5, alto >= todoIA + 10 ? todoIA : eh + 9, 5], 1);
  // Lo último se queda con lo que no necesiten los avisos.
  const avisos = Math.min(quiere("avisos", der), Math.max(6, medio - 9)), ah = medio - avisos >= 5 ? avisos : medio;
  return [
    { id: "entrega", x: 0, y: 0, w: c, h: arriba }, ...(conEquipo ? [{ id: "equipo", x: 0, y: arriba, w: izq, h: eh }] : []), { id: "consumo", x: 0, y: arriba + eh, w: izq, h: medio - eh },
    { id: "avisos", x: izq, y: arriba, w: der, h: ah }, ...(ah < medio ? [{ id: "recientes", x: izq, y: arriba + ah, w: der, h: medio - ah }] : []), { id: "actividad", x: 0, y: arriba + medio, w: c, h: abajo },
  ];
}

/** La barra de abajo. A la derecha, las teclas, en las filas que hagan falta; a la izquierda, si queda sitio, cuándo se vuelve a leer y el último envío. */
function barraDeTeclas(e, c, amplia) {
  if (e.dialogo) return [[{ x: 1, t: corta(e.dialogo.ayuda ?? "", c - 2) }]];
  const todas = [...teclas(e).filter((t) => t[2]), ...(amplia ? [["Intro", "", e.ampliado ? "Reducir" : "Ampliar"]] : [])], filas = [[]];
  let x = 1;
  for (const t of todas) {
    const w = ancho(t[0]) + 1 + ancho(t[2]);
    if (x > 1 && x + w > c) filas.push([]), (x = 1);
    filas.at(-1).push({ x, w, k: t[0], t: `${papel(negrita(t[0]))} ${corta(t[2], c - 6)}` });
    x += w + 2;
  }
  if (filas.length > 1) return filas;
  const libre = c - x + 1;
  for (const b of filas[0]) b.x += libre - 1;
  if (!e.proxima || !encendido(e.config) || !e.datos || e.datos.consumo.estado === "cerrada") return filas;
  const falta = Math.max(0, e.proxima - e.reloj), s = Math.ceil(falta / 1000), lee = `${medida(1 - falta / e.cada, 1, 8, malva)} próxima lectura en ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  const t = [`${lee}   ${e.enviado ? `enviado a las ${hora(e.enviado)}` : ""}`, lee].find((t) => ancho(t) + 3 <= libre);
  return [[...(t ? [{ x: 1, t }] : []), ...filas[0]]];
}

/**
 * Devuelve las líneas, y para el programa: `zonas` donde se puede pinchar, `scroll` ya dentro de sus límites, los `paneles` que se
 * ven, el que tiene el `foco` y el `cursor` si se está escribiendo.
 */
export function pintar(e, c, f, ahora, modo) {
  const l = lienzo(c, f), d = e.datos, { ampliado = false } = e, zonas = [], scroll = { ...e.scroll };
  let paneles = ORDEN, foco = e.foco;
  let barra = barraDeTeclas(e, c, d), y = 0;
  const alto = () => f - pie.length - barra.length;
  let pie = e.nota ? envuelve(e.nota, c - 2).slice(0, 4).map((x) => malva(negrita(x))) : [];
  const zona = (x, y, w, h, t, v) => zonas.push({ x, y, w, h, t, v });

  // Arriba, el rótulo. Debajo, qué es esto, la hora y cuánto lleva abierto.
  const conLogo = c > ANCHO_LOGO + 1 && f >= 32 && modo?.color !== false && !modo?.basico;
  const quien = e.codigo === 401 ? "La clave no vale" : e.fallo ? "Sin conexión" : d ? "" : e.config.clave ? "Conectando…" : "Sin clave", abierto = Math.floor(((e.reloj ?? 0) - (e.abierto ?? 0)) / 60_000);
  const lleva = abierto < 1 ? "recién abierto" : `abierto ${abierto < 60 ? `${abierto} min` : `${Math.floor(abierto / 60)} h ${abierto % 60} min`}`, derecha = quien || `${hora(ahora)}${c >= 60 ? `, ${lleva}` : ""}`;
  if (conLogo) {
    logo(e.tinta).forEach((x, n) => l.pon(1, n, x));
    l.pon(1, ALTO_LOGO, lados("HackUC3M Watch, la web interna en tu terminal", derecha, c - 2, suave));
  } else l.pon(1, 0, lados("HACK UC3M ’27", derecha, c - 2, negrita));
  y = conLogo ? ALTO_LOGO + 1 : 1;
  if (e.fallo) for (const x of envuelve(`${e.fallo}${d ? ` Lo de abajo es de las ${hora(e.visto)}.` : ""}`, c - 2)) l.pon(1, y++, negrita(x));

  // Con el panel del consumo a la vista, la frase va en él; si no, encima de la barra.
  const seCuenta = encendido(e.config) && d?.consumo.estado !== "cerrada", alPie = () => {
    if (!seCuenta) return;
    pie.push(soloCifras(c - 2));
    zona(0, f - barra.length - 1, c, 1, "tecla", "?");
  };
  if (!d) alPie();

  if (d) {
    const holgado = alto() - y >= 24, lineas = (id, w, mas) => PANELES[id][3](e, w, ahora, { holgado, ...mas });
    const todos = colocar(c, alto() - y, (id, w) => lineas(id, w).length + (id === "consumo" && seCuenta ? 1 : 0)), cajas = ampliado ? null : todos;
    if (!todos) barra = barraDeTeclas(e, c, false);
    if (cajas) paneles = NUMERO.filter((id) => cajas.some((b) => b.id === id));
    if (!paneles.includes(foco)) foco = cajas ? "actividad" : foco ? "consumo" : "entrega";
    if (!cajas && (foco !== "consumo" || alto() - y < 4)) alPie();
    // Un aviso recién llegado se ilumina un minuto, sin mover de sitio a nadie.
    const suena = (id) => id === "avisos" && ahora < e.suena;
    const pintaCaja = (b) => {
      const [nombre, , tono, , junto] = PANELES[b.id], vivo = b.id === foco, borde = suena(b.id) ? (t) => papel(negrita(t)) : color[vivo ? tono : `${tono}Tenue`], fija = b.id === "consumo" && seCuenta ? 1 : 0, h = b.h - 2 - fija;
      const todo = lineas(b.id, b.w - 4, { h, solo: !cajas }), desde = (scroll[b.id] = Math.min(scroll[b.id] ?? 0, Math.max(0, todo.length - h)));
      l.marco(b.x, b.y, b.w, b.h, borde);
      const rotulo = corta(`${NUMERO.indexOf(b.id) + 1} ${b.id === "equipo" ? d.persona : nombre}`, b.w - 6), dato = junto(e, ahora), como = suena(b.id) ? urgente : vivo ? (modo?.color === false ? etiqueta : (t) => papel(negrita(t))) : color.linea;
      l.pon(b.x + 2, b.y, ` ${como(rotulo)} `, b.w - 4);
      if (dato && ancho(rotulo) + ancho(dato) + 9 <= b.w) l.pon(b.x + b.w - 4 - ancho(dato), b.y, ` ${suave(dato)} `);
      todo.slice(desde, desde + h).forEach((t, k) => l.pon(b.x + 2, b.y + 1 + k, t, b.w - 4));
      l.barra(b.x + b.w - 1, b.y + 1, h, todo.length, desde, color[tono]);
      zona(b.x, b.y, b.w, b.h, "panel", b.id);
      if (fija) {
        const t = soloCifras(b.w - 4);
        l.pon(b.x + 2, b.y + b.h - 2, t, b.w - 4);
        zona(b.x + 2, b.y + b.h - 2, Math.min(ancho(t), b.w - 4), 1, "tecla", "?");
      }
    };
    if (cajas) for (const b of cajas) pintaCaja({ ...b, y: b.y + y });
    else {
      // Pestañas: con número si caben.
      const nombres = ORDEN.map((id, n) => [id, `${n + 1} ${PANELES[id][1]}`, PANELES[id][1]]), mide = (n, sobra) => nombres.reduce((s, x) => s + ancho(x[n]) + sobra, 0);
      const n = mide(1, 3) <= c ? 1 : 2, aire = mide(n, 3) <= c ? 1 : 0;
      let x = aire;
      for (const t of nombres) {
        const s = `${" ".repeat(aire)}${t[n]}${" ".repeat(aire)}`;
        l.pon(x, y, suena(t[0]) ? urgente(s) : t[0] === foco ? (aire ? etiqueta(s) : malva(negrita(estilo(4)(s)))) : suave(s));
        zona(x, y, s.length, 1, "panel", t[0]);
        x += s.length + (aire || 1) + (aire ? 0 : 1);
      }
      const b = { id: foco, x: 0, y: y + 1, w: c, h: alto() - y - 1 };
      if (b.h >= 3) pintaCaja(b);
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
  if (e.dialogo) {
    const abajo = alto();
    // Con una pregunta, solo sirve la pregunta.
    zonas.length = 0;
    l.apaga();
    pie.forEach((x, n) => l.pon(1, abajo + n, x));
    pintaBarra(false);
    hecho = pintaDialogo(l, e.dialogo, f < 40 ? 0 : y, abajo);
    zonas.push(...hecho.zonas);
    scroll.dialogo = hecho.scroll;
  }
  return { lineas: l.lineas(modo), zonas, scroll, paneles, foco, cursor: hecho?.cursor ?? null, max: hecho?.max ?? 80 };
}
