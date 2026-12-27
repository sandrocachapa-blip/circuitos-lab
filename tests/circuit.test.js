import { test } from 'node:test';
import assert from 'node:assert/strict';
import { netOf, HOLES } from '../public/js/board.js';
import { Circuit } from '../public/js/circuit.js';
import { autoPins } from '../public/js/parts.js';
import { LESSONS } from '../public/js/lessons.js';

const L = id => LESSONS.find(l => l.id === id);

test('breadboard: colunas a–e ligadas, separadas de f–j, calhas contínuas', () => {
  assert.equal(netOf('a5'), netOf('e5'));
  assert.notEqual(netOf('e5'), netOf('f5'));
  assert.notEqual(netOf('a5'), netOf('a6'));
  assert.equal(netOf('tp3'), netOf('tp61'));
  assert.equal(HOLES.filter(h => !h.rail).length, 630);
  assert.equal(HOLES.filter(h => h.rail).length, 200);
});

test('furo ocupado é rejeitado; peça em curto na mesma fila também', () => {
  const c = new Circuit();
  assert.ok(c.add({ tipo: 'resistencia', pins: ['a10', 'a14'] }).ok);
  const r = c.add({ tipo: 'led', pins: ['a14', 'a18'] });
  assert.equal(r.ok, false);
  assert.match(r.erro, /ocupado/);
  assert.equal(c.add({ tipo: 'led', pins: ['b20', 'd20'] }).ok, false);
});

function circuitoLed({ resistencia = true } = {}) {
  const c = new Circuit();
  c.add({ tipo: 'fonte', pins: autoPins('fonte') });
  c.add({ tipo: 'jumper', pins: ['tp5', 'a10'] });
  if (resistencia) c.add({ tipo: 'resistencia', pins: ['b10', 'b14'] });
  else c.add({ tipo: 'jumper', pins: ['b10', 'b14'] });
  c.add({ tipo: 'led', pins: ['c14', 'c18'] });
  c.add({ tipo: 'jumper', pins: ['d18', 'tn19'] });
  return c;
}

test('lição 1 aceita LED com 1K e lição 2 com LED sem resistência', () => {
  assert.equal(L('l1-led').verificar(circuitoLed()).ok, true);
  assert.equal(L('l1-led').verificar(circuitoLed({ resistencia: false })).ok, false);
  assert.equal(L('l2-queimar').verificar(circuitoLed({ resistencia: false })).ok, true);
});

test('verificação não altera o circuito real (LED não fica queimado)', () => {
  const c = circuitoLed({ resistencia: false });
  L('l2-queimar').verificar(c);
  assert.ok(!c.parts.find(p => p.tipo === 'led').params.queimado);
});

test('lição 8: 555 astável completo pisca', () => {
  const c = new Circuit();
  c.add({ tipo: 'fonte', pins: autoPins('fonte') });
  assert.ok(c.add({ tipo: 'ne555', pins: autoPins('ne555', 'e20') }).ok);
  const add = (tipo, pins, params) => assert.ok(c.add({ tipo, pins, params }).ok, `${tipo} ${pins}`);
  add('jumper', ['j20', 'bp21']);     // pino 8 -> +
  add('jumper', ['a23', 'tp23']);     // pino 4 -> +
  add('jumper', ['a20', 'tn21']);     // pino 1 -> −
  add('resistencia', ['h21', 'bp27'], { r: 1000 });   // R1
  add('resistencia', ['i21', 'i22'], { r: 10000 });   // R2
  add('jumper', ['j22', 'b21']);      // 6 -> 2
  add('eletrolitico', ['c21', 'tn22'], { c: 100e-6 });
  add('resistencia', ['b22', 'b30'], { r: 1000 });
  add('led', ['a30', 'a32']);
  add('jumper', ['b32', 'tn33']);
  const r = L('l15-555').verificar(c);
  assert.equal(r.ok, true, r.msg);
});

test('serialização ida e volta', () => {
  const c = circuitoLed();
  const c2 = Circuit.load(JSON.parse(JSON.stringify(c.serialize())));
  assert.equal(c2.parts.length, c.parts.length);
  assert.equal(L('l1-led').verificar(c2).ok, true);
});

import { SOLUCOES } from '../public/js/lessons.js';
for (const lesson of LESSONS) {
  test(`solução da ${lesson.titulo} passa na verificação`, () => {
    const c = new Circuit();
    c.add({ tipo: 'fonte', pins: autoPins('fonte') });
    for (const [tipo, pins, params] of SOLUCOES[lesson.id]) {
      const r = c.add({ tipo, pins: typeof pins === 'string' ? autoPins(tipo, pins) : pins, params });
      assert.ok(r.ok, `${tipo}: ${r.erro}`);
    }
    const v = lesson.verificar(c);
    assert.equal(v.ok, true, v.msg);
  });
}

