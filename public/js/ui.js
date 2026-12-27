// Circuitos Lab — interface: montagem, simulação ao vivo, instrumentos, lições, esquema e alunos.
import { Bench } from './scene.js';
import { Circuit } from './circuit.js';
import { PARTS, PIN_NOMES, R_VALORES, C_VALORES, CC_VALORES, JUMPER_CORES, fmtR, fmtC, autoPins, ldrR, ntcR, resistorBands, isBateria, BATERIAS, parseOhm } from './parts.js';
import { netOf, holesInNet, describeNet, hole, holeAt, BREADBOARDS, setBoard, cabeEm } from './board.js';
import * as BB from './board.js';
import { Simulator, LED_CORES } from './sim.js';
import { LESSONS, SOLUCOES, tabelaVerdade } from './lessons.js';
import { medirResistencia, fmtOhm } from './instruments.js';
import { CORES, valorDasFaixas, faixasDoValor, fmtValor, resistorSVG } from './colorcode.js';
import { Schematic, pinoutSVG } from './schematic.js';
import { ajuda } from './diagnostico.js';
import { api, store, setSessao, API_BASE } from './api.js';
import { PACOTES, passosDaLicao, verificarPasso, material, pacoteDaLicao } from './packages.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const fmtV = v => !Number.isFinite(v) ? '—' : Math.abs(v) < 1 ? `${(v * 1000).toFixed(0)} mV` : `${v.toFixed(2)} V`;
const fmtI = i => !Number.isFinite(i) ? '—' : Math.abs(i) < 1e-3 ? `${(i * 1e6).toFixed(0)} µA` : Math.abs(i) < 1 ? `${(i * 1000).toFixed(2)} mA` : `${i.toFixed(2)} A`;
const COR_HEX = { vermelho: '#d8322a', preto: '#333', azul: '#2a62d8', amarelo: '#e8c21f', verde: '#2aa84a', laranja: '#ee7a1f', branco: '#ddd' };

const st = {
  circuit: new Circuit(), tool: 'select', placing: null, selected: null,
  sim: null, running: false, curtoAvisado: false,
  meter: { a: null, b: null, mode: 'v' }, ver: 0, scope: { ch: [], data: [], win: 5 },
  lesson: null, aluno: null, done: new Set(), view: '3d', circuito: { id: null, nome: '' },
};

const bench = new Bench($('#bench'));
const sch = new Schematic($('#schematic'), {
  onSelect: id => select(id),
  onChange: () => save(),
});
sch.setCircuit(st.circuit);

// ------------------------------------------------------------------ ícones da paleta
function icon(tipo) {
  const svg = b => `<svg viewBox="0 0 40 28">${b}</svg>`, leg = '<line x1="2" y1="14" x2="38" y2="14" stroke="#aaa" stroke-width="1.5"/>';
  switch (tipo) {
    case 'fonte': return svg('<rect x="4" y="4" width="32" height="20" rx="2" fill="#18181a" stroke="#555"/><rect x="8" y="8" width="8" height="8" fill="#222"/><circle cx="24" cy="10" r="2.5" fill="#2bff4a"/><rect x="26" y="16" width="8" height="5" fill="#f0c419"/>');
    case 'jumper': return svg('<path d="M5,24 C8,2 32,2 35,24" stroke="#d8322a" stroke-width="3.5" fill="none"/><rect x="2" y="20" width="6" height="7" fill="#111"/><rect x="32" y="20" width="6" height="7" fill="#111"/>');
    case 'resistencia': return svg(`${leg}<rect x="11" y="9" width="18" height="10" rx="5" fill="#5a9be0"/>${resistorBands(1000).slice(0, 4).map((c, k) => `<rect x="${14 + k * 3.5}" y="9" width="2" height="10" fill="${c}"/>`).join('')}`);
    case 'eletrolitico': return svg('<rect x="13" y="3" width="14" height="20" rx="2" fill="#121214"/><rect x="22" y="3" width="3" height="20" fill="#8b8f96"/><line x1="17" y1="23" x2="17" y2="28" stroke="#aaa"/><line x1="23" y1="23" x2="23" y2="28" stroke="#aaa"/>');
    case 'ceramico': return svg('<ellipse cx="20" cy="11" rx="9" ry="8" fill="#c7552a"/><line x1="16" y1="18" x2="15" y2="28" stroke="#aaa"/><line x1="24" y1="18" x2="25" y2="28" stroke="#aaa"/>');
    case 'pot': return svg('<rect x="8" y="5" width="24" height="16" rx="2" fill="#2f62c9"/><circle cx="29" cy="9" r="3" fill="#d9b25a"/><text x="17" y="17" font-size="7" fill="#fff" text-anchor="middle">103</text>');
    case 'ldr': return svg('<circle cx="20" cy="12" r="9" fill="#e6c9a0"/><path d="M14,8 h12 M14,12 h12 M14,16 h12" stroke="#b0301d" stroke-width="1.6"/>');
    case 'ntc': return svg('<circle cx="20" cy="11" r="6" fill="#111"/><line x1="18" y1="17" x2="16" y2="28" stroke="#aaa"/><line x1="22" y1="17" x2="24" y2="28" stroke="#aaa"/>');
    case 'led': return svg('<path d="M13,22 V10 a7,7 0 0 1 14,0 V22 Z" fill="#2bff4a" opacity=".85"/><rect x="11" y="21" width="18" height="3" fill="#2bff4a"/>');
    case 'rgb': return svg('<path d="M13,22 V10 a7,7 0 0 1 14,0 V22 Z" fill="url(#rgbg)"/><defs><linearGradient id="rgbg"><stop offset="0" stop-color="#f33"/><stop offset=".5" stop-color="#3f3"/><stop offset="1" stop-color="#36f"/></linearGradient></defs>');
    case 'diodo': return svg(`${leg}<rect x="12" y="10" width="16" height="8" rx="2" fill="#141414"/><rect x="24" y="10" width="2.5" height="8" fill="#ccc"/>`);
    case 'npn': return svg('<path d="M12,22 V8 a8,8 0 0 1 16,0 V22 Z" fill="#18181a"/><text x="20" y="17" font-size="6" fill="#aaa" text-anchor="middle">2222</text>');
    case 'crocodilo': return svg('<path d="M6,20 C10,0 30,0 34,20" stroke="#d8322a" stroke-width="3" fill="none"/><path d="M2,22 l6,-4 l2,6 Z M32,18 l6,4 l-6,4 Z" fill="#c9ccd2"/>');
    case 'opto': case 'hc595': case 'ne555': case 'cd4017': { const n = { opto: 3, hc595: 8, ne555: 4, cd4017: 8 }[tipo] || 7; return svg(`<rect x="4" y="8" width="32" height="12" rx="1.5" fill="${tipo === 'opto' ? '#ece6d6' : '#1b1b1e'}"/>${[...Array(n)].map((_, k) => `<rect x="${6 + k * (28 / n)}" y="4" width="2" height="4" fill="#bbb"/><rect x="${6 + k * (28 / n)}" y="20" width="2" height="4" fill="#bbb"/>`).join('')}`); }
    case 'botao': return svg('<rect x="10" y="8" width="20" height="16" fill="#18181a"/><circle cx="20" cy="16" r="5" fill="#3c3c40" stroke="#777"/>');
    case 'buzzer_a': case 'buzzer_p': return svg(`<circle cx="20" cy="14" r="10" fill="#18181a"/><circle cx="20" cy="14" r="2" fill="#000" stroke="#444"/>${tipo === 'buzzer_a' ? '<text x="27" y="9" font-size="7" fill="#fff">+</text>' : ''}`);
    case 'pilha9v': return svg('<rect x="8" y="6" width="24" height="18" rx="2" fill="#d9ad55"/><rect x="13" y="2" width="5" height="4" fill="#bbb"/><rect x="22" y="2" width="5" height="4" fill="#bbb"/><text x="20" y="19" font-size="8" font-weight="700" text-anchor="middle">9V</text>');
    case 'pilhasAA': return svg('<rect x="4" y="5" width="32" height="8" rx="2" fill="#2b2b2f"/><rect x="4" y="15" width="32" height="8" rx="2" fill="#c83a20"/>');
    case 'pilha1AA': return svg('<rect x="6" y="9" width="26" height="10" rx="2" fill="#c83a20"/><rect x="32" y="12" width="3" height="4" fill="#bbb"/><text x="19" y="17" font-size="6" fill="#fff" text-anchor="middle">1,5V</text>');
    case 'liion': return svg('<rect x="4" y="9" width="30" height="10" rx="2" fill="#2a6fd6"/><rect x="34" y="12" width="3" height="4" fill="#bbb"/><text x="19" y="17" font-size="6" fill="#fff" text-anchor="middle">3,7V</text>');
    case 'cr2032': return svg('<circle cx="20" cy="14" r="10" fill="#c9ccd2" stroke="#888"/><text x="20" y="17" font-size="7" fill="#222" text-anchor="middle">3V</text>');
    case 'pilhas3AA': case 'pilhas4AA': { const n = tipo === 'pilhas3AA' ? 3 : 4; return svg(`${[...Array(n)].map((_, k) => `<rect x="4" y="${2 + k * (24 / n)}" width="32" height="${24 / n - 1.5}" rx="2" fill="${k % 2 ? '#c83a20' : '#2b2b2f'}"/>`).join('')}`); }
    case 'usb5v': return svg('<rect x="4" y="6" width="32" height="16" rx="2" fill="#1f5fbf"/><rect x="6" y="9" width="10" height="10" fill="#c9ccd2"/><text x="27" y="17" font-size="7" fill="#fff" text-anchor="middle">5V</text>');
    case 'bat12v': return svg('<rect x="4" y="6" width="32" height="20" rx="2" fill="#1d1d20"/><rect x="8" y="2" width="5" height="4" fill="#d8322a"/><rect x="27" y="2" width="5" height="4" fill="#333"/><text x="20" y="20" font-size="8" fill="#f3c35a" text-anchor="middle">12V</text>');
    case 'interruptor': return svg('<rect x="6" y="11" width="28" height="10" fill="#2f62c9"/><rect x="22" y="5" width="6" height="7" fill="#111"/>');
    case 'motor': return svg('<rect x="6" y="7" width="22" height="14" rx="6" fill="#c9ccd2"/><rect x="28" y="13" width="8" height="2" fill="#999"/><rect x="34" y="6" width="2.5" height="16" fill="#e8c21f"/>');
    case 'rele': return svg('<rect x="8" y="3" width="24" height="22" rx="2" fill="#2457c5"/><text x="20" y="17" font-size="6" fill="#fff" text-anchor="middle">SRD-05</text>');
    case 'display7': return svg('<rect x="10" y="2" width="20" height="24" rx="1.5" fill="#1a1a1c"/><path d="M15,6 h10 M25,7 v6 M25,15 v6 M15,22 h10 M15,15 v6 M15,7 v6 M15,14 h10" stroke="#ff3b2f" stroke-width="2"/>');
    case 'l7805': return svg('<rect x="13" y="1" width="14" height="8" fill="#c9ccd2"/><circle cx="20" cy="5" r="2" fill="#333"/><rect x="12" y="8" width="16" height="12" fill="#18181a"/><path d="M15,20 v7 M20,20 v7 M25,20 v7" stroke="#bbb" stroke-width="1.6"/>');
    default: { const d = PARTS[tipo]; if (d?.modo !== 'dip') return svg(''); const n = d.pinos / 2;
      return svg(`<rect x="3" y="8" width="34" height="12" rx="1.5" fill="#1b1b1e"/>${[...Array(n)].map((_, k) => `<rect x="${5 + k * (30 / n)}" y="4" width="2" height="4" fill="#bbb"/><rect x="${5 + k * (30 / n)}" y="20" width="2" height="4" fill="#bbb"/>`).join('')}`); }
  }
}

