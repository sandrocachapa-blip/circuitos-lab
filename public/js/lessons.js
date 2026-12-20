// Lições guiadas do curso e respetivas verificações automáticas.
import { Simulator } from './sim.js';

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

function portaLogica(c, tipoCI, fn, nEntradas) {
  const e = base(c); if (e) return e;
  const ic = c.parts.find(p => p.tipo === tipoCI); if (!ic) return falta(`Falta o circuito integrado ${tipoCI.replace('hc', '74HC')}.`);
  const net = c.resolver();
  const btnDe = pin => c.parts.find(p => (p.tipo === 'botao' || p.tipo === 'interruptor') && p.pins.some(h => net(h) === net(ic.pins[pin - 1])));
  const ins = [btnDe(1), nEntradas > 1 ? btnDe(2) : null].filter(Boolean);
  if (ins.length < nEntradas) return falta(nEntradas > 1 ? 'Ligue um botão à entrada 1A (pino 1) e outro à entrada 1B (pino 2).' : 'Ligue um botão à entrada 1A (pino 1).');
  if (!c.parts.some(p => p.tipo === 'led')) return falta('Falta o LED na saída.');
  const t = tabelaVerdade(c, ins);
  const erradas = t.linhas.filter(l => (l.saidas[0] === 1) !== fn(l.entradas));
  if (erradas.length) return falta(`A tabela de verdade não bate certo em ${erradas.length} combinação(ões) (ex.: entradas ${erradas[0].entradas.join(',')} → LED ${erradas[0].saidas[0]}). Tem as resistências de pull-down e a saída certa?`);
  return { ok: true, msg: `Tabela de verdade correta! ${t.linhas.map(l => `${l.entradas.join('')}→${l.saidas[0]}`).join('  ')}` };
}

const tem = (c, tipo, n = 1) => c.parts.filter(p => p.tipo === tipo).length >= n;
const temFonte = c => c.parts.some(p => (p.tipo === 'fonte' && p.params.ligado) || p.tipo === 'pilha9v' || p.tipo === 'pilhasAA');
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
SOLUCOES['l17-or'] = SOLUCOES['l16-and'].map(([t, p, q]) => [t === 'hc08' ? 'hc32' : t, p, t === 'led' ? { cor: 'amarelo' } : q]);
