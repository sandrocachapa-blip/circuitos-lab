// Lições guiadas do curso e respetivas verificações automáticas.
import { Simulator } from './sim.js';

/** Simula uma cópia do circuito e recolhe o histórico dos LEDs. */
export function analisar(circuit, { tEnd = 0.2, dt = 2e-3, override = {} } = {}) {
  const sim = new Simulator(circuit.toNetlist({ clone: true, override }));
  const leds = circuit.parts.filter(p => p.tipo === 'led').map(p => p.id);
  const acesos = new Set(), transicoes = Object.fromEntries(leds.map(id => [id, 0])), ultimo = {};
  let curto = false;
  while (sim.t < tEnd - 1e-9) {
    sim.step(dt);
    const r = sim.result();
    if (r.curto) curto = true;
    for (const id of leds) {
      const e = r.parts[id].estado;
      if (e === 'aceso') acesos.add(id);
      if (ultimo[id] && ultimo[id] !== e) transicoes[id]++;
      ultimo[id] = e;
    }
  }
  return { final: sim.result(), acesos, transicoes, curto, leds };
}

const tem = (c, tipo, n = 1) => c.parts.filter(p => p.tipo === tipo).length >= n;
const temFonte = c => c.parts.some(p => p.tipo === 'fonte' && p.params.ligado);
const falta = (msg) => ({ ok: false, msg });
const estadoLeds = (a, e) => a.leds.filter(id => a.final.parts[id].estado === e);

function base(c) {
  if (!temFonte(c)) return falta('Falta a fonte HW-131 (ligada) para alimentar o circuito.');
  return null;
}
function semCurto(a) { return a.curto ? falta('Há um curto-circuito na fonte! Verifique se o + está ligado diretamente ao −.') : null; }

