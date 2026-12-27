// Ajuda: analisa o circuito montado e explica o que está mal e como resolver.
import { hole, holeAt, netOf, RAIL_COLS } from './board.js';
import { PARTS, PIN_NOMES, LOGIC_ICS, BATERIAS, isBateria, fmtR } from './parts.js';
import { Simulator } from './sim.js';

const FIOS = new Set(['jumper', 'crocodilo']);
const furo = id => { const h = hole(id); if (!h) return id; return h.rail ? `${{ tp: 'calha + de cima', tn: 'calha − de cima', bn: 'calha − de baixo', bp: 'calha + de baixo' }[h.rail]} (col. ${h.col})` : id.toUpperCase(); };
const nomeP = p => PARTS[p.tipo]?.nome || p.tipo;
const pinNome = (tipo, k) => PIN_NOMES[tipo]?.[k] || `perna ${k + 1}`;
const pinFunc = (tipo, k) => (PIN_NOMES[tipo]?.[k] || '').replace(/^\d+\s*/, '');
/** Furo livre na mesma coluna (mesma metade) onde se pode ligar um fio. */
function furoLivre(id, ocupados) {
  const h = hole(id); if (!h || h.rail) return id.toUpperCase();
  const linhas = 'abcde'.includes(h.row) ? 'abcde' : 'jihgf';
  for (const r of linhas) { const x = holeAt(r, h.col); if (x && !ocupados.has(x.id)) return x.id.toUpperCase(); }
  return id.toUpperCase();
}
// Tensão máxima de alimentação dos integrados (folhas de dados)
const VMAX = t => /^hc(90|93|47)$/.test(t) ? 5.25 : /^hc/.test(t) ? 6 : /^cd40/.test(t) ? 18 : t === 'ne555' ? 16 : t === 'lm358' ? 32 : t === 'uln2003' ? 50 : null;
const VMIN = t => /^hc(90|93|47)$/.test(t) ? 4.75 : /^hc/.test(t) ? 2 : /^cd40/.test(t) ? 3 : t === 'ne555' ? 4.5 : null;

/**
 * Analisa o circuito. Devolve uma lista de { nivel: 'erro'|'aviso'|'info'|'ok', titulo, texto, furos, parte }.
 */
