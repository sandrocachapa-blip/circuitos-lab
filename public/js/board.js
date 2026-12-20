// Geometria e ligações internas de uma breadboard de 830 pontos (63 colunas, a–j, 4 calhas).
// Unidade = 1 passo (2,54 mm). x = coluna - 32; z = posição transversal.

export const COLS = 63;
export const ROWS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
const ROW_Z = { a: -5.5, b: -4.5, c: -3.5, d: -2.5, e: -1.5, f: 1.5, g: 2.5, h: 3.5, i: 4.5, j: 5.5 };
export const RAILS = {
  tp: { z: -9.0, nome: 'Calha superior +', sinal: '+' },
  tn: { z: -8.0, nome: 'Calha superior −', sinal: '-' },
  bn: { z: 8.0, nome: 'Calha inferior −', sinal: '-' },
  bp: { z: 9.0, nome: 'Calha inferior +', sinal: '+' },
};
export const BOARD = { width: 66, depth: 20.6, height: 0.9 };

export const RAIL_COLS = [];
for (let c = 3; c <= 61; c++) if ((c - 3) % 6 < 5) RAIL_COLS.push(c);

export const HOLES = [];
const byId = new Map();
function add(h) { HOLES.push(h); byId.set(h.id, h); }
for (let c = 1; c <= COLS; c++) for (const r of ROWS) add({ id: `${r}${c}`, row: r, col: c, x: c - 32, z: ROW_Z[r], rail: null });
for (const [k, info] of Object.entries(RAILS)) for (const c of RAIL_COLS) add({ id: `${k}${c}`, row: k, col: c, x: c - 32, z: info.z, rail: k });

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
