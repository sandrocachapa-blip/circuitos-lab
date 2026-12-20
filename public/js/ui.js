// Circuitos Lab — interface: montagem, simulação ao vivo, instrumentos, lições, esquema e alunos.
import { Bench } from './scene.js';
import { Circuit } from './circuit.js';
import { PARTS, PIN_NOMES, R_VALORES, C_VALORES, CC_VALORES, JUMPER_CORES, fmtR, fmtC, autoPins, ldrR, ntcR, resistorBands } from './parts.js';
import { netOf, holesInNet, describeNet, hole, holeAt } from './board.js';
import { Simulator, LED_CORES } from './sim.js';
import { LESSONS, SOLUCOES } from './lessons.js';
import { Schematic, pinoutSVG } from './schematic.js';
import { api, store } from './api.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const fmtV = v => !Number.isFinite(v) ? '—' : Math.abs(v) < 1 ? `${(v * 1000).toFixed(0)} mV` : `${v.toFixed(2)} V`;
const fmtI = i => !Number.isFinite(i) ? '—' : Math.abs(i) < 1e-3 ? `${(i * 1e6).toFixed(0)} µA` : Math.abs(i) < 1 ? `${(i * 1000).toFixed(2)} mA` : `${i.toFixed(2)} A`;
const COR_HEX = { vermelho: '#d8322a', preto: '#333', azul: '#2a62d8', amarelo: '#e8c21f', verde: '#2aa84a', laranja: '#ee7a1f', branco: '#ddd' };

const st = {
  circuit: new Circuit(), tool: 'select', placing: null, selected: null,
  sim: null, running: false, curtoAvisado: false,
  meter: { a: null, b: null }, scope: { ch: [], data: [], win: 5 },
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
    case 'opto': case 'hc595': case 'ne555': case 'cd4017': { const n = { opto: 3, hc595: 8, ne555: 4, cd4017: 8 }[tipo]; return svg(`<rect x="4" y="8" width="32" height="12" rx="1.5" fill="${tipo === 'opto' ? '#ece6d6' : '#1b1b1e'}"/>${[...Array(n)].map((_, k) => `<rect x="${6 + k * (28 / n)}" y="4" width="2" height="4" fill="#bbb"/><rect x="${6 + k * (28 / n)}" y="20" width="2" height="4" fill="#bbb"/>`).join('')}`); }
    case 'botao': return svg('<rect x="10" y="8" width="20" height="16" fill="#18181a"/><circle cx="20" cy="16" r="5" fill="#3c3c40" stroke="#777"/>');
    case 'buzzer_a': case 'buzzer_p': return svg(`<circle cx="20" cy="14" r="10" fill="#18181a"/><circle cx="20" cy="14" r="2" fill="#000" stroke="#444"/>${tipo === 'buzzer_a' ? '<text x="27" y="9" font-size="7" fill="#fff">+</text>' : ''}`);
    case 'pilha9v': return svg('<rect x="8" y="6" width="24" height="18" rx="2" fill="#d9ad55"/><rect x="13" y="2" width="5" height="4" fill="#bbb"/><rect x="22" y="2" width="5" height="4" fill="#bbb"/><text x="20" y="19" font-size="8" font-weight="700" text-anchor="middle">9V</text>');
    case 'pilhasAA': return svg('<rect x="4" y="5" width="32" height="8" rx="2" fill="#2b2b2f"/><rect x="4" y="15" width="32" height="8" rx="2" fill="#c83a20"/>');
    case 'interruptor': return svg('<rect x="6" y="11" width="28" height="10" fill="#2f62c9"/><rect x="22" y="5" width="6" height="7" fill="#111"/>');
    case 'motor': return svg('<rect x="6" y="7" width="22" height="14" rx="6" fill="#c9ccd2"/><rect x="28" y="13" width="8" height="2" fill="#999"/><rect x="34" y="6" width="2.5" height="16" fill="#e8c21f"/>');
    case 'rele': return svg('<rect x="8" y="3" width="24" height="22" rx="2" fill="#2457c5"/><text x="20" y="17" font-size="6" fill="#fff" text-anchor="middle">SRD-05</text>');
    case 'display7': return svg('<rect x="10" y="2" width="20" height="24" rx="1.5" fill="#1a1a1c"/><path d="M15,6 h10 M25,7 v6 M25,15 v6 M15,22 h10 M15,15 v6 M15,7 v6 M15,14 h10" stroke="#ff3b2f" stroke-width="2"/>');
    default: return svg('');
  }
}

