// Lo que se ve. Nada de aquí lee ni envía: con el mismo estado, pinta lo mismo.
import { stripVTControlCharacters } from "node:util";
import { ANCHO_LOGO, estilo, logo, malva } from "./rotulo.mjs";

const REPOS_MAX = 3;

/** Nada de lo que llega de fuera puede mover el cursor ni cambiar los colores del terminal. */
export const limpio = (t) => stripVTControlCharacters(t).replace(/[\p{Cc}\p{Cf}]+/gu, " ");
export const negrita = estilo(1), suave = estilo(2), etiqueta = estilo("38;5;255;48;5;96");
const cifra = new Intl.NumberFormat("es-ES", { notation: "compact", maximumFractionDigits: 1 });
const hora = (d) => new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit" }).format(new Date(d));
const largo = (t) => [...stripVTControlCharacters(t)].length;

export function envuelve(texto, ancho) {
  const lineas = [""];
  for (const p of texto.split(/ +/)) {
    const junta = lineas.at(-1) ? `${lineas.at(-1)} ${p}` : p;
    if (largo(junta) <= ancho || !lineas.at(-1)) lineas[lineas.length - 1] = junta;
    else lineas.push(p);
  }
  return lineas;
}

export function cuenta(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000)), d = Math.floor(s / 86400);
  const reloj = [Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, "0")).join(":");
  return d ? `${d} d ${reloj}` : reloj;
}

export function haceCuanto(ms) {
  const m = Math.floor(ms / 60_000);
  return m < 1 ? "ahora" : m < 60 ? `hace ${m} min` : `hace ${Math.floor(m / 60)} h`;
}

/** El repositorio de GitHub de una dirección de git, sin el usuario ni la clave que pueda llevar dentro. */
export const repoDeGit = (remoto) => remoto.trim().match(/(?:^|@|\/\/)github\.com[:/]([a-z\d][a-z\d-]*\/[\w.-]+?)(?:\.git)?\/?$/i)?.[1] ?? "";

/** El consumo viene encendido: solo está apagado si alguien lo ha apagado. */
export const encendido = (config) => config.consumo !== false;
/** Hay que enseñar qué se envía antes de que salga nada. */
export const faltaAviso = (e) => encendido(e.config) && !e.config.avisado && e.datos?.consumo.estado === "abierta";
const AVISO = [
  "Se va a contar lo que gastas en IA. Para que no se envíe nada, pulsa [c].",
  "Qué se envía: tokens y peticiones de cada herramienta y modelo por día, y de cada herramienta por hora, con un número al azar de este ordenador. El primer día cuenta entero, también lo de antes de empezar. Nunca lo que escribes, las respuestas, tu código ni nombres de archivos.",
  "Quién lo ve: tu equipo, con tu nombre, y la organización. En las pantallas del evento, solo la suma de todo el mundo.",
];
const PRIMER_ENVIO = "Primer envío en";
/** Si ese aviso ha cabido entero: su última línea es la cuenta atrás. Con su color, que nada de fuera puede traer. */
export const avisoALaVista = (lineas) => lineas.some((l) => l.includes(`${PRIMER_ENVIO} \x1b[`));

const abierta = (e) => e.datos?.entrega.estado === "abierta" && !!e.datos.equipo?.track;
/** Las teclas que sirven ahora. */
export function teclas(e) {
  const { datos: d, repo, config } = e, q = d?.equipo, t = [];
  if (q?.tracks?.length) t.push(["t", q.track ? "Cambiar de track" : "Elegir track"]);
  if (abierta(e)) {
    if (repo && q.repositorios.length < REPOS_MAX && !q.repositorios.some((r) => r.toLowerCase() === repo.toLowerCase())) t.push(["r", `Añadir ${repo}`]);
    t.push(["p", "Proyecto"]);
    if (q.proyecto && !q.proyecto.entregado_at) t.push(["e", "Entregar"]);
  }
  if (d?.consumo.estado === "abierta") t.push(["c", encendido(config) ? "Apagar el consumo" : "Encender el consumo"]);
  if (e.codigo === 401) t.push(["k", "Poner otra clave"]);
  return [...t, ["q", "Salir"]];
}

