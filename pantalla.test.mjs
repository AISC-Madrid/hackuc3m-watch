import assert from "node:assert/strict";
import test from "node:test";
import { stripVTControlCharacters } from "node:util";
import { claveDeSuceso, colocar, cuenta, haceCuanto, pintar, porQueNo, QUE_SE_ENVIA, repoDeGit, teclas } from "./pantalla.mjs";
import { ancho } from "./terminal.mjs";

const nada = { entrada: 0, salida: 0, razonamiento: 0, cache_leida: 0, cache_escrita: 0, peticiones: 0 };
const datos = {
  persona: "Ana",
  avisos: [{ id: 1, texto: "La cena está lista ".repeat(9), creado_at: new Date().toISOString() }],
  entrega: { estado: "abierta", cierra_at: new Date(Date.now() + 9e5).toISOString() },
  equipo: { nombre: "Prueba", personas: ["Ana"], track: "A", repositorios: ["Acme/Imprenta"], proyecto: { version: 1, titulo: "", entregado_at: null } },
  consumo: { estado: "abierta", personas: [{ nombre: "Ana", yo: true, ...nada }] },
};
const e = { config: { clave: "x" }, datos, repo: "acme/imprenta", fallo: "", codigo: 0 };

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
    for (const extra of [{}, { config: {} }, { config: { clave: "x", consumo: false } }, { ampliado: true, foco: "consumo" }, { fallo: "Sin conexión con la web. Se reintenta solo.", visto: 1 }, { datos: { ...datos, equipo: null } }, { datos: null }]) {
      const p = pintar({ ...e, ...extra }, c, f, Date.now());
      dentro(p, c, f);
      if (c >= 40) assert.match(letras(p).join(" "), /salir/);
      if (c >= 40 && extra.datos !== null) for (const id of p.paneles) assert.ok(p.zonas.some((z) => z.t === "panel" && z.v === id), `${id} en ${c}×${f}`);
      if (c >= 40 && extra.datos !== null) for (const id of ["entrega", "consumo", "avisos", "actividad"]) assert.ok(p.paneles.includes(id));
    }
});

test("los paneles llenan el hueco sin pisarse; si no caben, en pestañas", () => {
  const ids = (c, alto) => colocar(c, alto, () => 8)?.map((b) => b.id);
  assert.deepEqual(ids(200, 45), ["entrega", "equipo", "consumo", "avisos", "recientes", "actividad"]);
  assert.ok(!ids(100, 22).includes("equipo"));
  assert.ok(!ids(80, 34).includes("recientes"));
  assert.equal(ids(40, 9), undefined);
  for (const [c, alto] of [[60, 60], [80, 22], [96, 20], [120, 26], [131, 30], [200, 40], [320, 90]])
    for (const n of [1, 5, 8, 30]) {
      const cajas = colocar(c, alto, () => n) ?? [], casillas = new Set();
      for (const b of cajas) for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) casillas.add(`${x},${y}`);
      // Con algo dentro, se llena todo; vacías, no crecen para tapar el hueco.
      if (n < 5 && cajas.length) assert.ok(casillas.size === cajas.reduce((s, b) => s + b.w * b.h, 0) && cajas.every((b) => b.x + b.w <= c && b.y + b.h <= alto));
      else if (cajas.length) assert.deepEqual([casillas.size, cajas.reduce((s, b) => s + b.w * b.h, 0)], [c * alto, c * alto], `${n} líneas en ${c}×${alto}`);
    }
});

test("lo que no cabe se desplaza, sin pasarse del final", () => {
  const ve = (scroll) => pintar({ ...e, foco: "avisos", scroll }, 40, 12, Date.now());
  assert.equal(ve({}).scroll.avisos, 0);
  const fin = ve({ avisos: 1e6 });
  assert.ok(fin.scroll.avisos > 0 && fin.scroll.avisos < 20);
  assert.notDeepEqual(letras(fin), letras(ve({})));
});

test("que solo se envían cifras se dice siempre, desde el primer dibujo y en cualquier tamaño, sin tapar nada", () => {
  const ve = (c, f, mas) => letras(pintar({ ...e, ...mas }, c, f, Date.now())).join("\n");
  for (const [c, f] of [[40, 12], [80, 24], [120, 35], [200, 50]])
    for (const mas of [{}, { datos: null }, { datos: null, config: {} }, ...[1, 2, 3].flatMap((n) => ["entrega", "avisos", "consumo"].map((foco) => ({ foco, ampliado: n > 1, nota: n > 2 ? "Guardado." : "" })))]) {
      assert.match(ve(c, f, mas), /olo (se envían )?cifras.*\? detalles/, `${c}×${f} ${JSON.stringify(mas).slice(0, 80)}`);
      assert.doesNotMatch(ve(c, f, { ...mas, config: { clave: "x", consumo: false } }), /detalles/);
    }
  assert.match(ve(120, 35, { config: { clave: "x", consumo: false } }), /Apagado: no se envía nada\. Pulsa \[c\]/);
  const todo = QUE_SE_ENVIA.join(" ");
  for (const x of [/tokens y peticiones de cada herramienta y modelo por día/, /número al azar/, /Nunca lo que escribes, las respuestas, tu código/, /tu equipo, con tu nombre/, /solo la suma de todo el mundo\./, /tecla \[c\]/]) assert.match(todo, x);
});