export function diagnosticar(circuit) {
  const R = []; const add = (nivel, titulo, texto, furos = [], parte = null) => R.push({ nivel, titulo, texto, furos, parte });
  const parts = circuit.parts;
  if (!parts.length) { add('info', 'A breadboard está vazia', 'Escolha uma peça na coluna da esquerda, ou abra uma aula em Treino e use o «Treino passo a passo».'); return R; }

  const net = circuit.resolver();
  const ocupados = new Set(parts.flatMap(p => p.pins));
  // quem está ligado a cada rede (sem contar os fios, que só juntam redes)
  const membros = new Map(); const addM = (n, m) => { if (!membros.has(n)) membros.set(n, []); membros.get(n).push(m); };
  for (const p of parts) if (!FIOS.has(p.tipo)) p.pins.forEach((h, k) => addM(net(h), { p, k, h }));
  const outros = (n, p, k) => (membros.get(n) || []).filter(m => !(m.p === p && m.k === k));

  // fontes de alimentação
  const POS = new Map(), NEG = new Set(); const fontes = [];
  for (const p of parts) {
    if (p.tipo === 'fonte') { fontes.push(p); if (p.params.ligado) { POS.set(net(p.pins[0]), p.params.vTop); POS.set(net(p.pins[3]), p.params.vBot); NEG.add(net(p.pins[1])); NEG.add(net(p.pins[2])); } }
    if (isBateria(p.tipo)) { fontes.push(p); POS.set(net(p.pins[0]), BATERIAS[p.tipo].v); NEG.add(net(p.pins[1])); }
  }
  if (!fontes.length) add('erro', 'Não há alimentação', 'Sem fonte ou pilha nada funciona. Coloque a Fonte HW-131 (grupo Alimentação: um toque em qualquer sítio) ou uma pilha/bateria com o + e o − nas calhas.');
  for (const f of fontes) if (f.tipo === 'fonte' && !f.params.ligado) add('erro', 'A fonte está desligada', 'Toque na Fonte HW-131 e, no separador Peça, ligue a caixa «Ligada».', [], f.id);

  // simulação de diagnóstico (cópia, não mexe no circuito real)
  let res = null;
  try { const sim = new Simulator(circuit.toNetlist({ clone: true })); res = sim.run(0.3, 1e-3); } catch { /* ignora */ }
  const V = n => res?.nodeV?.[n];
  const gnd = [...NEG][0];

  // curto-circuito
  for (const [n] of POS) if (NEG.has(n)) add('erro', 'Curto-circuito: o + está ligado diretamente ao −', `Há uma ligação direta entre o + e o − (rede de ${furo((membros.get(n) || [])[0]?.h || '')}). Procure um fio que vá da calha + à calha −, ou uma peça com as duas pernas na mesma coluna.`);
  if (res?.curto && ![...POS.keys()].some(n => NEG.has(n))) add('erro', 'Curto-circuito: a fonte está a dar corrente demais', 'Alguma ligação liga o + ao − com resistência quase zero (por exemplo um botão ou fio direto entre + e −, ou uma saída ligada ao −). Desligue fios até o aviso desaparecer.');

  // calhas usadas sem alimentação
  const avisadas = new Set();
  for (const p of parts) p.pins.forEach(h => {
    const x = hole(h); if (!x?.rail || FIOS.has(p.tipo) && p.params.soltas?.[p.pins.indexOf(h)]) return; const n = net(h);
    if (!POS.has(n) && !NEG.has(n) && fontes.length && !avisadas.has(x.rail)) { avisadas.add(x.rail);
      const alvo = { tp: 'bp', tn: 'bn', bp: 'tp', bn: 'tn' }[x.rail];
      add('erro', `A ${furo(h).replace(/ \(col.*/, '')} não tem alimentação`, `Há uma ligação na ${furo(h)}, mas essa calha não está ligada à fonte/pilha. As calhas de cima e de baixo são separadas: ligue-as com um jumper (ex.: ${x.rail.toUpperCase()}${RAIL_COLS.at(-1)} → ${alvo.toUpperCase()}${RAIL_COLS.at(-1)}) — vermelho para o +, preto para o −.`, [h]); }
  });

  // fios
  for (const p of parts.filter(q => FIOS.has(q.tipo))) {
    const so = p.params.soltas || [];
    so.forEach((s, k) => { if (s) add('aviso', `${nomeP(p)} com uma ponta levantada`, `A ponta ${k + 1} (${furo(p.pins[k])}) está levantada, por isso este fio não liga nada. Toque nessa ponta para a voltar a ligar.`, [p.pins[k]], p.id); });
    if (so.some(Boolean)) continue;
    if (netOf(p.pins[0]) === netOf(p.pins[1])) add('info', `${nomeP(p)} sem efeito`, `As duas pontas (${furo(p.pins[0])} e ${furo(p.pins[1])}) estão na mesma coluna, que já está ligada por dentro da breadboard.`, p.pins, p.id);
    p.pins.forEach((h, k) => {
      const n = net(h); if (POS.has(n) || NEG.has(n)) return;
      const nOutros = (membros.get(n) || []).length;
      if (!nOutros) add('aviso', `Ponta de fio que não liga a nada`, `A ponta em ${furo(h)} está numa coluna onde não há nenhuma peça. Confirme a coluna: um furo ao lado já é outra ligação.`, [h], p.id);
    });
  }

  // integrados
  for (const p of parts.filter(q => PARTS[q.tipo]?.modo === 'dip' && PIN_NOMES[q.tipo] && q.tipo !== 'display7')) {
    const nomes = PIN_NOMES[p.tipo]; const k = rx => nomes.findIndex(s => rx.test(s.replace(/^\d+\s*/, '')));
    const kV = k(/^(VCC|VDD)$/), kG = k(/^(GND|VSS)$/);
    const nm = nomeP(p).split(' (')[0];
    if (kV >= 0) { const n = net(p.pins[kV]);
      if (NEG.has(n)) add('erro', `${nm}: alimentação trocada`, `O pino ${kV + 1} (${pinFunc(p.tipo, kV)}) está ligado ao −, mas é o +. Num integrado real isto estraga-o.`, [p.pins[kV]], p.id);
      else if (!POS.has(n) && !(V(n) > 2)) add('erro', `${nm}: o pino ${kV + 1} (${pinFunc(p.tipo, kV)}) não está ligado ao +`, `O integrado precisa de + no pino ${kV + 1}, que está no furo ${furo(p.pins[kV])}. Ligue um jumper vermelho de ${furoLivre(p.pins[kV], ocupados)} até à calha +.`, [p.pins[kV]], p.id); }
    if (kG >= 0) { const n = net(p.pins[kG]);
      if (POS.has(n)) add('erro', `${nm}: alimentação trocada`, `O pino ${kG + 1} (${pinFunc(p.tipo, kG)}) está ligado ao +, mas é o −.`, [p.pins[kG]], p.id);
      else if (!NEG.has(n) && !(Number.isFinite(V(n)) && Math.abs(V(n) - (V(gnd) ?? 0)) < 0.3 && (membros.get(n) || []).length > 1)) {
        const lado = 'abcde'.includes(hole(p.pins[kG])?.row) ? 'de cima (linhas A–E)' : 'de baixo (linhas F–J)';
        add('erro', `${nm}: o pino ${kG + 1} (${pinFunc(p.tipo, kG)}) não está ligado ao −`, `Sem o − o integrado não funciona. O pino ${kG + 1} está no furo ${furo(p.pins[kG])}, na metade ${lado}. Ligue um jumper preto de ${furoLivre(p.pins[kG], ocupados)} até à calha −. Atenção: cada coluna é separada pelo canal do meio — um fio na outra metade da mesma coluna liga a outro pino.`, [p.pins[kG]], p.id); }
    }
    // tensão
    if (kV >= 0 && kG >= 0) { const dv = (V(net(p.pins[kV])) ?? NaN) - (V(net(p.pins[kG])) ?? NaN), v = POS.has(net(p.pins[kV])) ? POS.get(net(p.pins[kV])) : dv, mx = VMAX(p.tipo), mn = VMIN(p.tipo);
      if (mx && v > mx + 0.2) add('erro', `${nm}: tensão demasiado alta (${v.toFixed(1).replace('.', ',')}V)`, `Este integrado aguenta no máximo ${String(mx).replace('.', ',')}V; com ${v.toFixed(1).replace('.', ',')}V um integrado real queima. Use a Fonte HW-131 a 5V, a alimentação USB 5V, 3 pilhas AA (4,5V) ou um regulador 7805 a seguir à pilha.`, [p.pins[kV]], p.id);
      else if (mn && v > 1 && v < mn - 0.2) add('aviso', `${nm}: tensão baixa (${v.toFixed(1).replace('.', ',')}V)`, `Este integrado precisa de pelo menos ${String(mn).replace('.', ',')}V para funcionar bem.`, [p.pins[kV]], p.id); }
    // saidas ligadas diretamente ao + ou ao −, e entradas soltas
    const L = LOGIC_ICS[p.tipo];
    const saidas = L ? L.gates.map(g => g[1] - 1) : nomes.map((s, i) => /^(\d?Y\d?|Q[A-H0-9]?|\dQ|OUT\d?|[a-g]|CO)$/.test(s.replace(/^\d+\s*/, '')) ? i : -1).filter(i => i >= 0);
    for (const o of saidas) { const n = net(p.pins[o]);
      if (NEG.has(n) || POS.has(n)) {
        const sugestao = kG >= 0 && NEG.has(n) && hole(p.pins[o])?.col === hole(p.pins[kG])?.col ? ` Queria ligar o pino ${kG + 1} (${pinFunc(p.tipo, kG)})? Esse está do OUTRO lado do canal, no furo ${furo(p.pins[kG])}.` : '';
        add('erro', `${nm}: a saída ${pinNome(p.tipo, o)} está ligada diretamente ao ${NEG.has(n) ? '−' : '+'}`, `Uma saída nunca se liga diretamente à alimentação: faz curto-circuito quando muda de estado. Tire esse fio do furo ${furo(p.pins[o])}.${sugestao}`, [p.pins[o]], p.id); } }
    const soltas = [];
    if (L) L.gates.forEach(([ins, out]) => {
      const usada = outros(net(p.pins[out - 1]), p, out - 1).length > 0 || ins.some(i => outros(net(p.pins[i - 1]), p, i - 1).length > 0 || POS.has(net(p.pins[i - 1])) || NEG.has(net(p.pins[i - 1])));
      if (!usada) return;
      for (const i of ins) { const n = net(p.pins[i - 1]);
        if (!POS.has(n) && !NEG.has(n) && !outros(n, p, i - 1).length) soltas.push(i - 1); }
    });
    if (soltas.length) add('aviso', `${nm}: ${soltas.length === 1 ? 'uma entrada está solta' : `${soltas.length} entradas estão soltas`}`, `${soltas.map(i => `pino ${pinNome(p.tipo, i)} (${furo(p.pins[i])})`).join(', ')}. Uma entrada sem ligação fica indefinida (num 74xx real costuma ler 1, aqui lê 0). Ligue cada uma ao +, ao −, ou a um botão com uma resistência de 10K ao − (pull-down).`, soltas.map(i => p.pins[i]), p.id);
  }

  // LEDs
  const ePinoEntrada = (n) => { // devolve {p, k, saída} se a rede tiver uma ENTRADA de porta lógica
    for (const m of membros.get(n) || []) { const L = LOGIC_ICS[m.p.tipo]; if (!L) continue; const g = L.gates.find(([ins]) => ins.includes(m.k + 1)); if (g) return { ...m, out: g[1] - 1 }; }
    return null;
  };
  for (const p of parts.filter(q => q.tipo === 'led' || q.tipo === 'rgb')) {
    const r = res?.parts?.[p.id] || res?.parts?.[`${p.id}.r`]; const est = r?.estado;
    const nA = net(p.pins[0]), nK = net(p.pins[p.tipo === 'rgb' ? 1 : 1]);
    if (p.params.queimado || est === 'queimado') { add('erro', 'LED queimado', `Passou corrente demais. Ponha uma resistência em série (220Ω a 1KΩ) e carregue em ↺ para trocar o LED.`, p.pins, p.id); continue; }
    if (p.tipo === 'led' && Number.isFinite(V(nA)) && Number.isFinite(V(nK)) && V(nK) - V(nA) > 1) { add('erro', 'LED ao contrário', `O ânodo (perna comprida, +) está em ${furo(p.pins[0])} e o cátodo em ${furo(p.pins[1])}, mas o + está do lado do cátodo. Apague o LED e coloque-o outra vez: o 1.º toque é a perna comprida, do lado do +.`, p.pins, p.id); continue; }
    if (p.tipo === 'led' && (POS.has(nA) && NEG.has(nK))) add('erro', 'LED sem resistência', 'O LED está ligado diretamente entre o + e o −: vai queimar. Ponha uma resistência de 220Ω a 1KΩ em série.', p.pins, p.id);
    p.pins.forEach((h, k) => { const n = net(h); if (!POS.has(n) && !NEG.has(n) && !outros(n, p, k).length && !parts.some(f => FIOS.has(f.tipo) && f.pins.some(x => net(x) === n))) add('erro', `${p.tipo === 'rgb' ? 'LED RGB' : 'LED'}: a perna ${k + 1} (${pinFunc(p.tipo, k) || ''}) está solta`, `A perna em ${furo(h)} não liga a mais nada. Lembre-se: só os 5 furos da mesma coluna (mesma metade) estão ligados entre si.`, [h], p.id); });
    // LED ligado (direto ou por uma resistência) a uma ENTRADA de porta lógica
    const viz = [nA, ...parts.filter(q => q.tipo === 'resistencia' && q.pins.some(x => net(x) === nA)).map(q => net(q.pins.find(x => net(x) !== nA) || q.pins[0]))];
    for (const n of viz) { const e = ePinoEntrada(n); if (e && !(membros.get(n) || []).some(m => LOGIC_ICS[m.p.tipo]?.gates.some(g => g[1] - 1 === m.k))) {
      add('erro', 'O LED está ligado a uma ENTRADA do integrado', `O LED (através da resistência) vai ao pino ${pinNome(e.p.tipo, e.k)}, que é uma entrada — uma entrada não dá corrente. Ligue-o à saída dessa porta: pino ${pinNome(e.p.tipo, e.out)}, no furo ${furo(e.p.pins[e.out])}.`, [e.h, e.p.pins[e.out]], p.id); break; } }
    const comandado = parts.some(q => ['botao', 'interruptor', 'ldr', 'ntc', 'ne555', 'cd4017', 'opto', 'npn', 'pot', 'eletrolitico', 'rele', 'lm358', 'hc595', 'cd4511', 'uln2003'].includes(q.tipo) || LOGIC_ICS[q.tipo] || /^hc/.test(q.tipo));
    if (p.tipo === 'led' && est === 'apagado' && fontes.length && !R.some(x => x.parte === p.id && x.nivel === 'erro')) add(comandado ? 'info' : 'aviso', 'O LED está apagado', `O LED não recebe tensão suficiente (precisa de ~2V entre o ânodo e o cátodo). Use o multímetro em V⎓ nas pernas (${furo(p.pins[0])} e ${furo(p.pins[1])}) e siga o caminho desde o + até ao −. Se depende de um botão ou de uma porta lógica, pode ser simplesmente o estado normal.`, p.pins, p.id);
  }

  // condensador eletrolítico invertido, transístor
  for (const p of parts.filter(q => q.tipo === 'eletrolitico')) { const a = V(net(p.pins[0])), b = V(net(p.pins[1])); if (Number.isFinite(a) && Number.isFinite(b) && b - a > 0.5) add('erro', 'Condensador eletrolítico ao contrário', `A perna + está em ${furo(p.pins[0])} mas tem menos tensão que a perna −. Um eletrolítico invertido pode rebentar: vire-o (a faixa clara é o −).`, p.pins, p.id); }
  for (const p of parts.filter(q => q.tipo === 'npn')) {
    if (POS.has(net(p.pins[1]))) add('erro', 'Transístor: base ligada diretamente ao +', `A base (${furo(p.pins[1])}) precisa de uma resistência (ex.: 1KΩ a 10KΩ) — sem ela o transístor queima.`, [p.pins[1]], p.id);
    if (POS.has(net(p.pins[0])) || NEG.has(net(p.pins[2]))) add('aviso', 'Transístor ao contrário?', `No PN2222 (face plana para si) as pernas são Emissor, Base, Coletor. O emissor (${furo(p.pins[0])}) costuma ir ao − e o coletor (${furo(p.pins[2])}) à carga.`, p.pins, p.id);
  }

  // pernas soltas noutras peças de 2 terminais
  for (const p of parts.filter(q => ['resistencia', 'eletrolitico', 'ceramico', 'diodo', 'botao', 'interruptor', 'buzzer_a', 'buzzer_p', 'motor', 'ldr', 'ntc'].includes(q.tipo)))
    p.pins.forEach((h, k) => { const n = net(h); if (!POS.has(n) && !NEG.has(n) && !outros(n, p, k).length && !parts.some(f => FIOS.has(f.tipo) && !(f.params.soltas || []).some(Boolean) && f.pins.some(x => net(x) === n)))
      add('aviso', `${nomeP(p)}${p.tipo === 'resistencia' ? ` de ${fmtR(p.params.r)}` : ''}: perna solta`, `A perna em ${furo(h)} não está ligada a mais nada (a coluna só tem esta peça).`, [h], p.id); });

  if (!R.some(x => x.nivel === 'erro' || x.nivel === 'aviso')) add('ok', 'Não encontrei erros no circuito', res ? 'As ligações de alimentação, integrados, LEDs e pernas estão bem. Carregue em ▶ Simular para o ver a funcionar.' : 'As ligações parecem certas.');
  const ordem = { erro: 0, aviso: 1, info: 2, ok: 3 }; R.sort((a, b) => ordem[a.nivel] - ordem[b.nivel]);
  return R;
}

