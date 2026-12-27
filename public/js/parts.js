// Catálogo de peças do kit (iguais às do curso) e conversão para elementos do simulador.
import { holeAt, hole } from './board.js';

export const R_VALORES = [10, 100, 220, 330, 1000, 2000, 5100, 10000, 100000, 1000000];
export const C_VALORES = [10e-6, 100e-6];
export const CC_VALORES = [22e-12, 100e-9];
export const JUMPER_CORES = ['vermelho', 'preto', 'azul', 'amarelo', 'verde', 'laranja', 'branco'];

export function fmtR(r) { return r >= 1e6 ? `${+(r / 1e6).toFixed(2)}MΩ` : r >= 1000 ? `${+(r / 1000).toFixed(2)}KΩ` : `${+(+r).toFixed(2)}Ω`; }
/** Lê um valor de resistência escrito pelo aluno: 470, 4k7, 4,7k, 2.2 kΩ, 1M, 2M2, 68R, 100 ohm. Devolve ohms ou null. */
export function parseOhm(txt) {
  let t = String(txt ?? '').trim().toLowerCase().replace(/\s+/g, '').replace(/ohms?|Ω|ω/g, '').replace(',', '.');
  if (!t) return null;
  const m = t.match(/^(\d*\.?\d*)([rkm])(\d*)$/) || t.match(/^(\d*\.?\d+)()()$/);
  if (!m) return null;
  const [, a, u, b] = m; const mult = { r: 1, k: 1e3, m: 1e6, '': 1 }[u];
  const num = b ? parseFloat(`${a || '0'}.${b}`) : parseFloat(a);
  const v = num * mult;
  return Number.isFinite(v) && v >= 0.1 && v <= 1e8 ? +v.toPrecision(4) : null;
}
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
const Q2 = [[[1, 2], 3], [[4, 5], 6], [[9, 10], 8], [[12, 13], 11]];
const C40 = [[[1, 2], 3], [[5, 6], 4], [[8, 9], 10], [[12, 13], 11]];
export const LOGIC_ICS = {
  hc08: { fn: 'AND', nome: '74HC08 (4× E / AND)', simbolo: 'A·B', gates: Q2 },
  hc32: { fn: 'OR', nome: '74HC32 (4× OU / OR)', simbolo: 'A+B', gates: Q2 },
  hc00: { fn: 'NAND', nome: '74HC00 (4× NAND)', simbolo: '(A·B)\u0305', gates: Q2 },
  hc86: { fn: 'XOR', nome: '74HC86 (4× XOR)', simbolo: 'A⊕B', gates: Q2 },
  hc04: { fn: 'NOT', nome: '74HC04 (6× NÃO / NOT)', simbolo: 'Ā', gates: [[[1], 2], [[3], 4], [[5], 6], [[9], 8], [[11], 10], [[13], 12]] },
  hc14: { fn: 'NOT', gates: [[[1], 2], [[3], 4], [[5], 6], [[9], 8], [[11], 10], [[13], 12]] },
  hc02: { fn: 'NOR', gates: [[[2, 3], 1], [[5, 6], 4], [[8, 9], 10], [[11, 12], 13]] },
  hc10: { fn: 'NAND', gates: [[[1, 2, 13], 12], [[3, 4, 5], 6], [[9, 10, 11], 8]] },
  hc11: { fn: 'AND', gates: [[[1, 2, 13], 12], [[3, 4, 5], 6], [[9, 10, 11], 8]] },
  hc27: { fn: 'NOR', gates: [[[1, 2, 13], 12], [[3, 4, 5], 6], [[9, 10, 11], 8]] },
  cd4011: { fn: 'NAND', gates: C40 }, cd4001: { fn: 'NOR', gates: C40 }, cd4081: { fn: 'AND', gates: C40 }, cd4071: { fn: 'OR', gates: C40 }, cd4070: { fn: 'XOR', gates: C40 },
  hc20: { fn: 'NAND', gates: [[[1, 2, 4, 5], 6], [[9, 10, 12, 13], 8]] },
  hc21: { fn: 'AND', gates: [[[1, 2, 4, 5], 6], [[9, 10, 12, 13], 8]] },
  hc30: { fn: 'NAND', gates: [[[1, 2, 3, 4, 5, 6, 11, 12], 8]] },
  hc7266: { fn: 'XNOR', gates: C40 },
  hc07: { fn: 'BUF', gates: [[[1], 2], [[3], 4], [[5], 6], [[9], 8], [[11], 10], [[13], 12]] },
  cd4069: { fn: 'NOT', gates: [[[1], 2], [[3], 4], [[5], 6], [[9], 8], [[11], 10], [[13], 12]] },
};
const GATE_PINS = ['1 1A', '2 1B', '3 1Y', '4 2A', '5 2B', '6 2Y', '7 GND', '8 3Y', '9 3A', '10 3B', '11 4Y', '12 4A', '13 4B', '14 VCC'];
const NOT_PINS = ['1 1A', '2 1Y', '3 2A', '4 2Y', '5 3A', '6 3Y', '7 GND', '8 4Y', '9 4A', '10 5Y', '11 5A', '12 6Y', '13 6A', '14 VCC'];
const NOR02_PINS = ['1 1Y', '2 1A', '3 1B', '4 2Y', '5 2A', '6 2B', '7 GND', '8 3A', '9 3B', '10 3Y', '11 4A', '12 4B', '13 4Y', '14 VCC'];
const G3_PINS = ['1 1A', '2 1B', '3 2A', '4 2B', '5 2C', '6 2Y', '7 GND', '8 3Y', '9 3A', '10 3B', '11 3C', '12 1Y', '13 1C', '14 VCC'];
const C40_PINS = ['1 A', '2 B', '3 J', '4 K', '5 C', '6 D', '7 VSS', '8 E', '9 F', '10 L', '11 M', '12 G', '13 H', '14 VDD'];
const C69_PINS = ['1 A', '2 G', '3 B', '4 H', '5 C', '6 I', '7 VSS', '8 J', '9 D', '10 K', '11 E', '12 L', '13 F', '14 VDD'];

