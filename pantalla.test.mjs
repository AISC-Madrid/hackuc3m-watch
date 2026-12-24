import assert from "node:assert/strict";
import test from "node:test";
import { stripVTControlCharacters } from "node:util";
import { avisoALaVista, cuenta, envuelve, faltaAviso, haceCuanto, limpio, pintar, repoDeGit, teclas } from "./pantalla.mjs";

const nada = { entrada: 0, salida: 0, razonamiento: 0, cache_leida: 0, cache_escrita: 0, peticiones: 0 };
const datos = {
  persona: "Ana",
  avisos: [{ id: 1, texto: "La cena está lista ".repeat(9), creado_at: new Date().toISOString() }],
  entrega: { estado: "abierta", cierra_at: new Date(Date.now() + 9e5).toISOString() },
  equipo: { nombre: "Prueba", personas: ["Ana"], track: "A", repositorios: ["Acme/Imprenta"], proyecto: { version: 1, titulo: "", entregado_at: null } },
  consumo: { estado: "abierta", personas: [{ nombre: "Ana", yo: true, ...nada }] },
};
const e = { config: { avisado: true }, datos, repo: "acme/imprenta", fallo: "", codigo: 0, espera: 20_000 };

test("la dirección de git no lleva usuario ni clave, y solo vale la de GitHub", () => {
  for (const r of ["git@github.com:acme/imprenta.git", "https://github.com/acme/imprenta", "https://yo:secreto@github.com/acme/imprenta.git\n", "ssh://git@github.com/acme/imprenta.git"]) assert.equal(repoDeGit(r), "acme/imprenta");
  for (const r of ["", "https://gitlab.com/acme/imprenta", "https://github.com.malo.es/acme/imprenta", "https://malogithub.com/acme/imprenta"]) assert.equal(repoDeGit(r), "");
});

test("nada de fuera mueve el cursor", () => {
  assert.equal(limpio("a\x1b[2Jb\x1b]0;x\x07c\n\u202ed"), "abc d");
  assert.equal(cuenta(5 * 3_600_000 + 61_000), "05:01:01");
  assert.equal(cuenta(-5), "00:00:00");
  assert.deepEqual(envuelve("uno dos tres", 7), ["uno dos", "tres"]);
});

test("cada tecla sale solo cuando sirve", () => {
  const letras = (x) => teclas({ ...e, ...x }).map(([t]) => t).join("");
  assert.equal(letras(), "pecq");
  assert.equal(letras({ repo: "acme/otro" }), "rpecq");
  assert.equal(letras({ datos: { ...datos, entrega: { estado: "cerrada" } } }), "cq");
  assert.equal(letras({ datos: null, codigo: 401 }), "kq");
  const tracks = [{ id: 1, titulo: "A" }];
  assert.equal(letras({ datos: { ...datos, entrega: { estado: "antes" }, equipo: { ...datos.equipo, track: null, tracks } } }), "tcq");
  assert.equal(letras({ datos: { ...datos, equipo: null } }), "cq");
});

test("lo que se pinta cabe en el terminal", () => {
  for (const [c, f] of [[40, 12], [80, 24], [120, 50]])
    for (const config of [{}, { avisado: true }]) {
      const l = pintar({ ...e, config }, c, f, Date.now());
      assert.ok(l.length <= f, `${l.length} líneas en ${f}`);
      assert.match(l.join(" "), /Salir/);
    }
});

test("antes del primer envío se ve entero qué se envía; si no cabe, lo dice", () => {
  const ve = (config, c = 80, f = 24) => avisoALaVista(pintar({ ...e, config }, c, f, Date.now()));
  assert.ok(ve({}));
  assert.ok(!ve({ avisado: true }) && !ve({ consumo: false }));
  assert.ok(faltaAviso({ ...e, config: { consumo: true } }));
  assert.ok(!faltaAviso({ ...e, config: {}, datos: { ...datos, consumo: { estado: "antes", personas: [] } } }));
  assert.ok(!ve({}, 40, 12));
  assert.match(pintar({ ...e, config: {} }, 40, 12, Date.now()).join(" "), /Agranda/);
});

test("la actividad del equipo: lo último, con quién y cuándo, en una línea", () => {
  const ahora = Date.now(), hace = (min) => new Date(ahora - min * 60_000).toISOString();
  const ultimos = [{ repo: "acme/imprenta", tipo: "pr", titulo: "Tinta ".repeat(40), autor: "ana", numero: 4, estado: "fusionada", cuando: hace(3) }, { repo: "acme/imprenta", tipo: "commit", titulo: "Papel", autor: "leo", numero: null, estado: null, cuando: hace(130) }];
  const ve = (actividad, c = 80) => pintar({ ...e, datos: { ...datos, avisos: [], equipo: { ...datos.equipo, actividad } } }, c, 50, ahora).map(stripVTControlCharacters);
  const l = ve({ ultimos, sin_leer: false });
  assert.ok(l.some((x) => /^ #4 Tinta .*…  PR fusionada · ana · hace 3 min$/.test(x) && x.length <= 80));
  assert.ok(l.includes(" Papel  leo · hace 2 h"));
  assert.match(ve({ ultimos: [], sin_leer: true }).join(" "), /comprueba que es público/);
  assert.doesNotMatch(ve({ ultimos: [], sin_leer: false }).join(" ") + ve(undefined).join(" "), /GitHub/);
  assert.equal(haceCuanto(-5000), "ahora");
});