test("lo de este ordenador sale en cuanto se lee, antes de que la web tenga nada", () => {
  const consumo = { estado: "abierta", personas: [], herramientas: [], horas: [] }, mias = { claude: { n: 1200, cache: 9, peticiones: 5, hora: "", sube: 0 } };
  const ve = (mas) => letras(pintar({ ...e, foco: "consumo", ampliado: true, datos: { ...datos, consumo }, ...mas }, 100, 24, Date.now())).join("\n");
  assert.match(ve({ mias, leido: 1 }), /Claude Code .*5 +(1200|1,2 mil)/);
  assert.match(ve({ contando: "Leyendo tus registros…" }), /Leyendo tus registros…/);
  assert.match(ve({ leido: 1 }), /Aún no hay gasto/);
});

test("con el track asignado y la elección sin abrir se puede editar y entregar; y lo que no se puede, dice por qué", () => {
  const con = (equipo, mas = {}) => ({ ...e, ...mas, datos: { ...datos, ...mas.datos, equipo: equipo && { ...datos.equipo, ...equipo } } }), salen = (x) => teclas(x).map(([t]) => t).join("");
  const asignado = { track: null, con_track: true, tracks: [] }, entregado = { version: 1, titulo: "A", descripcion: "B", entregado_at: new Date().toISOString() };
  assert.equal(salen(con(asignado)), "pec?q");
  assert.equal(salen(con(asignado, { repo: "acme/otro" })), "rpec?q");
  for (const [c, f] of [[80, 60], [140, 50]]) {
    const p = letras(pintar(con(asignado), c, f, Date.now())).join("\n");
    assert.match(p, /Asignado, se verá al abrir la elección/);
    assert.doesNotMatch(p, /Sin elegir/);
  }
  for (const [x, k, dice] of [
    [con(asignado), "t", /elección de track no está abierta/], [con(asignado), "r", /ya está en tu equipo/], [con(asignado, { repo: "" }), "r", /no tiene un repositorio de GitHub/],
    [con({ ...asignado, repositorios: ["a/1", "a/2", "a/3"] }, { repo: "a/4" }), "r", /ya tiene 3 repositorios/],
    [con({ track: null, con_track: false }), "p", /no tiene track, y la elección no está abierta/], [con({ track: null, tracks: [{ id: 1 }] }), "e", /Elígelo con \[t\]/], [con({ proyecto: null }), "e", /Primero escribe/],
    [con({ proyecto: entregado }), "e", /Ya está entregado.*\[p\]/], [con(null), "p", /no tienes equipo/], [{ ...e, datos: null }, "p", /no han llegado/],
    [con({}, { datos: { entrega: { estado: "antes", abre_at: new Date(Date.now() + 9e8).toISOString() } } }), "p", /aún no está abierta: se abre el/], [con({}, { datos: { entrega: { estado: "cerrada" } } }), "p", /ya está cerrada/],
  ]) {
    assert.ok(!salen(x).includes(k), k);
    assert.match(porQueNo(x, k), dice);
  }
  const p = con({ proyecto: entregado });
  assert.ok(salen(p).startsWith("p"));
  for (const [c, f] of [[80, 24], [140, 50]]) assert.match(letras(pintar({ ...p, foco: "entrega" }, c, f, Date.now())).join(" "), /[Cc]orregir +con \[p\]|corrige con \[p\]/);
});