// ------------------------------------------------------------------ paleta
function renderPalette() {
  const grupos = {};
  const ORDEM = ['Alimentação', 'Ligações', 'Passivos', 'Sensores', 'Semicondutores', 'Interruptores e som', 'Integrados do kit', 'Integrados 74xx — portas lógicas', 'Integrados 74xx — contadores, flip-flops e descodificadores', 'Integrados CMOS 40xx', 'Integrados analógicos e de potência', 'Motores, relés e displays', 'Extra (fora do kit)'];
  for (const g of ORDEM) grupos[g] = [];
  for (const [tipo, def] of Object.entries(PARTS)) (grupos[def.grupo] ||= []).push(tipo);
  for (const g of Object.keys(grupos)) if (!grupos[g].length) delete grupos[g];
  const num = t => parseInt(PARTS[t].nome.replace(/^CD/, '').replace(/^74HC/, '74'), 10) || 1e9; // 7400, 7402, … por ordem
  for (const g of Object.keys(grupos)) if (/^Integrados (74xx|CMOS)/.test(g)) grupos[g].sort((a, b) => num(a) - num(b));
  st.abertos ||= store.get('cl_grupos3', null) || Object.keys(grupos);
  $('#palette').innerHTML = `<label class="bb-size">Breadboard <select id="bbSize">${Object.entries(BREADBOARDS).map(([k, b]) => `<option value="${k}"${BB.TIPO === k ? ' selected' : ''}>${b.nome}</option>`).join('')}</select></label>` + Object.entries(grupos).map(([g, tipos]) => { const aberto = st.abertos.includes(g) || tipos.includes(st.placing?.tipo);
    return `<button class="group-title gbtn" data-g="${esc(g)}">${aberto ? '▾' : '▸'} ${esc(g)} <small>${tipos.length}</small></button>` + (aberto ? tipos.map(t => `<button class="part-btn${st.placing?.tipo === t ? ' on' : ''}" data-tipo="${t}" title="${esc(PARTS[t].info)}">${icon(t)}<span>${esc(PARTS[t].nome)}${PARTS[t].modo === 'dip' && PARTS[t].pinos ? `<small class="pinos">${PARTS[t].pinos} pinos</small>` : ''}</span></button>`).join('') : ''); }).join('');
  $('#bbSize').onchange = e => mudarBreadboard(e.target.value);
  document.querySelectorAll('#palette [data-g]').forEach(b => b.onclick = () => { const g = b.dataset.g; st.abertos = st.abertos.includes(g) ? st.abertos.filter(x => x !== g) : [...st.abertos, g]; store.set('cl_grupos3', st.abertos); renderPalette(); });
}
$('#palette').addEventListener('click', ev => {
  const b = ev.target.closest('[data-tipo]'); if (!b) return;
  startPlacing(b.dataset.tipo); closeSheets();
});

function startPlacing(tipo) {
  if (st.placing?.tipo === tipo) return cancelPlacing();
  st.placing = { tipo, params: { ...PARTS[tipo].params, ...(store.get(`cl_last_${tipo}`, {})) }, first: null };
  setTool('place'); renderPalette(); renderOptions(); hint();
  if (st.view !== '3d') setView('3d');
}
function cancelPlacing() { st.placing = null; bench.setGhost(); setTool('select'); renderPalette(); renderOptions(); hint(); }

function renderOptions() {
  const bar = $('#optionsbar'); const pl = st.placing;
  if (!pl) { bar.hidden = true; return; }
  const sel = (key, vals, fmt) => `<select data-opt="${key}">${vals.map(v => `<option value="${v}"${pl.params[key] == v ? ' selected' : ''}>${fmt(v)}</option>`).join('')}</select>`;
  let html = `<b>${esc(PARTS[pl.tipo].nome)}</b>`;
  const rList = v => R_VALORES.includes(+v) ? R_VALORES : [...R_VALORES, +v].sort((a, b) => a - b);
  if (pl.tipo === 'resistencia') html += sel('r', rList(pl.params.r), fmtR) + `<input class="rcustom" data-rcustom placeholder="ou escreva: 4k7" title="Escreva qualquer valor: 470, 4k7, 2,2k, 1M, 68R" size="9">`;
  if (pl.tipo === 'led') html += sel('cor', Object.keys(LED_CORES).filter(c => !c.startsWith('rgb')), c => c);
  if (pl.tipo === 'eletrolitico') html += sel('c', C_VALORES, fmtC);
  if (pl.tipo === 'ceramico') html += sel('c', CC_VALORES, fmtC);
  if (pl.tipo === 'jumper' || pl.tipo === 'crocodilo') html += sel('cor', JUMPER_CORES, c => c);
  html += `<button class="btn ghost small" id="optCancel">Cancelar (Esc)</button>`;
  bar.innerHTML = html; bar.hidden = false;
  bar.querySelectorAll('[data-opt]').forEach(s => s.addEventListener('change', () => {
    const k = s.dataset.opt; pl.params[k] = isNaN(+s.value) ? s.value : +s.value; store.set(`cl_last_${pl.tipo}`, { [k]: pl.params[k] });
  }));
  bar.querySelectorAll('[data-rcustom]').forEach(inp => inp.addEventListener('change', () => {
    const v = parseOhm(inp.value); if (!v) { toast('Valor inválido. Exemplos: 470, 4k7, 2,2k, 1M, 68R.', 'erro'); return; }
    pl.params.r = v; store.set(`cl_last_${pl.tipo}`, { r: v }); renderOptions(); toast(`Resistência de ${fmtR(v)} pronta a colocar.`);
  }));
  $('#optCancel').onclick = cancelPlacing;
}

function hint(text) {
  if (text) { $('#status').textContent = text; return; }
  const pl = st.placing;
  if (pl) {
    const def = PARTS[pl.tipo], nomes = PIN_NOMES[pl.tipo];
    if (def.modo === 'fonte') return hint('Clique em qualquer furo: a fonte encaixa nas calhas do lado esquerdo.');
    if (def.modo === 'dois') return hint(pl.first ? `Agora clique no furo para ${nomes?.[1] || 'o 2.º terminal'}.` : `Clique no furo para ${nomes?.[0] || 'o 1.º terminal'}.`);
    if (def.modo === 'dip') return hint('Clique num furo da linha e — o pino 1 fica aí e o integrado fica a cavalo do canal central.');
    return hint(`Clique no furo do 1.º pino (${nomes?.[0]}); a peça ocupa ${def.modo.slice(5)} furos seguidos.`);
  }
  const t = { select: 'Toque numa peça para a ver; arraste-a para a mudar de sítio. Num fio, toque numa ponta para a levantar/ligar ou arraste-a. Arraste o fundo para rodar a vista.', meter: 'Multímetro: clique no furo da ponta vermelha e depois no da ponta preta.', scope: 'Osciloscópio: clique num furo para medir a tensão ao longo do tempo.', delete: 'Clique numa peça para a apagar.' }[st.tool];
  hint(st.running && st.tool === 'select' ? 'A simular… clique nos botões e interruptores para os acionar.' : t);
}

function setTool(t) {
  if (st.tool === 'meter' && t !== 'meter') { st.meter.a = st.meter.b = null; updateMarkers(); }
  st.tool = t; if (t !== 'place') { st.placing = null; renderPalette(); renderOptions(); }
  document.querySelectorAll('#tools button').forEach(b => b.classList.toggle('on', b.dataset.tool === t));
  bench.controls.enabled = true; hint();
  if (t === 'scope') showTab('instr');
  refreshInstruments?.();
}
document.querySelectorAll('#tools button').forEach(b => b.addEventListener('click', () => setTool(st.tool === b.dataset.tool && b.dataset.tool !== 'select' ? 'select' : b.dataset.tool)));
$('#dmmFX').onclick = ev => { ev.stopPropagation(); st.meter.a = st.meter.b = null; updateMarkers(); setTool('select'); refreshInstruments(); };

// ------------------------------------------------------------------ interação com a bancada
let down = null, hoverReq = null;
const canvas = $('#bench');
const ORDER = ['tp', 'tn', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'bn', 'bp'];
function shiftedPins(d, to) {
  const part = st.circuit.get(d.id), def = PARTS[part.tipo];
  if (d.end >= 0) { const pins = [...d.startPins]; pins[d.end] = to; return pins; }
  const a = hole(d.from), b = hole(to); const dc = b.col - a.col;
  const dr = def.modo === 'dip' ? 0 : ORDER.indexOf(b.row) - ORDER.indexOf(a.row);
  return d.startPins.map(h => { const x = hole(h); const r = ORDER[ORDER.indexOf(x.row) + dr]; return r ? holeAt(r, x.col + dc)?.id ?? null : null; });
}
canvas.addEventListener('pointerdown', ev => {
  down = { x: ev.clientX, y: ev.clientY, t: performance.now() };
  if (st.tool !== 'select') return;
  const { partId, hole: h, point } = bench.pick(ev); const p = partId && st.circuit.get(partId);
  if (st.running && p?.tipo === 'botao') { p.params.fechado = true; st.pressing = p; bench.controls.enabled = false; refreshLive(); return; }
  if (p && p.tipo !== 'fonte' && (h || point)) {
    // o raio pode não acertar num furo (ex.: ponta de fio vista de lado) — usa o pino da peça mais próximo
    const near = point ? p.pins.reduce((best, id) => Math.hypot(hole(id).x - point.x, hole(id).z - point.z) < Math.hypot(hole(best).x - point.x, hole(best).z - point.z) ? id : best, p.pins[0]) : null;
    const from = h || near;
    let end = -1;
    if (PARTS[p.tipo].modo === 'dois' && point) { // agarrou perto de uma ponta? então move só essa ponta
      const dd = p.pins.map(id => Math.hypot(hole(id).x - point.x, hole(id).z - point.z));
      const k = dd[0] < dd[1] ? 0 : 1; if (dd[k] < 1.3 && Math.hypot(hole(p.pins[0]).x - hole(p.pins[1]).x, hole(p.pins[0]).z - hole(p.pins[1]).z) > 2.5) end = k;
    }
    st.drag = { id: p.id, from, startPins: [...p.pins], end, started: false, last: null };
    bench.controls.enabled = false;
  }
});
window.addEventListener('pointerup', ev => {
  if (st.drag) {
    const d = st.drag; st.drag = null; bench.controls.enabled = true;
    if (d.started) {
      const pm = st.circuit.get(d.id); if (!d.erro && d.end >= 0 && pm?.params.soltas?.[d.end]) pm.params.soltas[d.end] = false;
      down = null; bench.highlight(); changed(); select(d.id, false); hint(d.erro ? d.erro : 'Peça movida.'); return;
    }
    const pw = st.circuit.get(d.id);
    if (d.end >= 0 && (pw?.tipo === 'jumper' || pw?.tipo === 'crocodilo') && down && Math.hypot(ev.clientX - down.x, ev.clientY - down.y) <= 7) {
      down = null; togglePonta(pw, d.end); return;
    }
  }
  if (st.pressing) { st.pressing.params.fechado = false; st.pressing = null; bench.controls.enabled = true; refreshLive(); down = null; return; }
  if (!down || ev.target !== canvas) { down = null; return; }
  const moved = Math.hypot(ev.clientX - down.x, ev.clientY - down.y) > 7; down = null;
  if (!moved) onClick(bench.pick(ev));
});
canvas.addEventListener('pointermove', ev => {
  const d = st.drag;
  if (d) {
    if (!d.started && down && Math.hypot(ev.clientX - down.x, ev.clientY - down.y) > 7) { d.started = true; hint(d.end >= 0 ? 'A mover a ponta… largue no furo pretendido.' : 'A mover a peça… largue no sítio pretendido.'); }
    if (d.started) {
      const { hole: h } = bench.pick(ev); if (!h || h === d.last) return; d.last = h;
      const pins = shiftedPins(d, h);
      const erro = pins.every(Boolean) ? st.circuit.move(d.id, pins) : 'A peça não cabe nessa posição.';
      d.erro = erro;
      if (!erro) { bench.sync(st.circuit.parts); bench.select(d.id); bench.highlight(pins, h); }
      else bench.highlight([], h);
      return;
    }
  }
  if (hoverReq) return;
  hoverReq = requestAnimationFrame(() => { hoverReq = null; onHover(bench.pick(ev)); });
});
canvas.addEventListener('pointerleave', () => { bench.highlight(); bench.setGhost(); });

function onHover({ hole: h, partId }) {
  canvas.style.cursor = partId && st.tool !== 'place' ? 'pointer' : 'crosshair';
  if (!h) { bench.highlight(); return; }
  let holes = holesInNet(netOf(h)).map(x => x.id);
  if (st.placing && PARTS[st.placing.tipo].modo !== 'dois') { const pins = autoPins(st.placing.tipo, h); holes = pins || []; }
  bench.highlight(holes, h);
  if (st.placing?.first) bench.setGhost(st.placing.first, h);
}

function onClick({ hole: h, partId }) {
  const pl = st.placing;
  if (pl) {
    const def = PARTS[pl.tipo];
    if (!h && def.modo !== 'fonte') return;
    if (def.modo === 'fonte' && !BB.RAIL_COLS.length) { toast('A breadboard mini não tem calhas + e −, por isso a fonte HW-131 não encaixa. Use uma pilha (ex.: 3× AA ou USB 5V) ligada com fios, ou mude para a breadboard meia ou inteira.', 'erro'); return; }
    if (def.modo === 'dois' && !pl.first) { pl.first = h; hint(); return; }
    const pins = def.modo === 'dois' ? [pl.first, h] : autoPins(pl.tipo, h);
    const r = st.circuit.add({ tipo: pl.tipo, pins, params: { ...pl.params } });
    if (!r.ok) { toast(r.erro, 'erro'); if (def.modo === 'dois') pl.first = null; hint(); return; }
    pl.first = null; bench.setGhost(); changed(); select(r.part.id, false);
    if (pl.tipo === 'fonte' || st.guide) cancelPlacing(); else hint();
    return;
  }
  if (st.tool === 'delete') { if (partId) { st.circuit.remove(partId); if (st.selected === partId) select(null); changed(); } return; }
  if (st.tool === 'meter') { if (!h) return; if (!st.meter.a || st.meter.b) { st.meter.a = h; st.meter.b = null; } else st.meter.b = h; lastBeep = false; updateMarkers(); refreshInstruments(); guideCheck(); return; }
  if (st.tool === 'scope') { if (!h) return; st.scope.ch = [...st.scope.ch, h].slice(-2); st.scope.data = []; updateMarkers(); return; }
  // selecionar
  const p = partId && st.circuit.get(partId);
  if (p && st.running && p.tipo === 'interruptor') { p.params.fechado = !p.params.fechado; refreshLive(); }
  select(partId || null);
  if (!partId && h) hint(`${h.toUpperCase()} — ${describeNet(netOf(h))}`);
}

