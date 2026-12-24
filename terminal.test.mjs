import assert from "node:assert/strict";
import test from "node:test";
import { setTimeout as espera } from "node:timers/promises";
import { ancho, corta, envuelve, lector, lienzo, limpio, limpioParrafos, negrita } from "./terminal.mjs";

test("nada de fuera mueve el cursor", () => {
  assert.equal(limpio("a\x1b[2Jb\x1b]0;x\x07c\n\u202ed"), "abc d");
  assert.equal(limpioParrafos("uno\r\n\r\ndos\x1b[31m"), "uno\n\ndos");
});

test("mide y parte bien los textos, también con letras anchas", () => {
  assert.deepEqual(["abc", "añó", "日本", "🎉", "👩‍🚀", "e\u0301", negrita("hola")].map(ancho), [3, 3, 4, 2, 2, 1, 4]);
  assert.deepEqual(envuelve("uno dos tres", 7), ["uno dos", "tres"]);
  assert.deepEqual(envuelve("abcdefgh ij", 4), ["abcd", "efgh", "ij"]);
  assert.deepEqual(envuelve("日本語です", 5), ["日本", "語で", "す"]);
  assert.equal(corta("日本語です", 6), "日本…");
});

test("pintar encima de media letra ancha no descoloca la línea, y los filetes se unen", () => {
  const l = lienzo(6, 3), limpia = () => l.lineas({ color: false }).map((x) => x.replace(/\x1b\[[\d;]*[mG]/g, ""));
  l.pon(0, 0, "日本語");
  l.pon(1, 0, "x");
  assert.equal(limpia()[0], " x本語");
  const m = lienzo(5, 3);
  m.marco(0, 0, 3, 3, (x) => x);
  m.marco(2, 0, 3, 3, (x) => x);
  assert.deepEqual(m.lineas({ color: false }).map((x) => x.replace(/\x1b\[[\d;]*m/g, "")), ["┌─┬─┐", "│ │ │", "└─┴─┘"]);
});

test("entiende teclas, ratón y pegado, aunque lleguen a trozos", async () => {
  const oido = [], lee = lector((x) => oido.push(x.tecla ?? (x.raton ? `${x.raton} ${x.x},${x.y}` : `pega:${x.pega}`)));
  const manda = (...t) => {
    oido.length = 0;
    for (const x of t) lee(Buffer.from(x));
    return [...oido];
  };
  assert.deepEqual(manda("añ\r\t\x7f\x03"), ["a", "ñ", "intro", "tab", "borra", "ctrl-c"]);
  assert.deepEqual(manda("\x1b[A\x1bOB\x1b[1;5C\x1b[Z\x1b[99~"), ["arriba", "abajo", "palabra-derecha", "tab-atras"]);
  assert.deepEqual(manda("\x1b[<0;5;", "7M\x1b[<0;5;7m\x1b[<65;1;1M\x1b[<2;1;1M"), ["clic 4,6", "rueda-abajo 0,0"]);
  assert.deepEqual(manda("\x1b[200~uno\r\rd", "os\x1b[2J\x1b[201~q"), ["pega:uno\r\rdos\x1b[2J", "q"]);
  const [n1, n2] = [Buffer.from("ñ").subarray(0, 1), Buffer.from("ñ").subarray(1)];
  assert.deepEqual(manda(n1, n2), ["ñ"]);
  manda("\x1b");
  await espera(80);
  assert.deepEqual(oido, ["esc"]);
});
