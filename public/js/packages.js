// Pacotes de treino: módulos do curso, passos guiados gerados das soluções e questionários.
import { PARTS, PIN_NOMES, fmtR, fmtC, autoPins, isBateria } from './parts.js';
import { hole } from './board.js';
import { SOLUCOES, LESSONS } from './lessons.js';
import { Circuit } from './circuit.js';
import { medirResistencia } from './instruments.js';

export const PACOTES = [
  { id: 'p1', titulo: 'Módulo 1 · Fundamentos', subtitulo: 'Tensão, corrente e Lei de Ohm', nivel: 'Básico', duracao: '2 h',
    objetivos: ['Conhecer a breadboard e as suas ligações internas', 'Alimentar um circuito com a fonte HW-131 ou uma pilha', 'Calcular a corrente com a Lei de Ohm e escolher resistências', 'Montar LEDs em série e em paralelo', 'Usar o divisor de tensão'],
    licoes: ['l1-led', 'l2-queimar', 'l23-calcular', 'l3-serie-paralelo', 'l19-serie', 'l20-divisor', 'l22-pilha'],
    quiz: [
      { q: 'Um LED ligado a 5V com uma resistência de 1KΩ (queda no LED ≈ 2V). Qual é a corrente aproximada?', o: ['3 mA', '30 mA', '0,3 mA', '5 mA'], c: 0, e: 'I = (5V − 2V) / 1000Ω = 0,003A = 3mA.' },
      { q: 'Para que serve a resistência em série com o LED?', o: ['Limitar a corrente', 'Aumentar a tensão', 'Guardar energia', 'Inverter a polaridade'], c: 0, e: 'Sem ela a corrente sobe muito e o LED queima.' },
      { q: 'Que perna do LED se liga ao lado positivo (+)?', o: ['A mais comprida (ânodo)', 'A mais curta (cátodo)', 'Qualquer uma', 'A do lado plano'], c: 0, e: 'O ânodo é a perna mais comprida; o cátodo fica do lado plano do LED.' },
      { q: 'Na breadboard, os furos A5 e E5 estão…', o: ['Ligados entre si', 'Isolados', 'Ligados à calha +', 'Ligados ao F5'], c: 0, e: 'Cada coluna de 5 furos (a–e ou f–j) está ligada por dentro; o canal central separa as duas metades.' },
    ] },
  { id: 'p2', titulo: 'Módulo 2 · Componentes passivos', subtitulo: 'Botões, interruptores, potenciómetro e condensador', nivel: 'Básico', duracao: '3 h',
    objetivos: ['Usar o potenciómetro como resistência variável', 'Comandar um circuito com um botão', 'Observar a carga de um condensador (constante de tempo RC)'],
    licoes: ['l5-botao', 'l21-interruptor', 'l24-paralelo-botoes', 'l25-serie-botoes', 'l4-pot', 'l29-pot-divisor', 'l28-ohmimetro', 'l6-condensador', 'l26-atraso'],
    quiz: [
      { q: 'O que muda quando se roda o potenciómetro?', o: ['A resistência entre o cursor e as pontas', 'A tensão da fonte', 'A cor do LED', 'A capacidade do condensador'], c: 0, e: 'O cursor desliza sobre a pista resistiva: um lado aumenta e o outro diminui.' },
      { q: 'Qual é a constante de tempo de uma resistência de 10KΩ com um condensador de 100µF?', o: ['1 segundo', '0,1 segundo', '10 segundos', '100 segundos'], c: 0, e: 'τ = R × C = 10 000 × 0,0001 = 1s.' },
      { q: 'Ao fim de uma constante de tempo (1τ), o condensador está carregado a cerca de…', o: ['63%', '50%', '37%', '100%'], c: 0, e: 'Ao fim de 1τ chega a ~63%; ao fim de 5τ está praticamente cheio.' },
      { q: 'Qual o cuidado principal com o condensador eletrolítico?', o: ['Respeitar a polaridade (+ e −)', 'Ligá-lo sempre em série com um LED', 'Nunca o usar a 5V', 'Usá-lo só com o botão'], c: 0, e: 'Ao contrário pode aquecer e estragar-se. A faixa marca o −.' },
    ] },
  { id: 'p3', titulo: 'Módulo 3 · Semicondutores', subtitulo: 'Díodo, LED RGB, transístor e sensor de luz', nivel: 'Intermédio', duracao: '3 h',
    objetivos: ['Perceber o sentido de condução do díodo', 'Misturar cores com o LED RGB', 'Usar o transístor PN2222 como interruptor', 'Construir um sensor crepuscular com LDR'],
    licoes: ['l10-diodo', 'l31-diodo-ou', 'l11-rgb', 'l30-rgb-botoes', 'l7-transistor', 'l8-ldr', 'l27-ntc', 'l32-motor'],
    quiz: [
      { q: 'Qual é a queda de tensão típica de um díodo de silício a conduzir?', o: ['≈ 0,7 V', '0 V', '≈ 2 V', '5 V'], c: 0, e: 'Os díodos de silício como o 1N4007 têm cerca de 0,6–0,7V de queda.' },
      { q: 'No transístor NPN, que terminal controla a corrente principal?', o: ['A base', 'O coletor', 'O emissor', 'Nenhum'], c: 0, e: 'Uma pequena corrente na base controla a corrente maior entre coletor e emissor.' },
      { q: 'Com β = 200 e Ib = 0,5 mA, qual é a corrente máxima que o transístor pode deixar passar no coletor?', o: ['100 mA', '0,5 mA', '200 mA', '10 mA'], c: 0, e: 'Ic = β × Ib = 200 × 0,5mA = 100mA (se o resto do circuito o permitir).' },
      { q: 'No escuro, a resistência da LDR…', o: ['Aumenta muito', 'Diminui', 'Fica igual', 'Fica negativa'], c: 0, e: 'Com luz ~1KΩ; no escuro pode chegar a ~1MΩ.' },
      { q: 'No LED RGB de cátodo comum, o pino comum liga-se…', o: ['Ao − (massa)', 'Ao +', 'Ao pino vermelho', 'A nada'], c: 0, e: 'Cada cor acende quando o seu pino recebe + através de uma resistência.' },
    ] },
  { id: 'p4', titulo: 'Módulo 4 · Som e temporização', subtitulo: 'Buzzers e o temporizador 555', nivel: 'Avançado', duracao: '2 h 30',
    objetivos: ['Distinguir buzzer ativo e passivo', 'Montar o 555 em modo astável', 'Calcular a frequência de oscilação'],
    licoes: ['l9-buzzer', 'l15-555', 'l33-alternado', 'l34-sirene', 'l35-monoestavel'],
    quiz: [
      { q: 'Qual a diferença entre o buzzer ativo e o passivo?', o: ['O ativo tem oscilador interno', 'O passivo é mais alto', 'O ativo não tem polaridade', 'São iguais'], c: 0, e: 'O ativo apita com tensão contínua; o passivo precisa de um sinal a oscilar.' },
      { q: 'No 555 astável com R1 = 1K, R2 = 10K e C = 100µF, qual é a frequência aproximada?', o: ['≈ 0,7 Hz', '≈ 70 Hz', '≈ 7 Hz', '≈ 700 Hz'], c: 0, e: 'f ≈ 1,44 / ((1000 + 2×10000) × 0,0001) ≈ 0,69Hz.' },
      { q: 'Para o 555 funcionar, o pino 4 (RESET) deve estar…', o: ['Ligado ao +', 'Ligado ao −', 'Desligado', 'Ligado ao pino 3'], c: 0, e: 'Com o RESET a 0V a saída fica sempre baixa.' },
      { q: 'Qual é o pino de saída do 555?', o: ['3', '7', '6', '2'], c: 0, e: 'Pino 3 = OUT; o 7 é a descarga.' },
    ] },
  { id: 'p5', titulo: 'Módulo 5 · Automação', subtitulo: 'Isolamento, relés e saídas em série', nivel: 'Avançado', duracao: '3 h',
    objetivos: ['Isolar circuitos com o optoacoplador 4N35 (como nas entradas de PLC)', 'Comandar uma carga com relé e transístor (saídas a relé)', 'Controlar 8 saídas com 3 fios usando o 74HC595'],
    licoes: ['l12-opto', 'l14-rele', 'l36-crepuscular-rele', 'l42-retencao', 'l13-595'],
    quiz: [
      { q: 'Para que serve o optoacoplador 4N35?', o: ['Isolar eletricamente dois circuitos', 'Amplificar som', 'Guardar dados', 'Regular a tensão'], c: 0, e: 'O sinal passa por luz infravermelha, sem ligação elétrica entre os lados.' },
      { q: 'Porque se coloca um díodo em paralelo com a bobina do relé?', o: ['Para absorver o pico de tensão ao desligar', 'Para o relé ligar mais depressa', 'Para acender um LED', 'Para inverter o contacto'], c: 0, e: 'A bobina gera um pico de tensão inversa que pode destruir o transístor.' },
      { q: 'O contacto NA (normalmente aberto) do relé…', o: ['Fecha quando a bobina é ativada', 'Está sempre fechado', 'Abre quando a bobina é ativada', 'Não é usado'], c: 0, e: 'Em repouso o COM liga ao NF; ativado, liga ao NA.' },
      { q: 'Quantas saídas tem um 74HC595?', o: ['8', '4', '16', '10'], c: 0, e: 'QA a QH — e podem ligar-se vários em cadeia.' },
      { q: 'Para que serve a resistência de 10K entre a entrada e o − (pull-down)?', o: ['Manter a entrada a 0 quando o botão está solto', 'Aumentar a corrente', 'Proteger o LED', 'Fazer o botão durar mais'], c: 0, e: 'Sem ela a entrada fica «a flutuar» e pode ler valores aleatórios.' },
    ] },
  { id: 'p6', titulo: 'Módulo 6 · Lógica digital', subtitulo: 'Portas AND, OR, NOT, XOR, NAND e tabelas de verdade', nivel: 'Intermédio', duracao: '2 h 30',
    objetivos: ['Perceber os níveis lógicos 0 e 1', 'Montar as portas E, OU, NÃO e NÃO-E (7400) com circuitos integrados 74HC', 'Construir e ler tabelas de verdade', 'Ligar entradas com resistências de pull-down'],
    licoes: ['l16-and', 'l17-or', 'l18-not', 'l49-nand', 'l40-xor', 'l41-nand-not'],
    quiz: [
      { q: 'Numa porta AND com entradas A=1 e B=0, a saída é…', o: ['0', '1', 'Depende da tensão', 'Fica a piscar'], c: 0, e: 'A AND só dá 1 quando todas as entradas são 1.' },
      { q: 'Qual porta dá saída 1 quando pelo menos uma entrada é 1?', o: ['OR (OU)', 'AND (E)', 'NOT (NÃO)', 'NAND'], c: 0, e: 'A OR dá 0 apenas quando todas as entradas são 0.' },
      { q: 'Quantas linhas tem a tabela de verdade de uma porta com 3 entradas?', o: ['8', '6', '3', '9'], c: 0, e: '2³ = 8 combinações.' },
      { q: 'Numa porta XOR, quando é que a saída é 1?', o: ['Quando as entradas são diferentes', 'Quando são iguais', 'Sempre', 'Nunca'], c: 0, e: 'XOR = OU-exclusivo: 0⊕1 = 1⊕0 = 1; 0⊕0 = 1⊕1 = 0.' },
      { q: 'No 7400 (NAND), com A=1 e B=1, a saída é…', o: ['0', '1', 'Fica a piscar', 'Depende do pull-down'], c: 0, e: 'NAND é o contrário da AND: só dá 0 quando todas as entradas são 1.' },
      { q: 'Dois interruptores em série a comandar uma lâmpada equivalem a que porta?', o: ['AND', 'OR', 'NOT', 'XOR'], c: 0, e: 'A lâmpada só acende com os dois fechados. Em paralelo seria OR.' },
    ] },
  { id: 'p7', titulo: 'Módulo 7 · Contadores e displays', subtitulo: 'CD4017, sequenciadores e display de 7 segmentos', nivel: 'Avançado', duracao: '2 h',
    objetivos: ['Contar impulsos com o CD4017', 'Construir um sequenciador de luzes', 'Mostrar números num display de 7 segmentos'],
    licoes: ['l37-contador', 'l38-sequencial', 'l39-display'],
    quiz: [
      { q: 'O que faz o CD4017 a cada impulso no pino CLK?', o: ['Avança para a saída seguinte', 'Desliga todas as saídas', 'Inverte as saídas', 'Mede a tensão'], c: 0, e: 'Q0 → Q1 → … → Q9 e volta ao início (contador de décadas).' },
      { q: 'Que segmentos se acendem para mostrar o número 1?', o: ['b e c', 'a e d', 'f e e', 'g e d'], c: 0, e: 'O «1» usa os dois segmentos do lado direito: b e c.' },
      { q: 'Num display de cátodo comum, o pino comum liga-se…', o: ['Ao − (massa)', 'Ao +', 'A uma resistência de 10K ao +', 'Ao pino a'], c: 0, e: 'Cada segmento acende quando recebe + (através de 220Ω).' },
      { q: 'Porque um botão mecânico pode contar dois impulsos num só toque?', o: ['Os contactos «saltam» (bounce)', 'Porque a pilha está fraca', 'Por causa do LED', 'Não pode'], c: 0, e: 'Resolve-se com um condensador (filtro RC) ou por software (debounce).' },
    ] },
  { id: 'p8', titulo: 'Módulo 8 · Circuitos integrados', subtitulo: 'NOR, flip-flop, descodificador, comparador, regulador e ULN2003', nivel: 'Avançado', duracao: '3 h',
    objetivos: ['Ler folhas de dados (datasheets) e pinagens', 'Guardar informação com um flip-flop', 'Mostrar números com um descodificador BCD', 'Comparar tensões com um amplificador operacional', 'Regular a alimentação e comandar cargas'],
    licoes: ['l48-nor', 'l43-flipflop', 'l44-bcd', 'l45-comparador', 'l46-7805', 'l47-uln'],
    quiz: [
      { q: 'Num flip-flop D, quando é que a saída Q copia a entrada D?', o: ['Na subida do relógio (CLK)', 'Sempre que D muda', 'Quando se desliga a alimentação', 'Nunca'], c: 0, e: 'Fora do impulso de relógio, Q guarda o último valor — é uma memória.' },
      { q: 'Qual a tensão mínima recomendada na entrada de um 7805?', o: ['Cerca de 7V', '5V', '3,3V', '1,5V'], c: 0, e: 'O 7805 precisa de ~2V a mais do que a saída para regular.' },
      { q: 'Num comparador (LM358), a saída fica ALTA quando…', o: ['IN+ é maior do que IN−', 'IN− é maior do que IN+', 'as duas entradas são iguais', 'não há alimentação'], c: 0, e: 'É assim que se detetam limiares: temperatura, luz, nível…' },
      { q: 'Que número mostra o CD4511 com as entradas D C B A = 0 1 1 0?', o: ['6', '3', '5', '9'], c: 0, e: '0110 em binário = 4 + 2 = 6.' },
      { q: 'Para que serve o pino COM do ULN2003?', o: ['Ligar os díodos de proteção ao + da carga', 'Ligar ao −', 'É uma entrada', 'Não se usa'], c: 0, e: 'Os díodos internos absorvem o pico das bobinas de relés e motores.' },
      { q: 'Na porta NOR (7402), quando é que a saída é 1?', o: ['Quando as duas entradas são 0', 'Quando as duas são 1', 'Quando são diferentes', 'Sempre'], c: 0, e: 'NOR = NÃO-OU.' },
    ] },
];

