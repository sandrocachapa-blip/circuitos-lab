// Catálogo de peças do kit (iguais às do curso) e conversão para elementos do simulador.
import { holeAt, hole } from './board.js';

export const R_VALORES = [10, 100, 220, 330, 1000, 2000, 5100, 10000, 100000, 1000000];
export const C_VALORES = [10e-6, 100e-6];
export const CC_VALORES = [22e-12, 100e-9];
export const JUMPER_CORES = ['vermelho', 'preto', 'azul', 'amarelo', 'verde', 'laranja', 'branco'];

export function fmtR(r) { return r >= 1e6 ? `${+(r / 1e6).toFixed(2)}MΩ` : r >= 1000 ? `${+(r / 1000).toFixed(2)}KΩ` : `${r}Ω`; }
export function fmtC(c) { return c >= 1e-6 ? `${+(c * 1e6).toFixed(2)}µF` : c >= 1e-9 ? `${+(c * 1e9).toFixed(1)}nF` : `${+(c * 1e12).toFixed(0)}pF`; }
export function ldrR(luz) { return 10 ** (6 - 3 * luz / 100); }
export function ntcR(temp) { return 10000 * Math.exp(3950 * (1 / (temp + 273.15) - 1 / 298.15)); }

// Cores das 5 faixas (resistências de filme metálico azuis, como no kit)
const BANDAS = ['#111', '#7b3f00', '#d11', '#f80', '#ee0', '#0a0', '#22c', '#80c', '#888', '#fff'];
export function resistorBands(r) {
  const exp = Math.floor(Math.log10(r)) - 2;
  const d = String(Math.round(r / 10 ** exp)).padStart(3, '0');
  return [BANDAS[+d[0]], BANDAS[+d[1]], BANDAS[+d[2]], exp >= 0 ? BANDAS[exp] : '#c9a227', '#7b3f00'];
}

/**
 * modo: 'dois' = 2 cliques; 'linha3' = 3 furos seguidos na mesma linha; 'dip' = integrado a cavalo do canal central;
 * 'fonte' = encaixa nas calhas na ponta esquerda.
 */