export const LESSONS = [
  { id: 'l1-led', titulo: '1. O primeiro LED', nivel: 'Básico',
    objetivo: 'Acender um LED com uma resistência de 1KΩ em série.',
    passos: ['Coloque a fonte HW-131 (encaixa sozinha nas calhas).',
      'Ligue um jumper vermelho da calha + a uma coluna da breadboard.',
      'Coloque a resistência de 1KΩ dessa coluna para outra.',
      'Coloque o LED: 1.º clique no ânodo (perna comprida), 2.º no cátodo.',
      'Feche o circuito com um jumper preto do cátodo até à calha −.',
      'Carregue em ▶ Simular.'],
    teoria: 'Corrente: I = (5V − 2V) / 1000Ω ≈ 3mA. Suficiente para o LED brilhar sem se estragar.',
    verificar(c) {
      const e = base(c); if (e) return e;
      if (!tem(c, 'resistencia')) return falta('Falta a resistência em série com o LED.');
      const a = analisar(c); const s = semCurto(a); if (s) return s;
      if (estadoLeds(a, 'queimado').length) return falta('O LED queimou! A resistência está mesmo em série com ele?');
      if (!a.acesos.size) return falta('O LED não acende. Confirme a polaridade (perna comprida no +) e se o circuito está fechado até ao −.');
      const i = a.final.parts[[...a.acesos][0]].i * 1000;
      return { ok: true, msg: `Muito bem! O LED está aceso com ${i.toFixed(1)}mA.` };
    } },

  { id: 'l2-queimar', titulo: '2. Porque é que o LED precisa de resistência?', nivel: 'Básico',
    objetivo: 'Experiência: ligar um LED diretamente à fonte, sem resistência, e ver o que acontece.',
    passos: ['Coloque a fonte.', 'Ligue o LED diretamente entre o + e o − com jumpers (sem resistência).', 'Simule e observe.'],
    teoria: 'Sem resistência a corrente só é limitada pelo próprio LED: passa de 20mA para centenas de mA e o LED queima. Na vida real faria fumo!',
    verificar(c) {
      const e = base(c); if (e) return e;
      const a = analisar(c);
      if (estadoLeds(a, 'queimado').length) return { ok: true, msg: 'Exatamente: sem resistência o LED queimou. Por isso usamos sempre uma resistência em série.' };
      return falta('O LED ainda não queimou. Ligue-o diretamente ao + e ao −, sem resistência.');
    } },

  { id: 'l3-serie-paralelo', titulo: '3. LEDs em paralelo', nivel: 'Básico',
    objetivo: 'Acender dois ou mais LEDs ao mesmo tempo, cada um com a sua resistência.',
    passos: ['Monte o circuito da lição 1.', 'Repita com um segundo LED (de outra cor) e outra resistência, ligados às mesmas calhas.'],
    teoria: 'Em paralelo cada LED recebe os 5V e tem a sua própria corrente. Em série as tensões somam-se: dois LEDs vermelhos em série precisam de ~3,8V.',
    verificar(c) {
      const e = base(c); if (e) return e;
      const a = analisar(c); const s = semCurto(a); if (s) return s;
      if (a.acesos.size >= 2) return { ok: true, msg: `Boa! ${a.acesos.size} LEDs acesos.` };
      return falta(`Só ${a.acesos.size} LED aceso. Precisa de pelo menos 2.`);
    } },

  { id: 'l4-pot', titulo: '4. Regular o brilho com o potenciómetro', nivel: 'Intermédio',
    objetivo: 'Usar o potenciómetro de 10K em série com o LED para mudar o brilho.',
    passos: ['Coloque o potenciómetro (ocupa 3 furos seguidos).', 'Ligue o + a uma ponta e o cursor (meio) à resistência de 1K + LED.', 'Simule e mude a posição no painel de propriedades.'],
    teoria: 'Ao rodar, a resistência entre a ponta e o cursor muda de 0 a 10KΩ — a corrente e o brilho mudam com ela.',
    verificar(c) {
      const e = base(c); if (e) return e;
      const pot = c.parts.find(p => p.tipo === 'pot'); if (!pot) return falta('Falta o potenciómetro.');
      const a1 = analisar(c, { override: { [pot.id]: { pos: 0.05 } } });
      const a2 = analisar(c, { override: { [pot.id]: { pos: 0.95 } } });
      const led = a1.leds[0]; if (!led) return falta('Falta o LED.');
      const i1 = a1.final.parts[led].i, i2 = a2.final.parts[led].i;
      if (Math.max(i1, i2) < 3e-4) return falta('O LED não acende em nenhuma posição. Verifique as ligações.');
      if (Math.abs(i1 - i2) / Math.max(i1, i2) < 0.3) return falta('O brilho quase não muda. Use o cursor (pino do meio) e uma das pontas.');
      return { ok: true, msg: `Perfeito: a corrente vai de ${(Math.min(i1, i2) * 1000).toFixed(2)}mA a ${(Math.max(i1, i2) * 1000).toFixed(2)}mA.` };
    } },

  { id: 'l5-botao', titulo: '5. Botão de pressão', nivel: 'Intermédio',
    objetivo: 'O LED só acende enquanto o botão está premido.',
    passos: ['Monte o circuito da lição 1.', 'Intercale o botão de pressão em série.', 'Simule e clique no botão para premir.'],
    teoria: 'O botão é um interruptor momentâneo: fecha o circuito apenas enquanto é premido.',
    verificar(c) {
      const e = base(c); if (e) return e;
      const b = c.parts.find(p => p.tipo === 'botao'); if (!b) return falta('Falta o botão de pressão.');
      const solto = analisar(c, { override: { [b.id]: { fechado: false } } });
      const premido = analisar(c, { override: { [b.id]: { fechado: true } } });
      if (solto.acesos.size) return falta('O LED acende mesmo com o botão solto — o botão não está em série.');
      if (!premido.acesos.size) return falta('Com o botão premido o LED continua apagado. Verifique o circuito.');
      return { ok: true, msg: 'Certo! Solto = apagado, premido = aceso.' };
    } },

  { id: 'l6-condensador', titulo: '6. Carga do condensador', nivel: 'Intermédio',
    objetivo: 'Carregar o condensador de 100µF através de uma resistência de 10K.',
    passos: ['Coloque uma resistência de 10KΩ do + a uma coluna.', 'Coloque o condensador eletrolítico: + nessa coluna, − na calha −.', 'Simule e meça a tensão no condensador com o multímetro ou o osciloscópio.'],
    teoria: 'Constante de tempo τ = R × C = 10000 × 0,0001 = 1s. Ao fim de 1s o condensador tem ~63% da tensão; ao fim de 5τ está praticamente cheio.',
    verificar(c) {
      const e = base(c); if (e) return e;
      const cap = c.parts.find(p => p.tipo === 'eletrolitico'); if (!cap) return falta('Falta o condensador eletrolítico.');
      const a = analisar(c, { tEnd: 3, dt: 5e-3 }); const s = semCurto(a); if (s) return s;
      const r = a.final.parts[cap.id];
      if (r.estado === 'invertido') return falta('O condensador está ao contrário! O + tem de ficar do lado do +.');
      if (r.v < 2) return falta(`O condensador só chegou a ${r.v.toFixed(2)}V. Está ligado entre o + (através da resistência) e o −?`);
      const inst = analisar(c, { tEnd: 0.02, dt: 2e-3 }).final.parts[cap.id].v;
      if (inst > r.v * 0.9) return falta('O condensador carregou instantaneamente — falta a resistência em série para se ver a carga.');
      return { ok: true, msg: `Carregou de ${inst.toFixed(2)}V para ${r.v.toFixed(2)}V em 3 segundos. É a curva de carga RC!` };
    } },

  { id: 'l7-transistor', titulo: '7. Transístor como interruptor', nivel: 'Intermédio',
    objetivo: 'Usar o BC547 para acender um LED a partir de uma pequena corrente na base.',
    passos: ['Coloque o transístor (Coletor, Base, Emissor).', 'Emissor ao −.', 'Coletor → LED → resistência 1K → +.', 'Base → resistência 10K → +.'],
    teoria: 'Com ~0,4mA na base, o transístor deixa passar vários mA no coletor (ganho β ≈ 200). É assim que um microcontrolador comanda cargas maiores.',
    verificar(c) {
      const e = base(c); if (e) return e;
      const q = c.parts.find(p => p.tipo === 'npn'); if (!q) return falta('Falta o transístor NPN.');
      const a = analisar(c); const s = semCurto(a); if (s) return s;
      const t = a.final.parts[q.id];
      if (t.ib > 0.02) return falta('A corrente na base é demasiado alta — falta a resistência de base (10K).');
      if (t.ic < 1e-3) return falta('O transístor não está a conduzir. Verifique a resistência na base e o emissor ao −.');
      if (!a.acesos.size) return falta('O transístor conduz mas o LED está apagado. O LED está no coletor?');
      return { ok: true, msg: `Ib = ${(t.ib * 1000).toFixed(2)}mA comanda Ic = ${(t.ic * 1000).toFixed(1)}mA. O transístor está ${t.estado}.` };
    } },

  { id: 'l8-555', titulo: '8. Pisca-pisca com o NE555', nivel: 'Avançado',
    objetivo: 'Montar o 555 em modo astável para fazer um LED piscar.',
    passos: ['Coloque o NE555 com o pino 1 na linha e (a cavalo do canal central).',
      'Pino 8 e 4 ao +, pino 1 ao −.', 'R1 = 1K entre + e pino 7; R2 = 10K entre pino 7 e pino 6.',
      'Ligue o pino 6 ao pino 2; condensador 100µF do pino 2 ao −.', 'Pino 3 → resistência 1K → LED → −.'],
    teoria: 'f ≈ 1,44 / ((R1 + 2·R2) · C) = 1,44 / (21000 × 0,0001) ≈ 0,7Hz — o LED pisca uma vez a cada ~1,5s.',
    verificar(c) {
      const e = base(c); if (e) return e;
      if (!tem(c, 'ne555')) return falta('Falta o NE555.');
      const a = analisar(c, { tEnd: 6, dt: 2e-3 }); const s = semCurto(a); if (s) return s;
      const pisca = a.leds.filter(id => a.transicoes[id] >= 3);
      if (pisca.length) return { ok: true, msg: `O LED piscou ${Math.floor(a.transicoes[pisca[0]] / 2)} vezes em 6 segundos. Excelente!` };
      if (a.acesos.size) return falta('O LED acende mas não pisca. Verifique R2, o condensador e a ligação entre os pinos 2 e 6.');
      return falta('O LED não acende. Verifique a alimentação do 555 (pinos 8, 4 e 1) e a saída no pino 3.');
    } },

  { id: 'l9-sequencial', titulo: '9. Luzes sequenciais (555 + CD4017)', nivel: 'Avançado',
    objetivo: 'Usar o 555 como relógio do CD4017 para acender LEDs em sequência.',
    passos: ['Monte o pisca-pisca da lição 8 (pode usar C = 10µF para ir mais rápido).',
      'Coloque o CD4017: pino 16 ao +, pinos 8, 13 e 15 ao −.', 'Ligue o pino 3 do 555 ao pino 14 (CLK) do 4017.',
      'Ligue pelo menos 3 saídas (pinos 3, 2, 4…) a LEDs com resistência de 1K para o −.'],
    teoria: 'Cada impulso do 555 faz o 4017 avançar uma saída: Q0 → Q1 → Q2… É a base de semáforos e sequenciadores em automação.',
    verificar(c) {
      const e = base(c); if (e) return e;
      if (!tem(c, 'ne555') || !tem(c, 'cd4017')) return falta('Precisa do NE555 e do CD4017.');
      const a = analisar(c, { tEnd: 8, dt: 2e-3 }); const s = semCurto(a); if (s) return s;
      if (a.acesos.size >= 3) return { ok: true, msg: `${a.acesos.size} LEDs acenderam em sequência. Montou um sequenciador!` };
      return falta(`Só ${a.acesos.size} LED(s) acenderam. Confirme o relógio (555 pino 3 → 4017 pino 14) e as saídas.`);
    } },
];

