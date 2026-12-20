import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PACOTES, passosDaLicao, verificarPasso, material, coresResistencia } from '../public/js/packages.js';
import { LESSONS } from '../public/js/lessons.js';
import { Circuit } from '../public/js/circuit.js';

test('todas as lições pertencem a um pacote, sem repetir', () => {
  const ids = PACOTES.flatMap(p => p.licoes);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual([...ids].sort(), LESSONS.map(l => l.id).sort());
});

test('questionários bem formados', () => {
  for (const p of PACOTES) for (const q of p.quiz) { assert.ok(q.o.length >= 3); assert.ok(q.c >= 0 && q.c < q.o.length); assert.ok(q.e); }
});

test('código de cores do 1K e 10K', () => {
  assert.equal(coresResistencia(1000), 'castanho – preto – preto – castanho – castanho');
  assert.equal(coresResistencia(10000), 'castanho – preto – preto – vermelho – castanho');
});

for (const l of LESSONS) {
  test(`treino guiado de ${l.id}: seguir os passos completa a lição`, () => {
    const passos = passosDaLicao(l.id); const c = new Circuit(); const usados = new Set();
    assert.ok(passos.length >= 4); assert.ok(material(l.id).length >= 2);
    for (const s of passos.filter(s => s.acao === 'peca')) {
      assert.ok(s.texto && !s.texto.includes('undefined'), s.texto);
      assert.equal(verificarPasso(s, c, usados).ok, false);
      assert.ok(c.add({ tipo: s.tipo, pins: s.pins, params: s.params }).ok);
      const r = verificarPasso(s, c, usados); assert.ok(r.ok, s.texto); usados.add(r.id);
    }
    assert.equal(l.verificar(c).ok, true);
  });
}

test('passo deteta valor errado e LED ao contrário', () => {
  const s = passosDaLicao('l1-led').filter(s => s.acao === 'peca');
  const c = new Circuit(); c.add({ tipo: 'resistencia', pins: s[2].pins, params: { r: 220 } });
  assert.match(verificarPasso(s[2], c).msg, /Valor errado/);
  c.add({ tipo: 'led', pins: [...s[3].pins].reverse() });
  assert.match(verificarPasso(s[3], c).msg, /ao contrário/);
});

import { valorDasFaixas, faixasDoValor } from '../public/js/colorcode.js';
test('código de cores: ida e volta', () => {
  assert.deepEqual(faixasDoValor(1000), ['castanho', 'preto', 'preto', 'castanho', 'castanho']);
  assert.deepEqual(faixasDoValor(220, 4), ['vermelho', 'vermelho', 'castanho', 'dourado']);
  assert.deepEqual(faixasDoValor(5100, 4), ['verde', 'castanho', 'vermelho', 'dourado']);
  assert.equal(valorDasFaixas(['amarelo', 'violeta', 'vermelho', 'dourado']).r, 4700);
  for (const r of [10, 100, 220, 330, 1000, 2000, 5100, 10000, 100000, 1e6]) { assert.equal(valorDasFaixas(faixasDoValor(r)).r, r); assert.equal(valorDasFaixas(faixasDoValor(r, 4)).r, r); }
});

import { medirResistencia } from '../public/js/instruments.js';
test('ohmímetro mede 1K, OL e 0', () => {
  const c = new Circuit(); c.add({ tipo: 'resistencia', pins: ['a10', 'a14'] }); c.add({ tipo: 'led', pins: ['b20', 'b24'] });
  assert.ok(Math.abs(medirResistencia(c, 'c10', 'c14') - 1000) < 5);
  assert.equal(medirResistencia(c, 'c20', 'c24'), Infinity);
  assert.equal(medirResistencia(c, 'c10', 'e10'), 0);
});

test('passos de medição na lição 1', () => {
  const ps = passosDaLicao('l1-led').filter(s => s.acao === 'medir');
  assert.deepEqual(ps.map(s => s.modo), ['ohm', 'v']);
});
