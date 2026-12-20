// Catálogo de peças do kit (iguais às do curso) e conversão para elementos do simulador.
import { holeAt, hole } from './board.js';

export const R_VALORES = [100, 220, 330, 470, 1000, 2200, 4700, 10000, 47000, 100000];
export const C_VALORES = [1e-6, 10e-6, 47e-6, 100e-6, 470e-6];
export const CC_VALORES = [10e-9, 100e-9];
export const JUMPER_CORES = ['vermelho', 'preto', 'azul', 'amarelo', 'verde', 'laranja', 'branco'];

export function fmtR(r) { return r >= 1e6 ? `${+(r / 1e6).toFixed(2)}MΩ` : r >= 1000 ? `${+(r / 1000).toFixed(2)}KΩ` : `${r}Ω`; }
export function fmtC(c) { return c >= 1e-6 ? `${+(c * 1e6).toFixed(2)}µF` : `${+(c * 1e9).toFixed(1)}nF`; }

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
  fonte: { nome: 'Fonte HW-131', grupo: 'Alimentação', modo: 'fonte', icone: '⚡',
    params: { vTop: 5, vBot: 5, ligado: true },
    info: 'Módulo de alimentação para breadboard. Encaixa nas calhas e dá 5V ou 3,3V em cada lado (jumpers amarelos).' },
  jumper: { nome: 'Jumper', grupo: 'Ligações', modo: 'dois', icone: '〰', params: { cor: 'vermelho' },
    info: 'Fio de ligação macho-macho. Liga dois pontos da breadboard.' },
  resistencia: { nome: 'Resistência', grupo: 'Passivos', modo: 'dois', icone: '▭', params: { r: 1000 },
    info: 'Limita a corrente. Lei de Ohm: I = V / R. O LED precisa sempre de uma resistência em série.' },
  eletrolitico: { nome: 'Condensador eletrolítico', grupo: 'Passivos', modo: 'dois', icone: '⊓', params: { c: 100e-6, vmax: 50 },
    info: 'Armazena carga. Tem polaridade: a perna comprida (+) e a faixa branca marca o (−). 100µF/50V como no kit.' },
  ceramico: { nome: 'Condensador cerâmico', grupo: 'Passivos', modo: 'dois', icone: '◖', params: { c: 100e-9 },
    info: 'Condensador pequeno, sem polaridade. Usado para filtrar ruído (104 = 100nF).' },
  pot: { nome: 'Potenciómetro 10K', grupo: 'Passivos', modo: 'linha3', icone: '◩', params: { r: 10000, pos: 0.5 },
    info: 'Resistência variável com 3 pinos: as pontas e o cursor (pino do meio). Rode para mudar o valor.' },
  led: { nome: 'LED', grupo: 'Semicondutores', modo: 'dois', icone: '💡', params: { cor: 'verde' },
    info: 'Díodo emissor de luz. A perna comprida é o ânodo (+). 1.º clique = ânodo, 2.º clique = cátodo (−).' },
  npn: { nome: 'Transístor NPN BC547', grupo: 'Semicondutores', modo: 'linha3', icone: '▼', params: { beta: 200 },
    info: 'Interruptor eletrónico. Pinos (face plana para si): Coletor, Base, Emissor. Uma pequena corrente na base controla uma corrente maior no coletor.' },
  ne555: { nome: 'NE555 (temporizador)', grupo: 'Integrados', modo: 'dip', pinos: 8, icone: '▦', params: {},
    info: 'Temporizador clássico. Pinos: 1 GND, 2 TRIG, 3 OUT, 4 RESET, 5 CTRL, 6 THR, 7 DIS, 8 VCC. Coloque o pino 1 na linha e.' },
  cd4017: { nome: 'CD4017 (contador)', grupo: 'Integrados', modo: 'dip', pinos: 16, icone: '▦', params: {},
    info: 'Contador de décadas: a cada impulso no pino 14 (CLK) acende a saída seguinte Q0…Q9. 16 VDD, 8 VSS, 13 e 15 ao GND.' },
  botao: { nome: 'Botão de pressão', grupo: 'Interruptores', modo: 'dois', icone: '⏺', params: { fechado: false, momentaneo: true },
    info: 'Fecha o circuito só enquanto está premido. Durante a simulação, clique nele para premir.' },
  interruptor: { nome: 'Interruptor', grupo: 'Interruptores', modo: 'dois', icone: '⏻', params: { fechado: false },
    info: 'Liga/desliga. Durante a simulação, clique nele para mudar de posição.' },
};

export const PIN_NOMES = {
  led: ['Ânodo (+)', 'Cátodo (−)'], eletrolitico: ['+', '−'], npn: ['Coletor', 'Base', 'Emissor'], pot: ['Ponta 1', 'Cursor', 'Ponta 2'],
  ne555: ['1 GND', '2 TRIG', '3 OUT', '4 RESET', '5 CTRL', '6 THR', '7 DIS', '8 VCC'],
  cd4017: ['1 Q5', '2 Q1', '3 Q0', '4 Q2', '5 Q6', '6 Q7', '7 Q3', '8 VSS', '9 Q8', '10 Q4', '11 Q9', '12 CO', '13 INH', '14 CLK', '15 RST', '16 VDD'],
  fonte: ['+ sup.', '− sup.', '− inf.', '+ inf.'],
};

/** Calcula os furos ocupados a partir do furo clicado (para modos de um só clique). */
export function autoPins(tipo, holeId) {
  const def = PARTS[tipo]; const h = hole(holeId);
  if (def.modo === 'fonte') return ['tp3', 'tn3', 'bn3', 'bp3'];
  if (!h || h.rail) return null;
  if (def.modo === 'linha3') {
    const pins = [0, 1, 2].map(k => holeAt(h.row, h.col + k)?.id);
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
    case 'npn': return [{ id, type: 'NPN', nodes: [net(0), net(1), net(2)], params: { beta: p.beta } }];
    case 'ne555': return [{ id, type: 'NE555', nodes: part.pins.map((_, k) => net(k)), params: {} }];
    case 'cd4017': return [{ id, type: 'CD4017', nodes: part.pins.map((_, k) => net(k)), params: {} }];
    case 'botao': case 'interruptor': return [{ id, type: 'SW', nodes: [net(0), net(1)], params: p }];
    default: return [];
  }
}