// ------------------------------------------------------------------ descrição dos passos
const COR_NOMES = ['preto', 'castanho', 'vermelho', 'laranja', 'amarelo', 'verde', 'azul', 'violeta', 'cinzento', 'branco'];
export function coresResistencia(r) {
  const exp = Math.floor(Math.log10(r)) - 2; const d = String(Math.round(r / 10 ** exp)).padStart(3, '0');
  return [...d].map(x => COR_NOMES[+x]).concat(exp >= 0 ? COR_NOMES[exp] : 'dourado', 'castanho').join(' – ');
}
export function nomeFuro(id) {
  const h = hole(id); if (!h) return id;
  const rail = { tp: 'calha + de cima', tn: 'calha − de cima', bn: 'calha − de baixo', bp: 'calha + de baixo' }[h.rail];
  return rail ? `${rail} (col. ${h.col})` : id.toUpperCase();
}
const NAO_POLARIZADO = new Set(['resistencia', 'ceramico', 'jumper', 'botao', 'ldr', 'ntc', 'interruptor', 'motor']);
const valorTxt = (tipo, p) => tipo === 'resistencia' ? fmtR(p.r) : (tipo === 'eletrolitico' || tipo === 'ceramico') ? fmtC(p.c) : '';

export function descreverPasso(tipo, pins, params) {
  const def = PARTS[tipo], p = { ...def.params, ...params }, A = nomeFuro(pins[0]), B = nomeFuro(pins[1]);
  switch (tipo) {
    case 'fonte': return { texto: 'Encaixe a fonte HW-131 nas calhas, do lado esquerdo da breadboard.', dica: 'A fonte dá 5V às calhas vermelhas (+) e 0V às calhas azuis (−). Confirme que os jumpers amarelos estão nos 5V.' };
    case 'jumper': return { texto: `Ligue um jumper ${p.cor} de ${A} até ${B}.`, dica: p.cor === 'preto' ? 'Por convenção usamos fios pretos para o − (massa).' : p.cor === 'vermelho' ? 'Por convenção usamos fios vermelhos para o +.' : 'Um jumper liga duas filas da breadboard.' };
    case 'resistencia': return { texto: `Coloque a resistência de ${fmtR(p.r)} entre ${A} e ${B}.`, dica: `Código de cores (5 faixas): ${coresResistencia(p.r)}. Pode ser colocada em qualquer sentido.` };
    case 'led': return { texto: `Coloque o LED ${p.cor}: ânodo (perna comprida) em ${A} e cátodo em ${B}.`, dica: 'Se o LED ficar ao contrário não acende — mas também não se estraga.' };
    case 'eletrolitico': return { texto: `Coloque o condensador de ${fmtC(p.c)}: perna + em ${A} e perna − (faixa) em ${B}.`, dica: 'O eletrolítico tem polaridade: a faixa clara marca o lado −.' };
    case 'diodo': return { texto: `Coloque o díodo 1N4007: ânodo em ${A} e cátodo (faixa) em ${B}.`, dica: 'A faixa prateada indica o cátodo — o lado para onde a corrente sai.' };
    case 'pilha9v': case 'pilhasAA': case 'pilha1AA': case 'cr2032': case 'liion': case 'pilhas3AA': case 'usb5v': case 'pilhas4AA': case 'bat12v': return { texto: `Ligue a ${tipo === 'pilha9v' ? 'pilha de 9V' : tipo === 'pilhasAA' ? 'caixa de 2 pilhas AA (3V)' : def.nome}: fio vermelho (+) em ${A} e fio preto (−) em ${B}.`, dica: 'A pilha substitui a fonte. Nunca ligue o + diretamente ao −!' };
    case 'motor': return { texto: `Ligue o motor DC entre ${A} e ${B}.`, dica: def.info };
    case 'interruptor': return { texto: `Coloque o interruptor entre ${A} e ${B}${p.fechado ? ' e deixe-o LIGADO' : ''}.`, dica: def.info };
    case 'buzzer_a': case 'buzzer_p': return { texto: `Coloque o ${def.nome.toLowerCase()}: perna + (comprida) em ${A} e perna − em ${B}.`, dica: def.info };
    default: {
      if (def.modo === 'dip') return { texto: `Coloque o ${def.nome} com o pino 1 em ${A}, a cavalo do canal central.`, dica: 'O pino 1 fica junto ao entalhe (meia-lua). Os pinos contam-se no sentido contrário ao dos ponteiros do relógio.' };
      if (/^linha/.test(def.modo)) return { texto: `Coloque o ${def.nome} a começar em ${A}: ${pins.map((h, k) => `${PIN_NOMES[tipo]?.[k] || k + 1} em ${nomeFuro(h)}`).join(', ')}.`, dica: def.info };
      return { texto: `Coloque o ${def.nome.toLowerCase()} entre ${A} e ${B}.`, dica: def.info };
    }
  }
}