function select(id, openTab = true) {
  st.selected = id; bench.select(id); sch.render(st.lastResult, id); renderProps();
  if (id && openTab) showTab('peca');
}

function updateMarkers() {
  bench.setMarkers([
    { hole: st.meter.a, color: '#ff4d42', label: 'V+' }, { hole: st.meter.b, color: '#222222', label: 'COM' },
    ...st.scope.ch.map((h, k) => ({ hole: h, color: k ? '#4fd8ff' : '#ffd21f', label: `CH${k + 1}` })),
  ]);
  $('#meterPts').textContent = st.meter.a ? `${st.meter.a.toUpperCase()} → ${st.meter.b?.toUpperCase() || '…'}` : '—';
  $('#scopeLegend').innerHTML = st.scope.ch.length ? st.scope.ch.map((h, k) => `<span style="color:${k ? '#4fd8ff' : '#ffd21f'}">■ CH${k + 1}: ${h.toUpperCase()}</span>`).join(' &nbsp; ') : 'Use a ferramenta 〽 e clique num furo (até 2 canais).';
}

// ------------------------------------------------------------------ alterações e simulação
const hist = { stack: [], idx: -1, restoring: false };
function pushHist() {
  if (hist.restoring) return;
  const snap = JSON.stringify(st.circuit.serialize());
  if (snap === hist.stack[hist.idx]) return;
  hist.stack = hist.stack.slice(0, hist.idx + 1); hist.stack.push(snap);
  if (hist.stack.length > 100) hist.stack.shift(); hist.idx = hist.stack.length - 1; updateHistUI();
}
function restore(json, msg) {
  const c = Circuit.load(JSON.parse(json));
  st.circuit.parts = c.parts; st.circuit.layout = c.layout; st.circuit.seq = Math.max(st.circuit.seq, c.seq);
  hist.restoring = true; if (st.selected && !st.circuit.get(st.selected)) select(null);
  if (st.running) st.sim = null; changed(); hist.restoring = false; setDirty(true); updateHistUI(); if (msg) hint(msg);
}
function undo() { if (hist.idx > 0) { hist.idx--; restore(hist.stack[hist.idx], '↶ Anulado.'); } }
function redo() { if (hist.idx < hist.stack.length - 1) { hist.idx++; restore(hist.stack[hist.idx], '↷ Refeito.'); } }
function updateHistUI() { $('#btnUndo').disabled = hist.idx <= 0; $('#btnRedo').disabled = hist.idx >= hist.stack.length - 1; }
function setDirty(d) { st.dirty = d; const el = $('#projNome'); el.textContent = st.circuito.nome || 'Sem nome'; el.classList.toggle('dirty', d && (st.circuit.parts.length > 0 || !!st.circuito.nome)); }
$('#btnUndo').onclick = undo; $('#btnRedo').onclick = redo;
$('#btnLimpar').onclick = () => { if (!st.circuit.parts.length) return; stopSimIfRunning(); if (st.guide) stopGuide(); st.circuit.clear(); select(null); changed(); toast('Breadboard limpa. Carregue em ↶ para anular.'); };

function changed() {
  st.ver++; if (st._palBoard !== BB.TIPO) { st._palBoard = BB.TIPO; renderPalette(); }
  bench.sync(st.circuit.parts); sch.render(st.lastResult, st.selected);
  if (st.running) rebuildSim();
  else applyIdle();
  renderProps(); save(); refreshInstruments(); guideCheck();
  if (!hist.restoring) { pushHist(); if (!st.loading) setDirty(true); }
}
function togglePonta(p, k) {
  const so = [...(p.params.soltas || [false, false])]; so[k] = !so[k]; p.params.soltas = so;
  changed(); select(p.id, false);
  const furo = p.pins[k].toUpperCase();
  hint(so[k] ? `Ponta ${k + 1} levantada do furo ${furo}: o fio está desligado.` : `Ponta ${k + 1} ligada outra vez ao furo ${furo}.`);
}
function applyIdle() { bench.applyState(null, st.circuit.parts); }
function save() { store.set('cl_atual', { ...st.circuit.serialize(), circuito: st.circuito }); }

const KEEP = ['vprev', 'q', 'count', 'clkPrev', 'sr', 'latch', 'pSr', 'pR', 'on', 'ifLag', 'burnt', 'edges', 'high'];
function rebuildSim() {
  const old = st.sim; st.sim = new Simulator(st.circuit.toNetlist());
  if (old) { st.sim.t = old.t; for (const el of st.sim.elements) { const o = old.elements.find(e => e.id === el.id && e.type === el.type); if (o) KEEP.forEach(k => { if (k in o) el[k] = o[k]; }); } }
}
function refreshLive() { st.ver++; if (st.running) rebuildSim(); bench.applyState(st.lastResult, st.circuit.parts); sch.render(st.lastResult, st.selected); renderPropsLive(); }

function startSim() {
  if (!st.circuit.parts.some(p => p.tipo === 'fonte' || isBateria(p.tipo))) toast('Atenção: não há alimentação (fonte HW-131 ou pilha). Nada vai funcionar.', 'erro');
  st.running = true; st.curtoAvisado = false; st.scope.data = []; rebuildSim();
  $('#btnSim').textContent = '⏸ Parar'; $('#btnSim').classList.add('running'); hint(); audio.resume(); guideCheck();
}
function stopSim() {
  st.running = false; $('#btnSim').textContent = '▶ Simular'; $('#btnSim').classList.remove('running');
  st.lastResult = null; applyIdle(); sch.render(null, st.selected); renderPropsLive(); refreshInstruments(); hint(); audio.stop();
}
$('#btnSim').onclick = () => (st.running ? stopSim() : startSim());
$('#btnReset').onclick = () => {
  for (const p of st.circuit.parts) { delete p.params.queimado; }
  st.sim = null; st.scope.data = []; if (st.running) rebuildSim(); else { st.lastResult = null; $('#simTime').textContent = '0,00 s'; }
  changed(); toast('Simulação reiniciada: condensadores descarregados e LEDs substituídos.');
};

let lastUi = 0;
// ---- robustez: contexto WebGL perdido / erros inesperados (antes deixavam a bancada em branco)
bench.onContextLost = () => {
  save(); toast('A vista 3D foi interrompida pelo navegador — a recuperar…');
  clearTimeout(st.lostT); st.lostT = setTimeout(() => { if (bench.lost) location.reload(); }, 2500);
};
bench.onContextRestored = () => { clearTimeout(st.lostT); bench.sync([]); bench.meshes?.clear?.(); bench.sync(st.circuit.parts); applyIdle(); toast('Vista 3D recuperada.'); };
bench.onRenderError = () => toast('Houve um erro a desenhar a bancada. Se ficar em branco, carregue em ⟳ Vista ou recarregue a página.', 'erro');
window.addEventListener('error', e => { if (!/ResizeObserver/.test(e.message || '')) console.warn('Erro:', e.message); });
window.addEventListener('unhandledrejection', e => console.warn('Erro (promessa):', e.reason));
document.addEventListener('visibilitychange', () => { if (!document.hidden) { bench.clock?.getDelta(); bench.resize?.(); } });
bench.onFrame = dt => {
  if (!st.running || !st.sim) return;
  const step = 1e-3; let n = Math.min(Math.round(dt / step), 50);
  const t0 = performance.now();
  for (let k = 0; k < n; k++) { st.sim.step(step); if (performance.now() - t0 > 14) break; }
  const r = st.lastResult = st.sim.result();
  bench.applyState(r, st.circuit.parts);
  if (st.scope.ch.length) { st.scope.data.push({ t: r.t, v: st.scope.ch.map(h => voltageAt(h)) }); while (st.scope.data.length && st.scope.data[0].t < r.t - st.scope.win) st.scope.data.shift(); }
  if (r.curto && !st.curtoAvisado) { st.curtoAvisado = true; toast('⚠ Curto-circuito! O + está ligado diretamente ao −. Pare e corrija o circuito.', 'erro'); }
  const now = performance.now();
  if (now - lastUi > 120) { lastUi = now; $('#simTime').textContent = `${r.t.toFixed(2).replace('.', ',')} s`; renderPropsLive(); refreshInstruments(); if (st.view === 'sch') sch.render(r, st.selected); audio.update(r); }
  drawScope();
};

function voltageAt(h) {
  if (!st.sim) return NaN; const n = st.circuit.resolver()(h);
  const nl = st.sim; if (n === nl.ground) return 0; return nl.names.includes(n) ? nl.voltage(n) : NaN;
}

// ------------------------------------------------------------------ som (buzzers)
const audio = {
  ctx: null, osc: null, gain: null,
  resume() { try { this.ctx ||= new (window.AudioContext || window.webkitAudioContext)(); this.ctx.resume(); } catch { /* sem áudio */ } },
  update(r) {
    if (!this.ctx) return;
    const bz = st.circuit.parts.filter(p => p.tipo.startsWith('buzzer')).map(p => r.parts[p.id]).find(x => x?.estado === 'a tocar');
    if (bz) {
      if (!this.osc) { this.osc = this.ctx.createOscillator(); this.gain = this.ctx.createGain(); this.osc.type = 'square'; this.gain.gain.value = 0.04; this.osc.connect(this.gain).connect(this.ctx.destination); this.osc.start(); }
      this.osc.frequency.value = Math.min(4000, Math.max(80, bz.freq || 2300));
    } else this.stop();
  },
  stop() { try { this.osc?.stop(); } catch { /* já parado */ } this.osc = null; },
};

// ------------------------------------------------------------------ painel da peça
function partReadings(p, r) {
  if (!r) return null; const rp = r.parts; const g = id => rp[id];
  switch (p.tipo) {
    case 'fonte': return [{ k: 'Corrente (lado sup.)', v: fmtI(g(`${p.id}.sup`)?.i) }, { k: 'Corrente (lado inf.)', v: fmtI(g(`${p.id}.inf`)?.i) }, { k: 'Estado', v: r.curto ? 'CURTO-CIRCUITO' : 'ok', e: r.curto ? 'curto' : '' }];
    case 'pot': { const a = g(`${p.id}.a`), b = g(`${p.id}.b`); return [{ k: 'V ponta1–cursor', v: fmtV(a?.v) }, { k: 'I ponta1–cursor', v: fmtI(a?.i) }, { k: 'V cursor–ponta2', v: fmtV(b?.v) }, { k: 'I cursor–ponta2', v: fmtI(b?.i) }]; }
    case 'rgb': return ['r', 'g', 'b'].map(c => ({ k: { r: 'Vermelho', g: 'Verde', b: 'Azul' }[c], v: `${fmtI(g(`${p.id}.${c}`)?.i)} · ${g(`${p.id}.${c}`)?.estado}` }));
    case 'display7': return [{ k: 'Segmentos acesos', v: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'dp'].filter(s => g(`${p.id}.${s}`)?.estado === 'aceso').join(' ') || 'nenhum' }];
    case 'jumper': case 'crocodilo': return [{ k: 'Ligação', v: 'ideal (0Ω)' }];
    default: {
      const x = g(p.id); if (!x) return null; const out = [];
      if ('v' in x) out.push({ k: 'Tensão', v: fmtV(x.v) });
      if ('i' in x && !['ne555', 'cd4017', 'hc595'].includes(p.tipo)) out.push({ k: 'Corrente', v: fmtI(x.i) });
      if ('ib' in x) out.push({ k: 'Corrente de base', v: fmtI(x.ib) });
      if ('p' in x) out.push({ k: 'Potência', v: `${(x.p * 1000).toFixed(1)} mW` });
      if ('brilho' in x) out.push({ k: 'Brilho', v: `${Math.round(x.brilho * 100)}%` });
      if ('rpm' in x) out.push({ k: 'Rotação', v: `${x.rpm} rpm` });
      out.push({ k: 'Estado', v: x.estado, e: x.estado });
      return out;
    }
  }
}

