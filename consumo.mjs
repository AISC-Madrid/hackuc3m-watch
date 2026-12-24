// Lo que gasta cada herramienta de IA. Lo lee tokscale de los registros de este ordenador, y de aquí solo salen cifras.
import { execFile } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

/** Lo único que se guarda en el ordenador: la clave, un número al azar y las notas del lector. */
export const CARPETA = join(homedir(), ".hackuc3m-watch");

const enteros = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.max(0, Math.round(Number(v) || 0))]));
export const claveDe = (f) => [f.tipo, f.tramo, f.herramienta, f.modelo].join("|");

/** Las filas que se envían: por día y modelo (`graph`), y por hora y herramienta (`hourly`). El lector separa el mismo modelo por proveedor: aquí se
 * suman, porque el servidor sustituye. `abre`: las horas de antes no salen de este ordenador. */
export function filasDe(graph, horas, abre) {
  const filas = new Map();
  const pon = (f, cifras) => {
    const k = claveDe(f), antes = filas.get(k), c = enteros(cifras);
    filas.set(k, antes ? { ...antes, ...Object.fromEntries(Object.keys(c).map((n) => [n, antes[n] + c[n]])) } : { ...f, ...c });
  };
  for (const { date, clients } of graph.contributions)
    for (const { client, modelId, tokens: t, messages } of clients) {
      const modelo = String(modelId || "sin nombre").replace(/[^\w.:/@+()[\] -]/g, "-").slice(0, 80);
      pon({ tipo: "dia", tramo: date, herramienta: client, modelo }, { entrada: t.input, salida: t.output, razonamiento: t.reasoning, cache_leida: t.cacheRead, cache_escrita: t.cacheWrite, peticiones: messages });
    }
  for (const [herramienta, entradas] of horas)
    for (const e of entradas) {
      // Viene en la hora del ordenador; se envía en UTC.
      const tramo = new Date(e.hour.replace(" ", "T")).toISOString().slice(0, 13);
      if (tramo >= abre.slice(0, 13)) pon({ tipo: "hora", tramo, herramienta }, { entrada: e.input, salida: e.output, cache_leida: e.cacheRead, cache_escrita: e.cacheWrite, peticiones: e.messageCount });
    }
  return [...filas.values()];
}

/** Lo que ha subido entre dos lecturas, por herramienta y modelo. No sale de este ordenador: solo se enseña. */
export function subidas(antes, ahora) {
  const sale = new Map(), viejas = new Map(antes.map((f) => [claveDe(f), f]));
  for (const f of ahora) {
    if (f.tipo !== "dia") continue;
    const v = viejas.get(claveDe(f)), mas = (k) => Math.max(0, f[k] - (v?.[k] ?? 0)), k = `${f.herramienta}|${f.modelo}`;
    const x = sale.get(k) ?? { herramienta: f.herramienta, modelo: f.modelo, entrada: 0, salida: 0, cache: 0 };
    x.entrada += mas("entrada");
    x.salida += mas("salida") + mas("razonamiento");
    x.cache += mas("cache_leida") + mas("cache_escrita");
    if (x.entrada + x.salida + x.cache) sale.set(k, x);
  }
  return [...sale.values()];
}

/** Siempre con `--offline`: sin eso, tokscale usa por su cuenta sesiones de otros programas, como la de Cursor. */
async function leer(...args) {
  const { stdout } = await promisify(execFile)(process.execPath, [fileURLToPath(import.meta.resolve("tokscale/bin.js")), ...args, "--offline", "--no-spinner"], {
    env: { ...process.env, TOKSCALE_CONFIG_DIR: join(CARPETA, "lector") }, maxBuffer: 64 * 1024 * 1024, timeout: 120_000, windowsHide: true,
  });
  return JSON.parse(stdout);
}

/** Desde el día en que se abre, en la hora del ordenador. ponytail: con el ordenador en otra zona horaria, el corte del día se mueve esas horas. */
export async function contar(abre) {
  const d = new Date(abre), desde = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  const graph = await leer("graph", "--since", desde);
  const horas = [];
  for (const c of new Set(graph.contributions.flatMap((x) => x.clients.map((y) => y.client))))
    horas.push([c, (await leer("hourly", "--json", "-c", c, "--since", desde).catch(() => ({ entries: [] }))).entries]);
  return filasDe(graph, horas, abre);
}