export function pintar(e, columnas, filas, ahora) {
  const ancho = Math.min(columnas, 100) - 2, d = e.datos, l = [];
  const conLogo = columnas > ANCHO_LOGO + 1 && filas >= 32 && !process.env.NO_COLOR;
  const parrafo = (t, como = (x) => x) => l.push(...envuelve(t, ancho).map((x) => como(x)));
  l.push(...(conLogo ? [...logo(), ""] : [negrita("HACK UC3M ’27")]));
  const conexion = e.fallo ? `${e.fallo}${d ? ` Lo de abajo es de las ${hora(e.visto)}.` : ""}` : d ? `Conectado como ${d.persona}` : "Conectando…";
  parrafo(conexion, e.fallo ? negrita : suave);
  l.push("");
  if (faltaAviso(e)) {
    AVISO.forEach((t, n) => parrafo(t, n ? undefined : negrita));
    l.push(`${PRIMER_ENVIO} ${etiqueta(` ${Math.ceil(e.espera / 1000)} s `)}`, "");
  }
  if (d) {
    const { entrega: f, equipo: q, consumo: c } = d;
    if (f.estado === "abierta" && f.cierra_at) {
      const queda = Date.parse(f.cierra_at) - ahora;
      l.push(`La entrega se cierra en ${queda < 3_600_000 ? etiqueta(` ${cuenta(queda)} `) : negrita(cuenta(queda))}`);
    } else if (f.estado === "antes" && f.abre_at) l.push(`La entrega se abre en ${negrita(cuenta(Date.parse(f.abre_at) - ahora))}`);
    else l.push({ antes: "La entrega aún no está abierta.", abierta: "La entrega está abierta.", cerrada: "La entrega está cerrada." }[f.estado]);
    l.push("");
    for (const a of d.avisos) {
      envuelve(a.texto, ancho - 9).forEach((x, n) => l.push(`${n ? "       " : etiqueta(" AVISO ")}  ${negrita(x)}`));
      l.push(suave(`         ${hora(a.creado_at)}`));
    }
    if (d.avisos.length) l.push("");
    if (q) {
      l.push(`${negrita(q.nombre)}  ${q.track ?? suave("Sin track todavía")}`);
      parrafo(q.personas.join(", "), suave);
      parrafo(q.repositorios.length ? q.repositorios.join("  ") : "Sin repositorios.");
      const p = q.proyecto;
      parrafo(p ? `${p.titulo || "Proyecto sin título"}: ${p.entregado_at ? `entregado a las ${hora(p.entregado_at)}.` : "borrador, sin entregar."}` : "Aún no hay proyecto.");
    } else l.push("Aún no tienes equipo. Se crea en la web.");
    l.push("");
    const estado = c.estado !== "abierta" ? (c.estado === "cerrada" ? "Ya no se guarda más." : "Aún no se cuenta.") : !encendido(e.config) ? "Apagado: no se envía nada." : !e.config.avisado ? "Aún no se ha enviado nada." : e.contando || (e.enviado ? `Último envío a las ${hora(e.enviado)}.` : "Encendido.");
    l.push(`${negrita("Consumo de IA")}  ${suave(estado)}`);
    const tokens = (p) => p.entrada + p.salida + p.razonamiento, mayor = Math.max(1, ...c.personas.map(tokens));
    const nombre = Math.min(28, Math.max(0, ...c.personas.map((p) => largo(p.nombre) + (p.yo ? 5 : 0)))), barra = Math.max(8, ancho - nombre - 34);
    for (const p of c.personas) {
      const quien = [...`${p.nombre}${p.yo ? " (tú)" : ""}`].slice(0, nombre).join("").padEnd(nombre);
      const lleno = Math.round((tokens(p) / mayor) * barra);
      l.push(`${quien} ${cifra.format(tokens(p)).padStart(9)}  ${malva("▄".repeat(lleno))}${" ".repeat(barra - lleno)}  ${suave(`${cifra.format(p.cache_leida + p.cache_escrita)} de caché`)}`);
    }
    if (!c.personas.length && c.estado !== "antes") l.push(suave("Aún no ha llegado nada."));
    // Al final: si no cabe todo, es lo primero que se deja de ver.
    const { ultimos = [], sin_leer } = q?.actividad ?? {};
    if (ultimos.length || sin_leer) l.push("", negrita("Lo último en GitHub"));
    if (sin_leer) parrafo("Alguno de vuestros repositorios no se puede leer: comprueba que es público.");
    for (const s of ultimos) {
      const detras = [s.estado && `PR ${s.estado}`, s.autor, q.repositorios.length > 1 && s.repo.split("/")[1], haceCuanto(ahora - Date.parse(s.cuando))].filter(Boolean).join(" · ");
      const texto = [...`${s.numero ? `#${s.numero} ` : ""}${s.titulo}`], hueco = Math.max(12, ancho - largo(detras) - 2);
      l.push(`${texto.length > hueco ? `${texto.slice(0, hueco - 1).join("")}…` : texto.join("")}  ${suave(detras)}`);
    }
  }
  const pie = [...(e.nota ? envuelve(e.nota, ancho).map(negrita) : []), ...envuelve(teclas(e).map(([t, x]) => `[${t}]\u00a0${x.replaceAll(" ", "\u00a0")}`).join("\u00a0\u00a0 "), ancho).map((x) => x.replace(/\[\w\]/g, negrita))];
  const cabe = () => l.slice(0, Math.max(0, filas - pie.length - 1));
  if (faltaAviso(e) && !avisoALaVista(cabe())) pie.unshift(...envuelve("Agranda la ventana para leer qué se envía. Hasta entonces no sale nada.", ancho).map(negrita));
  return [...cabe(), "", ...pie].map((x) => ` ${x}`);
}