/** Passos guiados de uma lição (fonte + peças da solução + simular + verificar). */
export function passosDaLicao(licaoId) {
  const sol = SOLUCOES[licaoId]; if (!sol) return [];
  const semFonte = sol.some(([t]) => isBateria(t));
  const passos = [...(semFonte ? [] : [{ tipo: 'fonte', pins: autoPins('fonte'), params: {} }]),
    ...sol.map(([tipo, pins, params = {}]) => ({ tipo, pins: typeof pins === 'string' ? autoPins(tipo, pins) : pins, params }))];
  // passos de medição com o multímetro
  const c = new Circuit(); passos.forEach(s => c.add(s));
  const medir = [];
  const r = passos.find(s => s.tipo === 'resistencia' && (() => { const v = medirResistencia(c, s.pins[0], s.pins[1]); const nom = { ...PARTS.resistencia.params, ...s.params }.r; return Math.abs(v - nom) / nom < 0.05; })());
  if (r) { const nom = { ...PARTS.resistencia.params, ...r.params }.r;
    medir.push({ acao: 'medir', modo: 'ohm', a: r.pins[0], b: r.pins[1], texto: `Antes de ligar, meça a resistência: multímetro em Ω, ponta vermelha em ${nomeFuro(r.pins[0])} e preta em ${nomeFuro(r.pins[1])}. Deve ler ≈ ${fmtR(nom)}.`, dica: 'A resistência mede-se sempre com o circuito desligado (sem simulação). Compare com o código de cores.' }); }
  const alvo = passos.find(s => s.tipo === 'led') || passos.find(s => s.tipo === 'eletrolitico');
  const medirV = alvo ? [{ acao: 'medir', modo: 'v', a: alvo.pins[0], b: alvo.pins[1], texto: `Com o circuito a funcionar, meça a tensão ${alvo.tipo === 'led' ? 'no LED' : 'no condensador'}: multímetro em V⎓, ponta vermelha em ${nomeFuro(alvo.pins[0])} e preta em ${nomeFuro(alvo.pins[1])}.`, dica: alvo.tipo === 'led' ? 'Um LED a conduzir tem uma queda de ~2V (vermelho/verde) ou ~3V (azul/branco).' : 'Veja a tensão a subir enquanto o condensador carrega.' }] : [];
  return [
    ...passos.map(s => ({ ...s, acao: 'peca', ...descreverPasso(s.tipo, s.pins, s.params) })),
    ...medir,
    { acao: 'simular', texto: 'Carregue em ▶ Simular e observe o circuito a funcionar.', dica: 'Pode medir tensões com o multímetro e ver o esquema elétrico no separador «Esquema».' },
    ...medirV,
    { acao: 'verificar', texto: 'Carregue em «Verificar» para confirmar que o circuito cumpre o objetivo da lição.', dica: LESSONS.find(l => l.id === licaoId)?.teoria || '' },
  ];
}