function renderProps() {
  const box = $('#tab-peca'); const p = st.selected && st.circuit.get(st.selected);
  if (!p) { box.innerHTML = '<p class="hint">Selecione uma peça na breadboard ou no esquema para ver os detalhes, mudar o valor e medir a corrente.</p>'; return; }
  const def = PARTS[p.tipo], nomes = PIN_NOMES[p.tipo];
  const sel = (key, vals, fmt, label) => `<label>${label}<select data-param="${key}">${vals.map(v => `<option value="${v}"${p.params[key] == v ? ' selected' : ''}>${fmt(v)}</option>`).join('')}</select></label>`;
  let ctl = '';
  if (p.tipo === 'resistencia') { const fx = faixasDoValor(p.params.r, 5); ctl += sel('r', R_VALORES.includes(+p.params.r) ? R_VALORES : [...R_VALORES, +p.params.r].sort((a, b) => a - b), fmtR, 'Valor') + `<label>Outro valor<input class="rcustom" data-rcustomp placeholder="ex.: 4k7, 2,2k, 1M" value=""></label><div style="text-align:center">${resistorSVG(fx, 230)}</div><div class="netinfo">Cores: ${fx.join(' – ')}</div>`; }
  if (p.tipo === 'led') ctl += sel('cor', Object.keys(LED_CORES).filter(c => !c.startsWith('rgb')), c => c, 'Cor');
  if (p.tipo === 'eletrolitico') ctl += sel('c', C_VALORES, fmtC, 'Capacidade');
  if (p.tipo === 'ceramico') ctl += sel('c', CC_VALORES, fmtC, 'Capacidade');
  if (p.tipo === 'jumper' || p.tipo === 'crocodilo') ctl += sel('cor', JUMPER_CORES, c => c, 'Cor do fio');
  if (p.tipo === 'jumper' || p.tipo === 'crocodilo') ctl += `<div class="netinfo">Toque numa ponta do fio para a levantar (desliga) ou voltar a ligar.</div><div class="row">${p.pins.map((h, k) => `<button class="btn ghost small" data-ponta="${k}">${p.params.soltas?.[k] ? '⤓ Ligar' : '⤒ Levantar'} ponta ${k + 1} (${h.toUpperCase()})</button>`).join('')}</div>`;
  if (p.tipo === 'fonte') ctl += sel('vTop', [5, 3.3], v => `${v}V`, 'Calhas superiores') + sel('vBot', [5, 3.3], v => `${v}V`, 'Calhas inferiores') + `<label>Ligada<input type="checkbox" data-param="ligado"${p.params.ligado ? ' checked' : ''}></label>`;
  if (p.tipo === 'pot') ctl += `<label>Posição <input type="range" min="0" max="100" value="${Math.round(p.params.pos * 100)}" data-param="pos" data-scale="0.01"><span>${Math.round(p.params.pos * 100)}%</span></label>`;
  if (p.tipo === 'ldr') ctl += `<label>Luz ambiente <input type="range" min="0" max="100" value="${p.params.luz}" data-param="luz"><span>${p.params.luz}%</span></label><div class="netinfo">Resistência atual: ${fmtR(Math.round(ldrR(p.params.luz)))}</div>`;
  if (p.tipo === 'ntc') ctl += `<label>Temperatura <input type="range" min="0" max="100" value="${p.params.temp}" data-param="temp"><span>${p.params.temp} °C</span></label><div class="netinfo">Resistência atual: ${fmtR(Math.round(ntcR(p.params.temp)))}</div>`;
  if (p.tipo === 'interruptor') ctl += `<label>Ligado<input type="checkbox" data-param="fechado"${p.params.fechado ? ' checked' : ''}></label>`;
  if (p.tipo === 'botao') ctl += `<div class="netinfo">Durante a simulação, carregue no botão 3D para o premir.</div>`;
  const pins = p.pins.map((h, k) => `${esc(nomes?.[k] || `Pino ${k + 1}`)}: <b>${h.toUpperCase()}</b>${p.params.soltas?.[k] ? ' <span class="tag-solta">levantada</span>' : ''}`).join('<br>');
  box.innerHTML = `<div class="props"><h3>${esc(def.nome)}</h3><div class="small muted">${esc(p.id)}</div>
    <p class="info">${esc(def.info)}</p>${ctl}<div class="pins">${pins}</div><div id="liveRead"></div>
    ${def.modo === 'dip' ? pinoutSVG(p.tipo) : ''}
    <div class="row"><button class="btn ghost small" id="pDel">🗑 Apagar peça</button>${p.params.queimado ? '<button class="btn gold small" id="pFix">Substituir LED</button>' : ''}</div></div>`;
  box.querySelectorAll('[data-param]').forEach(el => el.addEventListener(el.type === 'range' ? 'input' : 'change', () => {
    const k = el.dataset.param;
    p.params[k] = el.type === 'checkbox' ? el.checked : isNaN(+el.value) ? el.value : +el.value * (+el.dataset.scale || 1);
    if (el.type === 'range') { clearTimeout(st.rangeT); st.rangeT = setTimeout(() => { pushHist(); setDirty(true); }, 400); el.nextElementSibling.textContent = k === 'pos' ? `${el.value}%` : k === 'temp' ? `${el.value} °C` : `${el.value}%`; bench.sync(st.circuit.parts); refreshLive(); save(); }
    else changed();
  }));
  $('#pDel').onclick = () => { st.circuit.remove(p.id); select(null); changed(); };
  box.querySelectorAll('[data-ponta]').forEach(b => b.onclick = () => togglePonta(p, +b.dataset.ponta));
  box.querySelectorAll('[data-rcustomp]').forEach(inp => inp.addEventListener('change', () => {
    const v = parseOhm(inp.value); if (!v) { toast('Valor inválido. Exemplos: 470, 4k7, 2,2k, 1M, 68R.', 'erro'); return; }
    p.params.r = v; changed(); toast(`Resistência mudada para ${fmtR(v)}.`);
  }));
  if ($('#pFix')) $('#pFix').onclick = () => { delete p.params.queimado; if (st.running) rebuildSim(); changed(); };
  renderPropsLive();
}
function renderPropsLive() {
  const el = $('#liveRead'); if (!el) return; const p = st.selected && st.circuit.get(st.selected); if (!p) return;
  const rd = partReadings(p, st.lastResult);
  el.innerHTML = rd ? `<div class="read">${rd.map(x => `<div><small>${esc(x.k)}</small><b>${x.e ? `<span class="estado ${esc(String(x.e).split(' ')[0])}">${esc(x.v)}</span>` : esc(x.v)}</b></div>`).join('')}</div>` : '<p class="small muted">Carregue em ▶ Simular para ver tensão e corrente.</p>';
  if (p.params.queimado && !$('#pFix')) renderProps();
}

// ------------------------------------------------------------------ instrumentos
const MODE_TXT = { off: 'OFF', v: 'V⎓', ohm: 'Ω', cont: '🔊', a: 'mA' };
let ohmCache = { key: '', r: NaN }, lastBeep = false;
function meterReading() {
  const { a, b, mode } = st.meter;
  if (mode === 'off') return { val: '', unit: '', note: 'Multímetro desligado. Rode o seletor.' };
  if (mode === 'a') {
    const p = st.selected && st.circuit.get(st.selected);
    if (!p) return { val: '- - -', unit: 'mA', note: 'Para medir corrente o multímetro fica EM SÉRIE com a peça. Aqui: selecione a peça por onde passa a corrente.' };
    if (!st.running) return { val: '0.00', unit: 'mA', note: 'Circuito parado — carregue em ▶ Simular.' };
    const rd = partReadings(p, st.lastResult); const x = st.lastResult.parts[p.id] || st.lastResult.parts[`${p.id}.a`] || st.lastResult.parts[`${p.id}.sup`];
    const i = (x?.i ?? 0) * 1000; return { val: Math.abs(i) >= 1000 ? 'OL' : i.toFixed(Math.abs(i) < 10 ? 2 : 1), unit: 'mA', note: `${PARTS[p.tipo].nome}: ${rd?.find(r => r.k === 'Estado')?.v || ''}` };
  }
  if (!a || !b) return { val: '- - -', unit: mode === 'v' ? 'V' : 'Ω', note: a ? 'Agora toque no furo para a ponta PRETA (COM).' : 'Ferramenta 🔴 Multímetro: toque no furo da ponta VERMELHA e depois da PRETA.' };
  if (mode === 'v') {
    if (!st.running) return { val: '0.00', unit: 'V', note: 'Sem alimentação: carregue em ▶ Simular para medir tensão.' };
    const va = voltageAt(a), vb = voltageAt(b);
    if (!Number.isFinite(va) || !Number.isFinite(vb)) return { val: '0.00', unit: 'V', note: 'Uma das pontas está num ponto sem ligação.' };
    const v = va - vb; return Math.abs(v) < 1 ? { val: (v * 1000).toFixed(0), unit: 'mV', note: '' } : { val: v.toFixed(2), unit: 'V', note: v < 0 ? 'Valor negativo: as pontas estão trocadas.' : '' };
  }
  if (st.running) return { val: 'Err', unit: 'Ω', note: '⚠ Nunca meça resistência com o circuito ligado! Pare a simulação.' };
  const key = `${st.ver}|${a}|${b}`; if (ohmCache.key !== key) ohmCache = { key, r: medirResistencia(st.circuit, a, b) };
  const r = ohmCache.r;
  if (mode === 'cont') { const c = r < 50; if (c && !lastBeep) beep(); lastBeep = c; return { val: c ? r.toFixed(1) : 'OL', unit: 'Ω', note: c ? '🔊 Continuidade: os dois pontos estão ligados.' : 'Sem continuidade.' }; }
  const f = fmtOhm(r); return { val: f.split(' ')[0], unit: f.split(' ')[1] || '', note: r === Infinity ? 'OL = circuito aberto (resistência muito alta).' : '' };
}
function beep() { try { audio.resume(); const c = audio.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.value = 2700; g.gain.value = 0.05; o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + 0.25); } catch { /* sem som */ } }
function refreshInstruments() {
  const r = meterReading(), m = st.meter.mode;
  $('#dmmMode').textContent = MODE_TXT[m]; $('#dmmVal').textContent = r.val || ''; $('#dmmUnit').textContent = r.unit; $('#dmmNote').textContent = r.note;
  $('#dmmFMode').textContent = `Multímetro · ${MODE_TXT[m]}`;  $('#dmmFVal').textContent = r.val ? `${r.val} ${r.unit}` : 'OFF';
  $('#dmmFloat').hidden = !(st.tool === 'meter' || (st.meter.a && m !== 'off'));
  document.querySelectorAll('#dmmDial button').forEach(b => b.classList.toggle('on', b.dataset.mode === m));
  $('#dmmKnob').style.transform = `rotate(${({ off: -80, v: -40, ohm: 0, cont: 40, a: 80 })[m]}deg)`;
}
document.querySelectorAll('#dmmDial button').forEach(b => b.onclick = () => { st.meter.mode = b.dataset.mode; lastBeep = false; refreshInstruments(); guideCheck(); });
$('#dmmFloat').onclick = () => { showTab('instr'); if (innerWidth < 1024) { closeSheets(); $('#panelDir').classList.add('open'); } };

// ------------------------------------------------------------------ tabela de verdade
$('#btnTT').onclick = async () => {
  const out = $('#ttOut'); const ins = st.circuit.parts.filter(p => p.tipo === 'botao' || p.tipo === 'interruptor');
  if (!ins.length) { out.innerHTML = 'Coloque pelo menos um botão ou interruptor (entradas) e um LED (saída).'; return; }
  out.innerHTML = 'A testar todas as combinações…'; await new Promise(r => setTimeout(r, 30));
  const t = tabelaVerdade(st.circuit), ref = p => `${({ botao: 'S', interruptor: 'SW', led: 'D', buzzer_a: 'BZ', buzzer_p: 'BZ', motor: 'M' })[p.tipo]}${p.id.split('-').pop()}`;
  if (!t.saidas.length) { out.innerHTML = 'Não há saídas (LED, buzzer ou motor) no circuito.'; return; }
  out.innerHTML = `<table><tr>${t.entradas.map(p => `<th>${ref(p)}</th>`).join('')}${t.saidas.map(p => `<th class="out">${ref(p)}${p.tipo === 'led' ? ` <span style="color:${COR_HEX[p.params.cor] || '#ddd'}">●</span>` : ''}</th>`).join('')}</tr>
    ${t.linhas.map(l => `<tr>${l.entradas.map(b => `<td>${b}</td>`).join('')}${l.saidas.map(b => `<td class="${b ? 'on' : ''}">${b}</td>`).join('')}</tr>`).join('')}</table>
    <p class="small muted">1 = botão premido / saída ligada · 0 = solto / desligada. Os nomes (S, D…) são os mesmos do esquema elétrico.</p>`;
};

