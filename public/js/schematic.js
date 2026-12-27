// Circuitos Lab — esquema elétrico gerado a partir da breadboard (SVG), com símbolos arrastáveis.
import { hole } from './board.js';
import { PARTS, PIN_NOMES, fmtR, fmtC, isBateria, BATERIAS } from './parts.js';

const NS = 'http://www.w3.org/2000/svg';
const INK = '#e9e6de', WIRE = '#d9ad55', GRID = 20;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// ---------------------------------------------------------------- símbolos
// Cada símbolo: pinos em coordenadas locais (múltiplos de 10) + desenho SVG local.
const zig = (x0, x1) => { let d = `M${x0},0`; const n = 6, w = (x1 - x0) / n; for (let k = 0; k < n; k++) d += ` L${x0 + w * (k + 0.5)},${k % 2 ? 7 : -7}`; return d + ` L${x1},0`; };
const arrows = (x, y, out = true) => [0, 9].map(o => out
  ? `<path d="M${x + o},${y} l8,-8 m-5,0 l5,0 l0,5" stroke="${INK}" fill="none" stroke-width="1.6"/>`
  : `<path d="M${x + o + 8},${y - 8} l-8,8 m0,-5 l0,5 l5,0" stroke="#5fb0ff" fill="none" stroke-width="1.6"/>`).join('');

function block(n, names, label, w = 80) { // integrado genérico (pinos como no DIP: 1..n/2 à esquerda, n..n/2+1 à direita)
  const half = n / 2, h = half * 20 + 10, pins = [];
  for (let k = 0; k < half; k++) pins[k] = { x: -w / 2 - 20, y: -h / 2 + 15 + k * 20 };
  for (let k = 0; k < half; k++) pins[n - 1 - k] = { x: w / 2 + 20, y: -h / 2 + 15 + k * 20 };
  let s = `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="3" fill="#15171b" stroke="${INK}" stroke-width="2"/>`;
  s += `<path d="M-8,${-h / 2} a8,8 0 0 0 16,0" fill="none" stroke="${INK}" stroke-width="1.5"/>`;
  s += `<text x="0" y="4" text-anchor="middle" class="sym-ic">${esc(label)}</text>`;
  pins.forEach((p, k) => {
    const left = p.x < 0, nm = (names?.[k] || '').replace(/^\d+\s*/, '');
    s += `<line x1="${p.x}" y1="${p.y}" x2="${left ? -w / 2 : w / 2}" y2="${p.y}" stroke="${INK}" stroke-width="2"/>`;
    s += `<text x="${left ? -w / 2 - 4 : w / 2 + 4}" y="${p.y - 3}" text-anchor="${left ? 'end' : 'start'}" class="sym-pn">${k + 1}</text>`;
    s += `<text x="${left ? -w / 2 + 4 : w / 2 - 4}" y="${p.y + 4}" text-anchor="${left ? 'start' : 'end'}" class="sym-pin">${esc(nm)}</text>`;
  });
  return { pins, svg: s, w: w + 40, h };
}