export const PARTS = {
  fonte: { nome: 'Fonte HW-131', grupo: 'Alimentação', modo: 'fonte',
    params: { vTop: 5, vBot: 5, ligado: true },
    info: 'Módulo de alimentação para breadboard. Encaixa nas calhas e dá 5V ou 3,3V em cada lado (jumpers amarelos).' },
  jumper: { nome: 'Jumper', grupo: 'Ligações', modo: 'dois', params: { cor: 'vermelho' },
    info: 'Fio de ligação macho-macho (65 no kit). Liga dois pontos da breadboard.' },
  resistencia: { nome: 'Resistência', grupo: 'Passivos', modo: 'dois', params: { r: 1000 },
    info: 'Limita a corrente. Lei de Ohm: I = V / R. O LED precisa sempre de uma resistência em série (220Ω a 1KΩ).' },
  eletrolitico: { nome: 'Condensador eletrolítico', grupo: 'Passivos', modo: 'dois', params: { c: 100e-6, vmax: 50 },
    info: 'Armazena carga. Tem polaridade: perna comprida (+); a faixa marca o (−). 1.º clique = +. Kit: 10µF e 100µF / 50V.' },
  ceramico: { nome: 'Condensador cerâmico', grupo: 'Passivos', modo: 'dois', params: { c: 100e-9 },
    info: 'Sem polaridade. 104 = 100nF (filtro de ruído); 22pF (usado com cristais).' },
  pot: { nome: 'Potenciómetro de precisão 10K', grupo: 'Passivos', modo: 'linha3', params: { r: 10000, pos: 0.5 },
    info: 'Resistência variável com 3 pinos: as pontas e o cursor (pino do meio). Rode o parafuso para mudar o valor.' },
  ldr: { nome: 'Fotoresistência (LDR)', grupo: 'Sensores', modo: 'dois', params: { luz: 70 },
    info: 'A resistência desce com a luz: ~1KΩ com muita luz, ~1MΩ no escuro. Mude a luz ambiente no painel da peça.' },
  ntc: { nome: 'Termístor NTC 10K', grupo: 'Sensores', modo: 'dois', params: { temp: 25 },
    info: 'Sensor de temperatura: 10KΩ a 25 °C e a resistência desce quando aquece. Mude a temperatura no painel da peça.' },
  led: { nome: 'LED', grupo: 'Semicondutores', modo: 'dois', params: { cor: 'verde' },
    info: 'Díodo emissor de luz. A perna comprida é o ânodo (+). 1.º clique = ânodo, 2.º clique = cátodo (−).' },
  rgb: { nome: 'LED RGB', grupo: 'Semicondutores', modo: 'linha4', params: {},
    info: 'Três LEDs num só (cátodo comum = perna mais comprida). Pinos: R, − comum, G, B. Cada cor precisa da sua resistência.' },
  diodo: { nome: 'Díodo 1N4007', grupo: 'Semicondutores', modo: 'dois', params: {},
    info: 'Só deixa passar corrente num sentido (do ânodo para o cátodo, marcado pela faixa). 1.º clique = ânodo. Queda ≈ 0,7V.' },
  npn: { nome: 'Transístor PN2222', grupo: 'Semicondutores', modo: 'linha3', params: { beta: 200 },
    info: 'Transístor NPN usado como interruptor. Pinos (face plana para si, da esquerda para a direita): Emissor, Base, Coletor.' },
  opto: { nome: 'Optoacoplador 4N35', grupo: 'Integrados', modo: 'dip', pinos: 6, params: {},
    info: 'Liga dois circuitos só por luz (isolamento). Pinos: 1 ânodo, 2 cátodo, 4 emissor, 5 coletor, 6 base. Muito usado em automação (PLC).' },
  hc595: { nome: '74HC595 (registo)', grupo: 'Integrados', modo: 'dip', pinos: 16, params: {},
    info: 'Registo de deslocamento: recebe bits um a um (SER + SRCLK) e mostra-os nas 8 saídas QA–QH ao dar o trinco (RCLK). 16 VCC, 8 GND, 10 ao +, 13 ao −.' },
  botao: { nome: 'Botão de pressão', grupo: 'Interruptores e som', modo: 'dois', params: { fechado: false, momentaneo: true },
    info: 'Fecha o circuito só enquanto está premido. Durante a simulação, clique nele para premir.' },
  buzzer_a: { nome: 'Buzzer ativo', grupo: 'Interruptores e som', modo: 'dois', params: { ativo: true },
    info: 'Apita sozinho quando recebe tensão (tem oscilador interno). Perna comprida no +.' },
  buzzer_p: { nome: 'Buzzer passivo', grupo: 'Interruptores e som', modo: 'dois', params: { ativo: false },
    info: 'Não tem oscilador: só faz som com um sinal a ligar e desligar (ex.: saída do 555). Com tensão fixa dá apenas um clique.' },
  pilha9v: { nome: 'Pilha 9V', grupo: 'Extra (fora do kit)', modo: 'dois', params: { v: 9 },
    info: 'Pilha de 9V com conector de mola. 1.º clique = fio vermelho (+), 2.º = fio preto (−). Também pode alimentar a fonte HW-131.' },
  pilhasAA: { nome: 'Suporte 2× pilhas AA (3V)', grupo: 'Extra (fora do kit)', modo: 'dois', params: { v: 3 },
    info: 'Duas pilhas AA de 1,5V em série = 3V. 1.º clique = fio vermelho (+), 2.º = fio preto (−).' },
  interruptor: { nome: 'Interruptor deslizante', grupo: 'Extra (fora do kit)', modo: 'dois', params: { fechado: false },
    info: 'Liga/desliga e fica na posição. Durante a simulação, clique nele para mudar.' },
  motor: { nome: 'Motor DC', grupo: 'Extra (fora do kit)', modo: 'dois', params: {},
    info: 'Motor de 3–6V. Gasta muita corrente (~400mA a 5V): para comandá-lo a partir de um circuito use um transístor ou um relé.' },
  rele: { nome: 'Relé 5V', grupo: 'Extra (fora do kit)', modo: 'linha5', params: {},
    info: 'Interruptor comandado por um eletroíman. Pinos: bobina +, bobina −, COM, NA (normalmente aberto), NF (normalmente fechado). Use sempre um díodo em paralelo com a bobina.' },
  display7: { nome: 'Display 7 segmentos', grupo: 'Extra (fora do kit)', modo: 'dip', pinos: 10, params: {},
    info: 'Cátodo comum (5161AS). Pinos: 1 e, 2 d, 3 −, 4 c, 5 ponto, 6 b, 7 a, 8 −, 9 f, 10 g. Cada segmento é um LED e precisa de resistência (220Ω).' },
  ne555: { nome: 'NE555 (temporizador)', grupo: 'Extra (fora do kit)', modo: 'dip', pinos: 8, params: {},
    info: 'Temporizador clássico. Pinos: 1 GND, 2 TRIG, 3 OUT, 4 RESET, 5 CTRL, 6 THR, 7 DIS, 8 VCC. Coloque o pino 1 na linha e.' },
  cd4017: { nome: 'CD4017 (contador)', grupo: 'Extra (fora do kit)', modo: 'dip', pinos: 16, params: {},
    info: 'Contador de décadas: a cada impulso no pino 14 (CLK) acende a saída seguinte Q0…Q9. 16 VDD, 8 VSS, 13 e 15 ao −.' },
};