// ------------------------------------------------------------------ perguntas escritas
const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const FAQ = [
  { k: ['nao acende', 'nao liga', 'nao funciona', 'nao trabalha', 'esta mal', 'o que esta errado'], r: 'Verifiquei o circuito: os problemas estão em baixo, do mais grave para o menos grave. Corrija primeiro os ❌ (alimentação, integrados sem + ou −, peças ao contrário) e use «📍 Mostrar na breadboard» para ver onde estão.' },
  { k: ['pull', 'pulldown', 'pull-down', 'entrada solta', 'flutua'], r: 'Uma entrada de um integrado não pode ficar «no ar». Com um botão: botão do + para a entrada e uma resistência de 10K da entrada ao − (pull-down). Assim, solto = 0 e premido = 1.' },
  { k: ['calcul', 'que resistencia', 'qual resistencia', 'valor da resistencia'], r: 'Para um LED: R = (V da fonte − V do LED) / I. Ex.: 5V, LED vermelho (2V), 10mA → (5 − 2) / 0,010 = 300Ω → use 330Ω. LEDs azuis/brancos têm ~3V.' },
  { k: ['codigo de cores', 'cores da resistencia', 'faixas'], r: 'Use Instrumentos → Código de cores: escolha as cores e vê o valor (ou o contrário). Comece a ler pela faixa mais afastada da faixa de tolerância.' },
  { k: ['multimetro', 'medir', 'medic'], r: 'Multímetro: rode para V⎓ (tensão, circuito a simular) ou Ω (resistência, circuito PARADO). Escolha 🔴 Multímetro e toque na ponta vermelha e depois na preta. Err = está a medir Ω com o circuito ligado.' },
  { k: ['curto'], r: 'Curto-circuito = o + ligado ao − sem nada pelo meio. A fonte dá corrente máxima e aquece. Procure fios da calha + à calha −, ou peças com as duas pernas na mesma coluna.' },
  { k: ['calha', 'breadboard', 'como esta ligad', 'furos ligad'], r: 'Na breadboard, cada coluna de 5 furos (A–E ou F–J) está ligada por dentro; o canal do meio separa as metades. As calhas compridas (+ vermelha, − azul) correm a placa toda; as de cima e as de baixo são separadas.' },
  { k: ['queim'], r: 'Um LED queima quando passa corrente demais (mais de ~30mA). Ponha sempre uma resistência em série (220Ω a 1KΩ). Carregue em ↺ para trocar o LED queimado.' },
  { k: ['pino 1', 'pinagem', 'pinos do', 'onde fica o pino'], r: 'O pino 1 de um integrado fica junto ao entalhe (meia-lua) e ao ponto; conta-se em U: 1 a 7 de um lado, 8 a 14 do outro (no sentido contrário). Toque no integrado e veja o diagrama no separador Peça.' },
  { k: ['7400', 'nand'], r: '7400 = 4 portas NAND. Pino 14 ao +, pino 7 ao −. Porta 1: entradas 1 e 2, saída 3; porta 2: 4, 5 → 6; porta 3: 9, 10 → 8; porta 4: 12, 13 → 11. Alimentação: 5V (máx. 5,5V).' },
  { k: ['555'], r: 'NE555: pino 1 ao −, pino 8 ao +, pino 4 (reset) ao +. Em pisca-pisca (astável): R1 do + ao pino 7, R2 do 7 ao 6, pinos 6 e 2 juntos, condensador do 2 ao −. A saída é o pino 3.' },
  { k: ['transistor', '2222'], r: 'PN2222 (face plana para si): Emissor, Base, Coletor. Emissor ao −, carga entre o + e o coletor, base com resistência de 1K–10K para o sinal.' },
  { k: ['condensador', 'eletrolitico'], r: 'O eletrolítico tem polaridade: perna comprida = +, faixa clara = −. Carrega e descarrega com o tempo τ = R × C.' },
  { k: ['pilha', 'bateria', 'tensao', '9v', 'alimenta'], r: 'Integrados 74xx: 5V (Fonte HW-131, USB 5V ou 3× AA = 4,5V). 9V ou 12V só com um 7805 pelo meio. Uma pilha AA sozinha (1,5V) não chega para acender um LED.' },
];
/** Responde a uma pergunta escrita: dicas da FAQ + diagnóstico filtrado pelo assunto. */
export function ajuda(circuit, pergunta = '') {
  const q = norm(pergunta.trim());
  const respostas = q ? FAQ.filter(f => f.k.some(k => q.includes(norm(k)))).map(f => f.r) : [];
  let achados = diagnosticar(circuit);
  if (q) { // põe primeiro o que fala do assunto da pergunta
    const tema = [['led', /led/], ['integrado', /integrad|7\d\d|40\d\d|555|ci\b|chip/], ['transistor', /transist|2222/], ['condensador', /condensador/], ['fio', /fio|jumper|crocodilo/], ['alimentacao', /aliment|pilha|bateria|fonte|tensao|calha/]];
    const alvo = tema.filter(([, rx]) => rx.test(q)).map(([t]) => t);
    const pesa = a => { const t = norm(`${a.titulo} ${a.texto}`); return alvo.some(x => t.includes(x === 'integrado' ? 'pino' : x === 'alimentacao' ? 'alimenta' : x)) ? 0 : 1; };
    if (alvo.length) achados = achados.map((a, i) => [a, i]).sort((x, y) => pesa(x[0]) - pesa(y[0]) || x[1] - y[1]).map(x => x[0]);
  }
  return { respostas, achados };
}