/** Material necessário para uma lição. */
export function material(licaoId) {
  const m = new Map(); const add = (k) => m.set(k, (m.get(k) || 0) + 1);
  add('Fonte HW-131 + breadboard');
  for (const [tipo, , params = {}] of SOLUCOES[licaoId] || []) {
    const p = { ...PARTS[tipo].params, ...params };
    add(tipo === 'jumper' ? 'Jumpers' : tipo === 'led' ? `LED ${p.cor}` : `${PARTS[tipo].nome}${valorTxt(tipo, p) ? ` ${valorTxt(tipo, p)}` : ''}`);
  }
  return [...m].map(([k, n]) => `${n}× ${k}`);
}

/** Procura no circuito uma peça que cumpra o passo. Devolve {ok, msg}. */
export function verificarPasso(passo, circuit, usados = new Set()) {
  const iguais = (a, b) => a.length === b.length && a.every((h, k) => h === b[k]);
  const cand = circuit.parts.filter(p => p.tipo === passo.tipo && !usados.has(p.id) &&
    (iguais(p.pins, passo.pins) || (NAO_POLARIZADO.has(p.tipo) && iguais([...p.pins].reverse(), passo.pins))));
  if (!cand.length) {
    const inv = circuit.parts.find(p => p.tipo === passo.tipo && iguais([...p.pins].reverse(), passo.pins));
    if (inv) return { ok: false, msg: 'Está nos furos certos mas ao contrário — troque as pernas.' };
    return { ok: false };
  }
  const p = cand[0], esp = { ...PARTS[passo.tipo].params, ...passo.params };
  if (passo.tipo === 'resistencia' && p.params.r !== esp.r) return { ok: false, msg: `Valor errado: esta resistência deve ser de ${fmtR(esp.r)}.`, id: p.id };
  if ((passo.tipo === 'eletrolitico' || passo.tipo === 'ceramico') && p.params.c !== esp.c) return { ok: false, msg: `Valor errado: use ${fmtC(esp.c)}.`, id: p.id };
  return { ok: true, id: p.id };
}

export const pacoteDaLicao = id => PACOTES.find(p => p.licoes.includes(id));
