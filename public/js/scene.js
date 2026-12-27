// Circuitos Lab — bancada 3D (Three.js): breadboard, peças, realces e estado da simulação.
import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { HOLES, BOARD, RAILS, RAIL_COLS, COLS, TIPO, hole, nearestHole } from './board.js';
import { resistorBands, fmtC } from './parts.js';
import { LED_CORES } from './sim.js';

const UP = new THREE.Vector3(0, 1, 0);
const JCORES = { vermelho: '#d8322a', preto: '#1c1c1e', azul: '#2a62d8', amarelo: '#e8c21f', verde: '#2aa84a', laranja: '#ee7a1f', branco: '#e8e8e8' };

// ------------------------------------------------------------ texturas utilitárias
function canvasTex(w, h, draw, { srgb = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function labelTex(lines, { w = 256, h = 128, bg = '#141416', fg = '#d8d8d8', size = 34, font = '600 {s}px "Space Grotesk", Arial' } = {}) {
  return canvasTex(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((ln, k) => { g.font = font.replace('{s}', k === 0 ? size : size * 0.62); g.fillText(ln, w / 2, h / 2 + (k - (lines.length - 1) / 2) * size * 1.05); });
  });
}
const glowTex = canvasTex(128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});

// ------------------------------------------------------------ materiais
const M = {
  metal: new THREE.MeshStandardMaterial({ color: 0xc9ccd2, metalness: 0.9, roughness: 0.28 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xd9b25a, metalness: 0.9, roughness: 0.3 }),
  black: new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.55 }),
  ic: new THREE.MeshStandardMaterial({ color: 0x1b1b1e, roughness: 0.7 }),
  pcb: new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.6 }),
  white: new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.5 }),
  ivory: new THREE.MeshStandardMaterial({ color: 0xece6d6, roughness: 0.6 }),
  blue: new THREE.MeshStandardMaterial({ color: 0x2f62c9, roughness: 0.45 }),
  relay: new THREE.MeshStandardMaterial({ color: 0x2457c5, roughness: 0.35 }),
  yellow: new THREE.MeshStandardMaterial({ color: 0xf0c419, roughness: 0.5 }),
  resistor: new THREE.MeshStandardMaterial({ color: 0x5a9be0, roughness: 0.45 }),
  ceramic: new THREE.MeshStandardMaterial({ color: 0xc7552a, roughness: 0.55 }),
  diode: new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.4 }),
  red: new THREE.MeshStandardMaterial({ color: 0xc8302a, roughness: 0.5 }),
};
const bandMat = new Map();
const matOf = (hex) => { if (!bandMat.has(hex)) bandMat.set(hex, new THREE.MeshStandardMaterial({ color: hex, roughness: 0.5 })); return bandMat.get(hex); };

// ------------------------------------------------------------ geometria auxiliar
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const hp = (id, y = 0) => { const h = hole(id); return V(h.x, y, h.z); };
function mesh(geo, mat, shadow = true) { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = true; return m; }
function wire(points, r = 0.055, mat = M.metal) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.0);
  return mesh(new THREE.TubeGeometry(curve, Math.max(24, points.length * 14), r, 8, false), mat);
}
function leg(a, top, r = 0.055, mat = M.metal) { return wire([V(a.x, -0.3, a.z), V(a.x, 0.05, a.z), top], r, mat); }
function box(w, h, d, mat) { return mesh(new THREE.BoxGeometry(w, h, d), mat); }
function cyl(rt, rb, h, mat, seg = 28) { return mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat); }
function topLabel(text, w, d, { bg = '#1b1b1e', fg = '#cfcfcf', size = 40, sub } = {}) {
  const tex = labelTex(sub ? [text, sub] : [text], { w: 512, h: Math.round(512 * d / w), bg, fg, size });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
  m.rotation.x = -Math.PI / 2; return m;
}

// ------------------------------------------------------------ construtores de peças
function twoPin(part) { const a = hp(part.pins[0]), b = hp(part.pins[1]); const u = b.clone().sub(a); const dist = u.length(); u.normalize(); return { a, b, u, dist, m: a.clone().add(b).multiplyScalar(0.5) }; }

function axial(part, bodyBuilder, len = 2.4, height = 0.9) {
  const g = new THREE.Group(); const { a, b, u, dist, m } = twoPin(part);
  const body = bodyBuilder();
  if (dist >= len + 0.6) {
    const c = V(m.x, height, m.z), e1 = c.clone().addScaledVector(u, -len / 2), e2 = c.clone().addScaledVector(u, len / 2);
    body.position.copy(c); body.quaternion.setFromUnitVectors(UP, u);
    g.add(body, wire([V(a.x, -0.3, a.z), V(a.x, height, a.z), e1]), wire([V(b.x, -0.3, b.z), V(b.x, height, b.z), e2]));
  } else { // em pé (como no kit)
    const top = height + len + 0.5;
    body.position.set(a.x, height + len / 2 + 0.2, a.z);
    g.add(body, wire([V(a.x, -0.3, a.z), V(a.x, height + 0.2, a.z)]),
      wire([V(a.x, height + len + 0.2, a.z), V(a.x, top, a.z), V(b.x, top, b.z), V(b.x, -0.3, b.z)]));
  }
  return g;
}

function resistorBody(r) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CapsuleGeometry(0.33, 1.75, 6, 18), M.resistor));
  resistorBands(r).forEach((hex, k) => { const band = cyl(0.345, 0.345, 0.17, matOf(hex), 22); band.position.y = -0.75 + k * 0.33 + (k === 4 ? 0.12 : 0); g.add(band); });
  return g;
}
function diodeBody() {
  const g = new THREE.Group(); g.add(cyl(0.3, 0.3, 1.7, M.diode)); const band = cyl(0.31, 0.31, 0.22, matOf('#cfcfcf')); band.position.y = 0.62; g.add(band); return g;
}

function vertical(part, bodyH, build, legH = 1.4, spread = 0.5) { // corpo vertical com duas pernas (LED, condensador, buzzer…)
  const g = new THREE.Group(); const { a, b, u, m } = twoPin(part);
  const base = V(m.x, legH, m.z), l1 = base.clone().addScaledVector(u, -spread / 2), l2 = base.clone().addScaledVector(u, spread / 2);
  g.add(wire([V(a.x, -0.3, a.z), V(a.x, 0.35, a.z), l1.clone().setY(legH - 0.3), l1]));
  g.add(wire([V(b.x, -0.3, b.z), V(b.x, 0.35, b.z), l2.clone().setY(legH - 0.3), l2]));
  const body = build(); body.position.copy(base); g.add(body);
  g.userData.u = u; g.userData.top = V(m.x, legH + bodyH, m.z); g.userData.mid = m;
  return g;
}

function ledBody(hex, r = 0.98) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: hex, transparent: true, opacity: 0.78, roughness: 0.18, metalness: 0, emissive: hex, emissiveIntensity: 0.04 });
  const rim = cyl(r + 0.1, r + 0.1, 0.25, mat); rim.position.y = 0.12;
  const bodyC = cyl(r, r, 1.6, mat); bodyC.position.y = 1.05;
  const dome = mesh(new THREE.SphereGeometry(r, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), mat); dome.position.y = 1.85;
  g.add(rim, bodyC, dome); g.userData.mat = mat; return g;
}