function symbol(part) {
  const p = part.params, L = '<line x1="-30" y1="0" x2="-15" y2="0"/><line x1="15" y1="0" x2="30" y2="0"/>';
  const two = [{ x: -30, y: 0 }, { x: 30, y: 0 }];
  switch (part.tipo) {
    case 'resistencia': return { pins: two, svg: `<path d="M-30,0 L-18,0 ${zig(-18, 18).slice(8)} L30,0" fill="none"/>`, label: fmtR(p.r) };
    case 'ldr': return { pins: two, svg: `<circle r="17" fill="none"/><path d="M-30,0 L-13,0 ${zig(-13, 13).slice(8)} L30,0" fill="none"/>${arrows(-22, -20, false)}`, label: 'LDR' };
    case 'ntc': return { pins: two, svg: `<rect x="-15" y="-7" width="30" height="14" fill="none"/>${L}<path d="M-18,12 L-8,12 L14,-14" fill="none"/><text x="18" y="-12" class="sym-lb">t°</text>`, label: 'NTC 10K' };
    case 'pot': return { pins: [{ x: -30, y: 0 }, { x: 0, y: -30 }, { x: 30, y: 0 }], svg: `<path d="M-30,0 L-18,0 ${zig(-18, 18).slice(8)} L30,0" fill="none"/><path d="M0,-30 L0,-10 M-4,-15 L0,-9 L4,-15" fill="none"/>`, label: '10K' };
    case 'led': case 'diodo': return { pins: two, svg: `${L}<path class="led-fill" d="M-15,-11 L-15,11 L11,0 Z"/><line x1="11" y1="-11" x2="11" y2="11"/>${part.tipo === 'led' ? arrows(0, -14) : ''}`, label: part.tipo === 'led' ? `LED ${p.cor}` : '1N4007' };
    case 'eletrolitico': return { pins: two, svg: `${L.replace('-15', '-4').replace('15', '6')}<line x1="-4" y1="-13" x2="-4" y2="13"/><path d="M8,-13 Q2,0 8,13" fill="none"/><text x="-16" y="-10" class="sym-lb">+</text>`, label: fmtC(p.c) };
    case 'ceramico': return { pins: two, svg: `<line x1="-30" y1="0" x2="-4" y2="0"/><line x1="4" y1="0" x2="30" y2="0"/><line x1="-4" y1="-13" x2="-4" y2="13"/><line x1="4" y1="-13" x2="4" y2="13"/>`, label: fmtC(p.c) };
    case 'botao': return { pins: two, svg: `<line x1="-30" y1="0" x2="-14" y2="0"/><line x1="14" y1="0" x2="30" y2="0"/><circle cx="-14" cy="0" r="2.5"/><circle cx="14" cy="0" r="2.5"/><line class="sw" x1="-16" y1="${p.fechado ? -3 : -10}" x2="16" y2="${p.fechado ? -3 : -10}"/><line x1="0" y1="${p.fechado ? -3 : -10}" x2="0" y2="-20"/><line x1="-6" y1="-20" x2="6" y2="-20"/>`, label: 'Botão' };
    case 'interruptor': return { pins: two, svg: `<line x1="-30" y1="0" x2="-14" y2="0"/><line x1="14" y1="0" x2="30" y2="0"/><circle cx="-14" cy="0" r="2.5"/><circle cx="14" cy="0" r="2.5"/><line x1="-14" y1="0" x2="14" y2="${p.fechado ? -2 : -14}"/>`, label: 'Interruptor' };
    case 'buzzer_a': case 'buzzer_p': return { pins: two, svg: `${L}<rect x="-15" y="-9" width="10" height="18" fill="none"/><path d="M-5,-9 L12,-18 L12,18 L-5,9" fill="none"/>${part.tipo === 'buzzer_a' ? '<text x="-24" y="-8" class="sym-lb">+</text>' : ''}`, label: part.tipo === 'buzzer_a' ? 'Buzzer ativo' : 'Buzzer passivo' };
    case 'motor': return { pins: two, svg: `${L}<circle r="15" fill="none"/><text x="0" y="6" text-anchor="middle" class="sym-ic">M</text>`, label: 'Motor DC' };
    case 'pilha9v': case 'pilhasAA': case 'pilha1AA': case 'cr2032': case 'liion': case 'pilhas3AA': case 'usb5v': case 'pilhas4AA': case 'bat12v': case 'fonte': {
      const v = part.tipo === 'fonte' ? `${p.vTop}V` : `${String(BATERIAS[part.tipo].v).replace('.', ',')}V`;
      return { pins: [{ x: 0, y: -30 }, { x: 0, y: 30 }], svg: `<line x1="0" y1="-30" x2="0" y2="-6"/><line x1="0" y1="6" x2="0" y2="30"/><line x1="-16" y1="-6" x2="16" y2="-6"/><line x1="-9" y1="0" x2="9" y2="0" stroke-width="4"/><line x1="-16" y1="6" x2="16" y2="6"/><line x1="-9" y1="12" x2="9" y2="12" stroke-width="4"/><text x="10" y="-12" class="sym-lb">+</text>`, label: part.tipo === 'fonte' ? `HW-131 ${v}` : `Pilha ${v}`, power: true };
    }
    case 'npn': return { pins: [{ x: 10, y: 30 }, { x: -30, y: 0 }, { x: 10, y: -30 }], svg: `<circle cx="2" cy="0" r="19" fill="none"/><line x1="-30" y1="0" x2="-8" y2="0"/><line x1="-8" y1="-12" x2="-8" y2="12" stroke-width="3"/><path d="M-8,-5 L10,-17 L10,-30 M-8,5 L10,17 L10,30" fill="none"/><path d="M2,15 L10,17 L5,10" fill="none"/>`, label: 'PN2222' };
    case 'l7805': return { pins: [{ x: -50, y: 0 }, { x: 0, y: 40 }, { x: 50, y: 0 }], svg: `<rect x="-30" y="-20" width="60" height="40" rx="3" fill="#15171b"/><line x1="-50" y1="0" x2="-30" y2="0"/><line x1="30" y1="0" x2="50" y2="0"/><line x1="0" y1="20" x2="0" y2="40"/><text x="0" y="-4" text-anchor="middle" class="sym-ic">7805</text><text x="-26" y="12" class="sym-pin">IN</text><text x="26" y="12" text-anchor="end" class="sym-pin">OUT</text>`, label: 'Regulador 5V', h: 40 };
    case 'rgb': { const b = block(4, ['R', '−', 'G', 'B'], 'RGB', 50); return { ...b, label: 'LED RGB' }; }
    case 'rele': { const b = block(6, ['Bob+', 'Bob−', 'COM', 'NF', 'NA', ''], 'RELÉ', 70); b.pins = [b.pins[0], b.pins[1], b.pins[2], b.pins[4], b.pins[3]]; return { ...b, label: 'Relé 5V' }; }
    default: {
      const def = PARTS[part.tipo]; if (def?.modo !== 'dip') return { pins: part.pins.map((_, k) => ({ x: k * 20, y: 0 })), svg: '', label: part.tipo };
      const lab = { ne555: 'NE555', hc595: '74HC595', cd4017: 'CD4017', opto: '4N35', display7: '7 SEG', hc08: '7408 AND', hc32: '7432 OR', hc04: '7404 NOT', hc00: '7400 NAND', hc86: '7486 XOR', hc02: '7402 NOR', hc10: '7410 NAND3', hc11: '7411 AND3', hc27: '7427 NOR3', hc14: '7414 NOT', hc74: '7474 FF-D', hc20: '7420 NAND4', hc21: '7421 AND4', hc30: '7430 NAND8', hc7266: '7266 XNOR', hc07: '7407 BUF', hc90: '7490', hc93: '7493', hc107: '74107 JK', hc164: '74164', hc138: '74138', hc47: '7447', cd4511: 'CD4511', lm358: 'LM358', uln2003: 'ULN2003' }[part.tipo] || part.tipo.toUpperCase();
      return { ...block(def.pinos, PIN_NOMES[part.tipo], lab, def.pinos >= 16 ? 90 : 80), label: '' };
    }
  }
}

