// El rótulo. R es la letra, S su sombra y T otra tramada detrás

export const estilo = (codigo) => (t) => `\x1b[${codigo}m${t}\x1b[0m`;
export const malva = estilo("38;5;182");

const LOGO = `RRRR.RRRR.....R.......RRRR.R.RRRR.RRR...RRRR.RRR...RRRR.R..RRRRR..RRR.....RRRR
.RRSSTRRSST...RRT....RRSSSRRSTRRSSTRSST..RRSSTRSSTRRSSSRRSR.SSRRST.RRST...RRRSS
.RRSTTRRSTT..RRRST..RRSSTTTRSTRRSTR.STT..RRSTTRSTRRSSTTTRSTSTTRRST.RRRT..R.RRST
.RRST.RRST...RSRRT..RRSTT...STRRSR.STT...RRST.RSTRRSTT...ST.TRRSST.RSRRT.RSRRST
.RRRRRRRST..R.SRRST.RRST.....TRRRTSTT....RRST.RSTRRST.....T.RRRSTT.RSRRSR.SRRST
.RRSSSRRST..RSTRRST.RRST......RRRRTT.....RRST.RSTRRST........SRRT..RSTRRRSTRRST
.RRSTTRRST..RRRRRRT.RRST......RRSRRT.....RRST.RSTRRST.........TRRT.RSTRRSSTRRST
.RRST.RRST.R.SSSRRSTRRST...R..RRSRRST....RRST.RSTRRST...R......RRSTRST.SSTTRRST
.RRST.RRST.RSTTTRRST.RRT..RRSTRRSTRRT.....RRTR.ST.RRT..RRSR...RRSSTRST..TT.RRST
RRRRTRRRRTRRRT.RRRRT..RRRRRSSRRRRTRRRT.....RRTSTT..RRRRRSSTRRRRSSTRRRT....RRRRT
.SSSSTSSSSTSSST.SSSST..SSSSSTTSSSSTSSST.....SSTT....SSSSSTT.SSSSTT.SSST....SSSS
..TTTT.TTTT.TTT..TTTT...TTTTT..TTTT.TTT......TT......TTTTT...TTTT...TTT.....TTT`.split("\n");
export const ANCHO_LOGO = 79, PIE = 37;

/** `avance`, de 0 a 1: cuánto lleva entintado, de izquierda a derecha. La letra va en el color del texto, para fondos claros y oscuros. */
export function logo(avance = 2) {
  const lineas = [];
  for (let y = 0; y < LOGO.length; y += 2) {
    const trama = { 6: "▓", 8: "▒" }[y];
    lineas.push(Array.from({ length: ANCHO_LOGO }, (_, x) => {
      const [a, b] = [LOGO[y][x] ?? ".", LOGO[y + 1][x] ?? "."], letra = a === "R" || b === "R";
      const tinta = Math.floor((avance * 1.25 - x / ANCHO_LOGO) * 20);
      if (tinta < 4) return letra ? " ░▒▓"[Math.max(tinta, 0)] : " ";
      if (!letra && !(a + b).includes("S")) return a + b === ".." ? " " : estilo("38;5;96")("░");
      if (a + b === "RR") return trama ? estilo("48;5;182")(trama) : "█";
      if (a === "S" && b === "S") return estilo("38;5;96")("█");
      if (letra) return estilo((a + b).includes("S") ? "48;5;96" : 0)(a === "R" ? "▀" : "▄");
      return estilo("38;5;96")(a === "S" ? "▀" : "▄");
    }).join(""));
  }
  const canto = `░▒▓${"▌".repeat(PIE - 3)}`;
  return [...lineas, `${malva(canto)} ’27 ${malva([...canto].reverse().join(""))}`];
}
