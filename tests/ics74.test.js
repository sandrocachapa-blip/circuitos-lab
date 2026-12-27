import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Simulator } from '../public/js/sim.js';
import { PARTS, PIN_NOMES, toElements, autoPins } from '../public/js/parts.js';

// Monta um CI com cada pino num nó próprio "p<k>"; entradas forçadas por fontes de tensão mutáveis.
function bancada(tipo, { vcc, gnd }, entradas) {
  const part = { id: 'U1', tipo, pins: [...Array(PARTS[tipo].pinos).keys()].map(k => `h${k}`), params: {} };
  const els = toElements(part, k => `p${k + 1}`);
  const src = {};
  const els2 = [...els, { id: 'VCC', type: 'V', nodes: [`p${vcc}`, `p${gnd}`], params: { v: 5 } }];
  for (const pin of entradas) { src[pin] = { id: `IN${pin}`, type: 'V', nodes: [`p${pin}`, `p${gnd}`], params: { v: 0 } }; els2.push(src[pin]); }
  const sim = new Simulator({ ground: `p${gnd}`, elements: els2 });
  const set = (pin, b) => { sim.elements.find(e => e.id === `IN${pin}`).p ? (sim.elements.find(e => e.id === `IN${pin}`).p.v = b ? 5 : 0) : (src[pin].params.v = b ? 5 : 0); };
  const run = () => { for (let i = 0; i < 3; i++) sim.step(1e-3); };
  const hi = pin => sim.voltage(`p${pin}`) > 2.5;
  return { sim, set, run, hi };
}
const pulso = (b, pin, nivelRepouso = false) => { b.set(pin, !nivelRepouso); b.run(); b.set(pin, nivelRepouso); b.run(); };

test('todos os 74xx novos existem, são DIP de 14/16 pinos e têm pinagem', () => {
  for (const t of ['hc00', 'hc02', 'hc04', 'hc07', 'hc08', 'hc10', 'hc11', 'hc14', 'hc20', 'hc21', 'hc27', 'hc30', 'hc32', 'hc7266', 'hc86', 'hc74', 'hc90', 'hc93', 'hc107', 'hc164', 'hc138', 'hc47']) {
    assert.ok(PARTS[t], t); assert.equal(PARTS[t].modo, 'dip');
    assert.equal(PIN_NOMES[t].length, PARTS[t].pinos, t);
    assert.ok(autoPins(t, 'e10').length === PARTS[t].pinos, t);
  }
  assert.equal(PARTS.hc00.pinos, 14);
  assert.match(PARTS.hc00.grupo, /^Integrados 74xx/);
});

test('7400: NAND com 14 pinos', () => {
  const b = bancada('hc00', { vcc: 14, gnd: 7 }, [1, 2]);
  for (const [a, c, y] of [[0, 0, 1], [0, 1, 1], [1, 0, 1], [1, 1, 0]]) { b.set(1, a); b.set(2, c); b.run(); assert.equal(b.hi(3), !!y, `${a}${c}`); }
});

test('7420 NAND4, 7421 AND4, 7430 NAND8, 7266 XNOR, 7407 buffer', () => {
  let b = bancada('hc20', { vcc: 14, gnd: 7 }, [1, 2, 4, 5]);
  b.run(); assert.equal(b.hi(6), true); [1, 2, 4, 5].forEach(p => b.set(p, 1)); b.run(); assert.equal(b.hi(6), false);
  b = bancada('hc21', { vcc: 14, gnd: 7 }, [1, 2, 4, 5]);
  b.run(); assert.equal(b.hi(6), false); [1, 2, 4, 5].forEach(p => b.set(p, 1)); b.run(); assert.equal(b.hi(6), true);
  b = bancada('hc30', { vcc: 14, gnd: 7 }, [1, 2, 3, 4, 5, 6, 11, 12]);
  [1, 2, 3, 4, 5, 6, 11].forEach(p => b.set(p, 1)); b.run(); assert.equal(b.hi(8), true); b.set(12, 1); b.run(); assert.equal(b.hi(8), false);
  b = bancada('hc7266', { vcc: 14, gnd: 7 }, [1, 2]);
  b.run(); assert.equal(b.hi(3), true); b.set(1, 1); b.run(); assert.equal(b.hi(3), false); b.set(2, 1); b.run(); assert.equal(b.hi(3), true);
  b = bancada('hc07', { vcc: 14, gnd: 7 }, [1]);
  b.run(); assert.equal(b.hi(2), false); b.set(1, 1); b.run(); assert.equal(b.hi(2), true);
});