function rotate(pt, r) { const a = r * Math.PI / 180, c = Math.round(Math.cos(a)), s = Math.round(Math.sin(a)); return { x: pt.x * c - pt.y * s, y: pt.x * s + pt.y * c }; }
const snap = v => Math.round(v / GRID) * GRID;

/** Disposição inicial: segue a posição na breadboard. */
export function defaultLayout(part, k) {
  const hs = part.pins.map(hole); const x = hs.reduce((s, h) => s + h.x, 0) / hs.length, z = hs.reduce((s, h) => s + h.z, 0) / hs.length;
  if (part.tipo === 'fonte') return { x: -620, y: 0, r: 0 };
  return { x: snap(x * 30), y: snap(z * 42 + (k % 3) * 20), r: part.tipo === 'resistencia' && part.pins.every(h => hole(h).rail === null && hole(h).col === hole(part.pins[0]).col) ? 90 : 0 };
}

// ---------------------------------------------------------------- vista
export class Schematic {
  constructor(svg, { onSelect, onChange } = {}) {
    this.svg = svg; this.onSelect = onSelect; this.onChange = onChange;
    this.view = { x: -700, y: -380, w: 1400, h: 760 };
    this.showV = true;
    this._bind();
  }

  _bind() {
    const s = this.svg; let drag = null;
    const pt = ev => { const r = s.getBoundingClientRect(); return { x: this.view.x + (ev.clientX - r.left) / r.width * this.view.w, y: this.view.y + (ev.clientY - r.top) / r.height * this.view.h }; };
    s.addEventListener('pointerdown', ev => {
      const g = ev.target.closest('[data-part]'); const p = pt(ev);
      if (g) { const id = g.dataset.part; const lay = this.circuit.layout[id]; drag = { id, dx: p.x - lay.x, dy: p.y - lay.y, moved: false }; this.onSelect?.(id); }
      else { drag = { pan: true, sx: ev.clientX, sy: ev.clientY, v0: { ...this.view } }; this.onSelect?.(null); }
      s.setPointerCapture(ev.pointerId);
    });
    s.addEventListener('pointermove', ev => {
      if (!drag) return;
      if (drag.pan) { const r = s.getBoundingClientRect(); this.view.x = drag.v0.x - (ev.clientX - drag.sx) / r.width * this.view.w; this.view.y = drag.v0.y - (ev.clientY - drag.sy) / r.height * this.view.h; this._applyView(); return; }
      const p = pt(ev), lay = this.circuit.layout[drag.id]; const nx = snap(p.x - drag.dx), ny = snap(p.y - drag.dy);
      if (nx !== lay.x || ny !== lay.y) { lay.x = nx; lay.y = ny; drag.moved = true; this.render(); }
    });
    s.addEventListener('pointerup', () => { if (drag?.moved) this.onChange?.(); drag = null; });
    s.addEventListener('dblclick', ev => { const g = ev.target.closest('[data-part]'); if (g) this.rotate(g.dataset.part); });
    s.addEventListener('wheel', ev => { ev.preventDefault(); const p = pt(ev), f = ev.deltaY > 0 ? 1.12 : 1 / 1.12;
      this.view.x = p.x - (p.x - this.view.x) * f; this.view.y = p.y - (p.y - this.view.y) * f; this.view.w *= f; this.view.h *= f; this._applyView(); }, { passive: false });
  }