// ------------------------------------------------------------------ código de cores
let cc = { n: 5, faixas: faixasDoValor(1000, 5) };
function renderCC() {
  const n = cc.n, k = n === 5 ? 3 : 2;
  const opts = (i, f) => { const lista = i < k ? CORES.filter(c => c.d !== undefined) : i === k ? CORES.filter(c => c.m !== undefined) : CORES.filter(c => c.t);
    return `<select data-b="${i}" style="border-left:6px solid ${CORES.find(c => c.nome === f).hex}">${lista.map(c => `<option${c.nome === f ? ' selected' : ''}>${c.nome}</option>`).join('')}</select>`; };
  const { r, tol } = valorDasFaixas(cc.faixas);
  $('#ccOut').innerHTML = `<div style="text-align:center">${resistorSVG(cc.faixas)}</div><div class="val">${fmtValor(r)} <small>${tol}</small></div>
    <div class="bands" style="grid-template-columns:repeat(${n},1fr)">${cc.faixas.map((f, i) => opts(i, f)).join('')}</div>
    <label class="small muted" style="display:flex;gap:8px;align-items:center;justify-content:center">Do valor para as cores:
      <select id="ccVal"><option value="">escolher…</option>${R_VALORES.map(v => `<option value="${v}">${fmtR(v)}</option>`).join('')}</select></label>
    <details><summary>Tabela de cores</summary><table><tr><th>Cor</th><th>Algarismo</th><th>Multiplicador</th><th>Tolerância</th></tr>
      ${CORES.map(c => `<tr><td><span class="sw" style="background:${c.hex}"></span>${c.nome}</td><td>${c.d ?? '—'}</td><td>${c.m !== undefined ? `×${fmtValor(c.m).replace(' Ω', '').replace(' kΩ', 'k').replace(' MΩ', 'M')}` : '—'}</td><td>${c.t || '—'}</td></tr>`).join('')}</table>
      <p class="small muted">Leia a partir da faixa mais próxima de uma ponta; a de tolerância (castanho/dourado) costuma estar mais afastada.</p></details>`;
  $('#ccOut').querySelectorAll('[data-b]').forEach(el => el.onchange = () => { cc.faixas[+el.dataset.b] = el.value; renderCC(); });
  $('#ccVal').onchange = e => { if (e.target.value) { cc.faixas = faixasDoValor(+e.target.value, cc.n); renderCC(); } };
}
$('#ccN').onchange = e => { cc.n = +e.target.value; cc.faixas = faixasDoValor(valorDasFaixas(cc.faixas).r, cc.n); renderCC(); };
renderCC();
$('#btnMeterClear').onclick = () => { st.meter.a = st.meter.b = null; updateMarkers(); refreshInstruments(); };
$('#btnScopeClear').onclick = () => { st.scope.ch = []; st.scope.data = []; updateMarkers(); drawScope(); };
$('#scopeWin').onchange = e => { st.scope.win = +e.target.value; };

function drawScope() {
  const cv = $('#scopeCanvas'), g = cv.getContext('2d'), W = cv.width, H = cv.height;
  g.fillStyle = '#071008'; g.fillRect(0, 0, W, H);
  const data = st.scope.data; const vmax = Math.max(5, ...data.flatMap(d => d.v.filter(Number.isFinite))); const top = Math.ceil(vmax);
  g.strokeStyle = '#163a1c'; g.lineWidth = 1;
  for (let k = 0; k <= 10; k++) { g.beginPath(); g.moveTo(k * W / 10, 0); g.lineTo(k * W / 10, H); g.stroke(); }
  for (let k = 0; k <= top; k++) { const y = H - 10 - k * (H - 20) / top; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); g.fillStyle = '#4c8a55'; g.font = '13px monospace'; g.fillText(`${k}V`, 4, y - 3); }
  if (!data.length) return;
  const t1 = data[data.length - 1].t, t0 = t1 - st.scope.win;
  ['#ffd21f', '#4fd8ff'].forEach((col, ch) => {
    g.strokeStyle = col; g.lineWidth = 2.2; g.beginPath(); let started = false;
    for (const d of data) { const v = d.v[ch]; if (!Number.isFinite(v)) continue; const x = (d.t - t0) / st.scope.win * W, y = H - 10 - v * (H - 20) / top; started ? g.lineTo(x, y) : g.moveTo(x, y); started = true; }
    g.stroke();
  });
  g.fillStyle = '#9fd9a8'; g.font = '13px monospace'; g.fillText(`${(st.scope.win / 10).toFixed(1)} s/div`, W - 90, 16);
}

// ------------------------------------------------------------------ lições
function renderLessons() {
  const box = $('#tab-licoes');
  const L = st.lesson && LESSONS.find(l => l.id === st.lesson);
  const P = st.pacote && PACOTES.find(p => p.id === st.pacote);
  const pct = p => Math.round(100 * (p.licoes.filter(id => st.done.has(id)).length + (st.done.has(`q-${p.id}`) ? 1 : 0)) / (p.licoes.length + 1));
  if (L) {
    const pk = pacoteDaLicao(L.id);
    box.innerHTML = `<div class="lesson-detail"><button class="back" id="lBack">← ${esc(pk?.titulo || 'Voltar')}</button>
      <h3>${esc(L.titulo)} ${st.done.has(L.id) ? '✅' : ''}</h3><p class="obj">🎯 ${esc(L.objetivo)}</p>
      <button class="btn gold" id="lGuide" style="width:100%">▶ Treino passo a passo</button>
      <div class="group-title">Material</div><ul class="mat">${material(L.id).map(m => `<li>${esc(m)}</li>`).join('')}</ul>
      <div class="group-title">Montagem livre</div><ol>${L.passos.map(p => `<li>${esc(p)}</li>`).join('')}</ol><div class="teoria">💡 ${esc(L.teoria)}</div>
      <div class="row"><button class="btn ghost" id="lCheck">✔ Verificar montagem</button><button class="btn ghost" id="lSol">Ver solução</button></div>
      <div id="lRes"></div></div>`;
    $('#lBack').onclick = () => { st.lesson = null; renderLessons(); };
    $('#lGuide').onclick = () => startGuide(L.id);
    $('#lCheck').onclick = () => checkLesson(L, $('#lRes'));
    $('#lSol').onclick = () => confirmModal('Ver solução', 'A breadboard vai ser limpa e a solução de exemplo será montada. Continuar?', () => loadSolution(L.id));
    return;
  }
  if (P) {
    box.innerHTML = `<button class="back" id="lBack">← Todos os módulos</button>
      <h3 style="margin:4px 0 2px">${esc(P.titulo)}</h3><div class="small muted">${esc(P.subtitulo)} · ${esc(P.nivel)} · ⏱ ${esc(P.duracao)}</div>
      <div class="group-title">Objetivos</div><ul class="objs">${P.objetivos.map(o => `<li>${esc(o)}</li>`).join('')}</ul>
      <div class="group-title">Lições</div>
      ${P.licoes.map(id => { const l = LESSONS.find(x => x.id === id); return `<div class="lesson-item${st.done.has(id) ? ' done' : ''}" data-l="${id}"><div class="check">${st.done.has(id) ? '✓' : ''}</div><div>${esc(l.titulo)}<small>${esc(l.nivel)}</small></div></div>`; }).join('')}
      <div class="lesson-item${st.done.has(`q-${P.id}`) ? ' done' : ''}" id="lQuiz"><div class="check">${st.done.has(`q-${P.id}`) ? '✓' : '?'}</div><div>Questionário final<small>${P.quiz.length} perguntas · aprovação com 75%</small></div></div>
      <div class="row"><button class="btn ghost" id="lPrint">🖨 Guia para imprimir / PDF</button></div>`;
    $('#lBack').onclick = () => { st.pacote = null; renderLessons(); };
    box.querySelectorAll('[data-l]').forEach(el => el.onclick = () => { st.lesson = el.dataset.l; renderLessons(); });
    $('#lQuiz').onclick = () => quiz(P);
    $('#lPrint').onclick = () => printGuide(P);
    return;
  }
  const total = PACOTES.reduce((s, p) => s + p.licoes.length + 1, 0), feito = PACOTES.reduce((s, p) => s + p.licoes.filter(id => st.done.has(id)).length + (st.done.has(`q-${p.id}`) ? 1 : 0), 0);
  box.innerHTML = `<p class="small muted" style="margin-top:0">Curso de eletrónica e automação · ${feito} de ${total} etapas concluídas</p>` +
    PACOTES.map(p => `<div class="pkg" data-p="${p.id}"><h4>${esc(p.titulo)}</h4><small>${esc(p.subtitulo)}</small>
      <div class="meta"><span>${esc(p.nivel)}</span><span>⏱ ${esc(p.duracao)}</span><span>${p.licoes.length} lições + questionário</span></div>
      <div class="bar"><i style="width:${pct(p)}%"></i></div></div>`).join('');
  box.querySelectorAll('[data-p]').forEach(el => el.onclick = () => { st.pacote = el.dataset.p; renderLessons(); });
}

async function checkLesson(L, out) {
  out.innerHTML = '<div class="result">A testar o circuito…</div>';
  await new Promise(r => setTimeout(r, 30));
  let res; try { res = L.verificar(st.circuit); } catch (e) { res = { ok: false, msg: `Não foi possível simular: ${e.message}` }; }
  out.innerHTML = `<div class="result ${res.ok ? 'ok' : 'no'}">${res.ok ? '🎉 ' : '🔍 '}${esc(res.msg)}</div>`;
  api.tentativa(st.aluno, L.id, res.ok, null);
  if (res.ok) await marcar(L.id, null, true);
  return res;
}
async function marcar(id, nota = null, registado = false) {
  if (st.done.has(id) || !st.aluno?.id) return; st.done.add(id); await api.concluir(st.aluno, id, nota, registado);
  toast('Etapa concluída! O progresso foi guardado.', 'ok'); setTimeout(renderLessons, 1200);
}

// ------------------------------------------------------------------ treino guiado
function startGuide(id) {
  const go = () => {
    stopSimIfRunning(); st.circuit.clear(); st.circuito = { id: null, nome: '' }; select(null); if (BB.TIPO !== 'inteira') { setBoard('inteira'); renderPalette(); }
    st.guide = { id, passos: passosDaLicao(id), k: 0, usados: new Set(), msg: '' };
    changed(); closeSheets(); if (st.view !== '3d') setView('3d'); renderGuide();
  };
  if (st.circuit.parts.length) confirmModal('Treino passo a passo', 'A breadboard vai ser limpa para começar o treino. Continuar?', go); else go();
}
function stopGuide() { st.guide = null; $('#guide').hidden = true; bench.setTargets([]); cancelPlacing(); }

function guideCheck() {
  const g = st.guide; if (!g || g.flash) return;
  const s = g.passos[g.k]; if (!s) return;
  let ok = false;
  if (s.acao === 'peca') { const r = verificarPasso(s, st.circuit, g.usados); ok = r.ok; if (ok) g.usados.add(r.id); g.msg = r.msg || ''; }
  if (s.acao === 'simular') ok = st.running;
  if (s.acao === 'medir') {
    const net = st.circuit.resolver(), m = st.meter;
    ok = m.mode === s.modo && m.a && m.b && net(m.a) === net(s.a) && net(m.b) === net(s.b) && (s.modo === 'v' ? st.running : !st.running);
    if (ok) { const r = meterReading(); g.leitura = `O multímetro lê ${r.val} ${r.unit}.`; }
    else if (m.a && m.b && m.mode === s.modo && s.modo !== 'v' && st.running) g.msg = 'Pare a simulação para medir resistência.';
  }
  if (ok) { g.msg = ''; g.flash = true; renderGuide(); setTimeout(() => { if (st.guide === g) { g.flash = false; g.k++; renderGuide(); guideCheck(); } }, 650); }
  else renderGuide();
}

