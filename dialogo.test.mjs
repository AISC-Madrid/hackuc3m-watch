import assert from "node:assert/strict";
import test from "node:test";
import { stripVTControlCharacters } from "node:util";
import { campo, edita, mete, pincha, pintaDialogo, pulsa } from "./dialogo.mjs";
import { lienzo } from "./terminal.mjs";

const teclea = (c, ...ts) => (ts.forEach((t) => edita(c, t, 10)), c);

test("un campo: escribir, moverse, borrar y pegar", () => {
  const c = campo("x", "X", "hola");
  assert.equal(teclea(c, "inicio", "¡", "fin", "!").valor, "¡hola!");
  assert.equal(teclea(c, "izquierda", "borra", "suprime").valor, "¡hol");
  mete(c, "a\n\nqué \x1b[31mtal\x1b[2J");
  assert.equal(c.valor, "¡hola qué tal");
  assert.equal(teclea(c, "ctrl-w").valor, "¡hola qué ");
  assert.equal(edita(c, "intro"), false);
});

test("un campo de varias líneas: guarda los párrafos y sube y baja por lo que se ve", () => {
  const c = campo("x", "X", "", { varias: true });
  mete(c, "uno dos tres cuatro\r\n\r\nfin");
  assert.equal(c.valor, "uno dos tres cuatro\n\nfin");
  // Con 10 de ancho: «uno dos », «tres », «cuatro», «», «fin».
  teclea(c, "arriba", "arriba", "X");
  assert.equal(c.valor, "uno dos tres Xcuatro\n\nfin");
  teclea(c, "borra", "arriba", "arriba", "inicio", "Y", "intro");
  assert.equal(c.valor, "Y\nuno dos tres cuatro\n\nfin");
});

const form = () => ({ titulo: "T", campos: [campo("a", "A"), campo("b", "B", "", { varias: true })], botones: [["Guardar", "g"], ["Cerrar", null]], foco: 0, scroll: 0 });

test("el foco pasa por todo, y se puede cancelar", () => {
  const d = form();
  pulsa(d, "q", 20);
  assert.equal(d.campos[0].valor, "q");
  pulsa(d, "intro", 20);
  pulsa(d, "intro", 20);
  assert.equal(d.campos[1].valor, "\n");
  assert.deepEqual(pulsa(d, "ctrl-s", 20), { valor: "g" });
  pulsa(d, "tab", 20);
  pulsa(d, "derecha", 20);
  assert.deepEqual(pulsa(d, "intro", 20), { valor: null });
  assert.deepEqual(pulsa(d, "esc", 20), { valor: null });
});

test("una lista: con flechas y con el ratón", () => {
  const d = { titulo: "T", opciones: [{ titulo: "Uno" }, { titulo: "Dos" }], sel: 0, botones: [["Elegir", true], ["Cancelar", null]], foco: 0 };
  pulsa(d, "abajo");
  pulsa(d, "abajo");
  assert.equal(d.sel, 1);
  assert.equal(pincha(d, { t: "opcion", v: 0 }, 0), undefined);
  assert.equal(d.sel, 0);
  assert.deepEqual(pincha(d, { t: "opcion", v: 0 }, 0), { valor: true });
});

test("en cualquier tamaño, el cursor y los botones están a la vista y el clic cae en su letra", () => {
  for (const [c, f] of [[30, 9], [40, 12], [80, 24], [200, 50]]) {
    const d = form(), l = lienzo(c, f);
    mete(d.campos[1], "palabra ".repeat(60));
    d.foco = 1;
    const p = pintaDialogo(l, d, 0, f - 1), ve = l.lineas().map(stripVTControlCharacters);
    assert.ok(p.cursor && p.cursor.y < f - 1 && p.scroll >= 0, `${c}×${f}`);
    for (const z of p.zonas.filter((z) => z.t === "boton")) assert.ok(ve[z.y].slice(z.x, z.x + z.w).includes(z.v[0]));
    const z = p.zonas.find((z) => z.t === "campo" && z.v.c === d.campos[1]);
    pincha(d, z, z.x + 3);
    assert.equal(d.campos[1].pos, z.v.ini + 3);
  }
});

test("si tiene que verse entero y no cabe, no se pinta", () => {
  const d = { titulo: "T", texto: ["largo ".repeat(100)], botones: [["Ya", 1]], foco: 0 };
  assert.equal(pintaDialogo(lienzo(40, 12), d, 0, 12, true), null);
  assert.ok(pintaDialogo(lienzo(100, 30), d, 0, 30, true));
});