  _applyView() { this.svg.setAttribute('viewBox', `${this.view.x} ${this.view.y} ${this.view.w} ${this.view.h}`); }
  zoom(f) { const cx = this.view.x + this.view.w / 2, cy = this.view.y + this.view.h / 2; this.view.w *= f; this.view.h *= f; this.view.x = cx - this.view.w / 2; this.view.y = cy - this.view.h / 2; this._applyView(); }

  rotate(id) { const lay = this.circuit.layout[id]; if (!lay) return; lay.r = (lay.r + 90) % 360; this.render(); this.onChange?.(); }

  fit() {
    const pts = Object.values(this.circuit.layout); if (!pts.length) return;
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y), r = this.svg.getBoundingClientRect(), asp = (r.width || 1400) / (r.height || 760);
    let w = Math.max(...xs) - Math.min(...xs) + 360, h = Math.max(...ys) - Math.min(...ys) + 300;
    if (w / h > asp) h = w / asp; else w = h * asp;
    this.view = { x: (Math.max(...xs) + Math.min(...xs)) / 2 - w / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2 - h / 2, w, h }; this._applyView();
  }

  setCircuit(circuit) { this.circuit = circuit; circuit.layout ||= {}; }

  /** Desenha o esquema. result = resultado da simulação (opcional). */
  render(result = this.lastResult, selected = this.selected) {
    this.lastResult = result; this.selected = selected;
    const c = this.circuit; if (!c) return;
    c.parts.forEach((p, k) => { if (!c.layout[p.id]) c.layout[p.id] = defaultLayout(p, k); });
    for (const id of Object.keys(c.layout)) if (!c.get(id)) delete c.layout[id];
    const net = c.resolver();
    // redes de alimentação
    const vcc = new Map(), gnd = new Set();
    for (const p of c.parts) {
      if (p.tipo === 'fonte') { vcc.set(net(p.pins[0]), `+${p.params.vTop}V`); vcc.set(net(p.pins[3]), `+${p.params.vBot}V`); gnd.add(net(p.pins[1])); }
      if (isBateria(p.tipo)) { vcc.set(net(p.pins[0]), `+${String(BATERIAS[p.tipo].v).replace('.', ',')}V`); gnd.add(net(p.pins[1])); }
    }
    const pinsByNet = new Map(); let body = '';
    for (const p of c.parts) {
      if (p.tipo === 'jumper' || p.tipo === 'crocodilo') continue;
      const sym = symbol(p), lay = c.layout[p.id], r = result?.parts?.[p.id];
      const pos = sym.pins.map(q => { const t = rotate(q, lay.r); return { x: lay.x + t.x, y: lay.y + t.y, dx: t.x, dy: t.y }; });
      p.pins.forEach((h, k) => { if (!pos[k] || sym.power) return; const n = net(h); if (!pinsByNet.has(n)) pinsByNet.set(n, []); pinsByNet.get(n).push(pos[k]); });
      let fill = 'none';
      if (p.tipo === 'led' && r?.brilho > 0.02) fill = ({ vermelho: '#ff3b2f', amarelo: '#ffd21f', verde: '#3bff5a', azul: '#3f7bff', branco: '#ffffff' })[p.params.cor];
      const burnt = r?.estado === 'queimado' || p.params.queimado;
      const label = p.tipo === 'led' ? `${p.id.split('-')[0].toUpperCase().slice(0, 1)}${p.id.split('-').pop()}` : null;
      const ref = refOf(p);
      body += `<g data-part="${p.id}" class="sym${selected === p.id ? ' sel' : ''}${burnt ? ' burnt' : ''}" transform="translate(${lay.x},${lay.y})">`;
      body += `<rect class="hit" x="-45" y="-40" width="90" height="80" fill="transparent" stroke="none"/>`;
      body += `<g transform="rotate(${lay.r})" style="--led:${fill}">${sym.svg}</g>`;
      const ly = (lay.r % 180 === 0) ? (sym.h ? -sym.h / 2 - 10 : -24) : 0, lx = (lay.r % 180 === 0) ? 0 : 30;
      body += `<text x="${lx}" y="${ly}" text-anchor="${lx ? 'start' : 'middle'}" class="sym-ref">${esc(ref)}</text>`;
      if (sym.label) body += `<text x="${lx}" y="${(lay.r % 180 === 0) ? (sym.h ? sym.h / 2 + 18 : 30) : 14}" text-anchor="${lx ? 'start' : 'middle'}" class="sym-val">${esc(sym.label)}${burnt ? ' ✖' : ''}</text>`;
      body += '</g>';
      if (p.tipo === 'fonte' || sym.power) { // + para cima, − para baixo
        const [pp, pn] = [pos[0], pos[1]];
        body += powerFlag(pp, vcc.get(net(p.pins[0])) || '+') + groundFlag(pn);
      }
    }
    // ligações
    let wires = '', flags = '', dots = '';
    for (const [n, pts] of pinsByNet) {
      if (vcc.has(n)) { pts.forEach(q => { flags += stub(q) + powerFlag(tip(q), vcc.get(n)); }); continue; }
      if (gnd.has(n)) { pts.forEach(q => { flags += stub(q) + groundFlag(tip(q)); }); continue; }
      if (pts.length === 1) { dots += `<circle cx="${pts[0].x}" cy="${pts[0].y}" r="5" class="open"><title>Pino sem ligação</title></circle>`; continue; }
      // árvore mínima com troços ortogonais
      const done = [pts[0]], rest = pts.slice(1);
      while (rest.length) {
        let best = null; for (const a of done) for (const b of rest) { const d = Math.abs(a.x - b.x) + Math.abs(a.y - b.y); if (!best || d < best.d) best = { a, b, d }; }
        const { a, b } = best; wires += `<path d="M${a.x},${a.y} L${b.x},${a.y} L${b.x},${b.y}" class="wire"/>`;
        done.push(b); rest.splice(rest.indexOf(b), 1);
      }
      if (pts.length >= 3) pts.forEach(q => { dots += `<circle cx="${q.x}" cy="${q.y}" r="3.5" fill="${WIRE}"/>`; });
      if (this.showV && result) { const v = netVoltage(result, n); if (v != null) { const q = pts[0]; flags += `<text x="${q.x + 6}" y="${q.y - 6}" class="vtag">${v.toFixed(2)}V</text>`; } }
    }
    const empty = c.parts.length ? '' : `<text x="0" y="0" text-anchor="middle" class="sym-val" style="font-size:18px">Monte um circuito na breadboard — o esquema aparece aqui.</text>`;
    this.svg.innerHTML = `<style>${SCH_CSS}</style><defs><pattern id="grid" width="${GRID}" height="${GRID}" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="#2b2f36"/></pattern></defs>
      <rect x="-5000" y="-5000" width="10000" height="10000" fill="url(#grid)"/>${wires}<g class="symbols">${body}</g>${flags}${dots}${empty}`;
    this._applyView();
  }

  /** SVG autónomo para exportar. */
  exportSVG() {
    const clone = this.svg.cloneNode(true); clone.setAttribute('xmlns', NS);
        clone.querySelector('rect[fill="url(#grid)"]')?.setAttribute('fill', '#0f1114');
    return new XMLSerializer().serializeToString(clone);
  }
}