/** Pilhas e baterias: tensão, resistência interna e corrente máxima (para o simulador). */
export const BATERIAS = {
  pilha1AA: { v: 1.5, rint: 0.15, imax: 2 }, cr2032: { v: 3, rint: 15, imax: 0.03 }, pilhasAA: { v: 3, rint: 0.3, imax: 2 },
  liion: { v: 3.7, rint: 0.06, imax: 6 }, pilhas3AA: { v: 4.5, rint: 0.45, imax: 2 }, usb5v: { v: 5, rint: 0.08, imax: 2.1 },
  pilhas4AA: { v: 6, rint: 0.6, imax: 2 }, pilha9v: { v: 9, rint: 1.5, imax: 0.5 }, bat12v: { v: 12, rint: 0.03, imax: 10 },
};
export const isBateria = t => t in BATERIAS;

export const PARTS = {
  fonte: { nome: 'Fonte HW-131', grupo: 'Alimentação', modo: 'fonte',
    params: { vTop: 5, vBot: 5, ligado: true },
    info: 'Módulo de alimentação para breadboard. Encaixa nas calhas e dá 5V ou 3,3V em cada lado (jumpers amarelos).' },
  jumper: { nome: 'Jumper', grupo: 'Ligações', modo: 'dois', params: { cor: 'vermelho' },
    info: 'Fio de ligação macho-macho (65 no kit). Liga dois pontos da breadboard.' },
  crocodilo: { nome: 'Cabo crocodilo', grupo: 'Ligações', modo: 'dois', params: { cor: 'vermelho' },
    info: 'Cabo com pinças (garras de crocodilo) nas pontas. Prende-se diretamente às pernas das peças — pode usar furos já ocupados. Ótimo para ligar pilhas, motores e medições.' },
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
  opto: { nome: 'Optoacoplador 4N35', grupo: 'Integrados do kit', modo: 'dip', pinos: 6, params: {},
    info: 'Liga dois circuitos só por luz (isolamento). Pinos: 1 ânodo, 2 cátodo, 4 emissor, 5 coletor, 6 base. Muito usado em automação (PLC).' },
  hc595: { nome: '74HC595 (registo)', grupo: 'Integrados do kit', modo: 'dip', pinos: 16, params: {},
    info: 'Registo de deslocamento: recebe bits um a um (SER + SRCLK) e mostra-os nas 8 saídas QA–QH ao dar o trinco (RCLK). 16 VCC, 8 GND, 10 ao +, 13 ao −.' },
  botao: { nome: 'Botão de pressão', grupo: 'Interruptores e som', modo: 'dois', params: { fechado: false, momentaneo: true },
    info: 'Fecha o circuito só enquanto está premido. Durante a simulação, clique nele para premir.' },
  buzzer_a: { nome: 'Buzzer ativo', grupo: 'Interruptores e som', modo: 'dois', params: { ativo: true },
    info: 'Apita sozinho quando recebe tensão (tem oscilador interno). Perna comprida no +.' },
  buzzer_p: { nome: 'Buzzer passivo', grupo: 'Interruptores e som', modo: 'dois', params: { ativo: false },
    info: 'Não tem oscilador: só faz som com um sinal a ligar e desligar (ex.: saída do 555). Com tensão fixa dá apenas um clique.' },
  hc02: { nome: '7402 / 74HC02 (NOR)', grupo: 'Integrados 74xx — portas lógicas', modo: 'dip', pinos: 14, params: {},
    info: 'Quatro portas NOR (OU negado): a saída só é 1 quando as duas entradas são 0. Atenção: aqui a saída da porta 1 é o pino 1 e as entradas os pinos 2 e 3.' },
  hc10: { nome: '7410 / 74HC10 (NAND de 3 entradas)', grupo: 'Integrados 74xx — portas lógicas', modo: 'dip', pinos: 14, params: {},
    info: 'Três portas NAND de 3 entradas. Porta 1: entradas 1, 2 e 13, saída 12.' },
  hc11: { nome: '7411 / 74HC11 (AND de 3 entradas)', grupo: 'Integrados 74xx — portas lógicas', modo: 'dip', pinos: 14, params: {},
    info: 'Três portas E de 3 entradas: saída 1 só com as três entradas a 1. Porta 1: entradas 1, 2 e 13, saída 12.' },
  hc27: { nome: '7427 / 74HC27 (NOR de 3 entradas)', grupo: 'Integrados 74xx — portas lógicas', modo: 'dip', pinos: 14, params: {},
    info: 'Três portas NOR de 3 entradas. Porta 1: entradas 1, 2 e 13, saída 12.' },
  hc14: { nome: '7414 / 74HC14 (NOT Schmitt-trigger)', grupo: 'Integrados 74xx — portas lógicas', modo: 'dip', pinos: 14, params: {},
    info: 'Seis inversores com histerese (Schmitt-trigger): limpam sinais com ruído ou de subida lenta. Mesma pinagem do 7404.' },
  hc74: { nome: '7474 / 74HC74 (2× flip-flop D)', grupo: 'Integrados 74xx — contadores, flip-flops e descodificadores', modo: 'dip', pinos: 14, params: {},
    info: 'Dois flip-flops D: na subida do relógio (CLK) a saída Q copia a entrada D e guarda-a — é uma memória de 1 bit. PRE e CLR (ativos a 0) forçam Q a 1 ou a 0; ligue-os ao + se não os usar.' },
  cd4511: { nome: 'CD4511 (descodificador BCD → 7 seg.)', grupo: 'Integrados CMOS 40xx', modo: 'dip', pinos: 16, params: {},
    info: 'Converte um número binário (A=1, B=2, C=4, D=8) nos segmentos do display de cátodo comum. LT (3) e BL (4) ao +, LE (5) ao −. Use 220Ω em cada segmento.' },
  cd4011: { nome: 'CD4011 (4× NAND, CMOS)', grupo: 'Integrados CMOS 40xx', modo: 'dip', pinos: 14, params: {},
    info: 'Quatro NAND da família CMOS 4000 (3 a 15V). Porta 1: entradas 1 e 2, saída 3. 14 VDD, 7 VSS. Nunca deixe entradas CMOS soltas.' },
  cd4001: { nome: 'CD4001 (4× NOR, CMOS)', grupo: 'Integrados CMOS 40xx', modo: 'dip', pinos: 14, params: {},
    info: 'Quatro NOR CMOS. Porta 1: entradas 1 e 2, saída 3. Com dois NOR faz-se uma memória (latch SR).' },
  cd4081: { nome: 'CD4081 (4× AND, CMOS)', grupo: 'Integrados CMOS 40xx', modo: 'dip', pinos: 14, params: {},
    info: 'Quatro portas E CMOS. Porta 1: entradas 1 e 2, saída 3.' },
  cd4071: { nome: 'CD4071 (4× OR, CMOS)', grupo: 'Integrados CMOS 40xx', modo: 'dip', pinos: 14, params: {},
    info: 'Quatro portas OU CMOS. Porta 1: entradas 1 e 2, saída 3.' },
  cd4070: { nome: 'CD4070 (4× XOR, CMOS)', grupo: 'Integrados CMOS 40xx', modo: 'dip', pinos: 14, params: {},
    info: 'Quatro portas OU-exclusivo CMOS. Porta 1: entradas 1 e 2, saída 3.' },
  cd4069: { nome: 'CD4069 (6× NOT, CMOS)', grupo: 'Integrados CMOS 40xx', modo: 'dip', pinos: 14, params: {},
    info: 'Seis inversores CMOS. Inversor 1: entrada 1, saída 2.' },
  lm358: { nome: 'LM358 (2× amplificador operacional)', grupo: 'Integrados analógicos e de potência', modo: 'dip', pinos: 8, params: {},
    info: 'Dois amplificadores operacionais. Como comparador: a saída fica ALTA quando IN+ > IN−. Pinos: 1 OUT1, 2 IN1−, 3 IN1+, 4 GND, 8 VCC.' },
  uln2003: { nome: 'ULN2003 (7× Darlington)', grupo: 'Integrados analógicos e de potência', modo: 'dip', pinos: 16, params: {},
    info: 'Sete «interruptores» de potência (até 500mA cada) para relés, motores e motores de passo. Entrada no pino 1 → a saída 16 liga ao −. Pino 8 ao −, pino 9 (COM, díodos de proteção) ao + da carga.' },
  l7805: { nome: '7805 (regulador 5V)', grupo: 'Integrados analógicos e de potência', modo: 'linha3', params: { v: 5 },
    info: 'Regulador de tensão: com 7 a 25V na entrada dá 5V certinhos na saída. Pinos (face com letras para si): ENTRADA, MASSA, SAÍDA.' },
  pilha9v: { nome: 'Pilha 9V', grupo: 'Alimentação', modo: 'dois', params: { v: 9 },
    info: 'Pilha de 9V com conector de mola. 1.º clique = fio vermelho (+), 2.º = fio preto (−). Também pode alimentar a fonte HW-131.' },
  pilhasAA: { nome: 'Suporte 2× pilhas AA (3V)', grupo: 'Alimentação', modo: 'dois', params: { v: 3 },
    info: 'Duas pilhas AA de 1,5V em série = 3V. 1.º clique = fio vermelho (+), 2.º = fio preto (−).' },
  pilha1AA: { nome: 'Pilha AA (1,5V)', grupo: 'Alimentação', modo: 'dois', params: { v: 1.5 },
    info: 'Uma pilha AA de 1,5V. Não chega para acender um LED (precisa de ~2V): ponha 2 ou mais em série. 1.º clique = +, 2.º = −.' },
  cr2032: { nome: 'Pilha botão CR2032 (3V)', grupo: 'Alimentação', modo: 'dois', params: { v: 3 },
    info: 'Pilha de lítio em botão, 3V. Só dá correntes pequenas (até ~20mA): ideal para um LED, fraca para motores. 1.º clique = +, 2.º = −.' },
  liion: { nome: 'Bateria Li-ion 18650 (3,7V)', grupo: 'Alimentação', modo: 'dois', params: { v: 3.7 },
    info: 'Célula de lítio recarregável, 3,7V nominal (4,2V carregada). Dá muita corrente: cuidado com curtos-circuitos. 1.º clique = +, 2.º = −.' },
  pilhas3AA: { nome: 'Suporte 3× pilhas AA (4,5V)', grupo: 'Alimentação', modo: 'dois', params: { v: 4.5 },
    info: 'Três pilhas AA de 1,5V em série = 4,5V. Bom para circuitos de 5V (74HC, 555). 1.º clique = fio vermelho (+), 2.º = fio preto (−).' },
  usb5v: { nome: 'Alimentação USB 5V (powerbank)', grupo: 'Alimentação', modo: 'dois', params: { v: 5 },
    info: 'Módulo USB ligado a um carregador ou powerbank: 5V estáveis, até 2A. Ideal para integrados 74xx e 40xx. 1.º clique = +, 2.º = −.' },
  pilhas4AA: { nome: 'Suporte 4× pilhas AA (6V)', grupo: 'Alimentação', modo: 'dois', params: { v: 6 },
    info: 'Quatro pilhas AA em série = 6V. Bom para motores e relés. Demasiado para 74xx (máx. 5,5V): use um 7805. 1.º clique = +, 2.º = −.' },
  bat12v: { nome: 'Bateria 12V', grupo: 'Alimentação', modo: 'dois', params: { v: 12 },
    info: 'Bateria de 12V (tipo chumbo/gel ou carro). Para motores, relés de 12V e fitas LED. Nunca diretamente aos integrados: use o 7805. 1.º clique = +, 2.º = −.' },
  interruptor: { nome: 'Interruptor deslizante', grupo: 'Interruptores e som', modo: 'dois', params: { fechado: false },
    info: 'Liga/desliga e fica na posição. Durante a simulação, clique nele para mudar.' },
  motor: { nome: 'Motor DC', grupo: 'Motores, relés e displays', modo: 'dois', params: {},
    info: 'Motor de 3–6V. Gasta muita corrente (~400mA a 5V): para comandá-lo a partir de um circuito use um transístor ou um relé.' },
  rele: { nome: 'Relé 5V', grupo: 'Motores, relés e displays', modo: 'linha5', params: {},
    info: 'Interruptor comandado por um eletroíman. Pinos: bobina +, bobina −, COM, NA (normalmente aberto), NF (normalmente fechado). Use sempre um díodo em paralelo com a bobina.' },
  display7: { nome: 'Display 7 segmentos', grupo: 'Motores, relés e displays', modo: 'dip', pinos: 10, params: {},
    info: 'Cátodo comum (5161AS). Pinos: 1 e, 2 d, 3 −, 4 c, 5 ponto, 6 b, 7 a, 8 −, 9 f, 10 g. Cada segmento é um LED e precisa de resistência (220Ω).' },
  hc08: { nome: '7408 / 74HC08 (E / AND)', grupo: 'Integrados 74xx — portas lógicas', modo: 'dip', pinos: 14, params: {},
    info: 'Quatro portas E (AND): a saída só é 1 quando A E B são 1. Pino 14 ao +, pino 7 ao −. Porta 1: entradas 1 e 2, saída 3.' },
  hc32: { nome: '7432 / 74HC32 (OU / OR)', grupo: 'Integrados 74xx — portas lógicas', modo: 'dip', pinos: 14, params: {},
    info: 'Quatro portas OU (OR): a saída é 1 quando A OU B (ou ambas) são 1. Pino 14 ao +, pino 7 ao −. Porta 1: entradas 1 e 2, saída 3.' },
  hc04: { nome: '7404 / 74HC04 (NÃO / NOT)', grupo: 'Integrados 74xx — portas lógicas', modo: 'dip', pinos: 14, params: {},
    info: 'Seis inversores (NOT): a saída é o contrário da entrada. Pino 14 ao +, pino 7 ao −. Inversor 1: entrada 1, saída 2.' },
  hc00: { nome: '7400 / 74HC00 (NAND)', grupo: 'Integrados 74xx — portas lógicas', modo: 'dip', pinos: 14, params: {},
    info: 'Quatro portas NAND (E negado): a saída só é 0 quando as duas entradas são 1. Com NANDs constrói-se qualquer outra porta.' },
  hc86: { nome: '7486 / 74HC86 (XOR)', grupo: 'Integrados 74xx — portas lógicas', modo: 'dip', pinos: 14, params: {},
    info: 'Quatro portas OU-exclusivo (XOR): a saída é 1 quando as entradas são diferentes.' },
  hc20: { nome: '7420 / 74HC20 (2× NAND de 4 entradas)', grupo: 'Integrados 74xx — portas lógicas', modo: 'dip', pinos: 14, params: {},
    info: 'Duas portas NAND de 4 entradas. A saída só é 0 quando as 4 entradas são 1. Porta 1: entradas 1, 2, 4, 5 → saída 6. Pinos 3 e 11 sem ligação.' },
  hc21: { nome: '7421 / 74HC21 (2× AND de 4 entradas)', grupo: 'Integrados 74xx — portas lógicas', modo: 'dip', pinos: 14, params: {},
    info: 'Duas portas AND de 4 entradas. A saída só é 1 quando as 4 entradas são 1. Porta 1: entradas 1, 2, 4, 5 → saída 6.' },
  hc30: { nome: '7430 / 74HC30 (NAND de 8 entradas)', grupo: 'Integrados 74xx — portas lógicas', modo: 'dip', pinos: 14, params: {},
    info: 'Uma porta NAND de 8 entradas (pinos 1–6, 11, 12) → saída 8. Útil para detetar quando tudo está ligado.' },
  hc7266: { nome: '74HC7266 (4× XNOR)', grupo: 'Integrados 74xx — portas lógicas', modo: 'dip', pinos: 14, params: {},
    info: 'Quatro portas XNOR (igualdade): a saída é 1 quando as entradas são IGUAIS. Porta 1: entradas 1 e 2 → saída 3; porta 2: 5 e 6 → 4.' },
  hc07: { nome: '7407 / 74HC07 (6× buffer)', grupo: 'Integrados 74xx — portas lógicas', modo: 'dip', pinos: 14, params: {},
    info: 'Seis buffers (seguidores): a saída copia a entrada. Servem para reforçar um sinal. Buffer 1: entrada 1 → saída 2.' },
  hc90: { nome: '7490 / 74LS90 (contador de décadas)', grupo: 'Integrados 74xx — contadores, flip-flops e descodificadores', modo: 'dip', pinos: 14, params: {},
    info: 'Conta 0 a 9 em BCD. ATENÇÃO: VCC no pino 5 e GND no pino 10. Ligue QA (12) a CKB (1) e dê impulsos em CKA (14). R0 (2, 3) e R9 (6, 7) ao − para contar.' },
  hc93: { nome: '7493 / 74LS93 (contador binário 4 bits)', grupo: 'Integrados 74xx — contadores, flip-flops e descodificadores', modo: 'dip', pinos: 14, params: {},
    info: 'Conta 0 a 15 em binário. VCC no pino 5 e GND no pino 10. Ligue QA (12) a CKB (1); impulsos em CKA (14). R0 (2, 3) ao − para contar.' },
  hc107: { nome: '74107 / 74HC107 (2× flip-flop JK)', grupo: 'Integrados 74xx — contadores, flip-flops e descodificadores', modo: 'dip', pinos: 14, params: {},
    info: 'Dois flip-flops JK, mudam no flanco descendente do relógio. J=K=1 → inverte (divide por 2). CLR (13 e 10) a 0 apaga. Pino 14 +, 7 −.' },
  hc164: { nome: '74164 / 74HC164 (registo 8 bits)', grupo: 'Integrados 74xx — contadores, flip-flops e descodificadores', modo: 'dip', pinos: 14, params: {},
    info: 'Registo de deslocamento: a cada impulso no CLK (8) o bit das entradas A·B (1 e 2) entra em QA e os outros andam uma casa. CLR (9) ao +.' },
  hc138: { nome: '74138 / 74HC138 (descodificador 3→8)', grupo: 'Integrados 74xx — contadores, flip-flops e descodificadores', modo: 'dip', pinos: 16, params: {},
    info: 'Escolhe 1 de 8 saídas (ativa a 0) com o número binário em A, B, C (1, 2, 3). Para ativar: G1 (6) ao +, G2A e G2B (4, 5) ao −. Pino 16 +, 8 −.' },
  hc47: { nome: '7447 / 74LS47 (BCD → 7 seg, ânodo comum)', grupo: 'Integrados 74xx — contadores, flip-flops e descodificadores', modo: 'dip', pinos: 16, params: {},
    info: 'Mostra o número BCD (A=7, B=1, C=2, D=6) num display de ÂNODO comum: as saídas a–g ligam ao −. Use 220Ω em cada segmento. LT (3), BI (4) e RBI (5) ao +.' },
  ne555: { nome: 'NE555 (temporizador)', grupo: 'Integrados analógicos e de potência', modo: 'dip', pinos: 8, params: {},
    info: 'Temporizador clássico. Pinos: 1 GND, 2 TRIG, 3 OUT, 4 RESET, 5 CTRL, 6 THR, 7 DIS, 8 VCC. Coloque o pino 1 na linha e.' },
  cd4017: { nome: 'CD4017 (contador)', grupo: 'Integrados CMOS 40xx', modo: 'dip', pinos: 16, params: {},
    info: 'Contador de décadas: a cada impulso no pino 14 (CLK) acende a saída seguinte Q0…Q9. 16 VDD, 8 VSS, 13 e 15 ao −.' },
};