test('mover peça: desloca, rejeita furo ocupado e mantém a original', () => {
  const c = new Circuit();
  const r = c.add({ tipo: 'resistencia', pins: ['a10', 'a14'] }).part;
  c.add({ tipo: 'led', pins: ['b20', 'b24'] });
  assert.equal(c.move(r.id, ['c11', 'c15']), null);
  assert.deepEqual(r.pins, ['c11', 'c15']);
  assert.match(c.move(r.id, ['b20', 'b30']), /ocupado/);
  assert.deepEqual(r.pins, ['c11', 'c15']);
  const ic = c.add({ tipo: 'ne555', pins: autoPins('ne555', 'e40') }).part;
  assert.match(c.move(ic.id, ic.pins.map(h => h.replace(/^e/, 'tp'))), /calhas/);
});

test('ponta de fio levantada desliga a ligação', async () => {
  const { Circuit } = await import('../public/js/circuit.js');
  const c = new Circuit();
  const j = c.add({ tipo: 'jumper', pins: ['a10', 'a20'], params: {} }).part;
  let net = c.resolver(); assert.equal(net('b10'), net('b20'));
  j.params.soltas = [false, true]; net = c.resolver(); assert.notEqual(net('b10'), net('b20'));
  j.params.soltas = [false, false]; net = c.resolver(); assert.equal(net('b10'), net('b20'));
  const s = Circuit.load(JSON.parse(JSON.stringify({ parts: [{ ...j, params: { soltas: [true, false] } }] })));
  const n2 = s.resolver(); assert.notEqual(n2('b10'), n2('b20'));
});

test('todas as pilhas/baterias alimentam um LED com 220Ω (exceto 1,5V, que não chega)', async () => {
  const { BATERIAS } = await import('../public/js/parts.js');
  const { Simulator } = await import('../public/js/sim.js');
  for (const tipo of Object.keys(BATERIAS)) {
    const c = new Circuit();
    assert.ok(c.add({ tipo, pins: ['a40', 'a45'], params: {} }).ok, tipo);
    c.add({ tipo: 'resistencia', pins: ['b40', 'b48'], params: { r: tipo === 'bat12v' ? 1000 : 220 } });
    c.add({ tipo: 'led', pins: ['c48', 'c52'], params: { cor: 'vermelho' } });
    c.add({ tipo: 'jumper', pins: ['d52', 'c45'], params: { cor: 'preto' } });
    const r = new Simulator(c.toNetlist()).run(0.02);
    const led = r.parts[c.parts.find(p => p.tipo === 'led').id];
    if (tipo === 'pilha1AA') assert.equal(led.estado, 'apagado', tipo); else assert.equal(led.estado, 'aceso', `${tipo}: ${JSON.stringify(led)}`);
  }
});

test('tamanhos de breadboard: 830, 400 e 170 pontos; circuito guarda o tamanho', async () => {
  const B = await import('../public/js/board.js');
  const n = t => { B.setBoard(t); return B.HOLES.length; };
  assert.equal(n('mini'), 170); assert.equal(n('meia'), 400); assert.equal(n('inteira'), 830);
  assert.equal(B.cabeEm('meia', 'a30'), true); assert.equal(B.cabeEm('meia', 'a31'), false); assert.equal(B.cabeEm('mini', 'tp3'), false);
  B.setBoard('meia');
  const c = new Circuit(); assert.ok(c.add({ tipo: 'fonte', pins: ['tp3', 'tn3', 'bn3', 'bp3'], params: {} }).ok);
  assert.ok(c.add({ tipo: 'resistencia', pins: ['a10', 'a14'], params: { r: 4700 } }).ok);
  assert.equal(c.add({ tipo: 'resistencia', pins: ['a28', 'a33'], params: {} }).ok, false); // coluna 33 não existe
  const data = JSON.parse(JSON.stringify(c.serialize())); assert.equal(data.board, 'meia');
  B.setBoard('inteira'); const c2 = Circuit.load(data); assert.equal(B.TIPO, 'meia'); assert.equal(c2.parts.length, 2);
  B.setBoard('inteira');
});
test('valor de resistência escrito pelo aluno', async () => {
  const { parseOhm } = await import('../public/js/parts.js');
  assert.equal(parseOhm('4k7'), 4700); assert.equal(parseOhm('2,2k'), 2200); assert.equal(parseOhm('1M'), 1e6); assert.equal(parseOhm('68R'), 68); assert.equal(parseOhm('abc'), null);
});