// Soluções de exemplo (o botão «Ver solução» monta-as na breadboard). [tipo, pinos | furo, params]
const S555 = [
  ['ne555', 'e20'], ['jumper', ['j20', 'bp21']], ['jumper', ['a23', 'tp23']], ['jumper', ['a20', 'tn21']],
  ['resistencia', ['h21', 'bp27'], { r: 1000 }], ['resistencia', ['i21', 'i22'], { r: 10000 }],
  ['jumper', ['j22', 'b21'], { cor: 'amarelo' }],
];
export const SOLUCOES = {
  'l1-led': [['jumper', ['tp5', 'a10']], ['resistencia', ['b10', 'b14']], ['led', ['c14', 'c18']], ['jumper', ['d18', 'tn19'], { cor: 'preto' }]],
  'l2-queimar': [['jumper', ['tp5', 'a10']], ['led', ['c10', 'c14'], { cor: 'vermelho' }], ['jumper', ['d14', 'tn15'], { cor: 'preto' }]],
  'l3-serie-paralelo': [['jumper', ['tp5', 'a10']], ['resistencia', ['b10', 'b14']], ['led', ['c14', 'c18']], ['jumper', ['d18', 'tn19'], { cor: 'preto' }],
    ['jumper', ['tp29', 'a30']], ['resistencia', ['b30', 'b34']], ['led', ['c34', 'c38'], { cor: 'amarelo' }], ['jumper', ['d38', 'tn39'], { cor: 'preto' }]],
  'l4-pot': [['jumper', ['tp5', 'a10']], ['pot', 'b10'], ['resistencia', ['c11', 'c15']], ['led', ['d15', 'd19'], { cor: 'azul' }], ['jumper', ['e19', 'tn21'], { cor: 'preto' }]],
  'l5-botao': [['jumper', ['tp5', 'a10']], ['botao', ['b10', 'b13']], ['resistencia', ['c13', 'c17']], ['led', ['d17', 'd21'], { cor: 'vermelho' }], ['jumper', ['e21', 'tn22'], { cor: 'preto' }]],
  'l6-condensador': [['resistencia', ['tp5', 'a10'], { r: 10000 }], ['eletrolitico', ['b10', 'tn11'], { c: 100e-6 }]],
  'l7-transistor': [['npn', 'c20'], ['jumper', ['a22', 'tn23'], { cor: 'preto' }], ['resistencia', ['a21', 'tp27'], { r: 10000 }],
    ['resistencia', ['a16', 'tp17'], { r: 1000 }], ['led', ['b16', 'b20'], { cor: 'branco' }]],
  'l8-555': [...S555, ['eletrolitico', ['c21', 'tn22'], { c: 100e-6 }], ['resistencia', ['b22', 'b30']], ['led', ['a30', 'a32']], ['jumper', ['b32', 'tn33'], { cor: 'preto' }]],
  'l9-sequencial': [...S555, ['eletrolitico', ['c21', 'tn22'], { c: 10e-6 }],
    ['cd4017', 'e40'], ['jumper', ['j40', 'bp39']], ['jumper', ['a47', 'tn45'], { cor: 'preto' }], ['jumper', ['j43', 'bn43'], { cor: 'preto' }],
    ['jumper', ['j41', 'bn45'], { cor: 'preto' }], ['jumper', ['b22', 'i42'], { cor: 'azul' }],
    ['resistencia', ['a42', 'a55']], ['led', ['b55', 'b57'], { cor: 'vermelho' }], ['jumper', ['c57', 'tn57'], { cor: 'preto' }],
    ['resistencia', ['a41', 'a50']], ['led', ['b50', 'b52'], { cor: 'amarelo' }], ['jumper', ['c52', 'tn51'], { cor: 'preto' }],
    ['resistencia', ['a43', 'a60']], ['led', ['b60', 'b62'], { cor: 'verde' }], ['jumper', ['c62', 'tn61'], { cor: 'preto' }]],
};
