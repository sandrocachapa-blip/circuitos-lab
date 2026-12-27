// Geometria e ligações internas de uma breadboard de 830 pontos (63 colunas, a–j, 4 calhas).
// Unidade = 1 passo (2,54 mm). x = coluna - 32; z = posição transversal.

export const BREADBOARDS = {
  inteira: { nome: 'Inteira (830 pontos)', cols: 63, rails: [3, 61] },
  meia: { nome: 'Meia (400 pontos)', cols: 30, rails: [2, 30] },
  mini: { nome: 'Mini (170 pontos)', cols: 17, rails: null },
};
export let TIPO = 'inteira';
export let COLS = 63;
export const ROWS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
export const ROW_Z = { a: -5.5, b: -4.5, c: -3.5, d: -2.5, e: -1.5, f: 1.5, g: 2.5, h: 3.5, i: 4.5, j: 5.5 };
export const RAILS = {
  tp: { z: -9.0, nome: 'Calha superior +', sinal: '+' },
  tn: { z: -8.0, nome: 'Calha superior −', sinal: '-' },
  bn: { z: 8.0, nome: 'Calha inferior −', sinal: '-' },
  bp: { z: 9.0, nome: 'Calha inferior +', sinal: '+' },
};
export const BOARD = { width: 66, depth: 20.6, height: 0.9, x0: 32 };
export const RAIL_COLS = [];
export const HOLES = [];
const byId = new Map();
function add(h) { HOLES.push(h); byId.set(h.id, h); }
const railCols = t => { const b = BREADBOARDS[t]; const out = []; if (b.rails) for (let c = b.rails[0]; c <= b.rails[1]; c++) if ((c - b.rails[0]) % 6 < 5) out.push(c); return out; };

/** Muda o tamanho da breadboard (refaz os furos). As peças guardam os mesmos nomes de furos (a1, tp3, …). */
export function setBoard(tipo = 'inteira') {
  if (!BREADBOARDS[tipo]) tipo = 'inteira';
  const b = BREADBOARDS[tipo]; TIPO = tipo; COLS = b.cols;
  const x0 = (b.cols + 1) / 2; BOARD.x0 = x0; BOARD.width = b.cols + 3; BOARD.depth = b.rails ? 20.6 : 13.4;
  HOLES.length = 0; byId.clear(); RAIL_COLS.length = 0; RAIL_COLS.push(...railCols(tipo));
  for (let c = 1; c <= COLS; c++) for (const r of ROWS) add({ id: `${r}${c}`, row: r, col: c, x: c - x0, z: ROW_Z[r], rail: null });
  if (b.rails) for (const [k, info] of Object.entries(RAILS)) for (const c of RAIL_COLS) add({ id: `${k}${c}`, row: k, col: c, x: c - x0, z: info.z, rail: k });
}
setBoard('inteira');

/** O furo existe numa breadboard deste tipo? (para saber se um circuito cabe antes de mudar de tamanho) */
export function cabeEm(tipo, id) {
  const b = BREADBOARDS[tipo]; const m = /^(tp|tn|bn|bp|[a-j])(\d+)$/.exec(id); if (!b || !m) return false;
  const c = +m[2]; if (m[1].length === 2) return railCols(tipo).includes(c); return c >= 1 && c <= b.cols;
}

export function hole(id) { return byId.get(id); }

export function holeAt(row, col) { return byId.get(`${row}${col}`); }

/** Rede interna da breadboard a que o furo pertence. */
export function netOf(id) {
  const h = byId.get(id);
  if (!h) return null;
  if (h.rail) return h.rail;
  return `c${h.col}${'abcde'.includes(h.row) ? 'T' : 'B'}`;
}

/** Furos que partilham a mesma rede interna (para realçar ao passar o cursor). */
export function holesInNet(net) { return HOLES.filter(h => netOf(h.id) === net); }

/** Furo mais próximo de (x, z), ou null se a mais de 0,5 passo. */
export function nearestHole(x, z) {
  let best = null, d = 0.5 * 0.5;
  for (const h of HOLES) { const dd = (h.x - x) ** 2 + (h.z - z) ** 2; if (dd < d) { d = dd; best = h; } }
  return best;
}

export function describeNet(net) {
  if (RAILS[net]) return RAILS[net].nome;
  const m = net.match(/^c(\d+)([TB])$/);
  return m ? `Coluna ${m[1]}, linhas ${m[2] === 'T' ? 'a–e' : 'f–j'}` : net;
}