function glowSprite(hex) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: hex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
  s.scale.setScalar(0.01); return s;
}
function floorGlow(hex) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowTex, color: hex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.02; return m;
}

function capBody(c, h = 3.2, r = 1.0) {
  const tex = canvasTex(256, 128, (g, w, hh) => {
    g.fillStyle = '#121214'; g.fillRect(0, 0, w, hh); g.fillStyle = '#8b8f96'; g.fillRect(w * 0.7, 0, w * 0.16, hh);
    g.fillStyle = '#121214'; g.font = 'bold 40px Arial'; g.textAlign = 'center'; g.fillText('−', w * 0.78, hh * 0.55);
    g.fillStyle = '#d0d0d0'; g.font = 'bold 22px Arial'; g.save(); g.translate(w * 0.32, hh / 2); g.fillText(fmtC(c), 0, -6); g.fillText('50V', 0, 22); g.restore();
  });
  const g = new THREE.Group();
  const side = mesh(new THREE.CylinderGeometry(r, r, h, 32, 1, true), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 }));
  side.position.y = h / 2; const top = cyl(r * 0.98, r * 0.98, 0.05, M.metal); top.position.y = h;
  const bottom = cyl(r * 0.95, r * 0.95, 0.06, M.black); bottom.position.y = 0.02; g.add(side, top, bottom); return g;
}

function dipPins(part, g, h = 0.75) {
  for (const id of part.pins) {
    const p = hp(id), s = Math.sign(p.z) || 1;
    const hz = box(0.24, 0.08, 0.35, M.metal); hz.position.set(p.x, h, p.z - s * 0.17);
    const vt = box(0.24, h + 0.35, 0.08, M.metal); vt.position.set(p.x, (h - 0.35) / 2, p.z);
    g.add(hz, vt);
  }
}
function dipBody(part, label, sub) {
  const g = new THREE.Group(); const xs = part.pins.map(id => hole(id).x); const x0 = Math.min(...xs), x1 = Math.max(...xs);
  const w = x1 - x0 + 0.8, cx = (x0 + x1) / 2;
  const body = box(w, 0.75, 2.5, M.ic); body.position.set(cx, 0.85, 0); g.add(body);
  const lab = topLabel(label, w - 0.4, 1.6, { bg: '#1b1b1e', fg: '#b8b8b8', size: 120 * 1.6 / Math.max(w, 3), sub }); lab.position.set(cx + 0.2, 1.231, 0); g.add(lab);
  const p1x = hole(part.pins[0]).x; // pino 1 na ponta esquerda: entalhe + ponto
  const notch = mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.02, 20, 1, false, 0, Math.PI), M.black); notch.position.set(p1x - 0.4, 1.235, 0); notch.rotation.y = -Math.PI / 2; g.add(notch);
  const dot = cyl(0.13, 0.13, 0.02, matOf('#333336')); dot.position.set(p1x, 1.235, -0.8); g.add(dot);
  dipPins(part, g); return g;
}

function offboard(part, buildBody, termOffsets) { // pilhas e motor: corpo fora da breadboard, fios até aos furos
  const g = new THREE.Group(); const { a, b, m } = twoPin(part);
  const side = m.z <= 0 ? -1 : 1; const pos = V(m.x, 0, side * (BOARD.depth / 2 + 5.2));
  const body = buildBody(side); body.position.copy(pos); g.add(body);
  [a, b].forEach((p, k) => {
    const t = pos.clone().add(termOffsets[k](side));
    const mid = p.clone().lerp(t, 0.5); mid.y = 3.2;
    g.add(mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(t, mid, V(p.x, 1.2, p.z)), 40, 0.15, 8), matOf(k === 0 ? '#d8322a' : '#1c1c1e')));
    const pin = cyl(0.3, 0.3, 1.3, M.black); pin.position.set(p.x, 0.65, p.z); g.add(pin);
  });
  g.userData.body = body; return g;
}

