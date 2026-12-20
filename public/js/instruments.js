// Multímetro: medição de resistência (ohmímetro) sobre uma cópia do circuito sem alimentação.
import { Simulator } from './sim.js';

/** Resistência entre dois furos com o circuito desligado. Devolve ohms (Infinity = OL). */
export function medirResistencia(circuit, holeA, holeB) {
  const net = circuit.resolver(); const a = net(holeA), b = net(holeB);
  if (a === b) return 0;
  const nl = circuit.toNetlist({ clone: true });
  const elements = nl.elements.filter(e => e.type !== 'V');
  const vt = 0.2, rint = 1e-3;
  elements.push({ id: '__ohm', type: 'V', nodes: [a, b], params: { v: vt, rint, imax: 1e9 } });
  const sim = new Simulator({ ground: b, elements });
  for (let k = 0; k < 6; k++) sim.step(1e-3);
  const i = sim.result().parts.__ohm.i;
  if (!(i > vt / 40e6)) return Infinity;
  return Math.max(0, vt / i - rint);
}

export function fmtOhm(r) {
  if (!Number.isFinite(r) || r > 40e6) return 'OL';
  if (r >= 1e6) return `${(r / 1e6).toFixed(2)} MΩ`;
  if (r >= 1e3) return `${(r / 1e3).toFixed(2)} kΩ`;
  return `${r.toFixed(r < 10 ? 2 : 1)} Ω`;
}