const stub = q => { const L = Math.hypot(q.dx, q.dy) || 1; return `<line x1="${q.x}" y1="${q.y}" x2="${tip(q).x}" y2="${tip(q).y}" class="wire"/>`; };
const tip = q => { const L = Math.hypot(q.dx, q.dy) || 1; return { x: q.x + q.dx / L * 20, y: q.y + q.dy / L * 20, dx: q.dx, dy: q.dy }; };
function powerFlag(q, txt) { return `<g class="pwr"><line x1="${q.x}" y1="${q.y}" x2="${q.x}" y2="${q.y - 14}"/><line x1="${q.x - 10}" y1="${q.y - 14}" x2="${q.x + 10}" y2="${q.y - 14}"/><text x="${q.x}" y="${q.y - 20}" text-anchor="middle">${esc(txt)}</text></g>`; }
function groundFlag(q) { return `<g class="gnd"><line x1="${q.x}" y1="${q.y}" x2="${q.x}" y2="${q.y + 12}"/><line x1="${q.x - 12}" y1="${q.y + 12}" x2="${q.x + 12}" y2="${q.y + 12}"/><line x1="${q.x - 7}" y1="${q.y + 17}" x2="${q.x + 7}" y2="${q.y + 17}"/><line x1="${q.x - 2}" y1="${q.y + 22}" x2="${q.x + 2}" y2="${q.y + 22}"/></g>`; }
function netVoltage(result, n) { return result?.nodeV?.[n]; }
const REF = { resistencia: 'R', ldr: 'LDR', ntc: 'TH', pot: 'RV', led: 'D', diodo: 'D', eletrolitico: 'C', ceramico: 'C', botao: 'S', interruptor: 'SW', buzzer_a: 'BZ', buzzer_p: 'BZ', motor: 'M', pilha9v: 'BT', pilhasAA: 'BT', pilha1AA: 'BT', cr2032: 'BT', liion: 'BT', pilhas3AA: 'BT', usb5v: 'J', pilhas4AA: 'BT', bat12v: 'BT', fonte: 'PS', npn: 'Q', rgb: 'D', rele: 'K', ne555: 'U', hc595: 'U', cd4017: 'U', hc74: 'U', cd4511: 'U', lm358: 'U', uln2003: 'U', l7805: 'U', hc02: 'U', hc10: 'U', hc11: 'U', hc27: 'U', hc14: 'U', cd4011: 'U', cd4001: 'U', cd4081: 'U', cd4071: 'U', cd4070: 'U', cd4069: 'U', hc08: 'U', hc32: 'U', hc04: 'U', hc00: 'U', hc86: 'U', hc20: 'U', hc21: 'U', hc30: 'U', hc7266: 'U', hc07: 'U', hc90: 'U', hc93: 'U', hc107: 'U', hc164: 'U', hc138: 'U', hc47: 'U', opto: 'U', display7: 'DS' };
function refOf(p) { return `${REF[p.tipo] || 'X'}${p.id.split('-').pop()}`; }