export function buildPart(part) {
  const p = part.params; let g;
  switch (part.tipo) {
    case 'jumper': {
      g = new THREE.Group(); const { a: a0, b: b0, dist } = twoPin(part); const col = JCORES[p.cor] || p.cor;
      const so = p.soltas || [], lift = (q, o, k) => so[k] ? V(q.x, 3.4, q.z + 0.5) : V(q.x, 0, q.z);
      const a = lift(a0, b0, 0), b = lift(b0, a0, 1);
      const h = 1.6 + Math.min(dist * 0.18, 5) + (so[0] || so[1] ? 2 : 0);
      const c1 = V(a.x, h + 0.4, a.z).lerp(V(b.x, h, b.z), 0.2), c2 = V(b.x, h + 0.4, b.z).lerp(V(a.x, h, a.z), 0.2);
      const curve = new THREE.CubicBezierCurve3(V(a.x, a.y + 1.45, a.z), c1, c2, V(b.x, b.y + 1.45, b.z));
      g.add(mesh(new THREE.TubeGeometry(curve, 48, 0.17, 10), matOf(col)));
      for (const q of [a, b]) { const hs = cyl(0.3, 0.27, 1.3, M.black); hs.position.set(q.x, q.y + 0.75, q.z); g.add(hs); const pin = cyl(0.07, 0.07, 0.6, M.metal); pin.position.set(q.x, q.y - 0.1, q.z); g.add(pin); }
      break;
    }
    case 'crocodilo': {
      g = new THREE.Group(); const { a: a0, b: b0, dist } = twoPin(part); const col = JCORES[p.cor] || p.cor;
      const so = p.soltas || [], lift = (q, o, k) => so[k] ? V(q.x, 3.6, q.z + 0.6) : V(q.x, 0, q.z);
      const a = lift(a0, b0, 0), b = lift(b0, a0, 1);
      const h = 3 + Math.min(dist * 0.2, 6) + (so[0] || so[1] ? 2 : 0), ya = 1.9;
      const curve = new THREE.CubicBezierCurve3(V(a.x, a.y + ya + 1.6, a.z), V(a.x, h + 1, a.z).lerp(V(b.x, h, b.z), 0.15), V(b.x, h + 1, b.z).lerp(V(a.x, h, a.z), 0.15), V(b.x, b.y + ya + 1.6, b.z));
      g.add(mesh(new THREE.TubeGeometry(curve, 60, 0.2, 10), matOf(col)));
      [a, b].forEach((q, k) => {
        const open = so[k] ? 0.25 : 0;
        const sleeve = cyl(0.42, 0.62, 2.0, matOf(col)); sleeve.position.set(q.x, q.y + ya + 1.2, q.z); g.add(sleeve);
        const j1 = box(0.5, 0.18, 1.5, M.metal); j1.position.set(q.x, q.y + ya - 0.1, q.z + 0.12); j1.rotation.x = 0.35 + open; g.add(j1);
        const j2 = box(0.5, 0.18, 1.5, M.metal); j2.position.set(q.x, q.y + ya - 0.1, q.z - 0.12); j2.rotation.x = -0.35 - open; g.add(j2);
        if (!so[k]) { const leg = cyl(0.06, 0.06, 2.2, M.metal); leg.position.set(q.x, 0.8, q.z); g.add(leg); }
      });
      break;
    }
    case 'hc08': case 'hc32': case 'hc04': case 'hc00': case 'hc86': case 'hc14': case 'hc02': case 'hc10': case 'hc11': case 'hc27': case 'hc74': case 'hc20': case 'hc21': case 'hc30': case 'hc7266': case 'hc07': case 'hc107': case 'hc164': case 'hc138':
      g = dipBody(part, part.tipo.replace('hc', '74HC'), 'TI'); break;
    case 'hc90': case 'hc93': case 'hc47': g = dipBody(part, part.tipo.replace('hc', 'SN74LS'), 'TI'); break;
    case 'cd4011': case 'cd4001': case 'cd4081': case 'cd4071': case 'cd4070': case 'cd4069': case 'cd4511': g = dipBody(part, `${part.tipo.toUpperCase()}BE`); break;
    case 'lm358': g = dipBody(part, 'LM358P'); break;
    case 'uln2003': g = dipBody(part, 'ULN2003A'); break;
    case 'l7805': {
      g = new THREE.Group(); const pts = part.pins.map(id => hp(id));
      pts.forEach(q => g.add(wire([V(q.x, -0.3, q.z), V(q.x, 1.2, q.z)], 0.09)));
      const body = box(3.9, 3.4, 1.7, M.black); body.position.set(pts[1].x, 2.9, pts[1].z); g.add(body);
      const tab = box(3.9, 2.4, 0.5, M.metal); tab.position.set(pts[1].x, 5.8, pts[1].z - 0.6); g.add(tab);
      const holeT = cyl(0.5, 0.5, 0.55, M.black); holeT.rotation.x = Math.PI / 2; holeT.position.set(pts[1].x, 6.1, pts[1].z - 0.6); g.add(holeT);
      const lab = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.8), new THREE.MeshStandardMaterial({ map: labelTex(['L7805', 'CV'], { w: 256, h: 128, bg: '#18181a', fg: '#ccc', size: 50 }) }));
      lab.position.set(pts[1].x, 3.0, pts[1].z + 0.86); g.add(lab); break;
    }
    case 'resistencia': g = axial(part, () => resistorBody(p.r)); break;
    case 'diodo': g = axial(part, diodeBody, 1.7, 0.8); break;
    case 'led': {
      const hex = (LED_CORES[p.cor] || LED_CORES.verde).hex;
      g = vertical(part, 2.9, () => ledBody(hex), 1.6);
      const body = g.children[2]; g.userData.ledMat = body.userData.mat; g.userData.hex = hex;
      const glow = glowSprite(hex); glow.position.copy(g.userData.top); g.add(glow); g.userData.glow = glow;
      const fg = floorGlow(hex); fg.position.x = g.userData.mid.x; fg.position.z = g.userData.mid.z; g.add(fg); g.userData.floor = fg;
      break;
    }
    case 'rgb': {
      g = new THREE.Group(); const pts = part.pins.map(id => hp(id)); const m = pts[0].clone().add(pts[3]).multiplyScalar(0.5);
      pts.forEach((q, k) => g.add(wire([V(q.x, -0.3, q.z), V(q.x, 0.3, q.z), V(m.x + (k - 1.5) * 0.3, 1.3, m.z), V(m.x + (k - 1.5) * 0.3, 1.6, m.z)])));
      const body = ledBody('#e8eef5'); body.position.set(m.x, 1.6, m.z); g.add(body);
      g.userData.ledMat = body.userData.mat; const glow = glowSprite('#ffffff'); glow.position.set(m.x, 4.4, m.z); g.add(glow); g.userData.glow = glow;
      const fg = floorGlow('#ffffff'); fg.position.set(m.x, 0.02, m.z); g.add(fg); g.userData.floor = fg; break;
    }
    case 'eletrolitico': {
      const big = p.c >= 50e-6;
      g = vertical(part, big ? 4.2 : 3.2, () => capBody(p.c, big ? 4.2 : 3.2, big ? 1.15 : 0.95), 0.9, 1.0);
      const body = g.children[2]; body.rotation.y = Math.atan2(g.userData.u.x, g.userData.u.z) - Math.PI / 2 - 0.9; break;
    }
    case 'ceramico': {
      g = vertical(part, 1.8, () => {
        const b = new THREE.Group(); const d = mesh(new THREE.SphereGeometry(0.85, 24, 16), M.ceramic); d.scale.set(1, 1, 0.38); d.position.y = 0.85; b.add(d);
        const lab = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.5), new THREE.MeshBasicMaterial({ map: labelTex([p.c >= 1e-9 ? '104' : '22'], { w: 128, h: 64, bg: '#c7552a', fg: '#2a1408', size: 44 }) }));
        lab.position.set(0, 0.9, 0.33); b.add(lab); return b;
      }, 1.2, 1.0);
      g.children[2].rotation.y = Math.atan2(g.userData.u.x, g.userData.u.z) - Math.PI / 2; break;
    }
    case 'ldr': case 'ntc': {
      g = vertical(part, 1.1, () => {
        const b = new THREE.Group();
        if (part.tipo === 'ldr') {
          const d = cyl(0.55, 0.55, 0.4, M.ivory); d.position.y = 0.25; b.add(d);
          const face = new THREE.Mesh(new THREE.CircleGeometry(0.5, 24), new THREE.MeshStandardMaterial({ map: canvasTex(128, 128, (c) => { c.fillStyle = '#e6c9a0'; c.fillRect(0, 0, 128, 128); c.strokeStyle = '#b0301d'; c.lineWidth = 9; c.beginPath(); for (let k = 0; k < 6; k++) { const y = 20 + k * 18; c.moveTo(k % 2 ? 110 : 18, y); c.lineTo(k % 2 ? 18 : 110, y); } c.stroke(); }) }));
          face.rotation.x = -Math.PI / 2; face.position.y = 0.46; b.add(face);
        } else { const d = mesh(new THREE.SphereGeometry(0.42, 18, 12), M.black); d.position.y = 0.4; b.add(d); }
        return b;
      }, 1.4, 0.5); break;
    }
    case 'pot': {
      g = new THREE.Group(); const pts = part.pins.map(id => hp(id));
      pts.forEach(q => g.add(wire([V(q.x, -0.3, q.z), V(q.x, 0.4, q.z)])));
      const body = box(3.8, 2.6, 1.9, M.blue); body.position.set(pts[1].x, 1.7, pts[1].z); g.add(body);
      const screw = cyl(0.42, 0.42, 0.3, M.gold); screw.rotation.z = Math.PI / 2; screw.position.set(pts[1].x + 1.95, 2.6, pts[1].z); g.add(screw);
      const slot = box(0.08, 0.6, 0.12, M.black); slot.position.set(pts[1].x + 2.11, 2.6, pts[1].z); slot.rotation.x = p.pos * Math.PI * 4; g.add(slot);
      const lab = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.2), new THREE.MeshBasicMaterial({ map: labelTex(['103'], { w: 256, h: 110, bg: '#2f62c9', fg: '#e8f0ff', size: 60 }) }));
      lab.position.set(pts[1].x - 0.3, 1.7, pts[1].z + 0.96); g.add(lab);
      const val = labelTex([`${Math.round(p.pos * 100)}%`], { w: 128, h: 64, bg: '#2f62c9', fg: '#fff', size: 40 });
      const top = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.7), new THREE.MeshBasicMaterial({ map: val })); top.rotation.x = -Math.PI / 2; top.position.set(pts[1].x - 0.5, 3.01, pts[1].z); g.add(top);
      break;
    }
    case 'npn': {
      g = new THREE.Group(); const pts = part.pins.map(id => hp(id));
      pts.forEach((q, k) => g.add(wire([V(q.x, -0.3, q.z), V(q.x, 0.4, q.z), V(pts[1].x + (k - 1) * 0.5, 1.6, q.z)])));
      const body = mesh(new THREE.CylinderGeometry(0.95, 0.95, 1.9, 28, 1, false, -Math.PI / 2, Math.PI), M.black); body.position.set(pts[1].x, 2.55, pts[1].z); g.add(body);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), new THREE.MeshStandardMaterial({ map: labelTex(['PN', '2222'], { w: 128, h: 128, bg: '#1a1a1c', fg: '#bbb', size: 40 }) }));
      face.position.set(pts[1].x, 2.55, pts[1].z + 0.001); g.add(face); break;
    }
    case 'botao': {
      g = new THREE.Group(); const { a, b, m } = twoPin(part);
      [a, b].forEach(q => g.add(wire([V(q.x, -0.3, q.z), V(q.x, 0.3, q.z), V(m.x + (q.x - m.x) * 0.3, 0.5, m.z + (q.z - m.z) * 0.3)], 0.07)));
      const bodyB = box(2.4, 1.0, 2.4, M.black); bodyB.position.set(m.x, 0.95, m.z); g.add(bodyB);
      const plate = box(2.3, 0.08, 2.3, M.metal); plate.position.set(m.x, 1.49, m.z); g.add(plate);
      const cap = cyl(0.62, 0.62, 0.7, matOf('#3c3c40')); cap.position.set(m.x, 1.85, m.z); g.add(cap); g.userData.cap = cap; break;
    }
    case 'interruptor': {
      g = new THREE.Group(); const { a, b, m, u } = twoPin(part);
      [a, b].forEach(q => g.add(wire([V(q.x, -0.3, q.z), V(q.x, 0.6, q.z)], 0.07)));
      const bodyS = box(3.4, 1.3, 1.4, M.blue); bodyS.position.set(m.x, 1.25, m.z); bodyS.rotation.y = -Math.atan2(u.z, u.x); g.add(bodyS);
      const lever = box(0.5, 0.9, 0.5, M.black); lever.position.set(m.x, 2.3, m.z); g.add(lever); g.userData.lever = lever; g.userData.u = u; g.userData.m = m; break;
    }
    case 'buzzer_a': case 'buzzer_p': {
      g = vertical(part, 2.0, () => {
        const b = new THREE.Group(); const c = cyl(1.15, 1.15, 1.9, M.black, 32); c.position.y = 0.95; b.add(c);
        const hole2 = cyl(0.22, 0.22, 0.02, matOf('#000')); hole2.position.y = 1.91; b.add(hole2);
        if (part.tipo === 'buzzer_a') { const st = topLabel('+', 0.6, 0.6, { bg: '#18181a', fg: '#fff', size: 120 }); st.position.set(0.6, 1.915, 0); b.add(st); }
        else { const gb = cyl(1.0, 1.0, 0.05, matOf('#1f6b33')); gb.position.y = 0.02; b.add(gb); }
        return b;
      }, 0.8, 1.0); g.userData.vib = g.children[2]; break;
    }
    case 'opto': g = dipBody(part, '4N35'); g.children[0].material = M.ivory; g.children[1].material.map = labelTex(['4N35'], { bg: '#ece6d6', fg: '#333', size: 120, w: 512, h: 260 }); break;
    case 'hc595': g = dipBody(part, '74HC595', 'SN · TI'); break;
    case 'ne555': g = dipBody(part, 'NE555P'); break;
    case 'cd4017': g = dipBody(part, 'CD4017BE'); break;
    case 'display7': {
      g = new THREE.Group(); const xs = part.pins.map(id => hole(id).x); const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
      const bodyD = box(5.0, 2.0, 7.4, M.black); bodyD.position.set(cx, 1.35, 0); g.add(bodyD); dipPins(part, g, 0.4);
      const face = topLabel('', 4.8, 7.2, { bg: '#262628' }); face.position.set(cx, 2.36, 0); g.add(face);
      const segs = {}, sm = () => new THREE.MeshStandardMaterial({ color: 0x3a1210, emissive: 0xff2a1f, emissiveIntensity: 0, roughness: 0.4 });
      const H = (n, x, z) => { const s = box(2.2, 0.06, 0.45, sm()); s.position.set(cx + x, 2.4, z); g.add(s); segs[n] = s; };
      const Vt = (n, x, z) => { const s = box(0.45, 0.06, 2.4, sm()); s.position.set(cx + x, 2.4, z); g.add(s); segs[n] = s; };
      H('a', 0, -2.9); Vt('b', 1.3, -1.5); Vt('c', 1.3, 1.5); H('d', 0, 2.9); Vt('e', -1.3, 1.5); Vt('f', -1.3, -1.5); H('g', 0, 0);
      const dp = cyl(0.25, 0.25, 0.06, sm()); dp.position.set(cx + 2.0, 2.4, 3.0); g.add(dp); segs.dp = dp; g.userData.segs = segs; break;
    }
    case 'rele': {
      g = new THREE.Group(); const pts = part.pins.map(id => hp(id)); const cx = (pts[0].x + pts[4].x) / 2;
      pts.forEach(q => g.add(wire([V(q.x, -0.3, q.z), V(q.x, 0.6, q.z)], 0.08)));
      const body = box(6.2, 5.8, 6.0, M.relay); body.position.set(cx, 3.5, pts[0].z + 2.2); g.add(body);
      const lab = topLabel('SRD-05VDC-SL-C', 5.8, 5.6, { bg: '#2457c5', fg: '#e9f0ff', size: 54, sub: '10A 250VAC  ·  10A 30VDC' }); lab.position.set(cx, 6.41, pts[0].z + 2.2); g.add(lab);
      const ind = cyl(0.3, 0.3, 0.1, new THREE.MeshStandardMaterial({ color: 0x401010, emissive: 0xff3020, emissiveIntensity: 0 })); ind.position.set(cx + 2.4, 6.45, pts[0].z + 4.6); g.add(ind); g.userData.ind = ind; break;
    }
    case 'pilha9v':
      g = offboard(part, () => {
        const b = new THREE.Group(); const c = box(6.6, 4.4, 2.6, matOf('#1d1d20')); c.position.y = 2.2; b.add(c);
        const lab = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 4.2), new THREE.MeshStandardMaterial({ map: labelTex(['9V'], { w: 256, h: 168, bg: '#d9ad55', fg: '#141414', size: 80 }) })); lab.position.set(0, 2.2, 1.31); b.add(lab);
        const cap = box(2.4, 0.8, 1.6, M.black); cap.position.set(0, 4.8, 0); b.add(cap); return b;
      }, [() => V(-0.6, 5.2, 0), () => V(0.6, 5.2, 0)]); break;
    case 'pilhasAA':
      g = offboard(part, () => {
        const b = new THREE.Group(); const h = box(8.0, 1.2, 5.0, M.black); h.position.y = 0.6; b.add(h);
        [-1.2, 1.2].forEach((z, k) => { const cell = cyl(1.0, 1.0, 7.0, matOf(k ? '#c83a20' : '#2b2b2f')); cell.rotation.z = Math.PI / 2; cell.position.set(0, 1.5, z); b.add(cell); });
        return b;
      }, [() => V(4.0, 1.2, -1.2), () => V(4.0, 1.2, 1.2)]); break;
    case 'pilha1AA': case 'liion':
      g = offboard(part, () => { const b = new THREE.Group(); const liion = part.tipo === 'liion';
        const cell = cyl(1.0, 1.0, liion ? 6.5 : 5.0, matOf(liion ? '#2a6fd6' : '#c83a20')); cell.rotation.z = Math.PI / 2; cell.position.y = 1.05; b.add(cell);
        const tip = cyl(0.35, 0.35, 0.3, M.metal); tip.rotation.z = Math.PI / 2; tip.position.set(liion ? 3.4 : 2.65, 1.05, 0); b.add(tip);
        const lab = topLabel(liion ? '18650 3,7V' : 'AA 1,5V', liion ? 5 : 3.8, 1.2, { bg: liion ? '#2a6fd6' : '#c83a20', fg: '#fff', size: 60 }); lab.position.set(0, 2.07, 0); b.add(lab); return b;
      }, [() => V((part.tipo === 'liion') ? 3.5 : 2.8, 1.05, 0), () => V((part.tipo === 'liion') ? -3.4 : -2.6, 1.05, 0)]); break;
    case 'cr2032':
      g = offboard(part, () => { const b = new THREE.Group(); const coin = cyl(2.0, 2.0, 0.32, M.metal, 40); coin.position.y = 0.3; b.add(coin);
        const lab = topLabel('CR2032 3V', 3.0, 1.0, { bg: '#c9ccd2', fg: '#222', size: 60 }); lab.position.set(0, 0.47, 0); b.add(lab); return b;
      }, [() => V(0, 0.5, -0.6), () => V(0, 0.1, 0.6)]); break;
    case 'pilhas3AA': case 'pilhas4AA': {
      const n = part.tipo === 'pilhas3AA' ? 3 : 4;
      g = offboard(part, () => { const b = new THREE.Group(); const h = box(8.0, 1.2, n * 2.4 + 0.4, M.black); h.position.y = 0.6; b.add(h);
        for (let k = 0; k < n; k++) { const z = (k - (n - 1) / 2) * 2.4; const cell = cyl(1.0, 1.0, 7.0, matOf(k % 2 ? '#c83a20' : '#2b2b2f')); cell.rotation.z = Math.PI / 2; cell.position.set(0, 1.5, z); b.add(cell); }
        return b; }, [() => V(4.0, 1.2, -(n - 1) * 1.2), () => V(4.0, 1.2, (n - 1) * 1.2)]); break;
    }
    case 'usb5v':
      g = offboard(part, () => { const b = new THREE.Group(); const pcb = box(5.0, 0.3, 3.4, matOf('#1f5fbf')); pcb.position.y = 0.35; b.add(pcb);
        const usb = box(1.9, 0.9, 2.2, M.metal); usb.position.set(-1.2, 0.95, 0); b.add(usb);
        const lab = topLabel('USB 5V', 2.4, 1.2, { bg: '#1f5fbf', fg: '#fff', size: 70 }); lab.position.set(1.2, 0.52, 0); b.add(lab);
        const led = cyl(0.2, 0.2, 0.2, new THREE.MeshStandardMaterial({ color: 0xff3020, emissive: 0xff3020, emissiveIntensity: 1 })); led.position.set(1.2, 0.6, 1.2); b.add(led); return b;
      }, [() => V(2.4, 0.5, -0.6), () => V(2.4, 0.5, 0.6)]); break;
    case 'bat12v':
      g = offboard(part, () => { const b = new THREE.Group(); const c = box(9.0, 5.0, 5.0, matOf('#1d1d20')); c.position.y = 2.5; b.add(c);
        const lab = topLabel('12V  7Ah', 8.4, 4.4, { bg: '#2a2a2e', fg: '#f3c35a', size: 90, sub: 'Bateria selada' }); lab.position.set(0, 5.01, 0); b.add(lab);
        const tp = box(0.9, 0.6, 0.9, matOf('#d8322a')); tp.position.set(3.6, 5.3, -1.6); b.add(tp); const tn = box(0.9, 0.6, 0.9, M.black); tn.position.set(3.6, 5.3, 1.6); b.add(tn); return b;
      }, [() => V(3.6, 5.6, -1.6), () => V(3.6, 5.6, 1.6)]); break;
    case 'motor':
      g = offboard(part, () => {
        const b = new THREE.Group(); const c = cyl(1.9, 1.9, 4.8, M.metal, 32); c.rotation.z = Math.PI / 2; c.position.y = 1.9; b.add(c);
        const capM = cyl(1.6, 1.6, 0.4, M.black); capM.rotation.z = Math.PI / 2; capM.position.set(-2.6, 1.9, 0); b.add(capM);
        const shaft = new THREE.Group(); shaft.position.set(2.4, 1.9, 0);
        const ax = cyl(0.15, 0.15, 1.6, M.metal); ax.rotation.z = Math.PI / 2; ax.position.x = 0.8; shaft.add(ax);
        const fan = box(0.25, 3.0, 0.6, matOf('#e8c21f')); fan.position.x = 1.5; shaft.add(fan); b.add(shaft); b.userData.shaft = shaft; return b;
      }, [() => V(-2.8, 2.4, -0.6), () => V(-2.8, 2.4, 0.6)]); break;
    case 'fonte': {
      g = new THREE.Group(); const x = hole('tp3').x;
      const pcb = box(8.4, 0.16, 21.4, M.pcb); pcb.position.set(x - 0.6, 2.3, 0); g.add(pcb);
      const silk = topLabel('HW-131', 8.2, 6, { bg: '#15161a', fg: '#e6e6e6', size: 80, sub: '5V  ·  3.3V  ·  GND' }); silk.position.set(x - 0.4, 2.385, 0.5); g.add(silk);
      for (const id of part.pins) { const q = hp(id); const hd = box(0.9, 1.2, 0.9, M.black); hd.position.set(q.x, 1.6, q.z); g.add(hd); g.add(wire([V(q.x, -0.3, q.z), V(q.x, 1.2, q.z)], 0.08, M.gold)); }
      const jack = box(3.6, 2.4, 2.8, M.black); jack.position.set(x - 2.6, 3.6, -6.8); g.add(jack);
      const sw = box(1.6, 1.4, 1.6, M.white); sw.position.set(x - 2.8, 3.1, -3.6); g.add(sw);
      const usb = box(3.4, 1.6, 3.0, M.metal); usb.position.set(x - 2.4, 3.2, 5.6); g.add(usb);
      [-8.5, 8.5].forEach(z => { const j = box(1.8, 1.0, 1.0, M.yellow); j.position.set(x + 1.6, 2.9, z); g.add(j); });
      const led = mesh(new THREE.SphereGeometry(0.32, 16, 12), new THREE.MeshStandardMaterial({ color: 0x0b3d18, emissive: 0x2bff4a, emissiveIntensity: 0 }));
      led.position.set(x + 1.4, 2.6, -2.4); g.add(led); g.userData.led = led;
      const reg = box(1.4, 0.7, 1.8, M.black); reg.position.set(x + 0.6, 2.75, 2.6); g.add(reg);
      const cap = cyl(0.6, 0.6, 1.3, matOf('#16161a')); cap.position.set(x + 0.4, 3.05, -0.6); g.add(cap);
      break;
    }
    default: g = new THREE.Group();
  }
  g.traverse(o => { o.userData.partId = part.id; });
  g.userData.tipo = part.tipo;
  return g;
}

