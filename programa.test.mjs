import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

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