// ------------------------------------------------------------------ paleta
function renderPalette() {
  const grupos = {};
  for (const [tipo, def] of Object.entries(PARTS)) (grupos[def.grupo] ||= []).push(tipo);
  $('#palette').innerHTML = Object.entries(grupos).map(([g, tipos]) => `<div class="group-title">${esc(g)}</div>` +
    tipos.map(t => `<button class="part-btn${st.placing?.tipo === t ? ' on' : ''}" data-tipo="${t}" title="${esc(PARTS[t].info)}">${icon(t)}<span>${esc(PARTS[t].nome)}</span></button>`).join('')).join('');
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
  if (pl.tipo === 'resistencia') html += sel('r', R_VALORES, fmtR);
  if (pl.tipo === 'led') html += sel('cor', Object.keys(LED_CORES).filter(c => !c.startsWith('rgb')), c => c);
  if (pl.tipo === 'eletrolitico') html += sel('c', C_VALORES, fmtC);
  if (pl.tipo === 'ceramico') html += sel('c', CC_VALORES, fmtC);
  if (pl.tipo === 'jumper') html += sel('cor', JUMPER_CORES, c => c);
  html += `<button class="btn ghost small" id="optCancel">Cancelar (Esc)</button>`;
  bar.innerHTML = html; bar.hidden = false;
  bar.querySelectorAll('[data-opt]').forEach(s => s.addEventListener('change', () => {
    const k = s.dataset.opt; pl.params[k] = isNaN(+s.value) ? s.value : +s.value; store.set(`cl_last_${pl.tipo}`, { [k]: pl.params[k] });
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
  const t = { select: 'Toque numa peça para a ver; arraste-a para a mudar de sítio (ou arraste a ponta de um fio). Arraste o fundo para rodar a vista.', meter: 'Multímetro: clique no furo da ponta vermelha e depois no da ponta preta.', scope: 'Osciloscópio: clique num furo para medir a tensão ao longo do tempo.', delete: 'Clique numa peça para a apagar.' }[st.tool];
  hint(st.running && st.tool === 'select' ? 'A simular… clique nos botões e interruptores para os acionar.' : t);
}

function setTool(t) {
  st.tool = t; if (t !== 'place') { st.placing = null; renderPalette(); renderOptions(); }
  document.querySelectorAll('#tools button').forEach(b => b.classList.toggle('on', b.dataset.tool === t));
  bench.controls.enabled = true; hint();
  if (t === 'meter' || t === 'scope') showTab('instr');
}
document.querySelectorAll('#tools button').forEach(b => b.addEventListener('click', () => setTool(b.dataset.tool)));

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
  if (p && p.tipo !== 'fonte' && h) {
    let end = -1;
    if (PARTS[p.tipo].modo === 'dois' && point) { // agarrou perto de uma ponta? então move só essa ponta
      const dd = p.pins.map(id => Math.hypot(hole(id).x - point.x, hole(id).z - point.z));
      const k = dd[0] < dd[1] ? 0 : 1; if (dd[k] < 1.3 && Math.hypot(hole(p.pins[0]).x - hole(p.pins[1]).x, hole(p.pins[0]).z - hole(p.pins[1]).z) > 2.5) end = k;
    }
    st.drag = { id: p.id, from: h, startPins: [...p.pins], end, started: false, last: null };
    bench.controls.enabled = false;
  }
});
window.addEventListener('pointerup', ev => {
  if (st.drag) {
    const d = st.drag; st.drag = null; bench.controls.enabled = true;
    if (d.started) { down = null; bench.highlight(); changed(); select(d.id, false); hint(d.erro ? d.erro : 'Peça movida.'); return; }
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
    if (!h) return;
    const def = PARTS[pl.tipo];
    if (def.modo === 'dois' && !pl.first) { pl.first = h; hint(); return; }
    const pins = def.modo === 'dois' ? [pl.first, h] : autoPins(pl.tipo, h);
    const r = st.circuit.add({ tipo: pl.tipo, pins, params: { ...pl.params } });
    if (!r.ok) { toast(r.erro, 'erro'); if (def.modo === 'dois') pl.first = null; hint(); return; }
    pl.first = null; bench.setGhost(); changed(); select(r.part.id, false);
    if (pl.tipo === 'fonte') cancelPlacing(); else hint();
    return;
  }
  if (st.tool === 'delete') { if (partId) { st.circuit.remove(partId); if (st.selected === partId) select(null); changed(); } return; }
  if (st.tool === 'meter') { if (!h) return; if (!st.meter.a || st.meter.b) st.meter = { a: h, b: null }; else st.meter.b = h; updateMarkers(); refreshInstruments(); return; }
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
function changed() {
  bench.sync(st.circuit.parts); sch.render(st.lastResult, st.selected);
  if (st.running) rebuildSim();
  else applyIdle();
  renderProps(); save();
}
function applyIdle() { bench.applyState(null, st.circuit.parts); }
function save() { store.set('cl_atual', { ...st.circuit.serialize(), circuito: st.circuito }); }

const KEEP = ['vprev', 'q', 'count', 'clkPrev', 'sr', 'latch', 'pSr', 'pR', 'on', 'ifLag', 'burnt', 'edges', 'high'];
function rebuildSim() {
  const old = st.sim; st.sim = new Simulator(st.circuit.toNetlist());
  if (old) { st.sim.t = old.t; for (const el of st.sim.elements) { const o = old.elements.find(e => e.id === el.id && e.type === el.type); if (o) KEEP.forEach(k => { if (k in o) el[k] = o[k]; }); } }
}
function refreshLive() { if (st.running) rebuildSim(); bench.applyState(st.lastResult, st.circuit.parts); sch.render(st.lastResult, st.selected); renderPropsLive(); }

function startSim() {
  if (!st.circuit.parts.some(p => ['fonte', 'pilha9v', 'pilhasAA'].includes(p.tipo))) toast('Atenção: não há alimentação (fonte HW-131 ou pilha). Nada vai funcionar.', 'erro');
  st.running = true; st.curtoAvisado = false; st.scope.data = []; rebuildSim();
  $('#btnSim').textContent = '⏸ Parar'; $('#btnSim').classList.add('running'); hint(); audio.resume();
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
    case 'jumper': return [{ k: 'Ligação', v: 'ideal (0Ω)' }];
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
  if (p.tipo === 'resistencia') ctl += sel('r', R_VALORES, fmtR, 'Valor');
  if (p.tipo === 'led') ctl += sel('cor', Object.keys(LED_CORES).filter(c => !c.startsWith('rgb')), c => c, 'Cor');
  if (p.tipo === 'eletrolitico') ctl += sel('c', C_VALORES, fmtC, 'Capacidade');
  if (p.tipo === 'ceramico') ctl += sel('c', CC_VALORES, fmtC, 'Capacidade');
  if (p.tipo === 'jumper') ctl += sel('cor', JUMPER_CORES, c => c, 'Cor do fio');
  if (p.tipo === 'fonte') ctl += sel('vTop', [5, 3.3], v => `${v}V`, 'Calhas superiores') + sel('vBot', [5, 3.3], v => `${v}V`, 'Calhas inferiores') + `<label>Ligada<input type="checkbox" data-param="ligado"${p.params.ligado ? ' checked' : ''}></label>`;
  if (p.tipo === 'pot') ctl += `<label>Posição <input type="range" min="0" max="100" value="${Math.round(p.params.pos * 100)}" data-param="pos" data-scale="0.01"><span>${Math.round(p.params.pos * 100)}%</span></label>`;
  if (p.tipo === 'ldr') ctl += `<label>Luz ambiente <input type="range" min="0" max="100" value="${p.params.luz}" data-param="luz"><span>${p.params.luz}%</span></label><div class="netinfo">Resistência atual: ${fmtR(Math.round(ldrR(p.params.luz)))}</div>`;
  if (p.tipo === 'ntc') ctl += `<label>Temperatura <input type="range" min="0" max="100" value="${p.params.temp}" data-param="temp"><span>${p.params.temp} °C</span></label><div class="netinfo">Resistência atual: ${fmtR(Math.round(ntcR(p.params.temp)))}</div>`;
  if (p.tipo === 'interruptor') ctl += `<label>Ligado<input type="checkbox" data-param="fechado"${p.params.fechado ? ' checked' : ''}></label>`;
  if (p.tipo === 'botao') ctl += `<div class="netinfo">Durante a simulação, carregue no botão 3D para o premir.</div>`;
  const pins = p.pins.map((h, k) => `${esc(nomes?.[k] || `Pino ${k + 1}`)}: <b>${h.toUpperCase()}</b>`).join('<br>');
  box.innerHTML = `<div class="props"><h3>${esc(def.nome)}</h3><div class="small muted">${esc(p.id)}</div>
    <p class="info">${esc(def.info)}</p>${ctl}<div class="pins">${pins}</div><div id="liveRead"></div>
    ${def.modo === 'dip' ? pinoutSVG(p.tipo) : ''}
    <div class="row"><button class="btn ghost small" id="pDel">🗑 Apagar peça</button>${p.params.queimado ? '<button class="btn gold small" id="pFix">Substituir LED</button>' : ''}</div></div>`;
  box.querySelectorAll('[data-param]').forEach(el => el.addEventListener(el.type === 'range' ? 'input' : 'change', () => {
    const k = el.dataset.param;
    p.params[k] = el.type === 'checkbox' ? el.checked : isNaN(+el.value) ? el.value : +el.value * (+el.dataset.scale || 1);
    if (el.type === 'range') { el.nextElementSibling.textContent = k === 'pos' ? `${el.value}%` : k === 'temp' ? `${el.value} °C` : `${el.value}%`; bench.sync(st.circuit.parts); refreshLive(); save(); }
    else changed();
  }));
  $('#pDel').onclick = () => { st.circuit.remove(p.id); select(null); changed(); };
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
function refreshInstruments() {
  const { a, b } = st.meter;
  let txt = '-.--';
  if (st.running && a) { const va = voltageAt(a), vb = b ? voltageAt(b) : 0; txt = Number.isFinite(va) && Number.isFinite(vb) ? (va - vb).toFixed(2) : 'OPEN'; }
  $('#lcdV').textContent = txt;
  const p = st.selected && st.circuit.get(st.selected);
  const r = p && st.lastResult && partReadings(p, st.lastResult);
  $('#lcdPart').textContent = p ? (r ? `${PARTS[p.tipo].nome}: ${r.slice(0, 2).map(x => x.v).join(' · ')}` : `${PARTS[p.tipo].nome}: simule para medir`) : 'Selecione uma peça para ver a sua corrente';
}
$('#btnMeterClear').onclick = () => { st.meter = { a: null, b: null }; updateMarkers(); refreshInstruments(); };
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
  const box = $('#tab-licoes'); const L = st.lesson && LESSONS.find(l => l.id === st.lesson);
  if (!L) {
    box.innerHTML = `<p class="small muted">${st.done.size} de ${LESSONS.length} lições concluídas</p>` + LESSONS.map(l => `<div class="lesson-item${st.done.has(l.id) ? ' done' : ''}" data-l="${l.id}">
      <div class="check">${st.done.has(l.id) ? '✓' : ''}</div><div>${esc(l.titulo)}<small>${esc(l.nivel)}</small></div></div>`).join('');
    box.querySelectorAll('[data-l]').forEach(el => el.onclick = () => { st.lesson = el.dataset.l; renderLessons(); });
    return;
  }
  box.innerHTML = `<div class="lesson-detail"><button class="back" id="lBack">← Todas as lições</button>
    <h3>${esc(L.titulo)} ${st.done.has(L.id) ? '✅' : ''}</h3><p class="obj">🎯 ${esc(L.objetivo)}</p>
    <ol>${L.passos.map(p => `<li>${esc(p)}</li>`).join('')}</ol><div class="teoria">💡 ${esc(L.teoria)}</div>
    <div class="row"><button class="btn gold" id="lCheck">✔ Verificar montagem</button><button class="btn ghost" id="lSol">Ver solução</button></div>
    <div id="lRes"></div></div>`;
  $('#lBack').onclick = () => { st.lesson = null; renderLessons(); };
  $('#lCheck').onclick = async () => {
    $('#lRes').innerHTML = '<div class="result">A testar o circuito…</div>';
    await new Promise(r => setTimeout(r, 30));
    let res; try { res = L.verificar(st.circuit); } catch (e) { res = { ok: false, msg: `Não foi possível simular: ${e.message}` }; }
    $('#lRes').innerHTML = `<div class="result ${res.ok ? 'ok' : 'no'}">${res.ok ? '🎉 ' : '🔍 '}${esc(res.msg)}</div>`;
    if (res.ok && !st.done.has(L.id)) { st.done.add(L.id); await api.concluir(st.aluno, L.id); toast(`Lição concluída! (${st.done.size}/${LESSONS.length})`, 'ok'); setTimeout(renderLessons, 1500); }
  };
  $('#lSol').onclick = () => confirmModal('Ver solução', 'A breadboard vai ser limpa e a solução de exemplo será montada. Continuar?', () => loadSolution(L.id));
}

function loadSolution(id) {
  stopSimIfRunning(); st.circuit.clear(); st.circuit.add({ tipo: 'fonte', pins: autoPins('fonte') });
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
function download(name, url) { const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
const baseName = () => (st.circuito.nome || 'circuito').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'circuito';
$('#schSvg').onclick = () => download(`${baseName()} - esquema.svg`, URL.createObjectURL(new Blob([sch.exportSVG()], { type: 'image/svg+xml' })));
$('#schPng').onclick = () => {
  const svg = sch.exportSVG(), img = new Image(), r = $('#schematic').getBoundingClientRect();
  img.onload = () => { const c = document.createElement('canvas'); c.width = r.width * 2; c.height = r.height * 2; const g = c.getContext('2d'); g.fillStyle = '#0f1114'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); download(`${baseName()} - esquema.png`, c.toDataURL('image/png')); };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg', `<svg width="${r.width}" height="${r.height}"`));
};

window.addEventListener('keydown', ev => {
  if (ev.target.matches('input, select, textarea')) return;
  if (ev.key === 'Escape') { if (st.placing) cancelPlacing(); else setTool('select'); }
  if ((ev.key === 'Delete' || ev.key === 'Backspace') && st.selected) { st.circuit.remove(st.selected); select(null); changed(); }
  if (ev.key.toLowerCase() === 'r' && st.view === 'sch' && st.selected) sch.rotate(st.selected);
});

// ------------------------------------------------------------------ toast e modais
let toastT;
function toast(msg, kind = '') { const t = $('#toast'); t.textContent = msg; t.className = `toast ${kind}`; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, kind === 'erro' ? 5000 : 3200); }
function modal(html, onMount) { $('#modalCard').innerHTML = html; $('#modal').hidden = false; onMount?.($('#modalCard')); }
function closeModal() { $('#modal').hidden = true; }
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal' && st.aluno) closeModal(); });
function confirmModal(title, text, ok) {
  modal(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="row"><button class="btn gold" id="mOk">Sim</button><button class="btn ghost" id="mNo">Cancelar</button></div>`,
    () => { $('#mOk').onclick = () => { closeModal(); ok(); }; $('#mNo').onclick = closeModal; });
}

function loginModal() {
  modal(`<h2>Bem-vindo ao Circuitos Lab ⚡</h2><p>Escreva o seu nome para guardar os circuitos e o progresso nas lições.</p>
    <input type="text" id="mNome" placeholder="Nome do aluno" value="${esc(st.aluno?.nome || '')}" maxlength="60" autocomplete="name">
    <button class="btn gold" id="mEntrar" style="width:100%">Entrar</button>`, () => {
    const go = async () => {
      const nome = $('#mNome').value.trim(); if (nome.length < 2) { $('#mNome').focus(); return; }
      $('#mEntrar').textContent = 'A entrar…';
      st.aluno = await api.entrar(nome); store.set('cl_aluno', st.aluno);
      $('#alunoNome').textContent = st.aluno.nome; st.done = await api.progresso(st.aluno); renderLessons(); closeModal();
      if (st.aluno.local) toast('Sem ligação ao servidor: o progresso fica guardado neste dispositivo.');
      else toast(`Olá, ${st.aluno.nome}! Escolha uma lição para começar.`, 'ok');
    };
    $('#mEntrar').onclick = go; $('#mNome').onkeydown = e => { if (e.key === 'Enter') go(); }; setTimeout(() => $('#mNome').focus(), 50);
  });
}
$('#alunoChip').onclick = loginModal;

$('#btnNovo').onclick = () => confirmModal('Novo circuito', 'Limpar a breadboard? (Guarde primeiro se quiser manter o circuito atual.)', () => {
  stopSimIfRunning(); st.circuit.clear(); st.circuito = { id: null, nome: '' }; select(null); changed();
});
$('#btnGuardar').onclick = () => modal(`<h2>Guardar circuito</h2><input type="text" id="mNomeC" placeholder="Nome do circuito" value="${esc(st.circuito.nome)}" maxlength="80">
  <div class="row"><button class="btn gold" id="mSave">💾 Guardar</button><button class="btn ghost" id="mNo">Cancelar</button></div>`, () => {
  $('#mNo').onclick = closeModal;
  $('#mSave').onclick = async () => {
    const nome = $('#mNomeC').value.trim() || 'Sem nome';
    const r = await api.guardar(st.aluno, { id: st.circuito.nome === nome ? st.circuito.id : null, nome, dados: st.circuit.serialize() });
    st.circuito = { id: r.id, nome }; save(); closeModal(); toast(r.local ? 'Guardado neste dispositivo.' : 'Circuito guardado na nuvem.', 'ok');
  };
});
$('#btnAbrir').onclick = async () => {
  modal('<h2>Abrir circuito</h2><p>A carregar…</p>');
  const list = await api.listar(st.aluno);
  modal(`<h2>Abrir circuito</h2>${list.length ? list.map((c, k) => `<div class="list-item" data-k="${k}"><div>${esc(c.nome)}<br><small>${new Date(c.atualizado).toLocaleString('pt-PT')}${c.aluno ? ' · neste dispositivo' : ''}</small></div><button class="btn ghost small" data-del="${k}">🗑</button></div>`).join('') : '<p>Ainda não guardou nenhum circuito.</p>'}
    <div class="row"><button class="btn ghost" id="mNo">Fechar</button></div>`, () => {
    $('#mNo').onclick = closeModal;
    document.querySelectorAll('[data-k]').forEach(el => el.onclick = async ev => {
      const item = list[+el.dataset.k];
      if (ev.target.dataset.del) { confirmModal('Apagar', `Apagar «${item.nome}»?`, async () => { await api.apagar(item); $('#btnAbrir').click(); }); return; }
      const full = await api.abrir(item); if (!full?.dados) { toast('Não foi possível abrir o circuito.', 'erro'); return; }
      loadCircuit(full.dados, { id: full.id, nome: full.nome }); closeModal(); toast(`«${full.nome}» aberto.`);
    });
  });
};

function loadCircuit(data, meta) {
  stopSimIfRunning(); st.circuit = Circuit.load(data); sch.setCircuit(st.circuit); st.circuito = meta || { id: null, nome: '' };
  select(null); changed(); st.schFitted = false;
}

// ------------------------------------------------------------------ arranque
(async function init() {
  renderPalette(); renderOptions(); renderProps(); renderLessons(); updateMarkers(); drawScope();
  const saved = store.get('cl_atual', null);
  if (saved?.parts?.length) loadCircuit(saved, saved.circuito); else { bench.sync([]); sch.render(); }
  st.aluno = store.get('cl_aluno', null);
  if (st.aluno) { $('#alunoNome').textContent = st.aluno.nome; st.done = await api.progresso(st.aluno); renderLessons(); }
  else loginModal();
  window.__cl = { st, bench, sch }; // para testes
})();
