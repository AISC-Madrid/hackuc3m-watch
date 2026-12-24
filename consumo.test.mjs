import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { after } from "node:test";

// Una carpeta de usuario vacía, para no leer los registros de quien lance las pruebas.
const casa = mkdtempSync(join(tmpdir(), "watch-"));
for (const k of Object.keys(process.env)) if (/^(XDG_|CLAUDE_|CODEX_|APPDATA$|LOCALAPPDATA$)/i.test(k)) delete process.env[k];
Object.assign(process.env, { HOME: casa, USERPROFILE: casa });
after(() => rmSync(casa, { recursive: true, force: true, maxRetries: 5 }));
const { contar, filasDe, subidas } = await import("./consumo.mjs");

const HORA = 3_600_000, ahora = Date.now(), utc = (ms) => new Date(ms).toISOString();
const local = (ms) => utc(ms - new Date(ms).getTimezoneOffset() * 60_000);

/** Lo que admite el servidor: lo que no tenga esta forma, lo descarta. */
function vale(f) {
  const dia = f.tipo === "dia", cifras = ["entrada", "salida", "cache_leida", "cache_escrita", "peticiones", ...(dia ? ["razonamiento"] : [])];
  assert.deepEqual(Object.keys(f).sort(), ["tipo", "tramo", "herramienta", ...(dia ? ["modelo"] : []), ...cifras].sort());
  assert.match(f.tipo, /^(dia|hora)$/);
  assert.match(f.tramo, dia ? /^\d{4}-\d\d-\d\d$/ : /^\d{4}-\d\d-\d\dT\d\d$/);
  if (dia) assert.match(f.modelo, /^[\w.:/@+()[\] -]{1,80}$/);
  for (const k of cifras) assert.ok(Number.isInteger(f[k]) && f[k] >= 0 && f[k] <= 1e10, `${k}: ${f[k]}`);
}

test("suma el mismo modelo de dos proveedores y deja fuera las horas de antes", () => {
  const dia = local(ahora).slice(0, 10), t = (input, output) => ({ input, output, cacheRead: 10, cacheWrite: 5, reasoning: 1 });
  const cliente = (providerId, modelId, tokens) => ({ client: "opencode", providerId, modelId, tokens, messages: 2 });
  const graph = { contributions: [{ date: dia, clients: [cliente("a", "m-1", t(100, 20)), cliente("b", "m-1", t(7, 3)), cliente("a", "raro\u0007|x".padEnd(99, "y"), t(1.6, -4))] }] };
  const hora = (ms) => ({ hour: `${local(ms).slice(0, 13).replace("T", " ")}:00`, input: 9, output: 1, cacheRead: 0, cacheWrite: 0, messageCount: 1 });
  const filas = filasDe(graph, [["opencode", [hora(ahora - 9 * HORA), hora(ahora)]]], utc(ahora - 3 * HORA));
  filas.forEach(vale);
  assert.deepEqual(filas[0], { tipo: "dia", tramo: dia, herramienta: "opencode", modelo: "m-1", entrada: 107, salida: 23, razonamiento: 2, cache_leida: 20, cache_escrita: 10, peticiones: 4 });
  assert.deepEqual([filas[1].modelo.slice(0, 7), filas[1].entrada, filas[1].salida], ["raro--x", 2, 0]);
  assert.deepEqual(filas.slice(2).map((f) => f.tramo), [utc(ahora).slice(0, 13)]);
});

test("tokscale arranca en este sistema y cuenta unos registros inventados de Claude Code", async () => {
  const carpeta = join(casa, ".claude", "projects", "-prueba"), sessionId = "11111111-1111-4111-8111-111111111111";
  mkdirSync(carpeta, { recursive: true });
  const linea = (n) => JSON.stringify({ type: "assistant", timestamp: utc(ahora - n * 1000), sessionId, requestId: `req_${n}`, uuid: `u${n}`, message: { id: `msg_${n}`, model: n % 2 ? "modelo-a" : "modelo-b", role: "assistant", content: [{ type: "text", text: "SECRETO" }], usage: { input_tokens: 10, output_tokens: 20, cache_read_input_tokens: 300, cache_creation_input_tokens: 4 } } });
  writeFileSync(join(carpeta, `${sessionId}.jsonl`), `${Array.from({ length: 10 }, (_, n) => linea(n)).join("\n")}\n`);
  const filas = await contar(utc(ahora - HORA));
  filas.forEach(vale);
  for (const tipo of ["dia", "hora"]) {
    const suma = (k) => filas.filter((f) => f.tipo === tipo).reduce((s, f) => s + f[k], 0);
    assert.deepEqual(["entrada", "salida", "cache_leida", "cache_escrita", "peticiones"].map(suma), [100, 200, 3000, 40, 10], tipo);
  }
  assert.deepEqual([...new Set(filas.map((f) => f.herramienta))], ["claude"]);
  assert.ok(!JSON.stringify(filas).includes("SECRETO"));
});
''
test("lo que sube entre dos lecturas, por herramienta y modelo", () => {
  const f = (modelo, entrada, tipo = "dia") => ({ tipo, tramo: "2026-12-24", herramienta: "claude", modelo, entrada, salida: 0, razonamiento: 0, cache_leida: 0, cache_escrita: 0, peticiones: 1 });
  assert.deepEqual(subidas([f("a", 10), f("b", 5)], [f("a", 30), f("b", 5), f("c", 2), f(undefined, 99, "hora")]).map((x) => [x.modelo, x.entrada]), [["a", 20], ["c", 2]]);
});
