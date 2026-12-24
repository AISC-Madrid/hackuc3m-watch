import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { setTimeout as espera } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { stripVTControlCharacters } from "node:util";

test("sin una dirección que valga, lo dice y no guarda nada", () => {
  const casa = mkdtempSync(join(tmpdir(), "watch-"));
  const abre = (...args) => spawnSync(process.execPath, ["hackuc3m-watch.mjs", ...args], { cwd: import.meta.dirname, env: { ...process.env, HOME: casa, USERPROFILE: casa }, encoding: "utf8" });
  for (const [args, dice] of [[[], /Falta la dirección/], [["hola"], /no vale/], [["http://malo.example"], /no vale/], [["https://web.example"], /en un terminal/]]) {
    const r = abre(...args);
    assert.equal(r.status, 1);
    assert.match(r.stderr, dice);
  }
  assert.ok(!existsSync(join(casa, ".hackuc3m-watch")));
  rmSync(casa, { recursive: true, force: true });
});

/** Abre el programa con una carpeta de usuario inventada y una web de mentira, sin pulsar nada, hasta que `acaba` o pasan `ms`. */
async function abre(config, ms, acaba = () => false) {
  const casa = mkdtempSync(join(tmpdir(), "watch-")), registros = join(casa, ".claude", "projects", "-prueba"), ahora = Date.now(), enviado = [];
  mkdirSync(registros, { recursive: true });
  mkdirSync(join(casa, ".hackuc3m-watch"));
  writeFileSync(join(registros, "11111111-1111-4111-8111-111111111111.jsonl"), `${JSON.stringify({ type: "assistant", timestamp: new Date(ahora).toISOString(), sessionId: "11111111-1111-4111-8111-111111111111", requestId: "req_1", uuid: "u1", message: { id: "msg_1", model: "modelo-a", role: "assistant", content: [{ type: "text", text: "SECRETO" }], usage: { input_tokens: 10, output_tokens: 20, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } })}\n`);
  const web = createServer(async (q, r) => {
    const cuerpo = (await q.toArray()).join("");
    if (q.method === "POST") enviado.push([q.url, cuerpo]);
    r.end(JSON.stringify(q.method === "POST" ? { guardadas: 1, descartadas: 0 } : { ahora: new Date().toISOString(), persona: "Ana", avisos: [], entrega: { estado: "antes" }, equipo: null, consumo: { estado: "abierta", abre_at: new Date(ahora - 60_000).toISOString(), personas: [] } }));
  }).listen(0, "127.0.0.1");
  await once(web, "listening");
  const direccion = `http://127.0.0.1:${web.address().port}`;
  writeFileSync(join(casa, ".hackuc3m-watch", "config.json"), JSON.stringify({ direccion, clave: "A".repeat(43), ...config }));
  // Aquí no hay terminal: se hace pasar por uno.
  writeFileSync(join(casa, "terminal.mjs"), "Object.assign(process.stdin, { isTTY: true, setRawMode() {} }); Object.assign(process.stdout, { isTTY: true, columns: 120, rows: 35, getColorDepth: () => 24 });");
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(XDG_|CLAUDE_|CODEX_|HACKUC3M_|APPDATA$|LOCALAPPDATA$)/i.test(k)));
  const p = spawn(process.execPath, ["--import", pathToFileURL(join(casa, "terminal.mjs")).href, "hackuc3m-watch.mjs", direccion], { cwd: import.meta.dirname, env: { ...env, HOME: casa, USERPROFILE: casa } });
  const cerrado = once(p, "close");
  let visto = "";
  p.stdout.on("data", (x) => (visto += x));
  p.stderr.on("data", (x) => (visto += x));
  for (const fin = Date.now() + ms; Date.now() < fin && p.exitCode === null && !acaba(enviado, stripVTControlCharacters(visto), p); ) await espera(100);
  const salio = p.exitCode === 0;
  p.kill();
  await cerrado;
  web.closeAllConnections();
  web.close();
  rmSync(casa, { recursive: true, force: true, maxRetries: 5 });
  return { enviado, salio, visto: stripVTControlCharacters(visto) };
}

test("al abrir no hay cuadro: se lee y se envía sin pulsar nada, y solo cifras", async () => {
  const { enviado, visto } = await abre({}, 40_000, (x) => x.length);
  assert.equal(enviado[0]?.[0], "/terminal/consumo", visto.slice(-2000));
  const { filas } = JSON.parse(enviado[0][1]);
  assert.deepEqual(filas.filter((f) => f.tipo === "dia").map((f) => [f.herramienta, f.modelo, f.entrada, f.salida]), [["claude", "modelo-a", 10, 20]]);
  assert.doesNotMatch(enviado[0][1], /SECRETO/);
  assert.doesNotMatch(visto, /\[×\]|Primer envío/);
  const dice = visto.indexOf("Se envían solo cifras");
  assert.ok(dice >= 0 && dice < visto.indexOf("Leyendo tus registros…"));
});

test("con el consumo apagado, ni se lee ni se envía", async () => {
  const { enviado, visto } = await abre({ consumo: false }, 6000);
  assert.deepEqual(enviado, []);
  assert.match(visto, /Apagado: no se envía nada/);
  assert.doesNotMatch(visto, /Leyendo tus registros/);
});

test("antes de salir pregunta, con q y con Ctrl+C", async () => {
  /** Pulsa cada tecla cuando ya se ve lo que espera; después da dos segundos. Devuelve si se ha cerrado solo. */
  const pulsa = async (...pasos) => {
    let n = 0, desde = 0, fin = Infinity;
    const { salio, visto } = await abre({ consumo: false }, 20_000, (_, visto, p) => {
      if (n === pasos.length) return Date.now() > fin;
      if (!visto.slice(desde).includes(pasos[n][0])) {
        // Mientras se abre, el programa no hace caso a las teclas de acción.
        if (pasos[n - 1]?.[1] === "?") p.stdin.write("?");
        return;
      }
      desde = visto.length;
      p.stdin.write(pasos[n++][1]);
      fin = Date.now() + 2000;
    });
    assert.equal(n, pasos.length, visto.slice(-1500));
    return salio;
  };
  const listo = "Aún no hay commits", seguro = "¿Seguro que quieres salir?", ayuda = "Qué se envía";
  assert.deepEqual(await Promise.all([
    pulsa([listo, "\x03"], [seguro, "s"]),
    pulsa([listo, "\x03"], [seguro, "\x03"]),
    pulsa([listo, "\x03"]),
    pulsa([listo, "\x03"], [seguro, "\r"]),
    // Con otro cuadro abierto, al quedarse se vuelve a él.
    pulsa([listo, "?"], [ayuda, "\x03"], [seguro, "n"], [ayuda, "\x03"], [seguro, "s"]),
  ]), [true, true, false, false, true]);
});