test('7490: conta 0→9 e volta a 0 (QA ligado a CKB), VCC no pino 5', () => {
  // QA (12) ligado a CKB (1): o pino 1 é posto na mesma rede que o 12
  const lig = new Simulator({ ground: 'p10', elements: [
    ...toElements({ id: 'U1', tipo: 'hc90', pins: [...Array(14).keys()].map(k => `h${k}`), params: {} }, k => (k + 1 === 1 ? 'p12' : `p${k + 1}`)),
    { id: 'VCC', type: 'V', nodes: ['p5', 'p10'], params: { v: 5 } },
    { id: 'CK', type: 'V', nodes: ['p14', 'p10'], params: { v: 0 } },
    { id: 'R0', type: 'R', nodes: ['p2', 'p10'], params: { r: 100 } }, { id: 'R0b', type: 'R', nodes: ['p3', 'p10'], params: { r: 100 } },
    { id: 'R9', type: 'R', nodes: ['p6', 'p10'], params: { r: 100 } }, { id: 'R9b', type: 'R', nodes: ['p7', 'p10'], params: { r: 100 } }] });
  const ck = lig.elements.find(e => e.id === 'CK');
  const setCk = v => { (ck.p || ck.params || {}).v = v; if (ck.params) ck.params.v = v; };
  const val = () => (lig.voltage('p12') > 2.5 ? 1 : 0) + (lig.voltage('p9') > 2.5 ? 2 : 0) + (lig.voltage('p8') > 2.5 ? 4 : 0) + (lig.voltage('p11') > 2.5 ? 8 : 0);
  const run = () => { for (let i = 0; i < 4; i++) lig.step(1e-3); };
  run(); assert.equal(val(), 0);
  const vistos = [];
  for (let k = 0; k < 10; k++) { setCk(5); run(); setCk(0); run(); vistos.push(val()); }
  assert.deepEqual(vistos, [1, 2, 3, 4, 5, 6, 7, 8, 9, 0]);
});

test('74138: só a saída escolhida vai a 0', () => {
  const b = bancada('hc138', { vcc: 16, gnd: 8 }, [1, 2, 3, 4, 5, 6]);
  b.set(6, 1); b.set(1, 1); b.set(3, 1); b.run(); // 101 = 5 → Y5 (pino 10)
  assert.equal(b.hi(10), false);
  for (const p of [15, 14, 13, 12, 11, 9, 7]) assert.equal(b.hi(p), true, `pino ${p}`);
  b.set(6, 0); b.run(); assert.equal(b.hi(10), true);
});

test('74164: desloca um 1 para QA, QB…', () => {
  const b = bancada('hc164', { vcc: 14, gnd: 7 }, [1, 2, 8, 9]);
  b.set(9, 1); b.set(1, 1); b.set(2, 1); b.run();
  pulso(b, 8); assert.equal(b.hi(3), true); assert.equal(b.hi(4), false);
  b.set(1, 0); pulso(b, 8); assert.equal(b.hi(3), false); assert.equal(b.hi(4), true);
  b.set(9, 0); b.run(); assert.equal(b.hi(4), false);
});

test('74107: J=K=1 divide por 2 no flanco descendente', () => {
  const b = bancada('hc107', { vcc: 14, gnd: 7 }, [1, 4, 12, 13]);
  b.set(1, 1); b.set(4, 1); b.set(13, 1); b.run(); assert.equal(b.hi(3), false);
  b.set(12, 1); b.run(); assert.equal(b.hi(3), false); // subida não muda
  b.set(12, 0); b.run(); assert.equal(b.hi(3), true); assert.equal(b.hi(2), false);
  pulso(b, 12); assert.equal(b.hi(3), false);
});

test('7447: mostra 7 (segmentos a, b, c ligam ao −)', () => {
  const part = { id: 'U1', tipo: 'hc47', pins: [...Array(16).keys()].map(k => `h${k}`), params: {} };
  const els = [...toElements(part, k => `p${k + 1}`), { id: 'VCC', type: 'V', nodes: ['p16', 'p8'], params: { v: 5 } }];
  for (const p of [7, 1, 2, 3, 4, 5]) els.push({ id: `IN${p}`, type: 'V', nodes: [`p${p}`, 'p8'], params: { v: 5 } }); // A=B=C=1, D=0 → 7
  els.push({ id: 'IN6', type: 'V', nodes: ['p6', 'p8'], params: { v: 0 } });
  for (const p of [13, 12, 11, 10, 9, 15, 14]) els.push({ id: `R${p}`, type: 'R', nodes: ['p16', `p${p}`], params: { r: 1000 } });
  const sim = new Simulator({ ground: 'p8', elements: els }); for (let i = 0; i < 4; i++) sim.step(1e-3);
  const low = p => sim.voltage(`p${p}`) < 1;
  assert.deepEqual([13, 12, 11, 10, 9, 15, 14].map(low), [true, true, true, false, false, false, false]);
});