export const SCH_CSS = `
.sym line, .sym path, .sym rect, .sym circle { stroke: ${INK}; stroke-width: 2; stroke-linecap: round; }
.sym .hit { stroke: none; }
.sym .led-fill { fill: var(--led, none); }
.sym.sel line, .sym.sel path:not(.led-fill), .sym.sel circle { stroke: #f3d38a; }
.sym.burnt line, .sym.burnt path { stroke: #ff5a4f; }
.sym-ref { fill: #f3d38a; font: 600 12px 'Space Grotesk', Arial; }
.sym-val { fill: #b9b6ad; font: 500 11px 'Space Grotesk', Arial; }
.sym-lb { fill: ${INK}; font: 600 12px Arial; }
.sym-ic { fill: ${INK}; font: 700 13px 'JetBrains Mono', monospace; }
.sym-pin { fill: #b9b6ad; font: 500 9.5px 'JetBrains Mono', monospace; }
.sym-pn { fill: #8a877f; font: 500 9px 'JetBrains Mono', monospace; }
.wire { stroke: ${WIRE}; stroke-width: 2; fill: none; }
.pwr line, .gnd line { stroke: #ff7066; stroke-width: 2; }
.gnd line { stroke: #6fa8ff; }
.pwr text { fill: #ff7066; font: 700 11px 'JetBrains Mono', monospace; }
.open { fill: none; stroke: #ff9f43; stroke-width: 2; stroke-dasharray: 3 2; }
.vtag { fill: #49e07a; font: 600 10px 'JetBrains Mono', monospace; }
.sym { cursor: grab; }
`;