function renderGuide() {
  const g = st.guide, el = $('#guide'); if (!g) { el.hidden = true; return; }
  const L = LESSONS.find(l => l.id === g.id), n = g.passos.length, s = g.passos[g.k];
  if (!s) { // concluído
    const pk = pacoteDaLicao(g.id), next = pk.licoes[pk.licoes.indexOf(g.id) + 1];
    el.className = 'guide done'; el.hidden = false; bench.setTargets([]);
    el.innerHTML = `<div class="g-top"><span>${esc(L.titulo)}</span><span>✅</span></div><div class="g-bar"><i style="width:100%"></i></div>
      <div class="g-txt">🎉 Lição concluída!</div><div class="g-tip">${esc(g.res || '')}</div>
      <div class="row">${next ? '<button class="btn gold small" id="gNext">Próxima lição ▶</button>' : '<button class="btn gold small" id="gQuiz">Fazer o questionário</button>'}<button class="btn ghost small" id="gExit">Fechar</button></div>`;
    if ($('#gNext')) $('#gNext').onclick = () => startGuide(next);
    if ($('#gQuiz')) $('#gQuiz').onclick = () => { stopGuide(); quiz(pk); };
    $('#gExit').onclick = stopGuide; return;
  }
  el.className = `guide${g.flash ? ' done' : ''}`; el.hidden = false;
  bench.setTargets(g.flash ? [] : s.acao === 'peca' ? s.pins : s.acao === 'medir' ? [s.a, s.b] : []);
  el.innerHTML = `<div class="g-top"><span>🎓 ${esc(L.titulo)}</span><span>Passo ${g.k + 1} de ${n}</span></div>
    <div class="g-bar"><i style="width:${Math.round(100 * g.k / n)}%"></i></div>
    <div class="g-txt">${g.flash ? `✓ Muito bem! ${esc(s.acao === 'medir' ? g.leitura || '' : '')}` : esc(s.texto)}</div>${g.flash ? '' : `<div class="g-tip">💡 ${esc(s.dica)}</div>`}
    ${g.msg ? `<div class="g-msg">⚠ ${esc(g.msg)}</div>` : ''}
    <div class="row">${s.acao === 'peca' ? '<button class="btn gold small" id="gPlace">🧩 Pegar na peça</button>' : ''}
      ${s.acao === 'simular' ? '<button class="btn gold small" id="gSim">▶ Simular</button>' : ''}
      ${s.acao === 'medir' ? '<button class="btn gold small" id="gMeter">🔴 Usar multímetro</button>' : ''}
      ${s.acao === 'verificar' ? '<button class="btn gold small" id="gCheck">✔ Verificar</button>' : ''}
      <button class="btn ghost small" id="gPrev" title="Passo anterior">◀</button><button class="btn ghost small" id="gSkip" title="Fazer este passo por mim">Mostrar ▶</button>
      <button class="btn ghost small" id="gExit" title="Sair do treino">✕</button></div>`;
  if ($('#gPlace')) $('#gPlace').onclick = () => { startPlacing(s.tipo); Object.assign(st.placing.params, s.params); renderOptions(); hint(`Siga o anel verde: ${s.texto}`); };
  if ($('#gMeter')) $('#gMeter').onclick = () => { st.meter.mode = s.modo; setTool('meter'); st.meter.a = st.meter.b = null; updateMarkers(); refreshInstruments(); bench.setTargets([s.a, s.b]); hint('Toque primeiro no anel da ponta vermelha e depois no da preta.'); };
  if ($('#gSim')) $('#gSim').onclick = () => { if (!st.running) startSim(); guideCheck(); };
  if ($('#gCheck')) $('#gCheck').onclick = async () => {
    const res = await checkLesson(L, { set innerHTML(v) { /* resultado mostrado no cartão */ } });
    if (res.ok) { g.res = res.msg; g.k++; renderGuide(); } else { g.msg = res.msg; renderGuide(); }
  };
  $('#gPrev').onclick = () => { if (g.k > 0) { g.k--; g.msg = ''; renderGuide(); } };
  $('#gSkip').onclick = () => { // demonstra o passo
    if (s.acao === 'peca') { if (!verificarPasso(s, st.circuit, g.usados).ok) { const r = st.circuit.add({ tipo: s.tipo, pins: s.pins, params: s.params }); if (!r.ok) { g.msg = r.erro; renderGuide(); return; } changed(); } guideCheck(); }
    else if (s.acao === 'simular') { if (!st.running) startSim(); guideCheck(); }
    else if (s.acao === 'medir') { if (s.modo === 'v' && !st.running) startSim(); if (s.modo !== 'v' && st.running) stopSim(); st.meter = { ...st.meter, mode: s.modo, a: s.a, b: s.b }; updateMarkers(); refreshInstruments(); guideCheck(); }
    else $('#gCheck').click();
  };
  $('#gExit').onclick = stopGuide;
}

// ------------------------------------------------------------------ questionário
function quiz(P) {
  const ans = P.quiz.map(() => null);
  const draw = (corrigido) => {
    const certas = P.quiz.filter((q, k) => ans[k] === q.c).length, nota = Math.round(100 * certas / P.quiz.length);
    modal(`<h2>${esc(P.titulo)}</h2><p>Questionário final — responda a todas as perguntas.</p>
      ${P.quiz.map((q, k) => `<div class="quiz-q"><b>${k + 1}. ${esc(q.q)}</b>${q.o.map((o, j) => `<label class="${corrigido ? (j === q.c ? 'right' : ans[k] === j ? 'wrong' : '') : ''}"><input type="radio" name="q${k}" value="${j}"${ans[k] === j ? ' checked' : ''}${corrigido ? ' disabled' : ''}> ${esc(o)}</label>`).join('')}
        ${corrigido ? `<div class="exp">${ans[k] === q.c ? '✅' : '❌'} ${esc(q.e)}</div>` : ''}</div>`).join('')}
      ${corrigido ? `<div class="result ${nota >= 75 ? 'ok' : 'no'}">${nota >= 75 ? '🎉 Aprovado' : '📚 Ainda não'} — ${certas} de ${P.quiz.length} certas (${nota}%).${nota >= 75 ? '' : ' Reveja as explicações e tente outra vez.'}</div>` : ''}
      <div class="row">${corrigido ? `${nota < 75 ? '<button class="btn gold" id="qAgain">Tentar outra vez</button>' : ''}<button class="btn ghost" id="qClose">Fechar</button>` : '<button class="btn gold" id="qSend">Corrigir</button><button class="btn ghost" id="qClose">Cancelar</button>'}</div>`,
    card => {
      card.classList.add('wide');
      card.querySelectorAll('input[type=radio]').forEach(r => r.onchange = () => { ans[+r.name.slice(1)] = +r.value; });
      $('#qClose').onclick = () => { card.classList.remove('wide'); closeModal(); };
      if ($('#qAgain')) $('#qAgain').onclick = () => { ans.fill(null); draw(false); };
      if ($('#qSend')) $('#qSend').onclick = async () => {
        if (ans.some(a => a === null)) { toast('Responda a todas as perguntas.', 'erro'); return; }
        draw(true); const n = Math.round(100 * P.quiz.filter((q, k) => ans[k] === q.c).length / P.quiz.length);
        api.tentativa(st.aluno, `q-${P.id}`, n >= 75, n);
        if (n >= 75) { if (st.done.has(`q-${P.id}`)) await api.concluir(st.aluno, `q-${P.id}`, n, true); await marcar(`q-${P.id}`, n, true); }
      };
    });
  };
  draw(false);
}

// ------------------------------------------------------------------ guia para imprimir
function printGuide(P) {
  const w = window.AndroidApp?.printHtml ? null : window.open('', '_blank'); if (!w && !window.AndroidApp?.printHtml) { toast('Permita janelas pop-up para imprimir o guia.', 'erro'); return; }
  const lic = P.licoes.map(id => LESSONS.find(l => l.id === id));
  const html = `<!DOCTYPE html><html lang="pt"><head><meta charset="utf-8"><title>${esc(P.titulo)} — Circuitos Lab</title>
  <style>body{font-family:Arial,sans-serif;color:#1a1a1a;max-width:800px;margin:24px auto;padding:0 18px;line-height:1.45}h1{margin:0;font-size:26px}h2{border-bottom:3px solid #d9ad55;padding-bottom:4px;margin-top:34px;page-break-before:always}h2.first{page-break-before:auto}
  .sub{color:#666}.box{border:1px solid #ddd;border-radius:8px;padding:10px 14px;margin:10px 0;background:#fafafa}.teo{border-left:4px solid #2a9bd8;background:#f1f8fc}
  table{border-collapse:collapse;width:100%;margin:8px 0}td,th{border:1px solid #ccc;padding:6px 8px;text-align:left;vertical-align:top;font-size:14px}th{background:#f3eee2}td.n{width:34px;text-align:center}td.c{width:44px}
  .chk{display:inline-block;width:16px;height:16px;border:1.5px solid #333;border-radius:3px}.q{margin:12px 0}.q ol{margin:4px 0}.top{display:flex;justify-content:space-between;align-items:center}.logo{color:#b88a2e;font-weight:700}
  @media print{button{display:none}}</style></head><body>
  <div class="top"><div><div class="logo">⚡ Circuitos Lab · Curso de Eletrónica e Automação</div><h1>${esc(P.titulo)}</h1><div class="sub">${esc(P.subtitulo)} · Nível ${esc(P.nivel)} · Duração ${esc(P.duracao)}</div></div><button onclick="print()">🖨 Imprimir / PDF</button></div>
  <div class="box">Aluno: ____________________________________ &nbsp; Turma: __________ &nbsp; Data: ___/___/______</div>
  <h3>Objetivos</h3><ul>${P.objetivos.map(o => `<li>${esc(o)}</li>`).join('')}</ul>
  ${lic.map((l, i) => `<h2 class="${i ? '' : 'first'}">${esc(l.titulo)}</h2><p><b>Objetivo:</b> ${esc(l.objetivo)}</p>
    <h3>Material</h3><ul>${material(l.id).map(m => `<li>${esc(m)}</li>`).join('')}</ul>
    <h3>Montagem passo a passo</h3><table><tr><th>#</th><th>Passo</th><th>Dica</th><th>✓</th></tr>
    ${passosDaLicao(l.id).map((s, k) => `<tr><td class="n">${k + 1}</td><td>${esc(s.texto)}</td><td>${esc(s.dica)}</td><td class="c"><span class="chk"></span></td></tr>`).join('')}</table>
    <div class="box teo"><b>💡 Teoria:</b> ${esc(l.teoria)}</div>
    <div class="box"><b>Registo do aluno:</b> o que observou? Que valores mediu com o multímetro?<br><br>______________________________________________________________________________<br><br>______________________________________________________________________________</div>`).join('')}
  <h2>Questionário</h2>${P.quiz.map((q, k) => `<div class="q"><b>${k + 1}. ${esc(q.q)}</b><ol type="a">${q.o.map(o => `<li>${esc(o)}</li>`).join('')}</ol></div>`).join('')}
  <h2>Soluções do questionário (formador)</h2><ol>${P.quiz.map(q => `<li><b>${esc(q.o[q.c])}</b> — ${esc(q.e)}</li>`).join('')}</ol>
  </body></html>`;
  if (window.AndroidApp?.printHtml) { window.AndroidApp.printHtml(`${P.titulo} — Circuitos Lab`, html.replace(/<button[^>]*>.*?<\/button>/g, '')); return; }
  w.document.open(); w.document.write(html); w.document.close();
}

function loadSolution(id) {
  if (st.guide) stopGuide();
  stopSimIfRunning(); st.circuit.clear(); if (BB.TIPO !== 'inteira') { setBoard('inteira'); renderPalette(); } st.circuit.add({ tipo: 'fonte', pins: autoPins('fonte') });
  for (const [tipo, pins, params] of SOLUCOES[id]) st.circuit.add({ tipo, pins: typeof pins === 'string' ? autoPins(tipo, pins) : pins, params });
  select(null); changed(); sch.fit(); toast('Solução montada. Carregue em ▶ Simular.');
}
function stopSimIfRunning() { if (st.running) stopSim(); }

// ------------------------------------------------------------------ separadores, folhas (telemóvel), vista
function showTab(t) {
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  ['licoes', 'peca', 'instr'].forEach(k => { $(`#tab-${k}`).hidden = k !== t; });
  if (t === 'instr') drawScope();
}
document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => showTab(b.dataset.tab));
function closeSheets() { document.querySelectorAll('.panel').forEach(p => p.classList.remove('open')); document.querySelectorAll('#mobilenav button').forEach(b => b.classList.toggle('on', !b.dataset.sheet)); }
document.querySelectorAll('#mobilenav button').forEach(b => b.onclick = () => {
  const sheet = b.dataset.sheet; const already = b.classList.contains('on');
  closeSheets(); if (!sheet || already) return;
  $(`#${sheet}`).classList.add('open'); b.classList.add('on'); document.querySelector('#mobilenav button[data-sheet=""]').classList.remove('on');
  if (b.dataset.tab) showTab(b.dataset.tab);
});

function setView(v) {
  st.view = v; document.querySelectorAll('#viewtoggle button').forEach(b => b.classList.toggle('on', b.dataset.view === v));
  $('#schematic').style.display = v === 'sch' ? 'block' : 'none'; $('#schbar').hidden = v !== 'sch'; $('#bench').style.visibility = v === 'sch' ? 'hidden' : 'visible';
  document.querySelector('.toolbar #tools').style.display = v === 'sch' ? 'none' : '';
  if (v === 'sch') { sch.render(st.lastResult, st.selected); if (!st.schFitted) { sch.fit(); st.schFitted = true; } hint('Esquema elétrico gerado da breadboard. Arraste os símbolos para arrumar; duplo clique roda.'); }
  else hint();
}
document.querySelectorAll('#viewtoggle button').forEach(b => b.onclick = () => setView(b.dataset.view));
$('#btnVista').onclick = () => bench.setView(bench.view === '3d' ? 'top' : '3d');
$('#schFit').onclick = () => sch.fit();
$('#schZoomIn').onclick = () => sch.zoom(1 / 1.25);
$('#schZoomOut').onclick = () => sch.zoom(1.25);
$('#schRot').onclick = () => { if (st.selected) sch.rotate(st.selected); else toast('Selecione primeiro um símbolo.'); };
$('#schV').onclick = e => { sch.showV = !sch.showV; e.currentTarget.classList.toggle('on', sch.showV); sch.render(); };
function download(name, url) {
  if (window.AndroidApp?.saveFile) { // app Android: o WebView não descarrega ficheiros sozinho
    fetch(url).then(r => r.blob()).then(b => new Promise(ok => { const fr = new FileReader(); fr.onload = () => ok([b.type, String(fr.result).split(',')[1]]); fr.readAsDataURL(b); }))
      .then(([mime, b64]) => window.AndroidApp.saveFile(name, mime || 'application/octet-stream', b64)).catch(() => toast('Não foi possível guardar o ficheiro.', 'erro'));
    return;
  }
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
}
const baseName = () => (st.circuito.nome || 'circuito').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'circuito';
$('#schSvg').onclick = () => download(`${baseName()} - esquema.svg`, URL.createObjectURL(new Blob([sch.exportSVG()], { type: 'image/svg+xml' })));
$('#schPng').onclick = () => {
  const svg = sch.exportSVG(), img = new Image(), r = $('#schematic').getBoundingClientRect();
  img.onload = () => { const c = document.createElement('canvas'); c.width = r.width * 2; c.height = r.height * 2; const g = c.getContext('2d'); g.fillStyle = '#0f1114'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); download(`${baseName()} - esquema.png`, c.toDataURL('image/png')); };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg', `<svg width="${r.width}" height="${r.height}"`));
};