export const PIN_NOMES = {
  led: ['Ânodo (+)', 'Cátodo (−)'], eletrolitico: ['+', '−'], npn: ['Emissor', 'Base', 'Coletor'], rgb: ['Vermelho', '− comum', 'Verde', 'Azul'], diodo: ['Ânodo', 'Cátodo (faixa)'], buzzer_a: ['+', '−'], buzzer_p: ['+', '−'],
  opto: ['1 Ânodo', '2 Cátodo', '3 NC', '4 Emissor', '5 Coletor', '6 Base'],
  hc595: ['1 QB', '2 QC', '3 QD', '4 QE', '5 QF', '6 QG', '7 QH', '8 GND', "9 QH'", '10 SRCLR', '11 SRCLK', '12 RCLK', '13 OE', '14 SER', '15 QA', '16 VCC'], pot: ['Ponta 1', 'Cursor', 'Ponta 2'],
  ne555: ['1 GND', '2 TRIG', '3 OUT', '4 RESET', '5 CTRL', '6 THR', '7 DIS', '8 VCC'],
  fonte: ['+ sup.', '− sup.', '− inf.', '+ inf.'], pilha9v: ['+ (vermelho)', '− (preto)'], pilhasAA: ['+ (vermelho)', '− (preto)'], motor: ['Terminal 1', 'Terminal 2'],
  rele: ['Bobina +', 'Bobina −', 'COM', 'NA', 'NF'],
  display7: ['1 e', '2 d', '3 −', '4 c', '5 ponto', '6 b', '7 a', '8 −', '9 f', '10 g'],
  cd4017: ['1 Q5', '2 Q1', '3 Q0', '4 Q2', '5 Q6', '6 Q7', '7 Q3', '8 VSS', '9 Q8', '10 Q4', '11 Q9', '12 CO', '13 INH', '14 CLK', '15 RST', '16 VDD'],
};

/** Calcula os furos ocupados a partir do furo clicado (para modos de um só clique). */
export function autoPins(tipo, holeId) {
  const def = PARTS[tipo]; const h = hole(holeId);
  if (def.modo === 'fonte') return ['tp3', 'tn3', 'bn3', 'bp3'];
  if (!h || h.rail) return null;
  if (/^linha\d$/.test(def.modo)) {
    const pins = [...Array(+def.modo.slice(5)).keys()].map(k => holeAt(h.row, h.col + k)?.id);
    return pins.every(Boolean) ? pins : null;
  }
  if (def.modo === 'dip') {
    const half = def.pinos / 2, c = h.col;
    const top = [], bot = [];
    for (let k = 0; k < half; k++) { top.push(holeAt('e', c + k)?.id); bot.push(holeAt('f', c + half - 1 - k)?.id); }
    const pins = [...top, ...bot];
    return pins.every(Boolean) ? pins : null;
  }
  return null;
}

