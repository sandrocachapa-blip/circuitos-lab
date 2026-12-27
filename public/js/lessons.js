// Lições guiadas do curso e respetivas verificações automáticas.
import { Simulator } from './sim.js';
import { medirResistencia } from './instruments.js';
import { isBateria } from './parts.js';

/** Simula uma cópia do circuito e recolhe o histórico dos LEDs. */
export function analisar(circuit, { tEnd = 0.2, dt = 2e-3, override = {} } = {}) {
  const sim = new Simulator(circuit.toNetlist({ clone: true, override }));
  const leds = circuit.parts.flatMap(p => p.tipo === 'led' ? [p.id] : p.tipo === 'rgb' ? ['r', 'g', 'b'].map(c => `${p.id}.${c}`) : []);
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

/** Executa uma sequência de botões ([peça, 0|1] ou marca de leitura 'A') e devolve os LEDs acesos em cada marca. */
export function sequencia(circuit, passos, ms = 30) {
  const sim = new Simulator(circuit.toNetlist({ clone: true }));
  const leds = circuit.parts.filter(p => p.tipo === 'led').map(p => p.id), out = {};
  const correr = () => { const t = sim.t + ms / 1000; while (sim.t < t - 1e-9) sim.step(2e-3); };
  correr();
  for (const p of passos) {
    if (typeof p === 'string') { const r = sim.result(); out[p] = new Set(leds.filter(id => r.parts[id].estado === 'aceso')); continue; }
    sim.elements.find(e => e.id === p[0].id).params.fechado = !!p[1];
    correr();
  }
  return out;
}

/** Tabela de verdade: testa todas as combinações dos botões/interruptores e lê os LEDs (e buzzers). */
export function tabelaVerdade(circuit, entradas) {
  const ins = (entradas || circuit.parts.filter(p => p.tipo === 'botao' || p.tipo === 'interruptor')).slice(0, 4);
  const outs = circuit.parts.filter(p => ['led', 'buzzer_a', 'buzzer_p', 'motor'].includes(p.tipo)).slice(0, 6);
  const linhas = [];
  for (let m = 0; m < 2 ** ins.length; m++) {
    const bits = ins.map((_, k) => (m >> (ins.length - 1 - k)) & 1);
    const override = Object.fromEntries(ins.map((p, k) => [p.id, { fechado: !!bits[k] }]));
    const r = analisar(circuit, { tEnd: 0.03, dt: 1e-3, override }).final;
    linhas.push({ entradas: bits, saidas: outs.map(o => { const e = r.parts[o.id]?.estado; return e === 'aceso' || e === 'a tocar' || (e || '').startsWith('a rodar') ? 1 : 0; }) });
  }
  return { entradas: ins, saidas: outs, linhas };
}

function portaLogica(c, tipoCI, fn, nEntradas, pinsIn = [1, 2]) {
  const e = base(c); if (e) return e;
  const ic = c.parts.find(p => p.tipo === tipoCI); if (!ic) return falta(`Falta o circuito integrado ${tipoCI.replace('hc', '74')}.`);
  const net = c.resolver();
  const btnDe = pin => c.parts.find(p => (p.tipo === 'botao' || p.tipo === 'interruptor') && p.pins.some(h => net(h) === net(ic.pins[pin - 1])));
  const ins = [btnDe(pinsIn[0]), nEntradas > 1 ? btnDe(pinsIn[1]) : null].filter(Boolean);
  if (ins.length < nEntradas) return falta(nEntradas > 1 ? `Ligue um botão a cada entrada (pinos ${pinsIn[0]} e ${pinsIn[1]}).` : `Ligue um botão à entrada (pino ${pinsIn[0]}).`);
  if (!c.parts.some(p => p.tipo === 'led')) return falta('Falta o LED na saída.');
  const t = tabelaVerdade(c, ins);
  const erradas = t.linhas.filter(l => (l.saidas[0] === 1) !== fn(l.entradas));
  if (erradas.length) return falta(`A tabela de verdade não bate certo em ${erradas.length} combinação(ões) (ex.: entradas ${erradas[0].entradas.join(',')} → LED ${erradas[0].saidas[0]}). Tem as resistências de pull-down e a saída certa?`);
  return { ok: true, msg: `Tabela de verdade correta! ${t.linhas.map(l => `${l.entradas.join('')}→${l.saidas[0]}`).join('  ')}` };
}

/** Corre o circuito com eventos no tempo: [{t, set:{id:{...params}}, ler:'A'}]. Devolve resultados por marca. */
export function cenario(circuit, eventos, dt = 1e-3) {
  const sim = new Simulator(circuit.toNetlist({ clone: true })); const out = {};
  for (const e of [...eventos].sort((a, b) => a.t - b.t)) {
    while (sim.t < e.t - 1e-9) sim.step(dt);
    if (e.set) for (const [id, pr] of Object.entries(e.set)) { const el = sim.elements.find(x => x.id === id); if (el) Object.assign(el.params, pr); }
    if (e.ler) out[e.ler] = sim.result();
  }
  return out;
}
export const acesosEm = (c, r) => c.parts.filter(p => p.tipo === 'led' && r.parts[p.id]?.estado === 'aceso').map(p => p.id);
/** true se fn(resultado) for verdadeiro em algum instante até tEnd. */
export function durante(circuit, tEnd, fn, dt = 1e-3) {
  const sim = new Simulator(circuit.toNetlist({ clone: true }));
  while (sim.t < tEnd) { sim.step(dt); if (Math.round(sim.t / dt) % 20 === 0 && fn(sim.result())) return true; }
  return false;
}
/** Lógica com botões ligados diretamente (sem CI): compara a tabela de verdade com fn. */
function logicaBotoes(c, fn, nome, precisa) {
  const e = base(c); if (e) return e;
  if (precisa && !c.parts.some(p => p.tipo === precisa)) return falta(`Faltam os díodos.`);
  const bs = c.parts.filter(p => p.tipo === 'botao'); if (bs.length < 2) return falta('Precisa de dois botões.');
  if (!c.parts.some(p => p.tipo === 'led')) return falta('Falta o LED.');
  const t = tabelaVerdade(c, bs.slice(0, 2));
  const erradas = t.linhas.filter(l => (l.saidas[0] === 1) !== fn(l.entradas));
  if (erradas.length) return falta(`A tabela de verdade não corresponde à função ${nome} (ex.: botões ${erradas[0].entradas.join(',')} → LED ${erradas[0].saidas[0]}).`);
  return { ok: true, msg: `Função ${nome} confirmada pela tabela de verdade: ${t.linhas.map(l => `${l.entradas.join('')}→${l.saidas[0]}`).join('  ')}` };
}

const tem = (c, tipo, n = 1) => c.parts.filter(p => p.tipo === tipo).length >= n;
const temFonte = c => c.parts.some(p => (p.tipo === 'fonte' && p.params.ligado) || isBateria(p.tipo));
const falta = (msg) => ({ ok: false, msg });
const estadoLeds = (a, e) => a.leds.filter(id => a.final.parts[id].estado === e);

function base(c) {
  if (!temFonte(c)) return falta('Falta alimentação: coloque a fonte HW-131 (ligada) ou uma pilha.');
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
    objetivo: 'Usar o PN2222 para acender um LED a partir de uma pequena corrente na base.',
    passos: ['Coloque o transístor PN2222 (Emissor, Base, Coletor da esquerda para a direita).', 'Emissor ao −.',
      'Coletor → LED (cátodo) ; ânodo do LED → resistência 1K → +.', 'Base → resistência 10K → +.'],
    teoria: 'Com ~0,4mA na base, o transístor deixa passar vários mA no coletor (ganho β ≈ 200). É assim que um microcontrolador ou PLC comanda cargas maiores.',
    verificar(c) {
      const e = base(c); if (e) return e;
      const q = c.parts.find(p => p.tipo === 'npn'); if (!q) return falta('Falta o transístor PN2222.');
      const a = analisar(c); const s = semCurto(a); if (s) return s;
      const t = a.final.parts[q.id];
      if (t.ib > 0.02) return falta('A corrente na base é demasiado alta — falta a resistência de base (10K).');
      if (t.ic < 1e-3) return falta('O transístor não conduz. Verifique a ordem dos pinos (E-B-C), a resistência na base e o emissor ao −.');
      if (!a.acesos.size) return falta('O transístor conduz mas o LED está apagado. O LED está no coletor?');
      return { ok: true, msg: `Ib = ${(t.ib * 1000).toFixed(2)}mA comanda Ic = ${(t.ic * 1000).toFixed(1)}mA. O transístor está ${t.estado}.` };
    } },

  { id: 'l8-ldr', titulo: '8. Luz de presença com LDR', nivel: 'Intermédio',
    objetivo: 'O LED acende sozinho quando fica escuro (como as luzes da rua).',
    passos: ['Monte o circuito do transístor da lição 7, mas com uma resistência de 100K na base.',
      'Coloque a fotoresistência (LDR) entre a base e o −.', 'Simule e mude a luz ambiente no painel da LDR.'],
    teoria: 'Divisor de tensão: com luz a LDR tem pouca resistência e «puxa» a base para 0V — transístor desligado. No escuro a LDR tem ~1MΩ, a base sobe e o LED acende.',
    verificar(c) {
      const e = base(c); if (e) return e;
      const l = c.parts.find(p => p.tipo === 'ldr'); if (!l) return falta('Falta a fotoresistência (LDR).');
      const claro = analisar(c, { override: { [l.id]: { luz: 95 } } }), escuro = analisar(c, { override: { [l.id]: { luz: 2 } } });
      if (claro.acesos.size) return falta('Com muita luz o LED continua aceso. A resistência da base é demasiado pequena? Use 100K.');
      if (!escuro.acesos.size) return falta('No escuro o LED não acende. A LDR deve ficar entre a base e o −.');
      return { ok: true, msg: 'Funciona: com luz apaga, no escuro acende. É um sensor crepuscular!' };
    } },

  { id: 'l9-buzzer', titulo: '9. Campainha com buzzer', nivel: 'Básico',
    objetivo: 'Fazer o buzzer ativo apitar enquanto se carrega no botão.',
    passos: ['Ligue o + ao botão.', 'Do outro lado do botão ligue a perna comprida (+) do buzzer ativo.', 'Perna curta do buzzer ao −.', 'Simule e prima o botão (ligue o som do browser).'],
    teoria: 'O buzzer ativo tem um oscilador interno: basta dar-lhe 5V. O passivo precisa de um sinal a oscilar (ex.: 555).',
    verificar(c) {
      const e = base(c); if (e) return e;
      const b = c.parts.find(p => p.tipo === 'botao'), z = c.parts.find(p => p.tipo === 'buzzer_a');
      if (!b || !z) return falta('Precisa do botão e do buzzer ativo.');
      const s0 = analisar(c, { override: { [b.id]: { fechado: false } } }).final.parts[z.id].estado;
      const s1 = analisar(c, { override: { [b.id]: { fechado: true } } }).final.parts[z.id].estado;
      if (s0 === 'a tocar') return falta('O buzzer toca mesmo com o botão solto — o botão não está em série.');
      if (s1 !== 'a tocar') return falta('Com o botão premido o buzzer não toca. Verifique a polaridade (perna comprida no +).');
      return { ok: true, msg: 'Trimm! A campainha funciona.' };
    } },

  { id: 'l10-diodo', titulo: '10. O díodo só deixa passar num sentido', nivel: 'Básico',
    objetivo: 'Colocar o díodo 1N4007 em série com o LED, no sentido em que conduz.',
    passos: ['+ → díodo (ânodo; a faixa fica do lado do LED) → resistência 1K → LED → −.', 'Simule. Depois experimente inverter o díodo e veja o LED apagar.'],
    teoria: 'O díodo conduz do ânodo para o cátodo (faixa) com uma queda de ~0,7V. Ao contrário bloqueia: serve para proteger circuitos contra a polaridade trocada.',
    verificar(c) {
      const e = base(c); if (e) return e;
      const d = c.parts.find(p => p.tipo === 'diodo'); if (!d) return falta('Falta o díodo 1N4007.');
      const a = analisar(c); const s = semCurto(a); if (s) return s;
      const r = a.final.parts[d.id];
      if (r.estado !== 'a conduzir') return falta('O díodo está a bloquear. A faixa (cátodo) deve ficar virada para o −.');
      if (!a.acesos.size) return falta('O díodo conduz mas o LED não acende. Verifique o LED.');
      return { ok: true, msg: `Certo! O díodo conduz com uma queda de ${r.v.toFixed(2)}V.` };
    } },

  { id: 'l11-rgb', titulo: '11. Misturar cores com o LED RGB', nivel: 'Intermédio',
    objetivo: 'Acender pelo menos duas cores do LED RGB ao mesmo tempo.',
    passos: ['Coloque o LED RGB (4 pinos: R, − comum, G, B).', 'Ligue o pino comum (o 2.º) ao −.', 'Ligue cada cor ao + através de uma resistência de 220Ω.'],
    teoria: 'Vermelho + verde = amarelo; vermelho + azul = magenta; as três = branco. Em automação usa-se para indicar estados (OK, aviso, falha).',
    verificar(c) {
      const e = base(c); if (e) return e;
      const r = c.parts.find(p => p.tipo === 'rgb'); if (!r) return falta('Falta o LED RGB.');
      const a = analisar(c); const s = semCurto(a); if (s) return s;
      const cores = ['r', 'g', 'b'].filter(k => a.acesos.has(`${r.id}.${k}`));
      if (cores.some(k => a.final.parts[`${r.id}.${k}`].estado === 'queimado')) return falta('Uma cor queimou — cada cor precisa da sua resistência.');
      if (cores.length < 2) return falta(`Só ${cores.length} cor(es) acesa(s). Ligue pelo menos duas.`);
      return { ok: true, msg: `Boa mistura: ${cores.map(k => ({ r: 'vermelho', g: 'verde', b: 'azul' })[k]).join(' + ')}.` };
    } },

  { id: 'l12-opto', titulo: '12. Isolamento com o optoacoplador 4N35', nivel: 'Avançado',
    objetivo: 'Um botão no circuito de entrada acende um LED no circuito de saída, sem ligação elétrica entre eles.',
    passos: ['Coloque o 4N35 com o pino 1 na linha e.', 'Entrada: + → botão → 1K → pino 1; pino 2 ao −.',
      'Saída: + → 1K → LED → pino 5 (coletor); pino 4 (emissor) ao −.', 'Simule e prima o botão.'],
    teoria: 'Dentro do 4N35 um LED de infravermelhos ilumina um fototransístor. É assim que as entradas de um PLC ficam protegidas contra picos de tensão.',
    verificar(c) {
      const e = base(c); if (e) return e;
      const o = c.parts.find(p => p.tipo === 'opto'), b = c.parts.find(p => p.tipo === 'botao');
      if (!o) return falta('Falta o 4N35.'); if (!b) return falta('Falta o botão na entrada.');
      const off = analisar(c, { override: { [b.id]: { fechado: false } } }), on = analisar(c, { override: { [b.id]: { fechado: true } } });
      if (off.acesos.size) return falta('O LED de saída acende sem premir o botão. Verifique as ligações.');
      if (!on.acesos.size) return falta('Ao premir o botão o LED de saída não acende. Pino 5 = coletor, pino 4 = emissor ao −.');
      return { ok: true, msg: 'Perfeito: a luz interna do 4N35 passou o sinal de um circuito para o outro.' };
    } },

  { id: 'l13-595', titulo: '13. Registo de deslocamento 74HC595', nivel: 'Avançado',
    objetivo: 'Enviar bits com três botões (dados, relógio e trinco) e vê-los nos LEDs das saídas.',
    passos: ['Coloque o 74HC595 com o pino 1 na linha e. Pino 16 e 10 ao +; pinos 8 e 13 ao −.',
      'Três botões do + para: pino 14 (SER, dados), pino 11 (SRCLK, relógio) e pino 12 (RCLK, trinco). Cada pino com uma resistência de 10K ao − (pull-down).',
      'LEDs com 1K nas saídas QA (pino 15) e QB (pino 1).',
      'Simule: prima DADOS e, com ele premido, dê um toque em RELÓGIO; depois toque em TRINCO → acende QA. Mais um toque em RELÓGIO e TRINCO → o bit passa para QB.'],
    teoria: 'Com apenas 3 fios controlam-se 8 saídas — e vários 595 em cadeia controlam dezenas. É a base dos painéis de LEDs e de muitas expansões de saídas.',
    verificar(c) {
      const e = base(c); if (e) return e;
      const ic = c.parts.find(p => p.tipo === 'hc595'); if (!ic) return falta('Falta o 74HC595.');
      const net = c.resolver(), pin = k => net(ic.pins[k - 1]);
      const btn = k => c.parts.find(p => p.tipo === 'botao' && p.pins.some(h => net(h) === pin(k)));
      const [ser, sck, rck] = [btn(14), btn(11), btn(12)];
      if (!ser || !sck || !rck) return falta('Precisa de um botão ligado a cada pino: 14 (dados), 11 (relógio) e 12 (trinco).');
      const r = sequencia(c, [[ser, 1], [sck, 1], [sck, 0], [ser, 0], [rck, 1], [rck, 0], 'A', [sck, 1], [sck, 0], [rck, 1], [rck, 0], 'B']);
      if (!r.A.size) return falta('Depois de enviar um 1 nenhum LED acendeu. Verifique a alimentação (16 e 10 ao +, 8 e 13 ao −) e os LEDs nas saídas.');
      if ([...r.A].join() === [...r.B].join()) return falta('O bit não avançou para a saída seguinte. Tem LEDs em QA (15) e QB (1)?');
      return { ok: true, msg: 'Os bits deslocaram-se de QA para QB. Já sabe controlar saídas em série!' };
    } },

  { id: 'l14-rele', titulo: '14. Relé comandado por transístor', nivel: 'Avançado',
    objetivo: 'Usar um transístor para ativar um relé que liga um motor (peças extra).',
    passos: ['Pilha 9V ou fonte: bobina + do relé ao +; bobina − ao coletor do PN2222.', 'Díodo 1N4007 em paralelo com a bobina (faixa do lado do +).',
      'Base do transístor → 1K → botão → +; emissor ao −.', 'COM do relé ao +; NA → motor → −.', 'Simule e prima o botão.'],
    teoria: 'O transístor dá a corrente que a bobina precisa (~70mA). O díodo absorve o pico de tensão quando a bobina desliga. O contacto do relé pode ligar cargas grandes — é o princípio das saídas a relé dos PLCs.',
    verificar(c) {
      const e = base(c); if (e) return e;
      const r = c.parts.find(p => p.tipo === 'rele'), m = c.parts.find(p => p.tipo === 'motor'), b = c.parts.find(p => p.tipo === 'botao');
      if (!r || !m || !b) return falta('Precisa do relé, do motor e do botão.');
      if (!c.parts.some(p => p.tipo === 'diodo')) return falta('Falta o díodo de proteção em paralelo com a bobina.');
      const off = analisar(c, { override: { [b.id]: { fechado: false } } }), on = analisar(c, { override: { [b.id]: { fechado: true } } });
      if (off.final.parts[m.id].estado !== 'parado') return falta('O motor roda sem premir o botão. Use o contacto NA.');
      if (!on.final.parts[r.id].on) return falta('O relé não ativa. A bobina recebe corrente pelo transístor?');
      if (on.final.parts[m.id].estado === 'parado') return falta('O relé ativa mas o motor não roda. Ligue COM ao + e NA ao motor.');
      return { ok: true, msg: 'Clic! O relé ativou e o motor está a rodar.' };
    } },

  { id: 'l16-and', titulo: '16. Porta E (AND) — 74HC08', nivel: 'Intermédio',
    objetivo: 'O LED só acende quando os DOIS botões estão premidos.',
    passos: ['Coloque o 74HC08 com o pino 1 na linha e. Pino 14 ao +, pino 7 ao −.', 'Botão A do + para o pino 1; botão B do + para o pino 2.',
      'Resistência de 10K de cada entrada (pinos 1 e 2) ao − (pull-down).', 'Saída (pino 3) → resistência 1K → LED → −.', 'Simule e prima os botões. Veja a tabela de verdade em Instrumentos.'],
    teoria: 'Tabela AND: 0·0=0, 0·1=0, 1·0=0, 1·1=1. É como dois interruptores em série. Num PLC: duas condições ao mesmo tempo (ex.: porta fechada E botão de arranque).',
    verificar: c => portaLogica(c, 'hc08', ([a, b]) => !!(a && b), 2) },
  { id: 'l17-or', titulo: '17. Porta OU (OR) — 74HC32', nivel: 'Intermédio',
    objetivo: 'O LED acende quando QUALQUER um dos botões está premido.',
    passos: ['Mesmo circuito da lição 16, mas com o 74HC32.', 'Pino 14 ao +, 7 ao −; botões nos pinos 1 e 2 com pull-down de 10K; saída no pino 3.', 'Simule e preencha a tabela de verdade.'],
    teoria: 'Tabela OR: 0+0=0, 0+1=1, 1+0=1, 1+1=1. É como dois interruptores em paralelo. Ex.: alarme que dispara com o sensor 1 OU o sensor 2.',
    verificar: c => portaLogica(c, 'hc32', ([a, b]) => !!(a || b), 2) },
  { id: 'l18-not', titulo: '18. Porta NÃO (NOT) — 74HC04', nivel: 'Intermédio',
    objetivo: 'O LED está aceso com o botão solto e apaga quando o botão é premido.',
    passos: ['Coloque o 74HC04 com o pino 1 na linha e. Pino 14 ao +, 7 ao −.', 'Botão do + para o pino 1 (entrada) com pull-down de 10K ao −.', 'Saída (pino 2) → resistência 1K → LED → −.'],
    teoria: 'O inversor troca 0 por 1 e 1 por 0 (Ā). Ex.: uma luz de presença que acende quando NÃO há luz do dia.',
    verificar: c => portaLogica(c, 'hc04', ([a]) => !a, 1) },

  { id: 'l49-nand', titulo: '49. Porta NÃO-E (NAND) — 7400', nivel: 'Intermédio',
    objetivo: 'O LED está aceso e só apaga quando os DOIS botões estão premidos.',
    passos: ['Coloque o 7400 (74HC00) com o pino 1 na linha e. Pino 14 ao +, pino 7 ao −.', 'Botão A do + para o pino 1; botão B do + para o pino 2.',
      'Resistência de 10K de cada entrada (pinos 1 e 2) ao − (pull-down).', 'Saída (pino 3) → resistência 1K → LED → −.', 'Simule, prima os botões e gere a tabela de verdade em Instrumentos. Compare com a da porta AND (lição 16).'],
    teoria: 'NAND = AND seguido de NOT: (A·B)\u0305. Tabela: 0·0→1, 0·1→1, 1·0→1, 1·1→0. É a porta mais usada em eletrónica digital porque é universal: com portas NAND faz-se qualquer outra (NOT, AND, OR…). O 7400 tem 4 portas NAND de 2 entradas.',
    verificar: c => portaLogica(c, 'hc00', ([a, b]) => !(a && b), 2) },

  // ======================= NOVAS AULAS =======================
  { id: 'l19-serie', titulo: '19. LEDs em série', nivel: 'Básico',
    objetivo: 'Acender dois LEDs vermelhos em série com uma só resistência de 220Ω.',
    passos: ['+ → resistência 220Ω → LED 1 → LED 2 → −.', 'O cátodo do 1.º LED liga ao ânodo do 2.º, na mesma coluna.'],
    teoria: 'Em série a corrente é a MESMA em todos os componentes e as tensões somam-se: 1,9V + 1,9V = 3,8V. Sobram 1,2V para a resistência: I = 1,2 / 220 ≈ 5mA.',
    verificar(c) {
      const e = base(c); if (e) return e;
      const a = analisar(c); const s = semCurto(a); if (s) return s;
      const ac = [...a.acesos]; if (ac.length < 2) return falta('Os dois LEDs têm de acender. Estão mesmo em série (cátodo do 1.º no ânodo do 2.º)?');
      const [i1, i2] = ac.map(id => a.final.parts[id].i);
      if (Math.abs(i1 - i2) / Math.max(i1, i2) > 0.05) return falta('Os LEDs acendem mas com correntes diferentes — estão em paralelo, não em série.');
      return { ok: true, msg: `Série confirmada: a mesma corrente (${(i1 * 1000).toFixed(1)}mA) passa nos dois LEDs.` };
    } },
  { id: 'l20-divisor', titulo: '20. Divisor de tensão', nivel: 'Básico',
    objetivo: 'Obter 2,5V a partir de 5V com duas resistências iguais de 10K.',
    passos: ['Resistência de 10K do + para uma coluna.', 'Outra resistência de 10K dessa coluna para o −.', 'Simule e meça a tensão no ponto do meio com o multímetro.'],
    teoria: 'Vsaída = Vin × R2 / (R1 + R2) = 5 × 10K / 20K = 2,5V. Os sensores (LDR, NTC, potenciómetro) usam este princípio.',
    verificar(c) {
      const e = base(c); if (e) return e;
      if (c.parts.filter(p => p.tipo === 'resistencia').length < 2) return falta('Precisa de duas resistências.');
      const a = analisar(c); const s = semCurto(a); if (s) return s;
      const meio = Object.entries(a.final.nodeV).find(([n, v]) => /^c\d+[TB]$/.test(n) && v > 2.3 && v < 2.7);
      return meio ? { ok: true, msg: `O ponto do meio está a ${meio[1].toFixed(2)}V — metade da tensão da fonte.` } : falta('Não encontrei nenhum ponto a ~2,5V. As duas resistências de 10K estão em série entre o + e o −?');
    } },
  { id: 'l21-interruptor', titulo: '21. Interruptor liga/desliga', nivel: 'Básico',
    objetivo: 'Usar o interruptor deslizante para ligar e desligar um LED.',
    passos: ['+ → interruptor → resistência 1K → LED → −.', 'Simule e clique no interruptor para mudar de posição.'],
    teoria: 'Ao contrário do botão, o interruptor mantém a posição. É o «liga/desliga» de qualquer aparelho.',
    verificar(c) {
      const e = base(c); if (e) return e;
      const sw = c.parts.find(p => p.tipo === 'interruptor'); if (!sw) return falta('Falta o interruptor.');
      const off = analisar(c, { override: { [sw.id]: { fechado: false } } }), on = analisar(c, { override: { [sw.id]: { fechado: true } } });
      if (off.acesos.size) return falta('O LED acende com o interruptor desligado — não está em série.');
      if (!on.acesos.size) return falta('Com o interruptor ligado o LED não acende.');
      return { ok: true, msg: 'Desligado = apagado, ligado = aceso. 👍' };
    } },
  { id: 'l22-pilha', titulo: '22. Alimentar com uma pilha de 9V', nivel: 'Básico',
    objetivo: 'Acender um LED a partir da pilha de 9V, sem a fonte.',
    passos: ['Ligue a pilha: fio vermelho (+) numa coluna, preto (−) noutra.', '+ → resistência 1K → LED → −.'],
    teoria: 'Com 9V a corrente sobe: I = (9 − 2) / 1000 ≈ 7mA. Com uma tensão maior é preciso confirmar se a resistência continua adequada.',
    verificar(c) {
      if (!c.parts.some(p => p.tipo === 'pilha9v')) return falta('Falta a pilha de 9V.');
      const a = analisar(c); const s = semCurto(a); if (s) return s;
      if (estadoLeds(a, 'queimado').length) return falta('O LED queimou — falta a resistência.');
      const id = [...a.acesos][0]; if (!id) return falta('O LED não acende. Confirme a polaridade da pilha e do LED.');
      return { ok: true, msg: `LED aceso com ${(a.final.parts[id].i * 1000).toFixed(1)}mA vindos da pilha de 9V.` };
    } },
  { id: 'l23-calcular', titulo: '23. Calcular a resistência do LED azul', nivel: 'Básico',
    objetivo: 'Escolher a resistência para que o LED azul tenha entre 5 e 15mA.',
    passos: ['Calcule: R = (5V − 3V) / 0,01A = 200Ω → use 220Ω (valor do kit).', 'Monte + → 220Ω → LED azul → −.', 'Simule e veja a corrente no painel da peça.'],
    teoria: 'O LED azul (e o branco) precisa de ~3V. R = (Vfonte − VLED) / I. Escolhe-se sempre o valor comercial imediatamente acima.',
    verificar(c) {
      const e = base(c); if (e) return e;
      const a = analisar(c); const s = semCurto(a); if (s) return s;
      const led = c.parts.find(p => p.tipo === 'led' && p.params.cor === 'azul'); if (!led) return falta('Use um LED azul.');
      const r = a.final.parts[led.id]; if (r.estado === 'queimado') return falta('Queimou! A resistência é demasiado pequena.');
      const i = r.i * 1000; if (i < 5) return falta(`Só ${i.toFixed(1)}mA — o LED fica fraco. Use uma resistência menor.`);
      if (i > 15) return falta(`${i.toFixed(1)}mA é demais. Use uma resistência maior.`);
      return { ok: true, msg: `Ótima escolha: ${i.toFixed(1)}mA no LED azul.` };
    } },
  { id: 'l24-paralelo-botoes', titulo: '24. Dois botões em paralelo (OU elétrico)', nivel: 'Básico',
    objetivo: 'O LED acende ao premir o botão A OU o botão B.',
    passos: ['Ligue os dois botões entre as mesmas duas colunas (lado a lado).', 'De um lado o +; do outro lado → 1K → LED → −.', 'Gere a tabela de verdade em Instrumentos.'],
    teoria: 'Botões em paralelo = função OU: basta um fechar para a corrente passar. É assim que se ligam vários botões de chamada de um elevador.',
    verificar: c => logicaBotoes(c, ([a, b]) => !!(a || b), 'OU') },
  { id: 'l25-serie-botoes', titulo: '25. Dois botões em série (E elétrico)', nivel: 'Básico',
    objetivo: 'O LED só acende com os dois botões premidos ao mesmo tempo.',
    passos: ['+ → botão A → botão B → 1K → LED → −.', 'Gere a tabela de verdade.'],
    teoria: 'Botões em série = função E. As prensas industriais usam «comando a duas mãos»: a máquina só desce com as duas mãos nos botões.',
    verificar: c => logicaBotoes(c, ([a, b]) => !!(a && b), 'E') },
  { id: 'l26-atraso', titulo: '26. Atraso ao desligar com condensador', nivel: 'Intermédio',
    objetivo: 'O LED continua aceso um pouco depois de largar o botão.',
    passos: ['+ → botão → coluna X.', 'Condensador 100µF: + na coluna X, − ao −.', 'Coluna X → resistência 1K → LED → −.', 'Simule: prima e largue o botão.'],
    teoria: 'Enquanto o botão está premido o condensador carrega. Ao largar, descarrega pelo LED e mantém-no aceso durante algum tempo (≈ R × C).',
    verificar(c) {
      const e = base(c); if (e) return e;
      const b = c.parts.find(p => p.tipo === 'botao'), cap = c.parts.find(p => p.tipo === 'eletrolitico');
      if (!b || !cap) return falta('Precisa do botão e do condensador eletrolítico.');
      const r = cenario(c, [{ t: 0.1, ler: 'antes' }, { t: 0.15, set: { [b.id]: { fechado: true } } }, { t: 0.6, set: { [b.id]: { fechado: false } } }, { t: 0.66, ler: 'logo' }, { t: 3, ler: 'fim' }]);
      const L = k => acesosEm(c, r[k]).length;
      if (L('antes')) return falta('O LED já está aceso sem premir o botão.');
      if (!L('logo')) return falta('O LED apaga logo ao largar. O condensador está ligado entre o botão e o −, com o + do lado do botão?');
      if (L('fim')) return falta('O LED nunca apaga. Confirme as ligações.');
      return { ok: true, msg: 'O LED manteve-se aceso depois de largar o botão — a energia veio do condensador!' };
    } },
  { id: 'l27-ntc', titulo: '27. Alarme de temperatura com NTC', nivel: 'Intermédio',
    objetivo: 'O LED acende quando a temperatura sobe (acima de ~60 °C).',
    passos: ['Transístor PN2222 com o emissor ao −.', 'Termístor NTC do + para a base; resistência de 1K da base para o −.', 'Coletor → LED → 1K → +.', 'Simule e suba a temperatura no painel do NTC.'],
    teoria: 'O NTC baixa de resistência quando aquece: a tensão na base sobe e o transístor liga o LED. É o princípio de um termóstato.',
    verificar(c) {
      const e = base(c); if (e) return e;
      const t = c.parts.find(p => p.tipo === 'ntc'); if (!t) return falta('Falta o termístor NTC.');
      const frio = analisar(c, { override: { [t.id]: { temp: 20 } } }), quente = analisar(c, { override: { [t.id]: { temp: 90 } } });
      if (frio.acesos.size) return falta('O LED já está aceso a 20 °C. A resistência de 1K deve ir da base para o −.');
      if (!quente.acesos.size) return falta('A 90 °C o LED continua apagado. O NTC deve ir do + para a base.');
      return { ok: true, msg: 'A 20 °C apagado, a 90 °C aceso. Construiu um alarme de temperatura!' };
    } },
  { id: 'l28-ohmimetro', titulo: '28. Resistências em paralelo (ohmímetro)', nivel: 'Intermédio',
    objetivo: 'Ligar duas resistências de 1K em paralelo e medir 500Ω com o multímetro.',
    passos: ['Coloque duas resistências de 1K entre as MESMAS duas colunas.', 'Pare a simulação, rode o multímetro para Ω e meça entre as duas colunas.'],
    teoria: 'Em paralelo: 1/Rt = 1/R1 + 1/R2 → duas iguais dão metade (500Ω). Em série somam-se: 1K + 1K = 2K.',
    verificar(c) {
      const net = c.resolver(); const rs = c.parts.filter(p => p.tipo === 'resistencia');
      for (const r1 of rs) for (const r2 of rs) {
        if (r1 === r2) continue; const n1 = r1.pins.map(net).sort().join(), n2 = r2.pins.map(net).sort().join();
        if (n1 !== n2) continue;
        const m = medirResistencia(c, r1.pins[0], r1.pins[1]), esp = r1.params.r * r2.params.r / (r1.params.r + r2.params.r);
        if (Math.abs(m - esp) / esp < 0.05) return { ok: true, msg: `O ohmímetro lê ${m.toFixed(0)}Ω — exatamente o paralelo de ${r1.params.r}Ω com ${r2.params.r}Ω.` };
      }
      return falta('Não encontrei duas resistências em paralelo (ligadas às mesmas duas colunas).');
    } },
  { id: 'l29-pot-divisor', titulo: '29. Potenciómetro como sinal analógico', nivel: 'Intermédio',
    objetivo: 'Obter uma tensão variável de 0 a 5V no cursor do potenciómetro.',
    passos: ['Uma ponta do potenciómetro ao +, a outra ao −.', 'Meça a tensão no cursor (pino do meio) e rode o potenciómetro.'],
    teoria: 'Este é o sinal analógico mais simples: em automação, um potenciómetro (ou sensor 0–10V) informa o controlador de uma posição ou valor.',
    verificar(c) {
      const e = base(c); if (e) return e;
      const pot = c.parts.find(p => p.tipo === 'pot'); if (!pot) return falta('Falta o potenciómetro.');
      const n = c.resolver()(pot.pins[1]);
      const v = pos => analisar(c, { override: { [pot.id]: { pos } } }).final.nodeV[n] ?? 0;
      const v1 = v(0.1), v2 = v(0.9);
      if (Math.abs(v1 - v2) < 3) return falta('A tensão no cursor quase não muda. As pontas estão no + e no −?');
      return { ok: true, msg: `O cursor vai de ${Math.min(v1, v2).toFixed(2)}V a ${Math.max(v1, v2).toFixed(2)}V.` };
    } },
  { id: 'l30-rgb-botoes', titulo: '30. Escolher a cor do LED RGB com botões', nivel: 'Intermédio',
    objetivo: 'Três botões: cada um acende uma cor diferente do LED RGB.',
    passos: ['LED RGB com o pino comum ao −.', 'Cada cor → resistência 220Ω → botão → +.', 'Prima vários botões ao mesmo tempo para misturar cores.'],
    teoria: 'Com 3 cores e 2 estados cada há 2³ = 8 combinações (incluindo apagado e branco).',
    verificar(c) {
      const e = base(c); if (e) return e;
      const rgb = c.parts.find(p => p.tipo === 'rgb'); const bs = c.parts.filter(p => p.tipo === 'botao');
      if (!rgb || bs.length < 3) return falta('Precisa do LED RGB e de 3 botões.');
      const cores = new Set();
      for (const b of bs) {
        const a = analisar(c, { override: Object.fromEntries(bs.map(x => [x.id, { fechado: x === b }])) });
        const ac = ['r', 'g', 'b'].filter(k => a.acesos.has(`${rgb.id}.${k}`));
        if (ac.length !== 1) return falta('Cada botão deve acender exatamente uma cor.');
        cores.add(ac[0]);
      }
      return cores.size === 3 ? { ok: true, msg: 'Cada botão acende a sua cor: vermelho, verde e azul.' } : falta('Dois botões acendem a mesma cor.');
    } },
  { id: 'l31-diodo-ou', titulo: '31. Porta OU com díodos', nivel: 'Intermédio',
    objetivo: 'Dois botões, cada um com o seu díodo, acendem o mesmo LED sem se misturarem.',
    passos: ['Botão A do + → díodo → coluna X; botão B do + → outro díodo → coluna X (faixas na coluna X).', 'Coluna X → 1K → LED → −.'],
    teoria: 'Os díodos deixam passar a corrente para o LED mas impedem que um botão «alimente» o outro. É a lógica a díodos, usada antes dos circuitos integrados.',
    verificar: c => logicaBotoes(c, ([a, b]) => !!(a || b), 'OU', 'diodo') },
  { id: 'l32-motor', titulo: '32. Comandar um motor com transístor', nivel: 'Intermédio',
    objetivo: 'O botão liga o motor através do PN2222, com díodo de proteção.',
    passos: ['Transístor: emissor ao −.', 'Botão do + → resistência 1K → base.', 'Motor entre o + e o coletor.', 'Díodo 1N4007 em paralelo com o motor (faixa do lado do +).'],
    teoria: 'O motor gasta ~400mA, muito mais do que um botão pequeno ou um controlador aguentam. O transístor faz de interruptor; o díodo protege-o do pico da bobina do motor.',
    verificar(c) {
      const e = base(c); if (e) return e;
      const m = c.parts.find(p => p.tipo === 'motor'), b = c.parts.find(p => p.tipo === 'botao');
      if (!m || !b || !c.parts.some(p => p.tipo === 'npn')) return falta('Precisa do motor, do botão e do transístor.');
      if (!c.parts.some(p => p.tipo === 'diodo')) return falta('Falta o díodo de proteção em paralelo com o motor.');
      const off = analisar(c, { override: { [b.id]: { fechado: false } } }).final.parts[m.id], on = analisar(c, { override: { [b.id]: { fechado: true } } }).final.parts[m.id];
      if (off.estado !== 'parado') return falta('O motor roda sem premir o botão.');
      if (on.estado === 'parado') return falta('Ao premir o botão o motor não roda. Confirme a base e o coletor.');
      return { ok: true, msg: `Motor a ${on.rpm} rpm com ${(on.i * 1000).toFixed(0)}mA — comandado por um simples botão.` };
    } },
  { id: 'l33-alternado', titulo: '33. Pisca-pisca alternado (555)', nivel: 'Avançado',
    objetivo: 'Dois LEDs que piscam alternadamente, como nas passagens de nível.',
    passos: ['Monte o 555 astável (lição 15).', 'LED 1: pino 3 → 1K → LED → −.', 'LED 2: + → LED → 1K → pino 3.'],
    teoria: 'Quando a saída está ALTA o LED 1 acende; quando está BAIXA a corrente vem do + pelo LED 2 para dentro do pino 3. A saída «fornece» e «absorve» corrente.',
    verificar(c) {
      const e = base(c); if (e) return e;
      if (!tem(c, 'ne555')) return falta('Falta o NE555.');
      const a = analisar(c, { tEnd: 6, dt: 2e-3 }); const s = semCurto(a); if (s) return s;
      const p = a.leds.filter(id => a.transicoes[id] >= 3);
      return p.length >= 2 ? { ok: true, msg: 'Os dois LEDs piscam alternadamente. 🚦' } : falta(`Só ${p.length} LED(s) a piscar. O LED 2 deve ir do + para o pino 3.`);
    } },
  { id: 'l34-sirene', titulo: '34. Sirene com buzzer passivo e 555', nivel: 'Avançado',
    objetivo: 'Fazer o buzzer passivo tocar com o sinal do 555.',
    passos: ['Monte o 555 astável com um condensador de 10µF.', 'Ligue o buzzer passivo entre o pino 3 e o −.', 'Simule (ligue o som do aparelho).'],
    teoria: 'O buzzer passivo é um pequeno altifalante: só soa com um sinal a oscilar. Mudando R2 ou C muda o tom.',
    verificar(c) {
      const e = base(c); if (e) return e;
      const bz = c.parts.find(p => p.tipo === 'buzzer_p'); if (!bz || !tem(c, 'ne555')) return falta('Precisa do NE555 e do buzzer passivo.');
      return durante(c, 4, r => r.parts[bz.id].estado === 'a tocar') ? { ok: true, msg: 'Bip-bip-bip! O buzzer passivo toca com o sinal do 555.' } : falta('O buzzer não toca. Ligue-o ao pino 3 e verifique se o 555 está a oscilar.');
    } },
  { id: 'l35-monoestavel', titulo: '35. Temporizador «luz de escada» (555 monoestável)', nivel: 'Avançado',
    objetivo: 'Ao premir o botão o LED fica aceso ~1 segundo e apaga sozinho.',
    passos: ['NE555: 8 e 4 ao +, 1 ao −.', 'Resistência 100K do + aos pinos 6 e 7 (ligados entre si); condensador 10µF dos pinos 6/7 ao −.',
      'Pino 2 com resistência de 10K ao + (pull-up) e botão para o −.', 'Pino 3 → 1K → LED → −.'],
    teoria: 'Tempo ligado: T = 1,1 × R × C = 1,1 × 100 000 × 0,00001 ≈ 1,1s. Com 470µF e 100K seriam ~52s — uma verdadeira luz de escada.',
    verificar(c) {
      const e = base(c); if (e) return e;
      const b = c.parts.find(p => p.tipo === 'botao'); if (!b || !tem(c, 'ne555')) return falta('Precisa do NE555 e do botão.');
      const r = cenario(c, [{ t: 0.2, ler: 'A' }, { t: 0.3, set: { [b.id]: { fechado: true } } }, { t: 0.36, set: { [b.id]: { fechado: false } } }, { t: 0.8, ler: 'B' }, { t: 2.8, ler: 'C' }]);
      const L = k => acesosEm(c, r[k]).length;
      if (L('A')) return falta('O LED já está aceso antes de premir. Confirme o pull-up de 10K no pino 2.');
      if (!L('B')) return falta('Ao premir, o LED não acende. O botão deve ligar o pino 2 ao −.');
      if (L('C')) return falta('O LED não apaga sozinho. Confirme a resistência de 100K e o condensador nos pinos 6/7.');
      return { ok: true, msg: 'Premiu → acendeu → apagou sozinho. Temporizador monoestável a funcionar!' };
    } },
  { id: 'l36-crepuscular-rele', titulo: '36. Iluminação automática com LDR e relé', nivel: 'Avançado',
    objetivo: 'Quando escurece, o relé liga a «lâmpada» (LED); com luz desliga.',
    passos: ['Circuito da LDR (lição 8) com resistência de base de 10K.', 'Relé: bobina + ao +, bobina − ao coletor, díodo em paralelo com a bobina.', 'COM ao +; NA → 1K → LED → −.'],
    teoria: 'É a automação de iluminação pública: sensor (LDR) → comando (transístor) → atuador (relé) → carga (lâmpada).',
    verificar(c) {
      const e = base(c); if (e) return e;
      const l = c.parts.find(p => p.tipo === 'ldr'), r = c.parts.find(p => p.tipo === 'rele'); if (!l || !r) return falta('Precisa da LDR e do relé.');
      const dia = analisar(c, { override: { [l.id]: { luz: 95 } } }), noite = analisar(c, { override: { [l.id]: { luz: 2 } } });
      if (dia.final.parts[r.id].on) return falta('De dia o relé está ativado. A LDR deve ir da base ao −.');
      if (!noite.final.parts[r.id].on) return falta('À noite o relé não ativa. A resistência de base deve ser 10K (o relé precisa de ~70mA).');
      if (!noite.acesos.size || dia.acesos.size) return falta('O relé comuta mas a lâmpada não segue. Use o contacto NA.');
      return { ok: true, msg: 'De dia apagado, à noite o relé liga a lâmpada. Automação completa!' };
    } },
  { id: 'l37-contador', titulo: '37. Contador de impulsos (CD4017)', nivel: 'Avançado',
    objetivo: 'Cada toque no botão avança o LED aceso: Q0 → Q1 → Q2.',
    passos: ['CD4017: 16 ao +, 8, 13 e 15 ao −.', 'Botão do + para o pino 14 (CLK) com pull-down de 10K.', 'LEDs com 1K nas saídas Q0 (pino 3), Q1 (pino 2) e Q2 (pino 4).'],
    teoria: 'Os contadores contam peças numa linha de produção. Na vida real os botões «saltam» (bounce) e podem contar 2 vezes — resolve-se com um condensador ou por software.',
    verificar(c) {
      const e = base(c); if (e) return e;
      const b = c.parts.find(p => p.tipo === 'botao'); if (!b || !tem(c, 'cd4017')) return falta('Precisa do CD4017 e do botão.');
      const r = cenario(c, [{ t: 0.05, ler: 'A' }, { t: 0.1, set: { [b.id]: { fechado: true } } }, { t: 0.15, set: { [b.id]: { fechado: false } } }, { t: 0.2, ler: 'B' },
        { t: 0.25, set: { [b.id]: { fechado: true } } }, { t: 0.3, set: { [b.id]: { fechado: false } } }, { t: 0.35, ler: 'C' }]);
      const s = ['A', 'B', 'C'].map(k => acesosEm(c, r[k]).join());
      if (s.some(x => !x)) return falta('Em algum momento nenhum LED está aceso. Tem LEDs em Q0, Q1 e Q2?');
      return new Set(s).size === 3 ? { ok: true, msg: 'Cada toque avançou para a saída seguinte. 1, 2, 3…' } : falta('O LED não avança. Confirme o botão no pino 14, o pull-down e os pinos 13/15 ao −.');
    } },
  { id: 'l38-sequencial', titulo: '38. Luzes sequenciais (555 + CD4017)', nivel: 'Avançado',
    objetivo: 'Usar o 555 como relógio do CD4017 para acender LEDs em sequência.',
    passos: ['Pisca-pisca 555 com C = 10µF.', 'CD4017: 16 ao +, 8, 13 e 15 ao −.', 'Pino 3 do 555 → pino 14 do 4017.', 'LEDs com 1K em Q0, Q1 e Q2.'],
    teoria: 'O 555 dá impulsos e o 4017 conta-os: é a base dos sequenciadores, semáforos e chenillards.',
    verificar(c) {
      const e = base(c); if (e) return e;
      if (!tem(c, 'ne555') || !tem(c, 'cd4017')) return falta('Precisa do NE555 e do CD4017.');
      const a = analisar(c, { tEnd: 8, dt: 2e-3 }); const s = semCurto(a); if (s) return s;
      return a.acesos.size >= 3 ? { ok: true, msg: `${a.acesos.size} LEDs acenderam em sequência.` } : falta(`Só ${a.acesos.size} LED(s) acenderam. Confirme o relógio (pino 3 → pino 14).`);
    } },
  { id: 'l39-display', titulo: '39. Display de 7 segmentos: o número 7', nivel: 'Intermédio',
    objetivo: 'Acender os segmentos a, b e c para mostrar o número 7.',
    passos: ['Display com o pino 1 na linha e. Pino 3 (comum) ao −.', 'Segmento a (pino 7), b (pino 6) e c (pino 4): cada um com 220Ω ao +.'],
    teoria: 'Cada segmento é um LED. 0 = a b c d e f; 1 = b c; 7 = a b c; 8 = todos. Um descodificador (ex.: CD4511) faz isto automaticamente.',
    verificar(c) {
      const e = base(c); if (e) return e;
      const d = c.parts.find(p => p.tipo === 'display7'); if (!d) return falta('Falta o display de 7 segmentos.');
      const a = analisar(c); const segs = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].filter(k => a.final.parts[`${d.id}.${k}`]?.estado === 'aceso');
      return segs.join('') === 'abc' ? { ok: true, msg: 'O display mostra 7! (segmentos a, b, c)' } : falta(`Segmentos acesos: ${segs.join(', ') || 'nenhum'}. Para o 7 são precisos a, b e c.`);
    } },
  { id: 'l40-xor', titulo: '40. Comutação de escada com XOR (74HC86)', nivel: 'Avançado',
    objetivo: 'Dois interruptores (um em cada ponta da escada) mudam a luz, como os comutadores de casa.',
    passos: ['74HC86: 14 ao +, 7 ao −.', 'Interruptor A do + ao pino 1, interruptor B do + ao pino 2, cada pino com 10K ao −.', 'Pino 3 → 1K → LED → −.'],
    teoria: 'XOR: a luz acende quando os interruptores estão em posições diferentes. Mudar QUALQUER um troca o estado da luz.',
    verificar: c => portaLogica(c, 'hc86', ([a, b]) => a !== b, 2) },
  { id: 'l41-nand-not', titulo: '41. Porta universal: um NOT feito com NAND', nivel: 'Avançado',
    objetivo: 'Ligar as duas entradas de uma porta NAND para obter um inversor.',
    passos: ['74HC00: 14 ao +, 7 ao −.', 'Ligue os pinos 1 e 2 entre si (jumper).', 'Botão do + ao pino 1 com 10K ao −; pino 3 → 1K → LED → −.'],
    teoria: 'NAND(A, A) = NOT A. Com portas NAND consegue construir-se QUALQUER circuito lógico — por isso se chama porta universal.',
    verificar: c => portaLogica(c, 'hc00', ([a]) => !a, 1) },
  { id: 'l42-retencao', titulo: '42. Auto-retenção: arranque e paragem', nivel: 'Avançado',
    objetivo: 'Um toque em ARRANQUE liga o relé e ele fica ligado; o interruptor de PARAGEM desliga-o.',
    passos: ['Interruptor de paragem (ligado) do + para a coluna S.', 'Botão de arranque da coluna S para a bobina + do relé; bobina − ao −; díodo na bobina.',
      'COM do relé à coluna S; NA à bobina + (é o contacto de retenção).', 'Lâmpada: bobina + → 1K → LED → −.'],
    teoria: 'É o circuito mais usado em automação industrial (arranque de motores com contactores): o contacto NA do próprio relé «segura» a bobina depois de largar o botão.',
    verificar(c) {
      const e = base(c); if (e) return e;
      const r = c.parts.find(p => p.tipo === 'rele'), st = c.parts.find(p => p.tipo === 'interruptor'), b = c.parts.find(p => p.tipo === 'botao');
      if (!r || !st || !b) return falta('Precisa do relé, do botão (arranque) e do interruptor (paragem).');
      const x = cenario(c, [{ t: 0, set: { [st.id]: { fechado: true }, [b.id]: { fechado: false } } }, { t: 0.1, ler: 'A' }, { t: 0.2, set: { [b.id]: { fechado: true } } }, { t: 0.3, set: { [b.id]: { fechado: false } } },
        { t: 0.5, ler: 'B' }, { t: 0.6, set: { [st.id]: { fechado: false } } }, { t: 0.8, ler: 'C' }, { t: 0.9, set: { [st.id]: { fechado: true } } }, { t: 1.1, ler: 'D' }]);
      const on = k => x[k].parts[r.id].on;
      if (on('A')) return falta('O relé liga sozinho. O botão de arranque deve estar em série com a bobina.');
      if (!on('B')) return falta('Depois de largar o arranque o relé desligou — falta o contacto de retenção (COM → S, NA → bobina +).');
      if (on('C')) return falta('A paragem não desliga o relé. O interruptor deve alimentar a coluna S.');
      if (on('D')) return falta('Ao voltar a ligar a paragem o relé arrancou sozinho — o arranque não está bem ligado.');
      return { ok: true, msg: 'Arranque → fica ligado; paragem → desliga e não volta sozinho. Auto-retenção perfeita!' };
    } },

  // ======================= CIRCUITOS INTEGRADOS =======================
  { id: 'l48-nor', titulo: '48. Porta NOR (7402)', nivel: 'Intermédio',
    objetivo: 'O LED só acende quando NENHUM dos dois botões está premido.',
    passos: ['7402: 14 ao +, 7 ao −.', 'ATENÇÃO à pinagem: na porta 1 a saída é o pino 1 e as entradas os pinos 2 e 3.', 'Botão do + ao pino 2 e outro ao pino 3, cada um com 10K ao −.', 'Pino 1 → 1K → LED → −.'],
    teoria: 'NOR = NÃO-OU: 0 NOR 0 = 1; tudo o resto = 0. Cada fabricante numera os pinos de forma diferente — consulte sempre a folha de dados (datasheet)!',
    verificar: c => portaLogica(c, 'hc02', ([a, b]) => !(a || b), 2, [2, 3]) },
  { id: 'l43-flipflop', titulo: '43. Memória de 1 bit: flip-flop D (7474)', nivel: 'Avançado',
    objetivo: 'Guardar um bit: o LED fica com o valor de DADOS no momento em que se toca em RELÓGIO.',
    passos: ['74HC74: 14 ao +, 7 ao −. Pinos 1 (CLR) e 4 (PRE) ao + (não usados).', 'Botão DADOS do + ao pino 2 (D) com 10K ao −.', 'Botão RELÓGIO do + ao pino 3 (CLK) com 10K ao −.', 'Pino 5 (Q) → 1K → LED → −.',
      'Simule: prima DADOS e, sem largar, toque em RELÓGIO → acende. Largue tudo: continua aceso! Toque só em RELÓGIO → apaga.'],
    teoria: 'O flip-flop é a base de toda a memória digital (registos, contadores, a RAM do computador). Só «olha» para D no instante em que o relógio sobe.',
    verificar(c) {
      const e = base(c); if (e) return e;
      const ic = c.parts.find(p => p.tipo === 'hc74'); if (!ic) return falta('Falta o 74HC74.');
      const net = c.resolver(), btn = pin => c.parts.find(p => p.tipo === 'botao' && p.pins.some(h => net(h) === net(ic.pins[pin - 1])));
      const d = btn(2), k = btn(3); if (!d || !k) return falta('Precisa de um botão no pino 2 (D) e outro no pino 3 (CLK).');
      const S = (id, v) => ({ [id]: { fechado: v } });
      const r = cenario(c, [{ t: 0.05, set: S(d.id, true) }, { t: 0.1, ler: 'soD' }, { t: 0.15, set: S(k.id, true) }, { t: 0.2, set: S(k.id, false) }, { t: 0.25, set: S(d.id, false) }, { t: 0.35, ler: 'guardou' },
        { t: 0.4, set: S(k.id, true) }, { t: 0.45, set: S(k.id, false) }, { t: 0.55, ler: 'limpou' }]);
      const L = x => acesosEm(c, r[x]).length;
      if (L('soD')) return falta('O LED acendeu só com DADOS — sem relógio não devia mudar. Confirme que o LED está no pino 5 (Q) e PRE (4) ao +.');
      if (!L('guardou')) return falta('Depois do impulso de relógio o LED não ficou aceso. Confirme D (pino 2), CLK (pino 3) e CLR (pino 1) ao +.');
      if (L('limpou')) return falta('Com DADOS a 0 e um novo relógio o LED devia apagar.');
      return { ok: true, msg: 'O flip-flop guardou o 1, manteve-o e depois guardou o 0. Memória de 1 bit a funcionar!' };
    } },
  { id: 'l44-bcd', titulo: '44. Números no display com o CD4511', nivel: 'Avançado',
    objetivo: 'Com 4 interruptores (A=1, B=2, C=4, D=8) escolher o número mostrado no display.',
    passos: ['CD4511: 16 ao +, 8 ao −, LT (3) e BL (4) ao +, LE (5) ao −.', 'Interruptores do + para A (7), B (1), C (2) e D (6), cada entrada com 10K ao −.',
      'Saídas a–g (13, 12, 11, 10, 9, 15, 14) → 220Ω → segmentos do display; comum do display ao −.', 'Simule: ligue A, B e C → 7; ligue A e C → 5.'],
    teoria: 'BCD = cada algarismo decimal escrito com 4 bits. 7 = 0111 (4+2+1). O CD4511 faz o trabalho de acender os segmentos certos.',
    verificar(c) {
      const e = base(c); if (e) return e;
      const ic = c.parts.find(p => p.tipo === 'cd4511'), d = c.parts.find(p => p.tipo === 'display7'); if (!ic || !d) return falta('Precisa do CD4511 e do display.');
      const net = c.resolver(), sw = pin => c.parts.find(p => (p.tipo === 'interruptor' || p.tipo === 'botao') && p.pins.some(h => net(h) === net(ic.pins[pin - 1])));
      const bits = [sw(7), sw(1), sw(2), sw(6)]; if (bits.some(x => !x)) return falta('Ligue um interruptor a cada entrada: A (7), B (1), C (2) e D (6).');
      const mostra = v => { const a = analisar(c, { override: Object.fromEntries(bits.map((b, k) => [b.id, { fechado: !!(v >> k & 1) }])) });
        return ['a', 'b', 'c', 'd', 'e', 'f', 'g'].filter(k => a.final.parts[`${d.id}.${k}`]?.estado === 'aceso').join(''); };
      const s7 = mostra(7), s5 = mostra(5);
      if (s7 !== 'abc') return falta(`Com A+B+C devia aparecer o 7 (a,b,c) mas acendem: ${s7 || 'nenhum'}. Confirme as ligações dos segmentos.`);
      if (s5 !== 'acdfg') return falta(`Com A+C devia aparecer o 5 mas acendem: ${s5 || 'nenhum'}.`);
      return { ok: true, msg: 'O display mostra 7 e 5 conforme os interruptores. Descodificador BCD a funcionar!' };
    } },
  { id: 'l45-comparador', titulo: '45. Comparador com LM358: sensor de luz ajustável', nivel: 'Avançado',
    objetivo: 'O LED acende quando escurece, e o ponto de disparo regula-se no potenciómetro.',
    passos: ['LM358: 8 ao +, 4 ao −.', 'LDR do + para o pino 2 (IN−) e 10K do pino 2 ao −.', 'Potenciómetro entre + e −, com o cursor ligado ao pino 3 (IN+).', 'Pino 1 (OUT) → 1K → LED → −.'],
    teoria: 'O comparador compara duas tensões: OUT = ALTO se IN+ > IN−. Com o potenciómetro escolhe-se o limiar — é assim que se ajustam os sensores na indústria.',
    verificar(c) {
      const e = base(c); if (e) return e;
      const l = c.parts.find(p => p.tipo === 'ldr'); if (!l || !c.parts.some(p => p.tipo === 'lm358')) return falta('Precisa do LM358 e da LDR.');
      const claro = analisar(c, { override: { [l.id]: { luz: 95 } } }), escuro = analisar(c, { override: { [l.id]: { luz: 2 } } });
      if (claro.acesos.size) return falta('Com luz o LED está aceso. A LDR deve ir do + ao pino 2 (IN−) e o limiar ao pino 3 (IN+).');
      if (!escuro.acesos.size) return falta('No escuro o LED não acende. Confirme o LED na saída (pino 1) e o potenciómetro a meio.');
      return { ok: true, msg: 'Com luz apagado, no escuro aceso — e o ponto de disparo ajusta-se no potenciómetro.' };
    } },
  { id: 'l46-7805', titulo: '46. Fonte de 5V com o regulador 7805', nivel: 'Intermédio',
    objetivo: 'Obter 5V estáveis a partir da pilha de 9V para alimentar um LED.',
    passos: ['Pilha 9V: + à ENTRADA do 7805, − à MASSA (pino do meio).', 'SAÍDA do 7805 → 1K → LED → massa.', 'Meça a tensão na saída com o multímetro.'],
    teoria: 'O 7805 «queima» o excesso de tensão em calor: (9 − 5) × corrente. Precisa de pelo menos ~7V na entrada. É o coração de muitas fontes de alimentação.',
    verificar(c) {
      const reg = c.parts.find(p => p.tipo === 'l7805'); if (!reg) return falta('Falta o 7805.');
      if (!c.parts.some(p => p.tipo === 'pilha9v' || p.tipo === 'fonte')) return falta('Falta a alimentação (pilha de 9V).');
      const a = analisar(c); const r = a.final.parts[reg.id];
      if (r.v < 4.7 || r.v > 5.2) return falta(`A saída do 7805 está a ${r.v.toFixed(2)}V. Confirme ENTRADA (+9V), MASSA (−) e SAÍDA.`);
      if (!a.acesos.size) return falta('O 7805 dá 5V mas o LED não acende. Ligue SAÍDA → 1K → LED → massa.');
      return { ok: true, msg: `Saída regulada a ${r.v.toFixed(2)}V a partir dos 9V da pilha.` };
    } },
  { id: 'l47-uln', titulo: '47. Comandar cargas com o ULN2003', nivel: 'Avançado',
    objetivo: 'Um botão na entrada IN1 liga o motor ligado à saída OUT1.',
    passos: ['ULN2003: pino 8 ao −, pino 9 (COM) ao +.', 'Motor entre o + e o pino 16 (OUT1).', 'Botão do + para o pino 1 (IN1).'],
    teoria: 'O ULN2003 tem 7 transístores Darlington com díodos de proteção incluídos (pino COM). É muito usado em placas de automação para comandar relés e motores de passo a partir de um microcontrolador.',
    verificar(c) {
      const e = base(c); if (e) return e;
      const m = c.parts.find(p => p.tipo === 'motor'), b = c.parts.find(p => p.tipo === 'botao'); if (!m || !b || !c.parts.some(p => p.tipo === 'uln2003')) return falta('Precisa do ULN2003, do motor e do botão.');
      const off = analisar(c, { override: { [b.id]: { fechado: false } } }).final.parts[m.id], on = analisar(c, { override: { [b.id]: { fechado: true } } }).final.parts[m.id];
      if (off.estado !== 'parado') return falta('O motor roda sem premir o botão.');
      if (on.estado === 'parado') return falta('Com o botão premido o motor não roda. Motor entre + e pino 16; pino 8 ao −.');
      return { ok: true, msg: `Motor a rodar com ${(on.i * 1000).toFixed(0)}mA comandado pelo ULN2003.` };
    } },

  { id: 'l15-555', titulo: '15. Pisca-pisca com o NE555 (extra)', nivel: 'Avançado',
    objetivo: 'Montar o 555 em modo astável para fazer um LED piscar.',
    passos: ['Coloque o NE555 com o pino 1 na linha e (a cavalo do canal central).',
      'Pino 8 e 4 ao +, pino 1 ao −.', 'R1 = 1K entre + e pino 7; R2 = 10K entre pino 7 e pino 6.',
      'Ligue o pino 6 ao pino 2; condensador 100µF do pino 2 ao −.', 'Pino 3 → resistência 1K → LED → −.'],
    teoria: 'f ≈ 1,44 / ((R1 + 2·R2) · C) = 1,44 / (21000 × 0,0001) ≈ 0,7Hz — o LED pisca uma vez a cada ~1,5s. Troque o LED pelo buzzer passivo e um condensador de 22pF… para ouvir um som!',
    verificar(c) {
      const e = base(c); if (e) return e;
      if (!tem(c, 'ne555')) return falta('Falta o NE555.');
      const a = analisar(c, { tEnd: 6, dt: 2e-3 }); const s = semCurto(a); if (s) return s;
      const pisca = a.leds.filter(id => a.transicoes[id] >= 3);
      if (pisca.length) return { ok: true, msg: `O LED piscou ${Math.floor(a.transicoes[pisca[0]] / 2)} vezes em 6 segundos. Excelente!` };
      if (a.acesos.size) return falta('O LED acende mas não pisca. Verifique R2, o condensador e a ligação entre os pinos 2 e 6.');
      return falta('O LED não acende. Verifique a alimentação do 555 (pinos 8, 4 e 1) e a saída no pino 3.');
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
  'l7-transistor': [['npn', 'c20'], ['jumper', ['a20', 'tn21'], { cor: 'preto' }], ['resistencia', ['a21', 'tp27'], { r: 10000 }],
    ['resistencia', ['a16', 'tp17'], { r: 1000 }], ['led', ['b16', 'b22'], { cor: 'branco' }]],
  'l8-ldr': [['npn', 'c20'], ['jumper', ['a20', 'tn21'], { cor: 'preto' }], ['resistencia', ['a21', 'tp27'], { r: 100000 }],
    ['ldr', ['b21', 'tn25']], ['resistencia', ['a16', 'tp17'], { r: 1000 }], ['led', ['b16', 'b22'], { cor: 'amarelo' }]],
  'l9-buzzer': [['jumper', ['tp5', 'a10']], ['botao', ['b10', 'b13']], ['buzzer_a', ['c13', 'tn15']]],
  'l10-diodo': [['jumper', ['tp5', 'a10']], ['diodo', ['b10', 'b13']], ['resistencia', ['c13', 'c17']], ['led', ['d17', 'd21']], ['jumper', ['e21', 'tn22'], { cor: 'preto' }]],
  'l11-rgb': [['rgb', 'a30'], ['jumper', ['b31', 'tn33'], { cor: 'preto' }], ['resistencia', ['c30', 'tp29'], { r: 220 }],
    ['resistencia', ['c32', 'tp35'], { r: 220 }], ['resistencia', ['c33', 'tp37'], { r: 220 }]],
  'l12-opto': [['opto', 'e20'], ['jumper', ['tp5', 'a10']], ['botao', ['b10', 'b13']], ['resistencia', ['c13', 'a20']], ['jumper', ['a21', 'tn23'], { cor: 'preto' }],
    ['jumper', ['j22', 'bn23'], { cor: 'preto' }], ['led', ['j17', 'i21'], { cor: 'verde' }], ['resistencia', ['i17', 'bp15']]],
  'l13-595': [['hc595', 'e30'], ['jumper', ['j30', 'bp31']], ['jumper', ['a37', 'tn37'], { cor: 'preto' }], ['jumper', ['j36', 'bp37']], ['jumper', ['j33', 'bn33'], { cor: 'preto' }],
    ['jumper', ['j32', 'j22'], { cor: 'amarelo' }], ['botao', ['g22', 'g24']], ['jumper', ['j24', 'bp25']], ['resistencia', ['i22', 'bn21'], { r: 10000 }],
    ['jumper', ['i35', 'j12'], { cor: 'azul' }], ['botao', ['g12', 'g14']], ['jumper', ['j14', 'bp15']], ['resistencia', ['i12', 'bn9'], { r: 10000 }],
    ['jumper', ['i34', 'j44'], { cor: 'verde' }], ['botao', ['g44', 'g46']], ['jumper', ['j46', 'bp45']], ['resistencia', ['i44', 'bn43'], { r: 10000 }],
    ['resistencia', ['g31', 'g50']], ['led', ['h50', 'h52'], { cor: 'vermelho' }], ['jumper', ['i52', 'bn51'], { cor: 'preto' }],
    ['resistencia', ['a30', 'a50']], ['led', ['b50', 'b52'], { cor: 'verde' }], ['jumper', ['c52', 'tn51'], { cor: 'preto' }]],
  'l14-rele': [['rele', 'a40'], ['jumper', ['b40', 'tp39']], ['diodo', ['c41', 'c40']], ['npn', 'h40'], ['jumper', ['j40', 'bn39'], { cor: 'preto' }],
    ['jumper', ['b41', 'g42'], { cor: 'amarelo' }], ['resistencia', ['i41', 'i46']], ['botao', ['j46', 'bp45']],
    ['jumper', ['b42', 'tp43']], ['motor', ['b43', 'b50']], ['jumper', ['c50', 'tn51'], { cor: 'preto' }]],
  'l16-and': [['hc08', 'e30'], ['jumper', ['j30', 'bp31']], ['jumper', ['a36', 'tn37'], { cor: 'preto' }],
    ['botao', ['c30', 'c26']], ['jumper', ['a26', 'tp25']], ['resistencia', ['b30', 'tn31'], { r: 10000 }],
    ['botao', ['d31', 'd22']], ['jumper', ['a22', 'tp21']], ['resistencia', ['b31', 'tn33'], { r: 10000 }],
    ['resistencia', ['a32', 'a40']], ['led', ['b40', 'b42'], { cor: 'verde' }], ['jumper', ['c42', 'tn43'], { cor: 'preto' }]],
  'l18-not': [['hc04', 'e30'], ['jumper', ['j30', 'bp31']], ['jumper', ['a36', 'tn37'], { cor: 'preto' }],
    ['botao', ['c30', 'c26']], ['jumper', ['a26', 'tp25']], ['resistencia', ['b30', 'tn31'], { r: 10000 }],
    ['resistencia', ['a31', 'a40']], ['led', ['b40', 'b42'], { cor: 'vermelho' }], ['jumper', ['c42', 'tn43'], { cor: 'preto' }]],
  'l15-555': [['ne555', 'e20'], ['jumper', ['j20', 'bp21']], ['jumper', ['a23', 'tp23']], ['jumper', ['a20', 'tn21'], { cor: 'preto' }],
    ['resistencia', ['h21', 'bp27'], { r: 1000 }], ['resistencia', ['i21', 'i22'], { r: 10000 }], ['jumper', ['j22', 'b21'], { cor: 'amarelo' }],
    ['eletrolitico', ['c21', 'tn22'], { c: 100e-6 }], ['resistencia', ['b22', 'b30']], ['led', ['a30', 'a32']], ['jumper', ['b32', 'tn33'], { cor: 'preto' }]],
};
SOLUCOES['l49-nand'] = SOLUCOES['l16-and'].map(([t, p, q]) => [t === 'hc08' ? 'hc00' : t, p, t === 'led' ? { cor: 'vermelho' } : q]);
SOLUCOES['l17-or'] = SOLUCOES['l16-and'].map(([t, p, q]) => [t === 'hc08' ? 'hc32' : t, p, t === 'led' ? { cor: 'amarelo' } : q]);

// ---- soluções das novas aulas
const S555b = SOLUCOES['l15-555'].slice(0, 7);
Object.assign(SOLUCOES, {
  'l19-serie': [['jumper', ['tp5', 'a10']], ['resistencia', ['b10', 'b14'], { r: 220 }], ['led', ['c14', 'c18'], { cor: 'vermelho' }], ['led', ['d18', 'd22'], { cor: 'vermelho' }], ['jumper', ['e22', 'tn23'], { cor: 'preto' }]],
  'l20-divisor': [['resistencia', ['tp5', 'a10'], { r: 10000 }], ['resistencia', ['b10', 'tn11'], { r: 10000 }]],
  'l21-interruptor': [['jumper', ['tp5', 'a10']], ['interruptor', ['b10', 'b13']], ['resistencia', ['c13', 'c17']], ['led', ['d17', 'd21'], { cor: 'amarelo' }], ['jumper', ['e21', 'tn22'], { cor: 'preto' }]],
  'l22-pilha': [['pilha9v', ['a40', 'a45']], ['resistencia', ['b40', 'b44']], ['led', ['c44', 'c48'], { cor: 'amarelo' }], ['jumper', ['d48', 'c45'], { cor: 'preto' }]],
  'l23-calcular': [['jumper', ['tp5', 'a10']], ['resistencia', ['b10', 'b14'], { r: 220 }], ['led', ['c14', 'c18'], { cor: 'azul' }], ['jumper', ['d18', 'tn19'], { cor: 'preto' }]],
  'l24-paralelo-botoes': [['jumper', ['tp5', 'a10']], ['botao', ['b10', 'b13']], ['botao', ['c10', 'c13']], ['resistencia', ['d13', 'd17']], ['led', ['e17', 'e21']], ['jumper', ['a21', 'tn22'], { cor: 'preto' }]],
  'l25-serie-botoes': [['jumper', ['tp5', 'a10']], ['botao', ['b10', 'b13']], ['botao', ['c13', 'c16']], ['resistencia', ['d16', 'd20']], ['led', ['e20', 'e24'], { cor: 'vermelho' }], ['jumper', ['a24', 'tn25'], { cor: 'preto' }]],
  'l26-atraso': [['jumper', ['tp5', 'a10']], ['botao', ['b10', 'b13']], ['eletrolitico', ['c13', 'tn15'], { c: 100e-6 }], ['resistencia', ['d13', 'd17']], ['led', ['e17', 'e21']], ['jumper', ['a21', 'tn22'], { cor: 'preto' }]],
  'l27-ntc': [['npn', 'c30'], ['jumper', ['a30', 'tn31'], { cor: 'preto' }], ['ntc', ['a31', 'tp33']], ['resistencia', ['b31', 'tn37'], { r: 1000 }],
    ['resistencia', ['a26', 'tp25'], { r: 1000 }], ['led', ['b26', 'b32'], { cor: 'vermelho' }]],
  'l28-ohmimetro': [['resistencia', ['a40', 'a45']], ['resistencia', ['b40', 'b45']]],
  'l29-pot-divisor': [['pot', 'b40'], ['jumper', ['a40', 'tp39']], ['jumper', ['a42', 'tn43'], { cor: 'preto' }]],
  'l30-rgb-botoes': [['rgb', 'a30'], ['jumper', ['b31', 'tn33'], { cor: 'preto' }],
    ['resistencia', ['b30', 'b26'], { r: 220 }], ['botao', ['c26', 'tp27']], ['resistencia', ['b32', 'b36'], { r: 220 }], ['botao', ['c36', 'tp37']],
    ['resistencia', ['c33', 'c40'], { r: 220 }], ['botao', ['d40', 'tp41']]],
  'l31-diodo-ou': [['botao', ['tp9', 'a12']], ['diodo', ['b12', 'b16']], ['botao', ['tp11', 'a18']], ['diodo', ['b18', 'c16']],
    ['resistencia', ['d16', 'd22']], ['led', ['e22', 'e26'], { cor: 'verde' }], ['jumper', ['a26', 'tn27'], { cor: 'preto' }]],
  'l32-motor': [['npn', 'h40'], ['jumper', ['j40', 'bn39'], { cor: 'preto' }], ['resistencia', ['i41', 'i46']], ['botao', ['j46', 'bp45']],
    ['motor', ['bp43', 'g42']], ['diodo', ['f42', 'bp47']]],
  'l33-alternado': [...S555b, ['eletrolitico', ['c21', 'tn22'], { c: 100e-6 }], ['resistencia', ['b22', 'b30']], ['led', ['a30', 'a32'], { cor: 'vermelho' }], ['jumper', ['b32', 'tn33'], { cor: 'preto' }],
    ['led', ['tp35', 'c35'], { cor: 'vermelho' }], ['resistencia', ['d35', 'd22']]],
  'l34-sirene': [...S555b, ['eletrolitico', ['c21', 'tn22'], { c: 10e-6 }], ['buzzer_p', ['b22', 'tn33']]],
  'l35-monoestavel': [['ne555', 'e20'], ['jumper', ['j20', 'bp21']], ['jumper', ['a23', 'tp23']], ['jumper', ['a20', 'tn21'], { cor: 'preto' }],
    ['resistencia', ['h21', 'bp27'], { r: 100000 }], ['jumper', ['i22', 'i21'], { cor: 'amarelo' }], ['eletrolitico', ['g22', 'bn23'], { c: 10e-6 }],
    ['resistencia', ['b21', 'tp27'], { r: 10000 }], ['botao', ['c21', 'c17']], ['jumper', ['a17', 'tn17'], { cor: 'preto' }],
    ['resistencia', ['b22', 'b30']], ['led', ['a30', 'a32'], { cor: 'amarelo' }], ['jumper', ['b32', 'tn33'], { cor: 'preto' }]],
  'l36-crepuscular-rele': [['npn', 'c20'], ['jumper', ['a20', 'tn21'], { cor: 'preto' }], ['resistencia', ['a21', 'tp27'], { r: 10000 }], ['ldr', ['b21', 'tn25']],
    ['rele', 'a40'], ['jumper', ['b40', 'tp39']], ['diodo', ['c41', 'c40']], ['jumper', ['b41', 'b22'], { cor: 'azul' }],
    ['jumper', ['b42', 'tp43']], ['resistencia', ['b43', 'b48']], ['led', ['c48', 'c52'], { cor: 'branco' }], ['jumper', ['d52', 'tn53'], { cor: 'preto' }]],
  'l37-contador': [['cd4017', 'e40'], ['jumper', ['j40', 'bp39']], ['jumper', ['a47', 'tn45'], { cor: 'preto' }], ['jumper', ['j43', 'bn43'], { cor: 'preto' }], ['jumper', ['j41', 'bn45'], { cor: 'preto' }],
    ['botao', ['i42', 'bp47']], ['resistencia', ['h42', 'bn49'], { r: 10000 }],
    ['resistencia', ['a42', 'a55']], ['led', ['b55', 'b57'], { cor: 'vermelho' }], ['jumper', ['c57', 'tn57'], { cor: 'preto' }],
    ['resistencia', ['a41', 'a50']], ['led', ['b50', 'b52'], { cor: 'amarelo' }], ['jumper', ['c52', 'tn51'], { cor: 'preto' }],
    ['resistencia', ['a43', 'a60']], ['led', ['b60', 'b62'], { cor: 'verde' }], ['jumper', ['c62', 'tn61'], { cor: 'preto' }]],
  'l38-sequencial': [...S555b, ['eletrolitico', ['c21', 'tn22'], { c: 10e-6 }],
    ['cd4017', 'e40'], ['jumper', ['j40', 'bp39']], ['jumper', ['a47', 'tn45'], { cor: 'preto' }], ['jumper', ['j43', 'bn43'], { cor: 'preto' }],
    ['jumper', ['j41', 'bn45'], { cor: 'preto' }], ['jumper', ['b22', 'i42'], { cor: 'azul' }],
    ['resistencia', ['a42', 'a55']], ['led', ['b55', 'b57'], { cor: 'vermelho' }], ['jumper', ['c57', 'tn57'], { cor: 'preto' }],
    ['resistencia', ['a41', 'a50']], ['led', ['b50', 'b52'], { cor: 'amarelo' }], ['jumper', ['c52', 'tn51'], { cor: 'preto' }],
    ['resistencia', ['a43', 'a60']], ['led', ['b60', 'b62'], { cor: 'verde' }], ['jumper', ['c62', 'tn61'], { cor: 'preto' }]],
  'l39-display': [['display7', 'e40'], ['jumper', ['a42', 'tn43'], { cor: 'preto' }], ['resistencia', ['a43', 'tp45'], { r: 220 }],
    ['resistencia', ['j44', 'bp45'], { r: 220 }], ['resistencia', ['j43', 'bp49'], { r: 220 }]],
  'l40-xor': SOLUCOES['l16-and'].map(([t, p, q]) => [t === 'hc08' ? 'hc86' : t === 'botao' ? 'interruptor' : t, p, q]),
  'l41-nand-not': [['hc00', 'e30'], ['jumper', ['j30', 'bp31']], ['jumper', ['a36', 'tn37'], { cor: 'preto' }],
    ['botao', ['c30', 'c26']], ['jumper', ['a26', 'tp25']], ['resistencia', ['b30', 'tn31'], { r: 10000 }], ['jumper', ['d31', 'd30'], { cor: 'amarelo' }],
    ['resistencia', ['a32', 'a40']], ['led', ['b40', 'b42'], { cor: 'vermelho' }], ['jumper', ['c42', 'tn43'], { cor: 'preto' }]],
  'l42-retencao': [['rele', 'a40'], ['interruptor', ['tp35', 'a35'], { fechado: true }], ['botao', ['b35', 'b40']], ['jumper', ['c35', 'c42'], { cor: 'amarelo' }],
    ['jumper', ['b43', 'c40'], { cor: 'azul' }], ['jumper', ['b41', 'tn41'], { cor: 'preto' }], ['diodo', ['c41', 'd40']],
    ['resistencia', ['e40', 'e46']], ['led', ['d46', 'd48'], { cor: 'vermelho' }], ['jumper', ['c48', 'tn47'], { cor: 'preto' }]],
});

Object.assign(SOLUCOES, {
  'l48-nor': [['hc02', 'e30'], ['jumper', ['j30', 'bp31']], ['jumper', ['a36', 'tn37'], { cor: 'preto' }],
    ['botao', ['c31', 'c26']], ['jumper', ['a26', 'tp25']], ['resistencia', ['b31', 'tn33'], { r: 10000 }],
    ['botao', ['d32', 'd22']], ['jumper', ['a22', 'tp21']], ['resistencia', ['b32', 'tn35'], { r: 10000 }],
    ['resistencia', ['a30', 'a40']], ['led', ['b40', 'b42'], { cor: 'verde' }], ['jumper', ['c42', 'tn43'], { cor: 'preto' }]],
  'l43-flipflop': [['hc74', 'e30'], ['jumper', ['j30', 'bp31']], ['jumper', ['a36', 'tn37'], { cor: 'preto' }], ['jumper', ['a30', 'tp29']], ['jumper', ['a33', 'tp33']],
    ['botao', ['b31', 'b25']], ['jumper', ['a25', 'tp25']], ['resistencia', ['c31', 'tn31'], { r: 10000 }],
    ['botao', ['b32', 'b38']], ['jumper', ['a38', 'tp39']], ['resistencia', ['c32', 'tn35'], { r: 10000 }],
    ['resistencia', ['a34', 'a44']], ['led', ['b44', 'b46'], { cor: 'vermelho' }], ['jumper', ['c46', 'tn45'], { cor: 'preto' }]],
  'l44-bcd': [['cd4511', 'e20'], ['display7', 'e45'], ['jumper', ['j20', 'bp21']], ['jumper', ['a27', 'tn27'], { cor: 'preto' }],
    ['jumper', ['a22', 'tp23']], ['jumper', ['a23', 'tp22']], ['jumper', ['a24', 'tn25'], { cor: 'preto' }], ['jumper', ['a47', 'tn47'], { cor: 'preto' }],
    ['resistencia', ['g23', 'g48'], { r: 220 }], ['resistencia', ['h24', 'h49'], { r: 220 }], ['resistencia', ['i25', 'b48'], { r: 220 }], ['resistencia', ['j26', 'b46'], { r: 220 }],
    ['resistencia', ['g27', 'b45'], { r: 220 }], ['resistencia', ['g21', 'g46'], { r: 220 }], ['resistencia', ['h22', 'h45'], { r: 220 }],
    ['interruptor', ['b26', 'tp27']], ['resistencia', ['c26', 'tn28'], { r: 10000 }], ['interruptor', ['b20', 'tp19']], ['resistencia', ['c20', 'tn19'], { r: 10000 }],
    ['interruptor', ['b21', 'tp21']], ['resistencia', ['c21', 'tn21'], { r: 10000 }], ['interruptor', ['b25', 'tp25']], ['resistencia', ['c25', 'tn29'], { r: 10000 }]],
  'l45-comparador': [['lm358', 'e40'], ['jumper', ['j40', 'bp39']], ['jumper', ['a43', 'tn43'], { cor: 'preto' }],
    ['ldr', ['a41', 'tp37']], ['resistencia', ['b41', 'tn41'], { r: 10000 }],
    ['pot', 'h30'], ['jumper', ['j30', 'bp31']], ['jumper', ['j32', 'bn33'], { cor: 'preto' }], ['jumper', ['j31', 'b42'], { cor: 'amarelo' }],
    ['resistencia', ['a40', 'a50']], ['led', ['b50', 'b52'], { cor: 'amarelo' }], ['jumper', ['c52', 'tn51'], { cor: 'preto' }]],
  'l46-7805': [['pilha9v', ['a35', 'a37']], ['l7805', 'c40'], ['jumper', ['b35', 'b40']], ['jumper', ['b37', 'b41'], { cor: 'preto' }],
    ['resistencia', ['d42', 'd48']], ['led', ['e48', 'e52'], { cor: 'verde' }], ['jumper', ['d52', 'a41'], { cor: 'preto' }]],
  'l47-uln': [['uln2003', 'e40'], ['jumper', ['a47', 'tn47'], { cor: 'preto' }], ['jumper', ['j47', 'bp47']], ['botao', ['a40', 'tp39']], ['motor', ['bp41', 'j40']]],
});