window.addEventListener('keydown', ev => {
  if (ev.target.matches('input, select, textarea')) return;
  const mod = ev.ctrlKey || ev.metaKey, k = ev.key.toLowerCase();
  if (mod && k === 'z' && !ev.shiftKey) { ev.preventDefault(); undo(); return; }
  if (mod && (k === 'y' || (k === 'z' && ev.shiftKey))) { ev.preventDefault(); redo(); return; }
  if (mod && k === 's') { ev.preventDefault(); guardar(); return; }
  if (ev.key === 'Escape') { if (st.placing) cancelPlacing(); else setTool('select'); }
  if ((ev.key === 'Delete' || ev.key === 'Backspace') && st.selected) { st.circuit.remove(st.selected); select(null); changed(); }
  if (ev.key.toLowerCase() === 'r' && st.view === 'sch' && st.selected) sch.rotate(st.selected);
});

// ------------------------------------------------------------------ toast e modais
let toastT;
function toast(msg, kind = '') { const t = $('#toast'); t.textContent = msg; t.className = `toast ${kind}`; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, kind === 'erro' ? 5000 : 3200); }
function modal(html, onMount) { $('#modalCard').className = 'modal-card'; $('#modalCard').innerHTML = html; $('#modal').hidden = false; onMount?.($('#modalCard')); }
function closeModal() { $('#modal').hidden = true; }
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal' && st.aluno) closeModal(); });
function confirmModal(title, text, ok) {
  modal(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="row"><button class="btn gold" id="mOk">Sim</button><button class="btn ghost" id="mNo">Cancelar</button></div>`,
    () => { $('#mOk').onclick = () => { closeModal(); ok(); }; $('#mNo').onclick = closeModal; });
}

function mostrarAluno() { $('#alunoNome').textContent = st.aluno ? (st.aluno.turma ? `${st.aluno.nome} · ${st.aluno.turma}` : st.aluno.nome) : 'Entrar'; }
async function entrouComo(aluno, msg) {
  st.aluno = aluno; store.set('cl_aluno', aluno); setSessao(aluno.token || null);
  mostrarAluno(); st.done = await api.progresso(aluno); renderLessons(); closeModal();
  toast(msg || (aluno.local ? 'Sem ligação ao servidor: o progresso fica guardado neste dispositivo.' : `Olá, ${aluno.nome}! Escolha uma lição para começar.`), aluno.local ? '' : 'ok');
}
function loginModal(aba = 'entrar', aviso = '') {
  const reg = aba === 'registar';
  modal(`<h2>Bem-vindo ao Circuitos Lab ⚡</h2>
    <nav class="tabs" style="margin:6px 0 12px"><button data-aba="entrar" class="${reg ? '' : 'on'}">Entrar</button><button data-aba="registar" class="${reg ? 'on' : ''}">Criar conta</button></nav>
    ${aviso ? `<div class="result no" style="margin:0 0 10px">${esc(aviso)}</div>` : ''}
    <p>${reg ? 'Crie a sua conta para guardar os circuitos e o progresso. O nome tem de ser único na escola — use nome e apelido.' : 'Entre com o seu nome e a sua palavra-passe.'}</p>
    <input type="text" id="mNome" placeholder="Nome e apelido" value="${esc(st.aluno?.nome || '')}" maxlength="60" autocomplete="username">
    <input type="password" id="mPass" placeholder="Palavra-passe (mín. 4 caracteres)" maxlength="64" autocomplete="${reg ? 'new-password' : 'current-password'}">
    ${reg ? `<input type="password" id="mPass2" placeholder="Repita a palavra-passe" maxlength="64" autocomplete="new-password">
      <input type="text" id="mTurma" placeholder="Turma (ex.: ELET-2027-A) — opcional" maxlength="40" style="text-transform:uppercase">` : ''}
    <div id="mErr" class="small" style="color:var(--red);min-height:18px"></div>
    <button class="btn gold" id="mEntrar" style="width:100%">${reg ? 'Criar conta' : 'Entrar'}</button>
    <p class="small" style="text-align:center;margin:14px 0 0"><a href="/formador.html" style="color:var(--gold)">Sou formador → Painel do formador</a>${window.AndroidApp ? '' : '<br><a href="/app/" style="color:var(--gold)">📱 Instalar a app Android (funciona sem internet)</a>'}</p>`, () => {
    document.querySelectorAll('#modalCard [data-aba]').forEach(b => b.onclick = () => loginModal(b.dataset.aba));
    const err = t => { $('#mErr').textContent = t; $('#mEntrar').disabled = false; $('#mEntrar').textContent = reg ? 'Criar conta' : 'Entrar'; };
    const go = async () => {
      const nome = $('#mNome').value.trim(), pass = $('#mPass').value;
      if (nome.length < 2) return err('Escreva o seu nome.');
      if (pass.length < 4) return err('A palavra-passe deve ter pelo menos 4 caracteres.');
      if (reg && pass !== $('#mPass2').value) return err('As palavras-passe não coincidem.');
      $('#mEntrar').disabled = true; $('#mEntrar').textContent = 'Um momento…';
      const r = await api.conta(reg ? 'registar' : 'entrar', nome, pass, reg ? $('#mTurma').value.trim() : undefined);
      if (r.offline) return entrouComo(api.localAluno(nome));
      if (r.erro) return err(r.erro);
      if (r.precisaPassword) return modal(`<h2>Criar palavra-passe</h2><p>Olá, ${esc(r.nome)}! A sua conta ainda não tem palavra-passe. Confirme a que escreveu para a proteger.</p>
        <input type="password" id="mP2" placeholder="Repita a palavra-passe" maxlength="64" autocomplete="new-password"><div id="mErr2" class="small" style="color:var(--red);min-height:18px"></div>
        <button class="btn gold" id="mOk" style="width:100%">Guardar e entrar</button>`, () => {
        const ok = async () => { if ($('#mP2').value !== pass) { $('#mErr2').textContent = 'Não coincide.'; return; }
          const r2 = await api.conta('definirPassword', nome, pass); if (r2.erro) { $('#mErr2').textContent = r2.erro; return; } entrouComo(r2.aluno, 'Palavra-passe criada. A sua conta está protegida.'); };
        $('#mOk').onclick = ok; $('#mP2').onkeydown = e => { if (e.key === 'Enter') ok(); }; setTimeout(() => $('#mP2').focus(), 50);
      });
      entrouComo(r.aluno);
    };
    $('#mEntrar').onclick = go;
    document.querySelectorAll('#modalCard input').forEach(i => { i.onkeydown = e => { if (e.key === 'Enter') go(); }; });
    setTimeout(() => (st.aluno?.nome ? $('#mPass') : $('#mNome')).focus(), 50);
  });
}
function contaModal() {
  if (!st.aluno || st.aluno.local) return loginModal();
  modal(`<h2>👤 ${esc(st.aluno.nome)}</h2><p>Turma: <b>${esc(st.aluno.turma || '—')}</b></p>
    <input type="text" id="cTurma" placeholder="Mudar de turma" value="${esc(st.aluno.turma || '')}" maxlength="40" style="text-transform:uppercase">
    <div class="row"><button class="btn ghost" id="cTurmaOk">Guardar turma</button><button class="btn ghost" id="cSair">⏻ Sair</button><button class="btn gold" id="cFechar">Fechar</button></div>`, () => {
    $('#cFechar').onclick = closeModal;
    $('#cTurmaOk').onclick = async () => { const r = await fetch(`${API_BASE}/api/alunos`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${st.aluno.token}` }, body: JSON.stringify({ acao: 'turma', turma: $('#cTurma').value }) }).then(x => x.json()).catch(() => null);
      if (r?.id) { st.aluno = { ...st.aluno, turma: r.turma }; store.set('cl_aluno', st.aluno); mostrarAluno(); toast('Turma atualizada.', 'ok'); closeModal(); } else toast('Não foi possível mudar a turma.', 'erro'); };
    $('#cSair').onclick = async () => { await api.sair(); store.set('cl_aluno', null); setSessao(null); st.aluno = null; st.done = new Set(); renderLessons(); mostrarAluno(); loginModal(); };
  });
}
setSessao(null, () => { const nome = st.aluno?.nome; st.aluno = nome ? { nome } : null; store.set('cl_aluno', null); setSessao(null); loginModal('entrar', 'A sua sessão expirou. Entre de novo para guardar.'); });
$('#alunoChip').onclick = () => contaModal();

// ------------------------------------------------------------------ projetos
$('#btnNovo').onclick = () => {
  const novo = () => { stopSimIfRunning(); if (st.guide) stopGuide(); st.circuit.clear(); st.circuito = { id: null, nome: '' }; select(null); changed(); setDirty(false); toast('Novo projeto. (↶ recupera o anterior)'); };
  if (st.dirty && st.circuit.parts.length) confirmModal('Novo projeto', 'O projeto atual tem alterações por guardar. Começar um novo mesmo assim? (Pode recuperá-lo com ↶.)', novo); else novo();
};
function precisaConta() { if (st.aluno?.id) return false; loginModal('entrar', 'Entre na sua conta para guardar.'); return true; }
async function gravar(nome, id) {
  if (precisaConta()) return;
  const r = await api.guardar(st.aluno, { id, nome, dados: st.circuit.serialize() });
  st.circuito = { id: r.id, nome }; save(); setDirty(false);
  toast(r.local ? `«${nome}» guardado neste dispositivo.` : `«${nome}» guardado na nuvem.`, 'ok'); return r;
}
function guardarComo(sugestao = st.circuito.nome) {
  modal(`<h2>Guardar projeto</h2><input type="text" id="mNomeC" placeholder="Nome do projeto" value="${esc(sugestao)}" maxlength="80">
    <div class="row"><button class="btn gold" id="mSave">💾 Guardar</button><button class="btn ghost" id="mNo">Cancelar</button></div>`, () => {
    $('#mNo').onclick = closeModal; const go = async () => { const nome = $('#mNomeC').value.trim() || 'Sem nome'; closeModal(); await gravar(nome, nome === st.circuito.nome ? st.circuito.id : null); };
    $('#mSave').onclick = go; $('#mNomeC').onkeydown = e => { if (e.key === 'Enter') go(); }; setTimeout(() => $('#mNomeC').select(), 50);
  });
}
function guardar() { if (!st.circuit.parts.length) { toast('A breadboard está vazia.'); return; } if (st.circuito.nome) gravar(st.circuito.nome, st.circuito.id); else guardarComo(); }
$('#btnGuardar').onclick = guardar;

function exportarFicheiro() {
  const nome = st.circuito.nome || 'circuito', blob = new Blob([JSON.stringify({ app: 'circuitos-lab', versao: 1, nome, dados: st.circuit.serialize() }, null, 1)], { type: 'application/json' });
  download(`${baseName()}.json`, URL.createObjectURL(blob)); toast('Ficheiro exportado — pode enviá-lo a um colega ou ao formador.', 'ok');
}
$('#fileImport').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { const j = JSON.parse(await f.text()); const dados = j.dados || j; if (!Array.isArray(dados.parts)) throw new Error();
    loadCircuit(dados, { id: null, nome: j.nome || f.name.replace(/\.json$/i, '') }); setDirty(true); toast(`«${j.nome || f.name}» importado. Guarde-o para o ter na sua lista.`, 'ok'); }
  catch { toast('Ficheiro inválido: não é um projeto do Circuitos Lab.', 'erro'); }
};

