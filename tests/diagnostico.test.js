import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Circuit } from '../public/js/circuit.js';
import { diagnosticar, ajuda } from '../public/js/diagnostico.js';
import { SOLUCOES } from '../public/js/lessons.js';
import { autoPins, isBateria } from '../public/js/parts.js';

const FONTE = ['fonte', ['tp3', 'tn3', 'bn3', 'bp3'], { vTop: 5, vBot: 5, ligado: true }];
const mk = ps => { const c = new Circuit(); for (const [t, pins, params] of ps) { const r = c.add({ tipo: t, pins: typeof pins === 'string' ? autoPins(t, pins) : pins, params: { ...(params || {}) } }); assert.ok(r.ok, `${t}: ${r.erro}`); } return c; };
const erros = c => diagnosticar(c).filter(a => a.nivel === 'erro').map(a => a.titulo).join(' | ');

test('sem alimentação', () => { assert.match(erros(mk([['led', ['c14', 'c18']]])), /Não há alimentação/); });
test('LED sem resistência e LED ao contrário', () => {
  assert.match(erros(mk([FONTE, ['jumper', ['tp10', 'a20']], ['led', ['b20', 'b24']], ['jumper', ['c24', 'tn25']]])), /LED (sem resistência|queimado)/);
  assert.match(erros(mk([FONTE, ['jumper', ['tp5', 'a10']], ['resistencia', ['b10', 'b14']], ['led', ['c18', 'c14']], ['jumper', ['d18', 'tn19']]])), /LED ao contrário/);
});
test('integrado sem o pino 7 ao − e com 9V', () => {
  const e = erros(mk([['pilha9v', ['bp3', 'bn3']], ['hc00', 'e19'], ['jumper', ['j19', 'bp18']]]));
  assert.match(e, /pino 7 \(GND\) não está ligado ao −/); assert.match(e, /tensão demasiado alta/);
});
test('curto-circuito', () => { assert.match(erros(mk([FONTE, ['jumper', ['tp10', 'tn10']]])), /Curto-circuito/); });
test('as soluções de todas as aulas não têm erros nem avisos (exceto a aula do LED queimado)', () => {
  for (const [id, sol] of Object.entries(SOLUCOES)) {
    if (id === 'l2-queimar') continue;
    const c = mk([...(sol.some(([t]) => isBateria(t)) ? [] : [FONTE]), ...sol]);
    const maus = diagnosticar(c).filter(a => a.nivel === 'erro' || a.nivel === 'aviso');
    assert.equal(maus.length, 0, `${id}: ${maus.map(a => a.titulo).join(' ; ')}`);
  }
});
test('pergunta escrita dá resposta e põe o assunto primeiro', () => {
  const r = ajuda(mk([FONTE]), 'que resistencia uso no LED?');
  assert.ok(r.respostas.length > 0);
});