/** Diagrama de pinos de um integrado (estilo folha de dados), em SVG. */
export function pinoutSVG(tipo) {
  const def = PARTS[tipo]; const names = PIN_NOMES[tipo]; if (!def?.pinos || !names) return '';
  const DESC = { ne555: { 1: 'negativo', 2: 'disparo', 3: 'saída', 4: 'reset', 5: 'tensão de controlo', 6: 'limiar', 7: 'descarga', 8: 'positivo' },
    hc595: { 8: 'negativo', 9: 'saída série', 10: 'limpar (ativo a 0)', 11: 'relógio', 12: 'trinco', 13: 'ativar saídas (0)', 14: 'dados', 16: 'positivo' },
    cd4017: { 8: 'negativo', 12: 'saída de transporte', 13: 'inibir', 14: 'relógio', 15: 'reset', 16: 'positivo' },
    opto: { 1: 'LED +', 2: 'LED −', 4: 'fototransístor', 5: 'fototransístor', 6: 'base' } }[tipo] || {};
  const half = def.pinos / 2, rowH = 34, W = 560, bw = 120, bh = half * rowH + 20, x0 = W / 2 - bw / 2, y0 = 20;
  let s = `<svg viewBox="0 0 ${W} ${bh + 40}" xmlns="${NS}" class="pinout"><rect x="${x0}" y="${y0}" width="${bw}" height="${bh}" rx="4" fill="#fff" stroke="#111" stroke-width="3"/>`;
  s += `<path d="M${W / 2 - 16},${y0} a16,16 0 0 0 32,0" fill="#fff" stroke="#111" stroke-width="2.5"/>`;
  s += `<text x="${W / 2}" y="${y0 + bh / 2 + 8}" text-anchor="middle" font-size="22" font-weight="800" font-family="Arial">${esc(({ ne555: '555', hc595: '74HC595', cd4017: '4017', opto: '4N35', display7: '7-SEG', hc7266: '74HC7266' }[tipo] || tipo.replace('hc', '74').toUpperCase()) || '')}</text>`;
  for (let k = 0; k < def.pinos; k++) {
    const left = k < half, row = left ? k : def.pinos - 1 - k, y = y0 + 22 + row * rowH;
    const xp = left ? x0 : x0 + bw, dir = left ? -1 : 1;
    const nm = names[k].replace(/^\d+\s*/, ''), d = DESC[tipo]?.[k + 1];
    s += `<line x1="${xp}" y1="${y}" x2="${xp + dir * 34}" y2="${y}" stroke="#555" stroke-width="7" stroke-linecap="round"/>`;
    s += `<text x="${xp - dir * 10}" y="${y + 5}" text-anchor="${left ? 'start' : 'end'}" font-size="15" font-family="Arial">${k + 1}</text>`;
    s += `<text x="${xp + dir * 44}" y="${y + (d ? 0 : 5)}" text-anchor="${left ? 'end' : 'start'}" font-size="16" font-weight="700" font-family="Arial">${esc(nm)}</text>`;
    if (d) s += `<text x="${xp + dir * 44}" y="${y + 15}" text-anchor="${left ? 'end' : 'start'}" font-size="12" fill="#555" font-family="Arial">(${esc(d)})</text>`;
  }
  return s + '</svg>';
}