async function projetos() {
  if (precisaConta()) return;
  modal('<h2>📂 Os meus projetos</h2><p>A carregar…</p>');
  const list = (await api.listar(st.aluno)).sort((a, b) => new Date(b.atualizado) - new Date(a.atualizado));
  modal(`<h2>📂 Os meus projetos</h2>
    <div class="proj-actions"><button class="btn gold small" id="pjNovo">＋ Novo</button><button class="btn ghost small" id="pjComo">💾 Guardar como…</button>
      <button class="btn ghost small" id="pjExp">⬇ Exportar ficheiro</button><button class="btn ghost small" id="pjImp">⬆ Importar ficheiro</button></div>
    ${list.length ? list.map((c, k) => `<div class="list-item" data-k="${k}"><div>${c.id === st.circuito.id ? '▶ ' : ''}${esc(c.nome)}<br><small>${new Date(c.atualizado).toLocaleString('pt-PT')}${c.aluno ? ' · neste dispositivo' : ' · nuvem'}</small></div>
      <div class="acts"><button class="btn ghost small" data-act="ren" title="Mudar o nome">✏</button><button class="btn ghost small" data-act="dup" title="Duplicar">⧉</button><button class="btn ghost small" data-act="del" title="Apagar">🗑</button></div></div>`).join('') : '<p>Ainda não guardou nenhum projeto.</p>'}
    <div class="row"><button class="btn ghost" id="mNo">Fechar</button></div>`, () => {
    $('#mNo').onclick = closeModal;
    $('#pjNovo').onclick = () => { closeModal(); $('#btnNovo').click(); };
    $('#pjComo').onclick = () => guardarComo(st.circuito.nome ? `${st.circuito.nome} (cópia)` : '');
    $('#pjExp').onclick = exportarFicheiro;
    $('#pjImp').onclick = () => { closeModal(); $('#fileImport').click(); };
    document.querySelectorAll('[data-k]').forEach(el => el.onclick = async ev => {
      const item = list[+el.dataset.k], act = ev.target.closest('[data-act]')?.dataset.act;
      const full = act === 'del' ? null : await api.abrir(item);
      if (act !== 'del' && !full?.dados) { toast('Não foi possível abrir o projeto.', 'erro'); return; }
      if (act === 'del') return confirmModal('Apagar projeto', `Apagar «${item.nome}»? Esta ação não pode ser desfeita.`, async () => { await api.apagar(item); if (item.id === st.circuito.id) { st.circuito = { id: null, nome: '' }; setDirty(true); } projetos(); });
      if (act === 'dup') { await api.guardar(st.aluno, { id: null, nome: `${item.nome} (cópia)`, dados: full.dados }); toast('Projeto duplicado.', 'ok'); return projetos(); }
      if (act === 'ren') return modal(`<h2>Mudar o nome</h2><input type="text" id="rnN" value="${esc(item.nome)}" maxlength="80"><div class="row"><button class="btn gold" id="rnOk">Guardar</button><button class="btn ghost" id="rnNo">Cancelar</button></div>`, () => {
        $('#rnNo').onclick = projetos;
        $('#rnOk').onclick = async () => { const nome = $('#rnN').value.trim() || item.nome;
          const r = await api.guardar(st.aluno, { id: item.aluno ? null : item.id, nome, dados: full.dados });
          if (item.aluno && nome !== item.nome) await api.apagar(item);
          if (item.id === st.circuito.id) { st.circuito = { id: r.id, nome }; setDirty(st.dirty); save(); }
          toast('Nome alterado.', 'ok'); projetos(); };
      });
      const abrir = () => { loadCircuit(full.dados, { id: full.id, nome: full.nome }); closeModal(); toast(`«${full.nome}» aberto. (↶ volta ao anterior)`); };
      if (st.dirty && st.circuit.parts.length) confirmModal('Abrir projeto', 'O projeto atual tem alterações por guardar. Abrir mesmo assim? (Pode voltar a ele com ↶.)', abrir); else abrir();
    });
  });
}
$('#btnAbrir').onclick = projetos;

function loadCircuit(data, meta) {
  stopSimIfRunning(); if (st.guide) stopGuide();
  const c = Circuit.load(data); st.circuit.parts = c.parts; st.circuit.layout = c.layout; st.circuit.seq = c.seq;
  st.circuito = meta || { id: null, nome: '' };
  st.loading = true; select(null); changed(); st.loading = false; setDirty(false); st.schFitted = false;
}

// ------------------------------------------------------------------ arranque
(async function init() {
  renderPalette(); renderOptions(); renderProps(); renderLessons(); updateMarkers(); drawScope(); refreshInstruments();
  const ver = new URLSearchParams(location.search).get('ver');
  const saved = store.get('cl_atual', null);
  if (ver) {
    const c = await api.abrir({ id: ver }, localStorage.getItem('cl_formador_token') || undefined);
    if (c?.dados) { loadCircuit(c.dados, { id: null, nome: `${c.nome} (cópia)` }); toast(`A ver o circuito «${c.nome}» de um aluno. As alterações não mudam o original.`); }
    else toast('Não foi possível abrir o circuito.', 'erro');
  } else if (saved?.parts?.length) loadCircuit(saved, saved.circuito); else { bench.sync([]); sch.render(); }
  st.aluno = store.get('cl_aluno', null);
  if (st.aluno && !st.aluno.local && !st.aluno.token) { st.aluno = { nome: st.aluno.nome }; store.set('cl_aluno', null); if (!ver) loginModal('entrar', 'Agora as contas têm palavra-passe. Entre com o seu nome (se ainda não tem palavra-passe, vai criá-la já a seguir).'); }
  else if (st.aluno) { setSessao(st.aluno.token || null); mostrarAluno(); st.done = await api.progresso(st.aluno); renderLessons();
    if (!st.aluno.local) api.eu().then(e => { if (e && e !== 'offline') { st.aluno = { ...st.aluno, nome: e.nome, turma: e.turma }; store.set('cl_aluno', st.aluno); mostrarAluno(); } }); }
  else if (!ver) loginModal();
  else { st.aluno = { id: 'local:formador', nome: 'Formador', local: true }; $('#alunoNome').textContent = 'Formador'; }
  pushHist(); setDirty(false); updateHistUI();
  window.__cl = { st, bench, sch }; // para testes
})();

// ------------------------------------------------------------------ Ajuda (verificar o circuito + pergunta escrita)
const ICON_NIVEL = { erro: '❌', aviso: '⚠️', info: 'ℹ️', ok: '✅' };
function ajudaModal(pergunta = '') {
  modal(`<h2>🆘 Ajuda</h2>
    <p>A app verifica o circuito que está na breadboard e diz o que está mal e como resolver. Pode também escrever a sua dúvida.</p>
    <textarea id="ajQ" rows="3" maxlength="500" placeholder="Ex.: Porque é que o LED não acende? · Onde ligo o pino 7 do 7400? · Que resistência uso?">${esc(pergunta)}</textarea>
    <div class="row"><button class="btn gold" id="ajGo">🔍 Verificar o circuito</button><button class="btn ghost" id="ajX">Fechar</button></div>
    <div id="ajOut" class="aj-out"></div>${window.AndroidApp ? '' : '<p class="small" style="text-align:center;margin-top:14px"><a href="/app/" style="color:var(--gold)">📱 Instalar a app Android (funciona sem internet)</a></p>'}`, card => {
    card.classList.add('wide');
    const run = () => {
      const q = card.querySelector('#ajQ').value; const { respostas, achados } = ajuda(st.circuit, q);
      const nErr = achados.filter(a => a.nivel === 'erro').length, nAv = achados.filter(a => a.nivel === 'aviso').length;
      card.querySelector('#ajOut').innerHTML =
        (respostas.length ? `<div class="aj-resp"><b>💬 Sobre a sua pergunta</b>${respostas.map(r => `<p>${esc(r)}</p>`).join('')}</div>` : (q.trim() ? '<div class="aj-resp"><p class="muted">Não encontrei uma explicação específica para a pergunta, mas veja abaixo o que encontrei no circuito. Experimente palavras como: LED, resistência, 7400, 555, pilha, curto, multímetro, pull-down.</p></div>' : ''))
        + `<div class="aj-sum">${nErr ? `${nErr} erro${nErr > 1 ? 's' : ''}` : 'Sem erros'}${nAv ? ` · ${nAv} aviso${nAv > 1 ? 's' : ''}` : ''}</div>`
        + achados.map((a, i) => `<div class="aj-item ${a.nivel}"><div class="aj-t">${ICON_NIVEL[a.nivel]} <b>${esc(a.titulo)}</b></div><p>${esc(a.texto)}</p>${a.furos.length ? `<button class="btn ghost small" data-mostra="${i}">📍 Mostrar na breadboard</button>` : ''}</div>`).join('');
      card.querySelectorAll('[data-mostra]').forEach(b => b.onclick = () => {
        const a = achados[+b.dataset.mostra]; closeModal(); if (st.view === 'sch') setView('3d');
        bench.setTargets(a.furos); if (a.parte) select(a.parte, false); hint(`${ICON_NIVEL[a.nivel]} ${a.titulo} — ${a.texto}`);
        clearTimeout(st.ajT); st.ajT = setTimeout(() => { if (!st.guide) bench.setTargets([]); }, 15000);
      });
    };
    card.querySelector('#ajGo').onclick = run; card.querySelector('#ajX').onclick = closeModal;
    card.querySelector('#ajQ').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); run(); } });
    run();
  });
}
$('#btnAjuda').onclick = () => ajudaModal();

// ------------------------------------------------------------------ descarregar imagem da breadboard
function imagemBreadboard(vista) {
  const tela = bench.exportImage({ w: 2400, h: 1500, vista });
  const head = 110, c = document.createElement('canvas'); c.width = tela.width; c.height = tela.height + head;
  const g = c.getContext('2d'); g.fillStyle = '#0f1114'; g.fillRect(0, 0, c.width, c.height); g.drawImage(tela, 0, head);
  g.fillStyle = '#e8b54a'; g.fillRect(0, head - 6, c.width, 6);
  g.fillStyle = '#ffffff'; g.font = '700 46px Arial, sans-serif'; g.fillText('Circuitos Lab', 40, 62);
  const aluno = st.aluno;
  const nome = st.circuito?.nome || 'Circuito sem nome';
  g.font = '400 30px Arial, sans-serif'; g.fillStyle = '#c9c3b5';
  g.fillText(`${nome}${aluno?.nome ? `  ·  ${aluno.nome}${aluno.turma ? ` (${aluno.turma})` : ''}` : ''}`, 360, 60);
  const d = new Date(); const data = d.toLocaleDateString('pt-PT') + ' ' + d.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
  g.textAlign = 'right'; g.fillText(`${data}  ·  ${st.circuit.parts.length} peças${st.running ? '  ·  a simular' : ''}`, c.width - 40, 60);
  return c;
}
$('#btnFoto').onclick = () => {
  modal(`<h2>⬇️ Descarregar imagem</h2><p>Guarda uma imagem (PNG) da breadboard inteira, com o nome do projeto, o aluno e a data — para relatórios ou para enviar ao formador.</p>
    <div class="row"><button class="btn gold" data-vista="3d">🧊 Vista 3D</button><button class="btn gold" data-vista="top">⬛ Vista de cima</button><button class="btn ghost" id="fotoX">Cancelar</button></div>`, card => {
    card.querySelector('#fotoX').onclick = closeModal;
    card.querySelectorAll('[data-vista]').forEach(b => b.onclick = () => {
      try {
        const c = imagemBreadboard(b.dataset.vista);
        const nomeF = `${baseName()} - breadboard${b.dataset.vista === 'top' ? ' (de cima)' : ''}.png`;
        c.toBlob(blob => { const url = URL.createObjectURL(blob); download(nomeF, url); setTimeout(() => URL.revokeObjectURL(url), 5000); toast('Imagem descarregada.'); }, 'image/png');
        closeModal();
      } catch (e) { console.error(e); toast('Não foi possível criar a imagem neste aparelho.', 'erro'); }
    });
  });
};

// ------------------------------------------------------------------ tamanho da breadboard
function mudarBreadboard(tipo, { silencioso = false } = {}) {
  if (tipo === BB.TIPO) return true;
  const fora = st.circuit.parts.filter(p => !p.pins.every(h => cabeEm(tipo, h)));
  if (fora.length) {
    if (!silencioso) toast(`Não cabe: ${fora.length} peça${fora.length > 1 ? 's' : ''} ficaria${fora.length > 1 ? 'm' : ''} fora da breadboard ${BREADBOARDS[tipo].nome.toLowerCase()}${BREADBOARDS[tipo].rails ? '' : ' (que não tem calhas + e −)'}. Mova ou apague essas peças primeiro.`, 'erro');
    renderPalette(); return false;
  }
  stopSimIfRunning(); setBoard(tipo); bench.sync(st.circuit.parts); select(null); changed();
  if (!silencioso) toast(`Breadboard ${BREADBOARDS[tipo].nome.toLowerCase()}.${BREADBOARDS[tipo].rails ? '' : ' Sem calhas: alimente com uma pilha ligada com fios.'}`);
  renderPalette(); return true;
}
