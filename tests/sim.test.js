import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simulate, Simulator } from '../public/js/sim.js';

const fonte = (v = 5) => ({ id: 'V1', type: 'V', nodes: ['vcc', '0'], params: { v } });

test('divisor 1k/1k a 5V dá 2,5V', () => {
  const r = simulate({ ground: '0', elements: [fonte(),
    { id: 'R1', type: 'R', nodes: ['vcc', 'm'], params: { r: 1000 } },
    { id: 'R2', type: 'R', nodes: ['m', '0'], params: { r: 1000 } }] }, { tEnd: 0.01 });
  assert.ok(Math.abs(r.nodeV.m - 2.5) < 0.01, `m=${r.nodeV.m}`);
});

test('LED verde + 1K a 5V acende com ~3mA', () => {
  const r = simulate({ ground: '0', elements: [fonte(),
    { id: 'R1', type: 'R', nodes: ['vcc', 'a'], params: { r: 1000 } },
    { id: 'D1', type: 'LED', nodes: ['a', '0'], params: { cor: 'verde' } }] }, { tEnd: 0.01 });
  const d = r.parts.D1;
  assert.ok(d.i > 0.0025 && d.i < 0.0035, `i=${d.i}`);
  assert.equal(d.estado, 'aceso');
});

test('LED invertido não acende', () => {
  const r = simulate({ ground: '0', elements: [fonte(),
    { id: 'R1', type: 'R', nodes: ['vcc', 'a'], params: { r: 1000 } },
    { id: 'D1', type: 'LED', nodes: ['0', 'a'], params: { cor: 'verde' } }] }, { tEnd: 0.01 });
  assert.ok(Math.abs(r.parts.D1.i) < 1e-6);
  assert.equal(r.parts.D1.estado, 'apagado');
});

test('LED sem resistência a 5V queima', () => {
  const r = simulate({ ground: '0', elements: [fonte(),
    { id: 'D1', type: 'LED', nodes: ['vcc', '0'], params: { cor: 'vermelho' } }] }, { tEnd: 0.01 });
  assert.equal(r.parts.D1.estado, 'queimado');
});

test('RC 10k/100µF a t=1s carrega ~63%', () => {
  const r = simulate({ ground: '0', elements: [fonte(),
    { id: 'R1', type: 'R', nodes: ['vcc', 'c'], params: { r: 10000 } },
    { id: 'C1', type: 'C', nodes: ['c', '0'], params: { c: 100e-6, polar: true } }] }, { tEnd: 1, dt: 1e-3 });
  assert.ok(Math.abs(r.nodeV.c - 0.632 * 5) < 0.25, `c=${r.nodeV.c}`);
});

test('circuito aberto converge com corrente zero', () => {
  const r = simulate({ ground: '0', elements: [fonte(),
    { id: 'R1', type: 'R', nodes: ['vcc', 'x'], params: { r: 1000 } }] }, { tEnd: 0.01 });
  assert.ok(Math.abs(r.parts.R1.i) < 1e-6);
  assert.ok(Number.isFinite(r.nodeV.x));
});

test('curto-circuito na fonte é detetado sem NaN', () => {
  const r = simulate({ ground: '0', elements: [fonte(),
    { id: 'W1', type: 'R', nodes: ['vcc', '0'], params: { r: 0.01 } }] }, { tEnd: 0.01 });
  assert.equal(r.curto, true);
  assert.ok(Number.isFinite(r.nodeV.vcc));
});

test('NPN como interruptor acende LED no coletor', () => {
  const r = simulate({ ground: '0', elements: [fonte(),
    { id: 'RB', type: 'R', nodes: ['vcc', 'b'], params: { r: 10000 } },
    { id: 'RC', type: 'R', nodes: ['vcc', 'a'], params: { r: 1000 } },
    { id: 'D1', type: 'LED', nodes: ['a', 'c'], params: { cor: 'vermelho' } },
    { id: 'Q1', type: 'NPN', nodes: ['c', 'b', '0'], params: {} }] }, { tEnd: 0.01 });
  assert.equal(r.parts.D1.estado, 'aceso');
  // sem base -> apagado
  const r2 = simulate({ ground: '0', elements: [fonte(),
    { id: 'RC', type: 'R', nodes: ['vcc', 'a'], params: { r: 1000 } },
    { id: 'D1', type: 'LED', nodes: ['a', 'c'], params: { cor: 'vermelho' } },
    { id: 'Q1', type: 'NPN', nodes: ['c', 'b', '0'], params: {} }] }, { tEnd: 0.01 });
  assert.equal(r2.parts.D1.estado, 'apagado');
});

test('555 astável faz piscar um LED', () => {
  // pinos: 1 GND,2 TRIG,3 OUT,4 RST,5 CTRL,6 THR,7 DIS,8 VCC
  const net = { ground: '0', elements: [fonte(),
    { id: 'U1', type: 'NE555', nodes: ['0', 'cap', 'out', 'vcc', 'ctl', 'cap', 'dis', 'vcc'], params: {} },
    { id: 'R1', type: 'R', nodes: ['vcc', 'dis'], params: { r: 1000 } },
    { id: 'R2', type: 'R', nodes: ['dis', 'cap'], params: { r: 10000 } },
    { id: 'C1', type: 'C', nodes: ['cap', '0'], params: { c: 100e-6, polar: true } },
    { id: 'R3', type: 'R', nodes: ['out', 'a'], params: { r: 1000 } },
    { id: 'D1', type: 'LED', nodes: ['a', '0'], params: { cor: 'verde' } }] };
  const sim = new Simulator(net);
  let last = null, trans = 0;
  for (let k = 0; k < 2500; k++) {
    sim.step(2e-3);
    const e = sim.result().parts.D1.estado;
    if (last && e !== last) trans++;
    last = e;
  }
  assert.ok(trans >= 3, `transições=${trans}`);
});

test('CD4017 avança com o relógio', () => {
  const sim = new Simulator({ ground: '0', elements: [fonte(),
    { id: 'CK', type: 'V', nodes: ['clk', '0'], params: { v: 0 } },
    { id: 'U2', type: 'CD4017', nodes: ['q5','q1','q0','q2','q6','q7','q3','0','q8','q4','q9','co','0','clk','0','vcc'], params: {} }] });
  const clk = sim.elements.find(e => e.id === 'CK');
  for (let k = 0; k < 3; k++) {
    clk.params.v = 5; sim.step(1e-3); clk.params.v = 0; sim.step(1e-3);
  }
  assert.equal(sim.result().parts.U2.contagem, 3);
  assert.ok(sim.result().nodeV.q3 > 4);
});