test("la actividad: la de todos los equipos, o la del tuyo si la web no manda más", () => {
  const ahora = Date.now(), hace = (min) => new Date(ahora - min * 60_000).toISOString();
  const pr = { repo: "acme/imprenta", tipo: "pr", titulo: "Tinta ".repeat(40), autor: "ana", numero: 4, estado: "fusionada", cuando: hace(3) }, commit = { repo: "acme/globo", tipo: "commit", titulo: "Papel", autor: "leo", numero: null, estado: null, cuando: hace(130) };
  const ve = (suya, actividad) => letras(pintar({ ...e, foco: "actividad", ampliado: true, datos: { ...datos, actividad, equipo: { ...datos.equipo, actividad: suya } } }, 80, 24, ahora)).join("\n");
  const todos = ve({ ultimos: [pr], sin_leer: false }, [{ ...pr, equipo: "Prueba" }, { ...commit, equipo: "Otro" }]);
  assert.match(todos, /todos los equipos/);
  assert.match(todos, /▌▲ Prueba · PR fusionada · imprenta · ana · hace 3 min +│ *\n *│ ▌  #4 Tinta .*…/);
  assert.match(todos, /│ +● Otro · commit · globo · leo · hace 2 h +│ *\n *│ +Papel/);
  assert.match(ve({ ultimos: [commit], sin_leer: false }), /vuestro equipo[^]*Prueba · commit[^]*Papel/);
  assert.match(ve({ ultimos: [], sin_leer: true }, []), /comprueba que es[^]*público/);
  assert.match(ve({ ultimos: [], sin_leer: false }), /Aún no hay commits ni PR/);
  assert.equal(haceCuanto(-5000), "ahora");
});

test("el consumo: por herramienta, por persona y por horas, con lo de este ordenador", () => {
  const ahora = Date.now(), cifras = { ...nada, entrada: 1500, peticiones: 7 }, tramo = new Date(ahora).toISOString().slice(0, 13);
  const consumo = { ...datos.consumo, personas: [{ nombre: "Ana", yo: true, ...cifras }], herramientas: [{ clave: "claude", nombre: "Claude Code", ...cifras }, { clave: "constructor", nombre: "Otra", ...nada }], horas: [{ tramo, tokens: 1500 }] };
  const ve = (mas, c = consumo) => letras(pintar({ ...e, foco: "consumo", ampliado: true, reloj: ahora, ...mas, datos: { ...datos, consumo: c } }, 80, 40, ahora)).join("\n");
  const p = ve({ mias: { claude: { n: 1200, cache: 0, peticiones: 5, hora: tramo, sube: ahora, horas: { [tramo]: 1200 } } }, recientes: [{ herramienta: "claude", modelo: "modelo-a", entrada: 300, salida: 20, cache: 0, cuando: ahora }] });
  for (const x of [/◆ Claude Code +● activa +7 +(1200|1,2 mil)/, /Total/, /Ana \(tú\)/, /100 %/, /Tokens por hora/, /█/, /ahora/, /Lo último que has gastado/, /modelo-a/]) assert.match(p, x);
  // Una web de antes no manda ni herramientas ni horas.
  assert.match(ve({}, datos.consumo), /Ana \(tú\)/);
});

test("la entrega: al lado del rótulo si cabe, con lo que falta, y sus teclas se pueden pinchar", () => {
  const ve = (c, f, mas) => pintar({ ...e, ...mas }, c, f, Date.now(), { color: true, millones: true }), caja = (p) => p.zonas.find((z) => z.t === "panel" && z.v === "entrega");
  assert.deepEqual([caja(ve(140, 50)).x, caja(ve(140, 50)).y], [82, 1]);
  for (const [c, f] of [[136, 50], [140, 31]]) assert.equal(caja(ve(c, f)).x, 1);
  assert.equal(caja(ve(140, 50, { foco: "consumo", ampliado: true })).y, 1);
  const p = ve(140, 50), dentro = p.zonas.filter((z) => z.t === "tecla" && z.id === "entrega");
  assert.deepEqual(dentro.map((z) => z.v), ["e", "p"]);
  for (const z of dentro) assert.equal(letras(p)[z.y][z.x], z.v);
  assert.match(letras(p).join("\n"), /Os falta: título, descripción/);
});

test("un aviso nuevo se ilumina sin mover el foco", () => {
  const ve = (suena) => pintar({ ...e, foco: "consumo", suena }, 120, 35, Date.now(), { color: true, millones: true });
  assert.equal(ve(Infinity).foco, "consumo");
  assert.notDeepEqual(ve(Infinity).lineas, ve(0).lineas);
});

test("lo recién llegado se ilumina, y sin Unicode todo sale en letras normales", () => {
  const ahora = Date.now(), s = { equipo: "Otro", repo: "a/b", tipo: "commit", titulo: "Nuevo", autor: "leo", numero: null, estado: null, cuando: new Date(ahora).toISOString() };
  const ve = (frescos) => pintar({ ...e, reloj: ahora, frescos, datos: { ...datos, actividad: [s] } }, 140, 50, ahora, { color: true, millones: true }).lineas;
  const k = claveDeSuceso(s);
  assert.notDeepEqual(ve(new Map([[k, ahora]])), ve(new Map()));
  assert.deepEqual(ve(new Map([[k, ahora - 60_000]])), ve(new Map()));
  const horas = [{ tramo: new Date(ahora).toISOString().slice(0, 13), tokens: 5 }], personas = [{ nombre: "Ana", yo: true, ...nada, entrada: 9 }], herramientas = ["claude", "codex", "gemini", "opencode", "x"].map((clave) => ({ clave, nombre: clave, ...nada }));
  for (const [c, f] of [[40, 12], [80, 24], [140, 50]])
    for (const mas of [{ gira: "enviando" }, { enviado: 1 }]) {
      const t = letras(pintar({ ...e, ...mas, foco: "consumo", reloj: ahora, proxima: ahora + 5000, cada: 9000, datos: { ...datos, actividad: ["abierta", "fusionada", "cerrada", null].map((estado) => ({ ...s, estado })), consumo: { ...datos.consumo, personas, herramientas, horas } } }, c, f, ahora, { color: true, basico: true })).join("");
      assert.doesNotMatch(t, /[^\x20-\xff]/);
    }
});

test("abierta y sin hora de cierre: ni cuenta atrás ni porcentaje", () => {
  const entrega = { estado: "abierta", abre_at: new Date().toISOString(), cierra_at: null };
  for (const [c, f] of [[80, 24], [140, 50]]) assert.doesNotMatch(letras(pintar({ ...e, datos: { ...datos, entrega } }, c, f, Date.now())).join("\n"), /queda el|\b0 %  Os/);
});

test("el contador se ve siempre: con hora de cierre, sin ella, con el proyecto entregado y al cerrar", () => {
  const ahora = Date.parse("2027-02-20T12:00:00Z"), abre_at = "2027-02-20T10:00:00Z";
  const ve = (entrega, entregado_at, c, f) => pintar({ ...e, datos: { ...datos, entrega: { abre_at, ...entrega }, equipo: { ...datos.equipo, proyecto: { version: 1, titulo: "Globo", entregado_at } } } }, c, f, ahora).lineas.map(stripVTControlCharacters).join("\n");
  for (const entregado of [null, "2027-02-20T11:00:00Z"]) {
    assert.match(ve({ estado: "abierta", cierra_at: "2027-02-20T15:00:00Z" }, entregado, 80, 24), /03:00:00/);
    assert.match(ve({ estado: "abierta", cierra_at: null }, entregado, 80, 24), /Lleva abierta 02:00:00/);
    assert.match(ve({ estado: "cerrada", cierra_at: "2027-02-20T11:30:00Z" }, entregado, 80, 24), /Cerrada 00:00:00/);
  }
  assert.match(ve({ estado: "abierta", cierra_at: null }, null, 80, 24).split("\n")[0], /\d\d:\d\d:\d\d/, "el reloj, con segundos");
});

test("las cajas vacías no se quedan con el sitio, y se recolocan al llenarse", () => {
  const pon = (hay, c, alto) => Object.fromEntries(colocar(c, alto, (id, w, h) => (id === "consumo" ? (hay.consumo ? (h ? 24 : 13) : 1) : id === "equipo" ? 6 : (hay[id] ?? 1)), false).map((b) => [b.id, b]));
  for (const [c, alto] of [[168, 33], [136, 40], [118, 32]]) {
    for (const hay of [{}, { consumo: 1 }, { consumo: 1, avisos: 4 }, { consumo: 1, recientes: 4 }, { consumo: 1, recientes: 31 }, { consumo: 1, actividad: 40 }]) {
      const p = pon(hay, c, alto);
      assert.equal(Object.keys(p).length, 5);
      for (const id of ["consumo", "avisos", "recientes", "actividad"]) if (!hay[id]) assert.ok(p[id].h <= 5, `${id} vacía ocupa ${p[id].h} filas en ${c}×${alto} con ${JSON.stringify(hay)}`);
    }
    assert.ok(pon({ consumo: 1, recientes: 31 }, c, alto).recientes.h > pon({ consumo: 1, recientes: 4 }, c, alto).recientes.h);
  }
});

test("el margen no descoloca el ratón", () => {
  const p = pintar(e, 160, 45, Date.now()), ve = letras(p), z = p.zonas.find((z) => z.t === "panel" && z.v === "avisos");
  assert.ok(ve.every((l) => l.startsWith("  ") && ancho(l) === 160) && ve.length === 45 && !ve[0].trim());
  assert.equal([...ve[z.y]][z.x], "╭");
});

test("cada caja se mide una vez por ancho, para que dibujar sea rápido", () => {
  const veces = new Map();
  colocar(168, 33, (id, w, h) => (veces.set(`${id} ${w} ${h}`, (veces.get(`${id} ${w} ${h}`) ?? 0) + 1), 20), false);
  assert.ok(veces.size <= 20 && [...veces.values()].every((n) => n === 1), JSON.stringify([...veces]));
});
