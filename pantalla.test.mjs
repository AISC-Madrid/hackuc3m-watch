import assert from "node:assert/strict";
import test from "node:test";
import { stripVTControlCharacters } from "node:util";
import { colocar, cuenta, faltaAviso, haceCuanto, ORDEN, pintar, repoDeGit, teclas } from "./pantalla.mjs";
import { ancho } from "./terminal.mjs";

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

test("la cuenta atrás", () => {
  assert.equal(cuenta(5 * 3_600_000 + 61_000), "05:01:01");
  assert.equal(cuenta(26 * 3_600_000), "1 d 02:00:00");
  assert.equal(cuenta(-5), "00:00:00");
});

test("cada tecla sale solo cuando sirve", () => {
  const letras = (x) => teclas({ ...e, ...x }).map(([t]) => t).join("");
  assert.equal(letras(), "pec?q");
  assert.equal(letras({ repo: "acme/otro" }), "rpec?q");
  assert.equal(letras({ datos: { ...datos, entrega: { estado: "cerrada" } } }), "c?q");
  assert.equal(letras({ datos: null, codigo: 401 }), "k?q");
  const tracks = [{ id: 1, titulo: "A" }];
  assert.equal(letras({ datos: { ...datos, entrega: { estado: "antes" }, equipo: { ...datos.equipo, track: null, tracks } } }), "tc?q");
  assert.equal(letras({ datos: { ...datos, equipo: null } }), "c?q");
});

const letras = (p) => p.lineas.map(stripVTControlCharacters);
const dentro = (p, c, f) => {
  assert.equal(p.lineas.length, f);
  for (const x of letras(p)) assert.equal(ancho(x), c);
  // En una ventana mínima, lo que no se ve tampoco se puede pinchar.
  if (c >= 40) for (const z of p.zonas) assert.ok(z.x >= 0 && z.y >= 0 && z.y + z.h <= f, JSON.stringify(z));
};

test("llena la ventana justa en cualquier tamaño, con todo a mano", () => {
  for (const [c, f] of [[20, 6], [40, 12], [60, 45], [80, 24], [95, 34], [120, 35], [200, 50], [320, 90]])
    for (const extra of [{}, { config: {} }, { ampliado: true, foco: "consumo" }, { fallo: "Sin conexión con la web. Se reintenta solo.", visto: 1 }, { datos: { ...datos, equipo: null } }, { datos: null }]) {
      const p = pintar({ ...e, ...extra }, c, f, Date.now());
      dentro(p, c, f);
      if (c >= 40) assert.match(letras(p).join(" "), /Salir/);
      if (c >= 40 && extra.datos !== null) for (const id of ORDEN) assert.ok(p.zonas.some((z) => z.t === "panel" && z.v === id), `${id} en ${c}×${f}`);
    }
});

test("los paneles: en columnas si hay ancho, y todos llegan abajo; si no caben, en pestañas", () => {
  const de = (c, alto) => colocar(c, alto, () => 8);
  assert.equal(new Set(de(80, 22).map((b) => b.x)).size, 2);
  assert.equal(new Set(de(200, 40).map((b) => b.x)).size, 3);
  assert.equal(new Set(de(60, 40).map((b) => b.x)).size, 1);
  assert.equal(de(40, 9), null);
  for (const [c, alto] of [[60, 40], [80, 22], [131, 30], [200, 40]]) {
    const cajas = de(c, alto);
    assert.equal(Math.max(...cajas.map((b) => b.x + b.w)), c);
    for (const x of new Set(cajas.map((b) => b.x))) assert.equal(Math.max(...cajas.filter((b) => b.x === x).map((b) => b.y + b.h)), alto);
  }
});

test("lo que no cabe se desplaza, sin pasarse del final", () => {
  const ve = (scroll) => pintar({ ...e, foco: "avisos", scroll }, 40, 12, Date.now());
  assert.equal(ve({}).scroll.avisos, 0);
  const fin = ve({ avisos: 1e6 });
  assert.ok(fin.scroll.avisos > 0 && fin.scroll.avisos < 20);
  assert.notDeepEqual(letras(fin), letras(ve({})));
});

test("antes del primer envío se ve entero qué se envía; si no cabe o se tapa, no cuenta", () => {
  const ve = (config, c = 80, f = 24, mas = {}) => pintar({ ...e, config, ...mas }, c, f, Date.now());
  const p = ve({}), texto = letras(p).join(" ").replace(/[│\s]+/g, " ");
  assert.ok(p.aviso);
  for (const x of [/pulsa \[c\]/, /tokens y peticiones de cada herramienta y modelo por día/, /número al azar/, /Nunca lo que escribes, las respuestas, tu código/, /solo la suma de todo el mundo\./, /Primer envío en 20 s/]) assert.match(texto, x);
  assert.ok(p.zonas.some((z) => z.t === "tecla" && z.v === "c"));
  assert.ok(!ve({ avisado: true }).aviso && !ve({ consumo: false }).aviso);
  assert.ok(!ve({}, 80, 24, { dialogo: { titulo: "Otra cosa", botones: [["Cerrar", null]], foco: 0 } }).aviso);
  assert.ok(faltaAviso({ ...e, config: { consumo: true } }));
  assert.ok(!faltaAviso({ ...e, config: {}, datos: { ...datos, consumo: { estado: "antes", personas: [] } } }));
  assert.ok(!ve({}, 40, 12).aviso);
  assert.match(letras(ve({}, 40, 12)).join(" "), /Agranda/);
});

test("la actividad del equipo: lo último, con quién y cuándo", () => {
  const ahora = Date.now(), hace = (min) => new Date(ahora - min * 60_000).toISOString();
  const ultimos = [{ repo: "acme/imprenta", tipo: "pr", titulo: "Tinta ".repeat(40), autor: "ana", numero: 4, estado: "fusionada", cuando: hace(3) }, { repo: "acme/imprenta", tipo: "commit", titulo: "Papel", autor: "leo", numero: null, estado: null, cuando: hace(130) }];
  const ve = (actividad) => letras(pintar({ ...e, foco: "github", ampliado: true, datos: { ...datos, equipo: { ...datos.equipo, actividad } } }, 80, 24, ahora)).join("\n");
  assert.match(ve({ ultimos, sin_leer: false }), /│ 3 min   #4 Tinta .*… │\n│ +PR fusionada  ana +│\n│ 2 h     Papel +│\n│ +leo +│/);
  assert.match(ve({ ultimos: [], sin_leer: true }), /comprueba que es público/);
  assert.match(ve({ ultimos: [], sin_leer: false }), /Aún no hay commits ni PR/);
  assert.equal(haceCuanto(-5000), "ahora");
});

test("el consumo: por persona, y por herramienta lo de este ordenador", () => {
  const p = letras(pintar({ ...e, foco: "consumo", ampliado: true, enviado: 1, propio: { claude: { n: 1500, cache: 0 }, otra: { n: 20, cache: 0 } } }, 80, 24, Date.now())).join("\n");
  assert.match(p, /Ana \(tú\)/);
  assert.match(p, /Claude Code +1500|Claude Code +1,5 mil/);
  assert.match(p, /otra +20/);
});