export const PIN_NOMES = {
  led: ['Ânodo (+)', 'Cátodo (−)'], eletrolitico: ['+', '−'], npn: ['Emissor', 'Base', 'Coletor'], rgb: ['Vermelho', '− comum', 'Verde', 'Azul'], diodo: ['Ânodo', 'Cátodo (faixa)'], buzzer_a: ['+', '−'], buzzer_p: ['+', '−'],
  opto: ['1 Ânodo', '2 Cátodo', '3 NC', '4 Emissor', '5 Coletor', '6 Base'],
  hc595: ['1 QB', '2 QC', '3 QD', '4 QE', '5 QF', '6 QG', '7 QH', '8 GND', "9 QH'", '10 SRCLR', '11 SRCLK', '12 RCLK', '13 OE', '14 SER', '15 QA', '16 VCC'], pot: ['Ponta 1', 'Cursor', 'Ponta 2'],
  ne555: ['1 GND', '2 TRIG', '3 OUT', '4 RESET', '5 CTRL', '6 THR', '7 DIS', '8 VCC'],
  fonte: ['+ sup.', '− sup.', '− inf.', '+ inf.'], hc08: GATE_PINS, hc32: GATE_PINS, hc00: GATE_PINS, hc86: GATE_PINS, hc04: NOT_PINS, hc14: NOT_PINS, hc02: NOR02_PINS, hc10: G3_PINS, hc11: G3_PINS, hc27: G3_PINS,
  hc20: ['1 1A', '2 1B', '3 NC', '4 1C', '5 1D', '6 1Y', '7 GND', '8 2Y', '9 2A', '10 2B', '11 NC', '12 2C', '13 2D', '14 VCC'], hc21: ['1 1A', '2 1B', '3 NC', '4 1C', '5 1D', '6 1Y', '7 GND', '8 2Y', '9 2A', '10 2B', '11 NC', '12 2C', '13 2D', '14 VCC'],
  hc30: ['1 A', '2 B', '3 C', '4 D', '5 E', '6 F', '7 GND', '8 Y', '9 NC', '10 NC', '11 G', '12 H', '13 NC', '14 VCC'],
  hc7266: ['1 1A', '2 1B', '3 1Y', '4 2Y', '5 2A', '6 2B', '7 GND', '8 3A', '9 3B', '10 3Y', '11 4Y', '12 4A', '13 4B', '14 VCC'], hc07: NOT_PINS,
  hc90: ['1 CKB', '2 R0(1)', '3 R0(2)', '4 NC', '5 VCC', '6 R9(1)', '7 R9(2)', '8 QC', '9 QB', '10 GND', '11 QD', '12 QA', '13 NC', '14 CKA'],
  hc93: ['1 CKB', '2 R0(1)', '3 R0(2)', '4 NC', '5 VCC', '6 NC', '7 NC', '8 QC', '9 QB', '10 GND', '11 QD', '12 QA', '13 NC', '14 CKA'],
  hc107: ['1 1J', '2 1Q\u0305', '3 1Q', '4 1K', '5 2Q', '6 2Q\u0305', '7 GND', '8 2J', '9 2CLK', '10 2CLR', '11 2K', '12 1CLK', '13 1CLR', '14 VCC'],
  hc164: ['1 A', '2 B', '3 QA', '4 QB', '5 QC', '6 QD', '7 GND', '8 CLK', '9 CLR', '10 QE', '11 QF', '12 QG', '13 QH', '14 VCC'],
  hc138: ['1 A', '2 B', '3 C', '4 G2A', '5 G2B', '6 G1', '7 Y7', '8 GND', '9 Y6', '10 Y5', '11 Y4', '12 Y3', '13 Y2', '14 Y1', '15 Y0', '16 VCC'],
  hc47: ['1 B', '2 C', '3 LT', '4 BI/RBO', '5 RBI', '6 D', '7 A', '8 GND', '9 e', '10 d', '11 c', '12 b', '13 a', '14 g', '15 f', '16 VCC'],
  cd4011: C40_PINS, cd4001: C40_PINS, cd4081: C40_PINS, cd4071: C40_PINS, cd4070: C40_PINS, cd4069: C69_PINS,
  hc74: ['1 1CLR', '2 1D', '3 1CLK', '4 1PRE', '5 1Q', '6 1Q\u0305', '7 GND', '8 2Q\u0305', '9 2Q', '10 2PRE', '11 2CLK', '12 2D', '13 2CLR', '14 VCC'],
  cd4511: ['1 B', '2 C', '3 LT', '4 BL', '5 LE', '6 D', '7 A', '8 VSS', '9 e', '10 d', '11 c', '12 b', '13 a', '14 g', '15 f', '16 VDD'],
  lm358: ['1 OUT1', '2 IN1−', '3 IN1+', '4 GND', '5 IN2+', '6 IN2−', '7 OUT2', '8 VCC'],
  uln2003: ['1 IN1', '2 IN2', '3 IN3', '4 IN4', '5 IN5', '6 IN6', '7 IN7', '8 GND', '9 COM', '10 OUT7', '11 OUT6', '12 OUT5', '13 OUT4', '14 OUT3', '15 OUT2', '16 OUT1'],
  l7805: ['Entrada', 'Massa', 'Saída 5V'], crocodilo: ['Garra 1', 'Garra 2'], pilha9v: ['+ (vermelho)', '− (preto)'], pilhasAA: ['+ (vermelho)', '− (preto)'], pilha1AA: ['+', '−'], cr2032: ['+', '−'], liion: ['+', '−'], pilhas3AA: ['+ (vermelho)', '− (preto)'], usb5v: ['+5V', 'GND'], pilhas4AA: ['+ (vermelho)', '− (preto)'], bat12v: ['+', '−'], motor: ['Terminal 1', 'Terminal 2'],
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
    case 'jumper': case 'crocodilo': return []; // ligação ideal (fusão de redes)
    case 'hc74': return [{ id, type: 'DFF', nodes: part.pins.map((_, k) => net(k)), params: { ffs: [{ d: 2, clk: 3, pre: 4, clr: 1, q: 5, nq: 6 }, { d: 12, clk: 11, pre: 10, clr: 13, q: 9, nq: 8 }] } }];
    case 'hc90': case 'hc93': case 'hc107': case 'hc164': case 'hc138': case 'hc47': return [{ id, type: 'DIG', nodes: part.pins.map((_, k) => net(k)), params: { model: 'c' + part.tipo.slice(2) } }];
    case 'cd4511': return [{ id, type: 'BCD7', nodes: part.pins.map((_, k) => net(k)), params: {} }];
    case 'uln2003': return [{ id, type: 'ULN', nodes: part.pins.map((_, k) => net(k)), params: {} }];
    case 'lm358': return [{ id, type: 'OPAMP', nodes: part.pins.map((_, k) => net(k)), params: { amps: [[1, 2, 3], [7, 6, 5]] } }];
    case 'l7805': return [{ id, type: 'REG', nodes: [net(0), net(1), net(2)], params: { v: p.v } }];
    case 'hc08': case 'hc32': case 'hc04': case 'hc00': case 'hc86': case 'hc14': case 'hc02': case 'hc10': case 'hc11': case 'hc27':
    case 'hc20': case 'hc21': case 'hc30': case 'hc7266': case 'hc07':
    case 'cd4011': case 'cd4001': case 'cd4081': case 'cd4071': case 'cd4070': case 'cd4069': return [{ id, type: 'LOGIC', nodes: part.pins.map((_, k) => net(k)), params: { fn: LOGIC_ICS[part.tipo].fn, gates: LOGIC_ICS[part.tipo].gates } }];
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
    case 'pilha9v': case 'pilhasAA': case 'pilha1AA': case 'cr2032': case 'liion': case 'pilhas3AA': case 'usb5v': case 'pilhas4AA': case 'bat12v':
      return [{ id, type: 'V', nodes: [net(0), net(1)], params: { ...BATERIAS[part.tipo] } }];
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
