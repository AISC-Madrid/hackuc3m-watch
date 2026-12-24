#!/usr/bin/env node
// HackUC3M Watch: la web interna en tu terminal.
//   hackuc3m-watch https://la-direccion-de-la-web
// Con HACKUC3M_CONSUMO=0 delante, arranca con el consumo apagado.
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { CARPETA, claveDe, contar, subidas } from "./consumo.mjs";
import { campo, campoVivo, mete, pincha, pulsa } from "./dialogo.mjs";
import { claveDeSuceso, encendido, ORDEN, pintar, porQueNo, QUE_SE_ENVIA, repoDeGit, teclas } from "./pantalla.mjs";
import { lector, limpio, limpioParrafos, negrita, suave } from "./terminal.mjs";

const CONFIG = join(CARPETA, "config.json");
const CADA_MS = 60_000, LEE_MS = 30_000, ENVIO_MS = 120_000, SUENA_MS = 60_000, RECIENTES_MAX = 30, FILAS_POR_ENVIO = 400;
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

  const e = { config, datos: null, fallo: "", codigo: 0, visto: 0, repo: "", nota: "", contando: "", enviado: 0, leido: 0, foco: "", ampliado: false, scroll: {}, dialogo: null, abierto: Date.now(), cada: LEE_MS, mias: {}, recientes: [], frescos: new Map() };
  const oidos = new Set(), enviadas = new Map();
  let desfase = 0, primera = true, borrador = {}, turno = null, cambio = 0, leidasAntes = null, visto = { zonas: [], paneles: ORDEN, max: 80 }, pintadas = [], luego = null;
  const { env, stdin, stdout } = process, idioma = env.LC_ALL || env.LC_CTYPE || env.LANG || "";
  const modo = { color: !env.NO_COLOR, millones: stdout.getColorDepth() >= 24, basico: env.TERM === "linux" || (process.platform !== "win32" && !!idioma && !/utf-?8/i.test(idioma)) };
  const escribe = (t) => stdout.write(t);
  // Pantalla aparte, sin partir líneas, con el ratón y con lo pegado marcado. Al salir, por donde sea, todo como estaba.
  const entra = () => escribe("\x1b[?1049h\x1b[?25l\x1b[?7l\x1b[?1000h\x1b[?1006h\x1b[?2004h\x1b[22;0t\x1b]0;HackUC3M Watch\x07");
  process.on("exit", () => escribe("\x1b[?2026l\x1b[?2004l\x1b[?1006l\x1b[?1000l\x1b[23;0t\x1b[0m\x1b[?7h\x1b[?25h\x1b[?1049l"));
  for (const s of ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"]) process.on(s, () => process.exit(0));
  process.on("uncaughtException", (x) => {
    process.on("exit", () => console.error(x));
    process.exit(1);
  });
  function dibuja() {
    clearImmediate(luego);
    luego = null;
    const columns = stdout.columns || 80, rows = stdout.rows || 24;
    e.reloj = Date.now();
    e.sinGuardar = Object.keys(borrador).length > 0;
    const p = pintar(e, columns, rows, Date.now() + desfase, modo);
    // Solo las líneas que cambian, y de una vez: sin parpadeo. Si cambia el tamaño, todas.
    const todas = visto.columns !== columns || visto.rows !== rows;
    const nuevas = p.lineas.map((x, n) => (todas || x !== pintadas[n] ? `\x1b[${n + 1};1H${x}` : "")).join("");
    escribe(`\x1b[?2026h\x1b[?25l${nuevas}${p.cursor ? `\x1b[${p.cursor.y + 1};${p.cursor.x + 1}H\x1b[?25h` : ""}\x1b[?2026l`);
    pintadas = p.lineas;
    visto = { ...p, columns, rows };
    e.scroll = p.scroll;
    if (e.dialogo) e.dialogo.scroll = p.scroll.dialogo;
  }
  const pronto = () => (luego ??= setImmediate(dibuja));

  async function pedir(ruta = "", cuerpo, clave = config.clave) {
    const r = await fetch(`${config.direccion}/terminal${ruta}`, {
      method: cuerpo ? "POST" : "GET",
      headers: { Authorization: `Bearer ${clave}`, "Content-Type": "application/json" },
      body: cuerpo && JSON.stringify(cuerpo),
      redirect: "error",
      signal: AbortSignal.timeout(20_000),
    });
    const datos = JSON.parse(await r.text(), (k, v) => (typeof v === "string" ? (k === "descripcion" ? limpioParrafos : limpio)(v) : v));
    if (!r.ok) throw Object.assign(new Error(datos.errores ? Object.values(datos.errores).join(" ") : datos.error), { codigo: r.status });
    return datos;
  }
  const porQue = (x) => (x.codigo ? x.message : "Sin conexión con la web. Se reintenta solo.");

  async function actualizar() {
    if (!config.clave) return dibuja();
    try {
      const d = await pedir();
      desfase = Date.parse(d.ahora) - Date.now();
      const nuevos = d.avisos.filter((a) => !oidos.has(a.id));
      for (const a of nuevos) oidos.add(a.id);
      if (nuevos.length && !primera) escribe("\x07");
      if (nuevos.length && !primera) e.suena = Date.now() + desfase + SUENA_MS;
      // Lo que no estaba la vez anterior se ilumina unos segundos.
      const sucesos = (x) => (x?.actividad ?? x?.equipo?.actividad?.ultimos ?? []).map(claveDeSuceso), antes = new Set(sucesos(e.datos));
      if (e.datos) for (const k of sucesos(d)) if (!antes.has(k)) e.frescos.set(k, Date.now());
      primera = false;
      Object.assign(e, { datos: d, fallo: "", codigo: 0, visto: Date.now() });
    } catch (x) {
      Object.assign(e, { fallo: porQue(x), codigo: x.codigo ?? 0 });
    }
    e.repo = repoDeGit(await promisify(execFile)("git", ["remote", "get-url", "origin"], { windowsHide: true }).then((r) => r.stdout, () => ""));
    dibuja();
  }

  /** Lo de este ordenador, para enseñarlo: cuánto lleva cada herramienta, y lo que ha subido desde la lectura anterior. La primera no cuenta como nueva. */
  function apunta(leidas) {
    const ya = Date.now(), nuevas = leidasAntes ? subidas(leidasAntes, leidas) : [], mias = {};
    for (const f of leidas) {
      const x = (mias[f.herramienta] ??= { n: 0, cache: 0, peticiones: 0, horas: {}, hora: "", sube: e.mias[f.herramienta]?.sube ?? 0 });
      if (f.tipo === "dia") {
        x.n += f.entrada + f.salida + f.razonamiento;
        x.cache += f.cache_leida + f.cache_escrita;
        x.peticiones += f.peticiones;
      } else {
        x.horas[f.tramo] = (x.horas[f.tramo] ?? 0) + f.entrada + f.salida;
        if (f.tramo > x.hora) x.hora = f.tramo;
      }
    }
    for (const x of nuevas) mias[x.herramienta].sube = ya;
    e.mias = mias;
    e.recientes = [...nuevas.map((x) => ({ ...x, cuando: ya })), ...e.recientes].slice(0, RECIENTES_MAX);
    leidasAntes = leidas;
    e.leido = ya;
  }

  /** Lee y, con la fase abierta, envía lo que haya cambiado. Uno a la vez; si se apaga a medias, no sale nada más. */
  function consumo() {
    turno ??= (async () => {
      const vez = cambio, estado = () => e.datos?.consumo.estado, sigue = () => encendido(config) && vez === cambio && estado() && estado() !== "cerrada";
      if (!sigue()) return;
      const di = (t, gira = "") => {
        Object.assign(e, { contando: t, gira });
        dibuja();
      };
      const giros = setInterval(dibuja, 120);
      try {
        di(e.leido ? "" : "Leyendo tus registros…", "leyendo tus registros");
        // Antes de que se abra, lo de hoy.
        const { abre_at } = e.datos.consumo, leidas = await contar(estado() === "abierta" && abre_at ? abre_at : new Date(new Date().setHours(0, 0, 0, 0)).toISOString()).catch(() => {
          throw Object.assign(new Error("No se ha podido leer el consumo. Se reintenta solo."), { codigo: -1 });
        });
        if (!sigue()) return;
        apunta(leidas);
        // Leer es rápido y se ve al momento; enviar, más de tarde en tarde.
        if (estado() !== "abierta" || Date.now() - e.enviado < ENVIO_MS - LEE_MS / 2) return di("");
        di("", "enviando");
        const filas = leidas.filter((f) => enviadas.get(claveDe(f)) !== JSON.stringify(f));
        for (let n = 0; n < filas.length; n += FILAS_POR_ENVIO) {
          if (!sigue() || estado() !== "abierta") return;
          const parte = filas.slice(n, n + FILAS_POR_ENVIO);
          await pedir("/consumo", { maquina: config.maquina, filas: parte });
          for (const f of parte) enviadas.set(claveDe(f), JSON.stringify(f));
        }
        e.enviado = Date.now();
        di("");
        if (filas.length) await actualizar();
      } catch (x) {
        di(x.codigo ? x.message : "Sin conexión. Se reintenta solo.");
      } finally {
        clearInterval(giros);
        e.gira = "";
      }
    })().finally(() => {
      turno = null;
      if (!encendido(config)) e.contando = "";
      dibuja();
    });
    return turno;
  }

  /** Abre un cuadro y espera a lo que se elija: el valor del botón, o nulo si se cancela. */
  const abrir = (d) => new Promise((r) => {
    e.dialogo = { foco: 0, scroll: 0, sigue: true, ...d, cierra: r };
    pronto();
  });
  const cierra = (r) => {
    if (!r) return;
    const { cierra } = e.dialogo;
    e.dialogo = null;
    cierra(r.valor);
  };
  const confirma = (titulo, texto, si, no = "Cancelar", foco = 0) =>
    abrir({ titulo, texto, botones: [[si, true, "s"], [no, null, "n"]], foco, ayuda: "← → cambia · Intro elige · Esc cancela" });

  /** Pregunta antes de salir, esté abierto lo que esté: si se queda, vuelve a lo de antes. Con Ctrl+C otra vez, sale. */
  async function salir() {
    if (e.dialogo?.salir) process.exit(0);
    const antes = e.dialogo, escrito = antes?.campos || Object.keys(borrador).length;
    const si = await abrir({
      salir: true, titulo: "¿Seguro que quieres salir?", foco: 1, botones: [["Salir", true, "s"], ["Quedarme", null, "n"]], ayuda: "s sale · n se queda · Ctrl+C otra vez sale",
      texto: [escrito ? ["Lo que hayas escrito sin guardar se pierde.", negrita] : "Con esto cerrado no te sonarán los avisos."],
    });
    if (si) process.exit(0);
    e.dialogo ??= antes;
    pronto();
  }

  /** Devuelve si hay clave nueva. */
  async function pedirClave(error = "") {
    const c = campo("clave", "Clave", "", { oculto: true, pista: (v) => `${v.replace(/\s/g, "").length} de 43` });
    for (;;) {
      const si = await abrir({ titulo: "Tu clave", texto: ["Pega tu clave. Se crea en esta página:", [`${config.direccion}/builder/terminal`, negrita]], campos: [c], botones: [["Entrar", true], config.clave ? ["Cancelar", null] : ["Salir", "sale"]], error, ayuda: "Intro entra · Esc cierra" });
      if (si === "sale") process.exit(0);
      if (!si) return false;
      const clave = c.valor.replace(/\s/g, "");
      if (!/^[\w-]{43}$/.test(clave)) {
        error = "Eso no es una clave: tiene 43 letras y números, sin espacios.";
        continue;
      }
      e.nota = "Comprobando la clave…";
      pronto();
      try {
        await pedir("", undefined, clave);
        config.clave = clave;
        cambio++;
        enviadas.clear();
        e.enviado = 0;
        guardar();
        return true;
      } catch (x) {
        error = x.codigo ? x.message : `No se ha podido conectar con ${config.direccion}. Prueba otra vez.`;
      } finally {
        e.nota = "";
      }
    }
  }

  const enviar = async (ruta, cuerpo, bien) => {
    e.nota = "Guardando…";
    pronto();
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

  const cuantas = (max) => (v) => `${v.length} de ${max}`;
  const CAMPOS = [["titulo", "Título", { pista: cuantas(80) }], ["demo", "Enlace a la demo"], ["video", "Enlace al vídeo"], ["descripcion", "Descripción", { varias: true, pista: cuantas(2000) }]];
  const ACCIONES = {
    q: salir,
    "?": async () => {
      const f = (t, x) => `${negrita(t.padEnd(13))}${x}`;
      await abrir({
        titulo: "Ayuda",
        lineas: [
          ...teclas(e).map(([t, x]) => f(t, x)), "",
          f("Tab o 1 a 6", "Ir a un panel"), f("↑ ↓", "Desplazarlo"), f("Intro", "Ampliarlo o reducirlo"), "",
          suave("Con el ratón"),
          "Pincha en un panel o en una tecla.", "La rueda desplaza lo que señales.", "Para copiar texto, selecciónalo con", "Mayús pulsada (en Mac, Opción o Fn).",
        ],
        texto: [["El consumo de IA", suave], ...QUE_SE_ENVIA, "«Tú», «Estado» y «Última» salen de este ordenador."],
        ancho: 60, botones: [["Cerrar", null, "?"]], ayuda: "↑ ↓ desplaza · Esc cierra",
      });
    },
    c: async () => {
      config.consumo = !encendido(config);
      cambio++;
      guardar();
      Object.assign(e, { mias: {}, leido: 0 });
      leidasAntes = null;
      e.nota = config.consumo ? "" : "Apagado: no se envía nada. Lo que ya se haya enviado se borra en la web, en «Terminal».";
      // Si hay un envío a medias, para solo; no se le espera para poder seguir usando las teclas.
      if (turno) turno.then(consumo);
      else consumo();
    },
    k: async () => {
      if (!(await pedirClave())) return;
      await actualizar();
      consumo();
    },
    t: async () => {
      await actualizar();
      const tracks = e.datos.equipo?.tracks ?? [];
      if (!tracks.length) return void (e.nota = "Ahora no se puede elegir track.");
      const d = {
        titulo: "Track", sel: Math.max(0, tracks.findIndex((x) => x.elegido)), ayuda: "↑ ↓ elige · Intro sigue · Esc cancela",
        opciones: tracks.map((x) => ({ titulo: `${x.titulo}${x.elegido ? "  (el vuestro)" : x.completo ? "  (completo)" : ""}`, nota: x.empresa ?? "", detalle: x.reto ?? "" })),
        botones: [["Elegir", true], ["Cancelar", null]],
      };
      for (;;) {
        // El mismo cuadro: si se vuelve atrás, sigue donde estaba.
        const si = await new Promise((r) => {
          e.dialogo = Object.assign(d, { foco: 0, scroll: d.scroll ?? 0, sigue: true, cierra: r });
          pronto();
        });
        const x = tracks[d.sel];
        if (!si || x.elegido) return void (e.nota = "No has cambiado nada.");
        if (x.completo) d.error = `«${x.titulo}» está completo: ya no caben más equipos.`;
        else if (await confirma(`¿Elegir «${x.titulo}»?`, ["Un track por equipo. Cualquiera puede cambiarlo hasta que se cierre la entrega.", "Al concluir el evento, la empresa del track podrá ver el perfil y el currículum de quien lo haya permitido; se cambia en la web, en «Inscripción»."], "Elegir para todo el equipo", "Volver"))
          return void (await enviar("/track", { track: x.id }, (r) => r.aviso));
      }
    },
    r: async () => {
      const { repo } = e;
      if (await confirma("Añadir repositorio", [`¿Añadir ${repo} a los repositorios de tu equipo?`], "Añadir"))
        await enviar("/repositorios", { repositorio: `https://github.com/${repo}` }, (r) => (r.comprobado === false ? `${repo} añadido. GitHub no ha contestado: comprueba que es público.` : `${repo} añadido.`));
    },
    p: async () => {
      await actualizar();
      for (let error = "", foco = 0; ; ) {
        const actual = e.datos.equipo?.proyecto, hay = Object.keys(borrador).length;
        const d = {
          titulo: "Proyecto", ancho: 84, error, foco, ayuda: "Tab sigue · Ctrl+S guarda · Esc cierra",
          texto: hay ? [["Lo que escribiste sigue aquí, sin guardar.", suave]] : [],
          campos: CAMPOS.map(([k, nombre, mas]) => campo(k, nombre, borrador[k] ?? actual?.[k] ?? "", mas)),
          botones: [["Guardar", "guarda"], ["Cerrar", null], ...(hay ? [["Descartar lo escrito", "tira"]] : [])],
        };
        const que = await abrir(d);
        borrador = que === "tira" ? {} : Object.fromEntries(d.campos.filter((c) => c.valor.trim() !== (actual?.[c.k] ?? "").trim()).map((c) => [c.k, c.valor.trim()]));
        if (!Object.keys(borrador).length) return void (e.nota = que === "tira" ? "Descartado." : "No has cambiado nada.");
        if (!que) return void (e.nota = "No se ha guardado. Lo que has escrito sigue en [p] hasta que cierres.");
        if (await enviar("/proyecto", { version: actual?.version ?? 0, ...borrador }, (r) => r.aviso)) return void (borrador = {});
        // Se vuelve al cuadro con lo escrito y el motivo.
        error = e.nota;
        e.nota = "";
      }
    },
    e: async () => {
      await actualizar();
      const q = e.datos.equipo, p = q?.proyecto;
      if (!p) return;
      const texto = [`Vas a entregar «${p.titulo || "sin título"}» en nombre de ${q.nombre}, con ${q.repositorios.join(", ") || "ningún repositorio"}.`];
      if (Object.keys(borrador).length) texto.push(["Ojo: tienes cambios sin guardar en [p], y no van incluidos.", negrita]);
      if (await confirma("¿Entregar?", [...texto, "Podéis corregirlo hasta que se cierre la entrega."], "Entregar", "Todavía no", 1)) await enviar("/proyecto", { version: p.version, entregar: true }, (r) => r.aviso);
    },
  };

  let ocupado = true;
  async function accion(k) {
    if (ocupado) return;
    // La que ahora no sirve dice por qué.
    if (!teclas(e).some(([t]) => t === k)) return void (e.nota = porQueNo(e, k) || e.nota);
    ocupado = true;
    e.nota = "";
    try {
      await ACCIONES[k]();
    } finally {
      ocupado = false;
      pronto();
    }
  }
  const otroPanel = (n, l = visto.paneles) => (e.foco = l[(l.indexOf(visto.foco) + n + l.length) % l.length]);
  const desplaza = (id, n) => (e.scroll[id] = Math.max(0, (e.scroll[id] ?? 0) + n));
  function tecla(k) {
    if (k === "ctrl-c") return salir();
    if (k === "ctrl-l") return (visto.columns = 0);
    if (e.dialogo) return cierra(pulsa(e.dialogo, k, visto.max));
    const mueve = { arriba: -1, abajo: 1, "pagina-arriba": -5, "pagina-abajo": 5, inicio: -1e6, fin: 1e6 }[k];
    if (mueve) desplaza(visto.foco, mueve);
    else if (k === "tab" || k === "derecha") otroPanel(1);
    else if (k === "tab-atras" || k === "izquierda") otroPanel(-1);
    else if (k === "intro") e.ampliado = !e.ampliado;
    else if (k === "esc") e.ampliado = false;
    else if (/^[1-6]$/.test(k)) e.foco = [...ORDEN, "recientes"][k - 1];
    else accion(k.toLowerCase());
  }
  function raton({ raton: que, x, y }) {
    const z = visto.zonas.findLast((z) => x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h), d = e.dialogo;
    if (que !== "clic") {
      const n = que === "rueda-abajo" ? 3 : -3;
      if (d) Object.assign(d, { sigue: false, scroll: Math.max(0, d.scroll + n) });
      else if (z?.t === "panel") desplaza(z.v, n);
    } else if (d) cierra(pincha(d, z, x));
    else if (!z) return;
    else if (z.t === "panel") e.foco = z.v;
    else if (z.v === "Intro") {
      e.foco = z.id;
      tecla("intro");
    } else if (z.v === "↓") desplaza(z.id, 4);
    else if (z.v === "↑") e.scroll[z.id] = 0;
    else accion(z.v);
  }
  const lee = lector((x) => {
    if (x.tecla) tecla(x.tecla);
    else if (x.raton) raton(x);
    else if (e.dialogo && campoVivo(e.dialogo)) mete(campoVivo(e.dialogo), x.pega);
    pronto();
  });

  entra();
  stdin.setRawMode(true);
  stdin.on("data", lee);
  stdout.on("resize", dibuja);
  // El rótulo se entinta mientras llegan los datos.
  const leeYEnvia = () => {
    e.proxima = Date.now() + LEE_MS;
    consumo();
  };
  // Lo primero, los datos; con ellos, sin esperar a nada más, se lee y se envía.
  const llega = config.clave && actualizar().then(leeYEnvia);
  for (let n = 0; n <= 27; n++) {
    e.tinta = n / 27;
    dibuja();
    await espera(33);
  }
  delete e.tinta;
  await llega;
  if (!config.clave || e.codigo === 401) {
    if (!(await pedirClave(config.clave && e.fallo))) e.nota = "Falta tu clave. Pulsa [k] para ponerla.";
    await actualizar();
    leeYEnvia();
  }
  ocupado = false;
  setInterval(dibuja, 1000);
  setInterval(actualizar, CADA_MS);
  setInterval(leeYEnvia, LEE_MS);
}

await programa();
