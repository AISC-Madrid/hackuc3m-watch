#!/usr/bin/env node
// HackUC3M Watch: la web interna en tu terminal.
//   hackuc3m-watch https://la-direccion-de-la-web
// Con HACKUC3M_CONSUMO=0 delante, arranca con el consumo apagado.
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { promisify } from "node:util";
import { CARPETA, claveDe, contar } from "./consumo.mjs";
import { avisoALaVista, encendido, envuelve, faltaAviso, limpio, negrita, pintar, repoDeGit, suave, teclas } from "./pantalla.mjs";
import { ANCHO_LOGO, logo } from "./rotulo.mjs";

const CONFIG = join(CARPETA, "config.json");
/** `AVISO_MS`: lo que está a la vista qué se envía, antes del primer envío. */
const CADA_MS = 60_000, ENVIO_MS = 120_000, AVISO_MS = 20_000, FILAS_POR_ENVIO = 400;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

async function programa() {
  let config = {};
  try {
    config = JSON.parse(readFileSync(CONFIG, "utf8"));
  } catch {}
  const guardar = () => {
    mkdirSync(CARPETA, { recursive: true, mode: 0o700 });
    writeFileSync(CONFIG, JSON.stringify(config, null, 2), { mode: 0o600 });
  };
  const acaba = (t) => {
    console.error(t);
    process.exit(1);
  };
  if (Number(process.versions.node.split(".")[0]) < 22) acaba(`Hace falta Node 22 o superior, y tienes el ${process.versions.node}. Está en nodejs.org.`);
  const dada = process.argv[2];
  if (dada) {
    const u = URL.canParse(dada) ? new URL(dada) : null;
    if (!u || (u.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(u.hostname))) acaba("Esa dirección no vale. Copia el comando de «Terminal», en la web.");
    // La clave es de una web: no se manda a otra.
    if (config.direccion !== u.origin) config = { maquina: config.maquina, consumo: config.consumo, direccion: u.origin };
  }
  if (!config.direccion) acaba("Falta la dirección de la web. Copia el comando de «Terminal», en la web.");
  if (process.env.HACKUC3M_CONSUMO === "0") config.consumo = false;
  if (!process.stdin.isTTY || !process.stdout.isTTY) acaba("Ábrelo en un terminal.");
  config.maquina ??= randomUUID();
  guardar();

  const e = { config, datos: null, fallo: "", codigo: 0, visto: 0, repo: "", nota: "", contando: "", enviado: 0, espera: AVISO_MS };
  const oidos = new Set(), enviadas = new Map();
  let desfase = 0, primera = true, preguntando = false, borrador = {}, turno = null, cambio = 0, alaVista = 0;
  const escribe = (t) => process.stdout.write(process.env.NO_COLOR ? t.replace(/\x1b\[[\d;]*m/g, "") : t);
  // Pantalla aparte, sin cursor y sin partir líneas; al salir, todo como estaba.
  const entra = () => escribe("\x1b[?1049h\x1b[?25l\x1b[?7l\x1b]0;HackUC3M Watch\x07");
  process.on("exit", () => escribe("\x1b[?7h\x1b[?25h\x1b[?1049l"));
  for (const s of ["SIGTERM", "SIGHUP"]) process.on(s, () => process.exit(0));
  process.on("uncaughtException", (x) => {
    process.on("exit", () => console.error(x));
    process.exit(1);
  });
  const dibuja = () => {
    if (preguntando) return;
    const { columns = 80, rows = 24 } = process.stdout;
    // La cuenta atrás solo corre con el texto entero a la vista; si se tapa, empieza otra vez.
    e.espera = alaVista ? alaVista + AVISO_MS - Date.now() : AVISO_MS;
    if (faltaAviso(e) && e.espera <= 0) {
      config.avisado = true;
      guardar();
      consumo();
    }
    const lineas = pintar(e, columns, rows, Date.now() + desfase);
    alaVista = avisoALaVista(lineas) ? alaVista || Date.now() : 0;
    escribe(`\x1b[H${lineas.map((x) => `${x}\x1b[K`).join("\r\n")}\x1b[J`);
  };

  async function pedir(ruta = "", cuerpo) {
    const r = await fetch(`${config.direccion}/terminal${ruta}`, {
      method: cuerpo ? "POST" : "GET",
      headers: { Authorization: `Bearer ${config.clave}`, "Content-Type": "application/json" },
      body: cuerpo && JSON.stringify(cuerpo),
      redirect: "error",
      signal: AbortSignal.timeout(20_000),
    });
    const datos = JSON.parse(await r.text(), (_, v) => (typeof v === "string" ? limpio(v) : v));
    if (!r.ok) throw Object.assign(new Error(datos.errores ? Object.values(datos.errores).join(" ") : datos.error), { codigo: r.status });
    return datos;
  }
  const porQue = (x) => (x.codigo ? x.message : "Sin conexión con la web. Se reintenta solo.");

  async function actualizar() {
    try {
      const d = await pedir();
      desfase = Date.parse(d.ahora) - Date.now();
      const nuevos = d.avisos.filter((a) => !oidos.has(a.id));
      for (const a of nuevos) oidos.add(a.id);
      if (nuevos.length && !primera) escribe("\x07");
      primera = false;
      Object.assign(e, { datos: d, fallo: "", codigo: 0, visto: Date.now() });
    } catch (x) {
      Object.assign(e, { fallo: porQue(x), codigo: x.codigo ?? 0 });
    }
    e.repo = repoDeGit(await promisify(execFile)("git", ["remote", "get-url", "origin"], { windowsHide: true }).then((r) => r.stdout, () => ""));
    dibuja();
  }

  /** Lee y envía lo que haya cambiado. Uno a la vez; si se apaga a medias, no sale nada más. */
  function consumo() {
    turno ??= (async () => {
      const vez = cambio, sigue = () => encendido(config) && config.avisado && vez === cambio && e.datos?.consumo.estado === "abierta";
      if (!sigue()) return;
      const di = (t) => {
        e.contando = t;
        dibuja();
      };
      try {
        if (!e.enviado) di("Leyendo los registros…");
        const leidas = await contar(e.datos.consumo.abre_at).catch(() => {
          throw Object.assign(new Error("No se ha podido leer el consumo. Se reintenta solo."), { codigo: -1 });
        });
        const filas = leidas.filter((f) => enviadas.get(claveDe(f)) !== JSON.stringify(f));
        for (let n = 0; n < filas.length; n += FILAS_POR_ENVIO) {
          if (!sigue()) return;
          const parte = filas.slice(n, n + FILAS_POR_ENVIO);
          await pedir("/consumo", { maquina: config.maquina, filas: parte });
          for (const f of parte) enviadas.set(claveDe(f), JSON.stringify(f));
        }
        e.enviado = Date.now();
        di("");
        if (filas.length) await actualizar();
      } catch (x) {
        di(x.codigo ? x.message : "Sin conexión. Se reintenta solo.");
      }
    })().finally(() => {
      turno = null;
      if (!encendido(config)) e.contando = "";
      dibuja();
    });
    return turno;
  }

  // Preguntas: se para el dibujo, se escribe como en cualquier terminal y se vuelve.
  async function preguntar(hacer) {
    preguntando = true;
    alaVista = 0;
    process.stdin.off("data", tecla);
    process.stdin.setRawMode(false);
    escribe("\x1b[H\x1b[2J\x1b[?7h\x1b[?25h");
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    rl.on("SIGINT", () => process.exit(0));
    rl.on("close", () => preguntando && process.exit(0));
    const linea = (t) => new Promise((r) => rl.question(t, (x) => r(x.trim())));
    /** Varios párrafos: acaba con una línea vacía. Si llega pegado, las vacías de en medio no cortan. */
    const parrafos = () =>
      new Promise((r) => {
        const lineas = [];
        let id;
        const una = (x) => {
          clearTimeout(id);
          lineas.push(x);
          if (!x.trim())
            id = setTimeout(() => {
              rl.off("line", una);
              r(lineas.join("\n").trim());
            }, 200);
        };
        rl.on("line", una);
      });
    const si = async (t, defecto = true) => {
      const x = (await linea(`${t} ${defecto ? "[S/n]" : "[s/N]"} `)).toLowerCase();
      return x ? /^(s|y)/.test(x) : defecto;
    };
    const di = (t = "") => console.log(envuelve(t, Math.min(process.stdout.columns ?? 80, 100) - 2).join("\n"));
    try {
      await hacer({ linea, parrafos, si, di });
    } finally {
      preguntando = false;
      rl.close();
      process.stdin.setRawMode(true);
      process.stdin.on("data", tecla);
      process.stdin.resume();
      escribe("\x1b[?25l\x1b[?7l\x1b[2J");
      dibuja();
    }
  }

  const pedirClave = async ({ linea, di }, motivo) => {
    if (motivo) di(motivo);
    di(`Pega tu clave. Se crea en ${config.direccion}/builder/terminal`);
    for (;;) {
      config.clave = (await linea("Clave: ")).replace(/\s/g, "");
      if (!/^[\w-]{43}$/.test(config.clave)) {
        di("Eso no es una clave: tiene 43 letras y números, sin espacios.");
        continue;
      }
      try {
        await pedir();
        // Otra clave es empezar de nuevo: puede que haya borrado lo enviado, y no debe volver a salir sin avisar.
        delete config.avisado;
        enviadas.clear();
        e.enviado = 0;
        return guardar();
      } catch (x) {
        di(x.codigo ? x.message : `No se ha podido conectar con ${config.direccion}. Prueba otra vez.`);
      }
    }
  };

  const enviar = async (ruta, cuerpo, bien) => {
    try {
      const r = await pedir(ruta, cuerpo);
      e.nota = bien(r);
      return true;
    } catch (x) {
      e.nota = x.codigo ? x.message : "Sin conexión: no se ha guardado.";
      return false;
    } finally {
      await actualizar();
    }
  };

  const CAMPOS = [["titulo", "Título"], ["demo", "Enlace a la demo"], ["video", "Enlace al vídeo"], ["descripcion", "Descripción"]];
  const ACCIONES = {
    q: () => process.exit(0),
    c: async () => {
      config.consumo = !encendido(config);
      cambio++;
      guardar();
      e.nota = config.consumo ? "" : "Apagado: no se envía nada. Lo que ya se haya enviado se borra en la web, en «Terminal».";
      // Si hay un envío a medias, para solo; no se le espera para poder seguir usando las teclas.
      if (turno) turno.then(consumo);
      else consumo();
    },
    k: async () => {
      await preguntar(pedirClave);
      cambio++;
      await actualizar();
      consumo();
    },
    t: () => preguntar(async ({ linea, si, di }) => {
      await actualizar();
      const tracks = e.datos.equipo?.tracks ?? [];
      if (!tracks.length) return void (e.nota = "Ahora no se puede elegir track.");
      di("Un track por equipo. Cualquiera puede cambiarlo hasta que se cierre la entrega. Al concluir el evento, la empresa del track podrá ver el perfil y el currículum de quien lo haya permitido; se cambia en la web, en «Inscripción».");
      tracks.forEach((x, n) => {
        di();
        console.log(`${negrita(`${n + 1}. ${x.titulo}`)}${x.empresa ? `  ${suave(x.empresa)}` : ""}${x.elegido ? "  (el vuestro)" : x.completo ? "  (completo)" : ""}`);
        if (x.reto) di(x.reto);
      });
      di();
      const x = tracks[(await linea("Número del track, o Intro para dejarlo como está: ")) - 1];
      if (!x || x.elegido) e.nota = "No has cambiado nada.";
      else if (x.completo) e.nota = `«${x.titulo}» está completo: ya no caben más equipos.`;
      else if (await si(`¿Elegir «${x.titulo}» para todo el equipo?`)) await enviar("/track", { track: x.id }, (r) => r.aviso);
    }),
    r: () => preguntar(async ({ si }) => {
      const { repo } = e;
      if (await si(`¿Añadir ${repo} a los repositorios de tu equipo?`))
        await enviar("/repositorios", { repositorio: `https://github.com/${repo}` }, (r) => (r.comprobado === false ? `${repo} añadido. GitHub no ha contestado: comprueba que es público.` : `${repo} añadido.`));
    }),
    p: () => preguntar(async ({ linea, parrafos, si, di }) => {
      await actualizar();
      const actual = e.datos.equipo?.proyecto;
      di("Tu proyecto. Intro deja cada cosa como está; un guion la vacía.");
      for (const [k, nombre] of CAMPOS) {
        const hay = borrador[k] ?? actual?.[k];
        di();
        if (hay) console.log(suave(`${borrador[k] !== undefined ? "Sin guardar" : "Ahora"}: ${hay.length > 300 ? `${limpio(hay).slice(0, 300)}…` : limpio(hay)}`));
        if (k === "descripcion") console.log(`${nombre}. Para acabar, deja una línea vacía:`);
        const x = k === "descripcion" ? await parrafos() : await linea(`${nombre}: `);
        if (x) borrador[k] = x === "-" ? "" : x;
      }
      di();
      if (!Object.keys(borrador).length) e.nota = "No has cambiado nada.";
      else if (!(await si("¿Guardar?"))) e.nota = "No se ha guardado. Lo que has escrito sigue en [p] hasta que cierres.";
      else if (await enviar("/proyecto", { version: actual?.version ?? 0, ...borrador }, (r) => r.aviso)) borrador = {};
      else e.nota += " Lo que has escrito sigue en [p].";
    }),
    e: () => preguntar(async ({ si, di }) => {
      await actualizar();
      const q = e.datos.equipo, p = q?.proyecto;
      if (!p) return;
      di(`Vas a entregar «${p.titulo || "sin título"}» en nombre de ${q.nombre}, con ${q.repositorios.join(", ") || "ningún repositorio"}.`);
      if (Object.keys(borrador).length) di("Ojo: tienes cambios sin guardar en [p], y no van incluidos.");
      di("Podéis corregirlo hasta que se cierre la entrega.");
      if (await si("¿Entregar?", false)) await enviar("/proyecto", { version: p.version, entregar: true }, (r) => r.aviso);
    }),
  };
  let ocupado = true;
  async function tecla(b) {
    const t = b.toString().toLowerCase();
    if (t === "\x03") process.exit(0);
    if (ocupado || !teclas(e).some(([k]) => k === t)) return;
    ocupado = true;
    e.nota = "";
    try {
      await ACCIONES[t]();
    } finally {
      ocupado = false;
      dibuja();
    }
  }

  entra();
  process.stdin.setRawMode(true);
  process.stdin.on("data", tecla);
  const { columns, rows } = process.stdout;
  if (columns > ANCHO_LOGO + 1 && rows >= 32 && !process.env.NO_COLOR)
    for (let n = 0; n <= 27; n++) {
      escribe(`\x1b[H${logo(n / 27).map((x) => ` ${x}\x1b[K`).join("\r\n")}`);
      await espera(33);
    }
  await actualizar();
  if (!config.clave || e.codigo === 401) await preguntar((p) => pedirClave(p, config.clave && e.fallo)).then(actualizar);
  ocupado = false;
  process.stdout.on("resize", dibuja);
  setInterval(dibuja, 1000);
  setInterval(() => preguntando || actualizar(), CADA_MS);
  consumo();
  setInterval(consumo, ENVIO_MS);
}

await programa();