/** Converte uma peça em elementos do simulador. net(i) devolve a rede do pino i. */
export function toElements(part, net) {
  const p = part.params, id = part.id;
  switch (part.tipo) {
    case 'jumper': return []; // tratado como ligação ideal (fusão de redes)
    case 'fonte': return p.ligado ? [
      { id: `${id}.sup`, type: 'V', nodes: [net(0), net(1)], params: { v: p.vTop } },
      { id: `${id}.inf`, type: 'V', nodes: [net(3), net(2)], params: { v: p.vBot } }] : [];
    case 'resistencia': return [{ id, type: 'R', nodes: [net(0), net(1)], params: { r: p.r } }];
    case 'eletrolitico': return [{ id, type: 'C', nodes: [net(0), net(1)], params: { c: p.c, vmax: p.vmax, polar: true } }];
    case 'ceramico': return [{ id, type: 'C', nodes: [net(0), net(1)], params: { c: p.c } }];
    case 'pot': return [
      { id: `${id}.a`, type: 'R', nodes: [net(0), net(1)], params: { r: p.r * p.pos + 1 } },
      { id: `${id}.b`, type: 'R', nodes: [net(1), net(2)], params: { r: p.r * (1 - p.pos) + 1 } }];
    case 'led': return [{ id, type: 'LED', nodes: [net(0), net(1)], params: p }];
    case 'npn': return [{ id, type: 'NPN', nodes: [net(2), net(1), net(0)], params: { beta: p.beta } }];
    case 'ldr': return [{ id, type: 'R', nodes: [net(0), net(1)], params: { r: ldrR(p.luz) } }];
    case 'ntc': return [{ id, type: 'R', nodes: [net(0), net(1)], params: { r: ntcR(p.temp) } }];
    case 'diodo': return [{ id, type: 'DIODE', nodes: [net(0), net(1)], params: {} }];
    case 'rgb': return ['r', 'g', 'b'].map((c, k) => ({ id: `${id}.${c}`, type: 'LED', nodes: [net([0, 2, 3][k]), net(1)], params: p[`q${c}`] ? { cor: `rgb-${c}`, queimado: true } : { cor: `rgb-${c}` } }));
    case 'buzzer_a': case 'buzzer_p': return [{ id, type: 'BUZZ', nodes: [net(0), net(1)], params: p }];
    case 'opto': return [{ id, type: 'OPTO', nodes: part.pins.map((_, k) => net(k)), params: {} }];
    case 'hc595': return [{ id, type: 'HC595', nodes: part.pins.map((_, k) => net(k)), params: {} }];
    case 'ne555': return [{ id, type: 'NE555', nodes: part.pins.map((_, k) => net(k)), params: {} }];
    case 'botao': case 'interruptor': return [{ id, type: 'SW', nodes: [net(0), net(1)], params: p }];
    case 'pilha9v': return [{ id, type: 'V', nodes: [net(0), net(1)], params: { v: 9, rint: 1.5, imax: 0.5 } }];
    case 'pilhasAA': return [{ id, type: 'V', nodes: [net(0), net(1)], params: { v: 3, rint: 0.3, imax: 2 } }];
    case 'motor': return [{ id, type: 'MOTOR', nodes: [net(0), net(1)], params: {} }];
    case 'rele': return [{ id, type: 'RELAY', nodes: part.pins.map((_, k) => net(k)), params: {} }];
    case 'display7': { // segmentos: pino -> nome
      const SEG = { 7: 'a', 6: 'b', 4: 'c', 2: 'd', 1: 'e', 9: 'f', 10: 'g', 5: 'dp' };
      return [{ id: `${id}.com`, type: 'R', nodes: [net(2), net(7)], params: { r: 0.01 } },
        ...Object.entries(SEG).map(([pin, sg]) => ({ id: `${id}.${sg}`, type: 'LED', nodes: [net(pin - 1), net(2)], params: { cor: 'vermelho' } }))];
    }
    case 'cd4017': return [{ id, type: 'CD4017', nodes: part.pins.map((_, k) => net(k)), params: {} }];
    default: return [];
  }
}