// ------------------------------------------------------------ bancada
export class Bench {
  constructor(canvas) {
    this.canvas = canvas;
    const movel = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 820; this.movel = movel;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !movel, powerPreference: movel ? 'default' : 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio, movel ? 1.5 : 1.75));
    // Se o navegador perder o contexto WebGL (falta de memória gráfica, app em segundo plano), o ecrã ficava branco: recupera.
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; this.onContextLost?.(); }, false);
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.onContextRestored?.(); }, false);
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.5, 600);
    this.controls = new OrbitControls(this.camera, canvas);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.08, maxPolarAngle: 1.42, minDistance: 14, maxDistance: 160, screenSpacePanning: true });
    this.controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };

    this.scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x2a2622, 1.25));
    const sun = new THREE.DirectionalLight(0xfff3e0, 2.0); sun.position.set(-25, 55, 30); sun.castShadow = true;
    sun.shadow.mapSize.set(movel ? 1024 : 2048, movel ? 1024 : 2048); Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 30, bottom: -30, near: 10, far: 150 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
    this.scene.add(sun);
    const fill = new THREE.DirectionalLight(0xbcd2ff, 0.5); fill.position.set(30, 20, -30); this.scene.add(fill);

    this._buildTable(); this._buildBoard();
    this.partsGroup = new THREE.Group(); this.scene.add(this.partsGroup);
    this.meshes = new Map();

    // realce de furos (rede)
    this.hl = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.62, 0.62), new THREE.MeshBasicMaterial({ color: 0xf3c35a, transparent: true, opacity: 0.85, depthWrite: false }), 80);
    this.hl.rotation.x = -Math.PI / 2; this.hl.position.y = 0.01; this.hl.count = 0; this.scene.add(this.hl);
    this.tg = new THREE.InstancedMesh(new THREE.RingGeometry(0.34, 0.6, 24), new THREE.MeshBasicMaterial({ color: 0x49e07a, transparent: true, opacity: 0.9, depthWrite: false }), 24);
    this.tg.rotation.x = -Math.PI / 2; this.tg.position.y = 0.015; this.tg.count = 0; this.scene.add(this.tg);
    this.cursor = new THREE.Mesh(new THREE.RingGeometry(0.38, 0.55, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false }));
    this.cursor.rotation.x = -Math.PI / 2; this.cursor.position.y = 0.02; this.cursor.visible = false; this.scene.add(this.cursor);
    this.ghost = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(0, 0, 0), V(1, 0, 0)]), new THREE.LineDashedMaterial({ color: 0xf3c35a, dashSize: 0.4, gapSize: 0.25 }));
    this.ghost.visible = false; this.scene.add(this.ghost);
    this.markers = new THREE.Group(); this.scene.add(this.markers);
    this.selBox = new THREE.BoxHelper(undefined, 0xf3c35a); this.selBox.visible = false; this.scene.add(this.selBox);

    this.ray = new THREE.Raycaster(); this.ndc = new THREE.Vector2();
    this.view = '3d'; this.clock = new THREE.Clock(); this.smoke = [];
    this.resize(); this.setView('3d');
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
    const loop = () => {
      this._raf = requestAnimationFrame(loop); // agenda primeiro: um erro num frame não pode parar a bancada
      if (this.lost || document.hidden) return;
      try {
        const dt = Math.min(this.clock.getDelta(), 0.1); this.onFrame?.(dt); this._animate(dt); this.controls.update(); this._clampCam(); r.render(this.scene, this.camera);
      } catch (err) { if (!this._errShown) { this._errShown = true; console.error(err); this.onRenderError?.(err); } }
    };
    loop();
  }

  _buildTable() {
    const tex = canvasTex(1024, 1024, (g, w, h) => {
      g.fillStyle = '#17463a'; g.fillRect(0, 0, w, h);
      for (let k = 0; k <= 64; k++) { const p = k * w / 64; g.strokeStyle = k % 8 === 0 ? 'rgba(220,240,230,.28)' : 'rgba(220,240,230,.10)'; g.lineWidth = k % 8 === 0 ? 2 : 1; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, h); g.moveTo(0, p); g.lineTo(w, p); g.stroke(); }
    });
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(2, 1.4);
    const mat = mesh(new THREE.PlaneGeometry(150, 100), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92 }), false);
    mat.rotation.x = -Math.PI / 2; mat.position.y = -0.92; this.scene.add(mat);
    const floor = mesh(new THREE.PlaneGeometry(800, 800), new THREE.MeshStandardMaterial({ color: 0x0f1012, roughness: 1 }), false);
    floor.rotation.x = -Math.PI / 2; floor.position.y = -0.95; this.scene.add(floor);
    this.scene.fog = new THREE.Fog(0x0d0e10, 140, 320); this.scene.background = new THREE.Color(0x0d0e10);
  }

  /** Refaz a breadboard (quando muda de tamanho). */
  rebuildBoard() {
    for (const o of [this.boardBody, this.top]) if (o) { this.scene.remove(o); o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose(); }
    this._buildBoard(); for (const [, m] of this.meshes) this.partsGroup.remove(m.group); this.meshes.clear();
    this.setView(this.view === 'top' ? 'top' : '3d');
  }

  _buildBoard() {
    this._boardTipo = TIPO;
    const S = 48, W = BOARD.width, D = BOARD.depth, x0 = BOARD.x0, temCalhas = RAIL_COLS.length > 0, ex = (COLS - 1) / 2;
    const px = x => (x + W / 2) * S, pz = z => (z + D / 2) * S;
    const tex = canvasTex(W * S, Math.round(D * S), (g, w, h) => {
      g.fillStyle = '#f4f2ec'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#dcd8cd'; g.fillRect(0, pz(-0.55), w, 1.1 * S);
      g.fillStyle = '#c9c4b8'; g.fillRect(0, pz(-0.06), w, 0.12 * S);
      if (temCalhas) { g.fillStyle = '#e6e2d8'; [-6.9, 6.9].forEach(z => g.fillRect(0, pz(z) - 3, w, 6)); }
      const line = (z, col) => { g.strokeStyle = col; g.lineWidth = 5; g.beginPath(); g.moveTo(px(-ex), pz(z)); g.lineTo(px(ex), pz(z)); g.stroke(); };
      if (temCalhas) { line(-9.65, '#e0444a'); line(-7.35, '#3d72d8'); line(7.35, '#3d72d8'); line(9.65, '#e0444a'); }
      for (const hh of HOLES) {
        const s = 0.46 * S, x = px(hh.x) - s / 2, y = pz(hh.z) - s / 2;
        g.fillStyle = '#c8c3b7'; g.fillRect(x - 3, y - 3, s + 6, s + 6);
        g.fillStyle = '#2c2c2e'; g.fillRect(x, y, s, s); g.fillStyle = '#4a4a4c'; g.fillRect(x, y, s, 3);
      }
      g.fillStyle = '#8f8b82'; g.font = `600 ${0.52 * S}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let c = 1; c <= COLS; c++) if (c === 1 || c % 5 === 0) { g.fillText(String(c), px(c - x0), pz(-6.55)); g.fillText(String(c), px(c - x0), pz(6.55)); }
      'abcdefghij'.split('').forEach((r, k) => { const z = [-5.5, -4.5, -3.5, -2.5, -1.5, 1.5, 2.5, 3.5, 4.5, 5.5][k]; g.fillText(r, px(-ex - 1.35), pz(z)); g.fillText(r, px(ex + 1.35), pz(z)); });
      g.font = `700 ${0.8 * S}px Arial`;
      if (temCalhas) for (const [k, info] of Object.entries(RAILS)) { g.fillStyle = info.sinal === '+' ? '#e0444a' : '#3d72d8'; [-ex - 1.2, ex + 1.2].forEach(x => g.fillText(info.sinal === '+' ? '+' : '−', px(x), pz(info.z))); }
    });
    const body = mesh(new THREE.BoxGeometry(W, BOARD.height, D), new THREE.MeshStandardMaterial({ color: 0xeeeae1, roughness: 0.7 }));
    body.position.y = -BOARD.height / 2; this.scene.add(body); this.boardBody = body;
    this.top = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 }));
    this.top.rotation.x = -Math.PI / 2; this.top.position.y = 0.003; this.top.receiveShadow = true; this.scene.add(this.top);
  }

  resize() {
    const el = this.canvas.parentElement, w = el.clientWidth, h = el.clientHeight; if (!w || !h) return;
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    if (this._portrait !== undefined && (w / h < 0.85) !== this._portrait) this.setView(this.view);
  }

  setView(v) {
    this.view = v; const aspect = this.camera.aspect || 1.6, portrait = aspect < 0.85; this._portrait = portrait;
    const vf = THREE.MathUtils.degToRad(this.camera.fov / 2), hf = Math.atan(Math.tan(vf) * aspect);
    let need, dir;
    if (portrait) { // telemóvel na vertical: breadboard ao alto
      need = Math.max((BOARD.width / 2 + 3) / Math.tan(vf), (BOARD.depth / 2 + 3.2) / Math.tan(hf));
      dir = v === 'top' ? V(0.001, 1, 0) : V(0.42, 0.9, 0).normalize();
    } else {
      need = Math.max((BOARD.width / 2 + 5) / Math.tan(hf), (BOARD.depth / 2 + 8.7) / Math.tan(vf));
      dir = v === 'top' ? V(0, 1, 0.001) : V(0, 0.78, 0.62).normalize();
    }
    this.camera.up.set(portrait && v === 'top' ? -1 : 0, portrait && v === 'top' ? 0 : 1, 0);
    this.controls.target.set(portrait ? 1 : 0, 0, portrait || v === 'top' ? 0 : 1.5);
    this.camera.position.copy(this.controls.target).addScaledVector(dir, need * (v === 'top' ? 0.95 : 0.93));
    this.controls.update();
  }

  /** Atualiza as malhas para refletir as peças do circuito (reconstrói só as que mudaram). */
  sync(parts) {
    if (this._boardTipo !== TIPO) this.rebuildBoard();
    const ids = new Set(parts.map(p => p.id));
    for (const [id, m] of this.meshes) if (!ids.has(id)) { this.partsGroup.remove(m.group); this.meshes.delete(id); }
    for (const p of parts) {
      const { fechado, queimado, qr, qg, qb, ...rest } = p.params;
      const key = JSON.stringify([p.pins, rest]);
      const cur = this.meshes.get(p.id);
      if (cur && cur.key === key) continue;
      if (cur) this.partsGroup.remove(cur.group);
      const group = buildPart(p); this.partsGroup.add(group);
      this.meshes.set(p.id, { group, key, part: p });
    }
    if (this.selected && !this.meshes.has(this.selected)) this.select(null);
    else if (this.selected) this.select(this.selected);
  }

  select(id) {
    this.selected = id; const m = id && this.meshes.get(id);
    if (m) { this.selBox.setFromObject(m.group); this.selBox.visible = true; } else this.selBox.visible = false;
  }

  /** Aplica o resultado da simulação (null = sem simulação). */
  applyState(result, parts) {
    this.state = result;
    for (const p of parts) {
      const m = this.meshes.get(p.id); if (!m) continue; const u = m.group.userData; const r = result?.parts?.[p.id];
      switch (p.tipo) {
        case 'led': {
          const b = r?.brilho || 0, burnt = r?.estado === 'queimado' || p.params.queimado;
          u.ledMat.color.set(burnt ? '#2a1c14' : u.hex); u.ledMat.opacity = burnt ? 1 : 0.78;
          u.ledMat.emissiveIntensity = burnt ? 0 : 0.04 + b * 3.2;
          u.glow.material.opacity = b * 0.9; u.glow.scale.setScalar(0.01 + b * 7);
          u.floor.material.opacity = b * 0.75; u.floor.scale.setScalar(0.01 + b * 9);
          u.burnt = burnt; break;
        }
        case 'rgb': {
          const k = c => result?.parts?.[`${p.id}.${c}`]?.brilho || 0; const col = new THREE.Color(k('r'), k('g'), k('b'));
          const mx = Math.max(k('r'), k('g'), k('b'));
          u.ledMat.emissive.copy(mx ? col.clone().multiplyScalar(1 / mx) : col); u.ledMat.emissiveIntensity = mx * 3;
          u.glow.material.color.copy(col); u.glow.material.opacity = mx * 0.9; u.glow.scale.setScalar(0.01 + mx * 7);
          u.floor.material.color.copy(col); u.floor.material.opacity = mx * 0.7; u.floor.scale.setScalar(0.01 + mx * 9); break;
        }
        case 'display7': for (const [sg, mm] of Object.entries(u.segs)) { const b = result?.parts?.[`${p.id}.${sg}`]?.brilho || 0; mm.material.emissiveIntensity = b * 3; mm.material.color.set(b > 0.05 ? '#ff4a3a' : '#3a1210'); } break;
        case 'fonte': { const on = !!result && p.params.ligado; const curto = result?.curto; u.led.material.emissive.set(curto ? 0xff2a1f : 0x2bff4a); u.led.material.emissiveIntensity = on ? (curto ? 3 : 2.2) : 0; break; }
        case 'botao': u.cap.position.y = p.params.fechado ? 1.6 : 1.85; u.cap.material = matOf(p.params.fechado ? '#d9ad55' : '#3c3c40'); break;
        case 'interruptor': u.lever.position.copy(u.m).addScaledVector(u.u, p.params.fechado ? 0.7 : -0.7).setY(2.3); break;
        case 'motor': u.rpm = r?.rpm || 0; break;
        case 'buzzer_a': case 'buzzer_p': u.toca = r?.estado === 'a tocar'; break;
        case 'rele': u.ind.material.emissiveIntensity = r?.on ? 2.5 : 0; break;
      }
    }
  }

  _animate(dt) {
    const t = this.clock.elapsedTime;
    if (this.tg.count) this.tg.material.opacity = 0.45 + 0.45 * Math.sin(t * 5);
    for (const m of this.meshes.values()) {
      const u = m.group.userData;
      if (u.tipo === 'motor' && u.body?.userData.shaft) u.body.userData.shaft.rotation.x += (u.rpm || 0) / 60 * Math.PI * 2 * dt * 0.05;
      if (u.vib) u.vib.position.x = u.toca ? Math.sin(t * 90) * 0.04 : 0;
      if (u.burnt && u.glow && Math.random() < dt * 6) this._puff(u.glow.position);
    }
    this.smoke = this.smoke.filter(s => { s.life -= dt; s.sp.position.y += dt * 1.6; s.sp.scale.multiplyScalar(1 + dt * 0.9); s.sp.material.opacity = Math.max(0, s.life * 0.35);
      if (s.life <= 0) { this.scene.remove(s.sp); return false; } return true; });
  }
  _puff(pos) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x555555, transparent: true, depthWrite: false, opacity: 0.3 }));
    sp.position.copy(pos).add(V((Math.random() - 0.5) * 0.4, 0, (Math.random() - 0.5) * 0.4)); sp.scale.setScalar(0.9); this.scene.add(sp); this.smoke.push({ sp, life: 1.4 });
  }

  /** Converte um evento do rato/toque em {partId, hole}. */
  pick(ev) {
    const rc = this.canvas.getBoundingClientRect();
    this.ndc.set(((ev.clientX - rc.left) / rc.width) * 2 - 1, -((ev.clientY - rc.top) / rc.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    const hits = this.ray.intersectObjects(this.partsGroup.children, true).filter(h => !(h.object.isSprite));
    const partId = hits[0]?.object.userData.partId || null;
    const t = this.ray.intersectObject(this.top)[0];
    const h = t ? nearestHole(t.point.x, t.point.z) : null;
    return { partId, hole: h?.id || null, point: hits[0]?.point || null };
  }

  highlight(holeIds = [], cursorHole = null) {
    const m = new THREE.Matrix4(); let k = 0;
    for (const id of holeIds.slice(0, 80)) { const h = hole(id); m.makeTranslation(h.x, -h.z, 0); this.hl.setMatrixAt(k++, m); }
    this.hl.count = k; this.hl.instanceMatrix.needsUpdate = true;
    if (cursorHole) { const h = hole(cursorHole); this.cursor.position.set(h.x, 0.02, h.z); this.cursor.visible = true; } else this.cursor.visible = false;
  }

  /** Furos-alvo do treino guiado (anéis verdes a pulsar). */
  setTargets(ids = []) {
    const m = new THREE.Matrix4(); let k = 0;
    for (const id of ids.slice(0, 24)) { const h = hole(id); if (!h) continue; m.makeTranslation(h.x, -h.z, 0); this.tg.setMatrixAt(k++, m); }
    this.tg.count = k; this.tg.instanceMatrix.needsUpdate = true;
  }

  setGhost(a, b) {
    if (!a || !b) { this.ghost.visible = false; return; }
    const pa = hp(a, 0.6), pb = hp(b, 0.6); this.ghost.geometry.setFromPoints([pa, pb]); this.ghost.computeLineDistances(); this.ghost.visible = true;
  }

  setMarkers(list) {
    this.markers.clear();
    for (const { hole: id, color, label } of list) {
      if (!id) continue; const h = hole(id); const g = new THREE.Group();
      const cone = mesh(new THREE.ConeGeometry(0.35, 1.6, 18), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.4 })); cone.rotation.x = Math.PI; cone.position.y = 2.2; g.add(cone);
      const rod = cyl(0.18, 0.18, 3, new THREE.MeshStandardMaterial({ color })); rod.position.y = 4.4; g.add(rod);
      if (label) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTex([label], { w: 128, h: 64, bg: color, fg: '#111', size: 36 }), depthTest: false })); sp.scale.set(2, 1, 1); sp.position.y = 6.6; g.add(sp); }
      g.scale.setScalar(0.6); g.position.set(h.x, 0, h.z); this.markers.add(g);
    }
  }

  /** Imagem da breadboard inteira (vista 3D ou de cima), em alta resolução. Devolve um canvas. */
  exportImage({ w = 2400, h = 1500, vista = '3d' } = {}) {
    const r = this.renderer, cam = this.camera;
    const save = { pos: cam.position.clone(), tgt: this.controls.target.clone(), up: cam.up.clone(), aspect: cam.aspect, view: this.view, portrait: this._portrait, pr: r.getPixelRatio(), size: r.getSize(new THREE.Vector2()) };
    const helpers = [this.hl, this.tg, this.cursor, this.ghost, this.selBox].filter(Boolean); const vis = helpers.map(o => o.visible); helpers.forEach(o => { o.visible = false; });
    const damp = this.controls.enableDamping; this.controls.enableDamping = false;
    try {
      r.setPixelRatio(1); r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
      this.setView(vista); cam.position.sub(this.controls.target).multiplyScalar(1.06).add(this.controls.target); cam.updateMatrixWorld();
      r.render(this.scene, cam);
      const out = document.createElement('canvas'); out.width = w; out.height = h; out.getContext('2d').drawImage(r.domElement, 0, 0, w, h);
      return out;
    } finally {
      helpers.forEach((o, k) => { o.visible = vis[k]; });
      r.setPixelRatio(save.pr); r.setSize(save.size.x, save.size.y, false); cam.aspect = save.aspect; cam.updateProjectionMatrix();
      this.view = save.view; this._portrait = save.portrait; cam.up.copy(save.up); this.controls.target.copy(save.tgt); cam.position.copy(save.pos);
      this.controls.enableDamping = damp; this.controls.update(); r.render(this.scene, cam);
    }
  }
  snapshot() { this.renderer.render(this.scene, this.camera); return this.renderer.domElement.toDataURL('image/png'); }
  /** Impede que a câmara saia da bancada (pan/zoom) — evitava o ecrã todo branco ou vazio. */
  _clampCam() {
    const t = this.controls.target, c = this.camera.position, lim = { x: BOARD.width / 2 + 9, z: BOARD.depth / 2 + 16 };
    const dx = THREE.MathUtils.clamp(t.x, -lim.x, lim.x) - t.x, dz = THREE.MathUtils.clamp(t.z, -lim.z, lim.z) - t.z, dy = THREE.MathUtils.clamp(t.y, -2, 6) - t.y;
    if (dx || dy || dz) { t.x += dx; t.y += dy; t.z += dz; c.x += dx; c.y += dy; c.z += dz; }
    if (c.y < 3) c.y = 3; // nunca por baixo/encostada ao tampo
  }
}
