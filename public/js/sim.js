// Circuitos Lab — simulador elétrico (análise nodal + Newton-Raphson + Euler implícito)
// Sem dependências de DOM: usado no browser e nos testes Node.

const VT = 0.025852;          // tensão térmica a 27 °C
const GMIN = 1e-9;            // condutância mínima para nós flutuantes
const EXP_MAX = 80;

function expLim(x) { return x < EXP_MAX ? Math.exp(x) : Math.exp(EXP_MAX) * (1 + x - EXP_MAX); }
function dexpLim(x) { return Math.exp(Math.min(x, EXP_MAX)); }

export const LED_CORES = {
  vermelho: { vf: 1.9, hex: '#ff2a1f' },
  amarelo:  { vf: 2.0, hex: '#ffd21f' },
  verde:    { vf: 2.1, hex: '#2bff4a' },
  azul:     { vf: 3.0, hex: '#2f6bff' },
  branco:   { vf: 3.0, hex: '#f4f7ff' },
};
const LED_N = 2, LED_INOM = 0.02, LED_IMAX = 0.04, LED_RS = 15;

// ---------------------------------------------------------------- elementos
function prepare(el, idx) {
  const n = el.nodes.map(idx);
  const p = el.params || {};
  const base = { id: el.id, type: el.type, n, params: p, avisos: [] };

  switch (el.type) {
    case 'R': return { ...base,
      stamp(S) { S.g(n[0], n[1], 1 / Math.max(p.r, 1e-4)); },
      report(S) { const v = S.v(n[0]) - S.v(n[1]); const i = v / Math.max(p.r, 1e-4);
        return { v, i, p: v * i, estado: Math.abs(v * i) > (p.pmax || 0.25) ? 'quente' : 'ok' }; } };

    case 'V': { const r = p.rint ?? 0.5, imax = p.imax ?? 1;
      return { ...base, curto: false,
        stamp(S) { S.g(n[0], n[1], 1 / r); S.i(n[0], n[1], -p.v / r); },
        current(S) { return (p.v - (S.v(n[0]) - S.v(n[1]))) / r; },
        accept(S) { this.curto = this.current(S) > imax; },
        report(S) { return { v: S.v(n[0]) - S.v(n[1]), i: this.current(S), estado: this.curto ? 'curto' : 'ok' }; } }; }

    case 'SW': return { ...base,
      stamp(S) { S.g(n[0], n[1], p.fechado ? 20 : 1e-10); },
      report(S) { const v = S.v(n[0]) - S.v(n[1]); return { v, i: v * (p.fechado ? 20 : 0), estado: p.fechado ? 'fechado' : 'aberto' }; } };

    case 'C': return { ...base, vprev: p.v0 || 0, dt: 1e-3,
      stamp(S) { const g = p.c / S.dt; S.g(n[0], n[1], g); S.i(n[0], n[1], -g * this.vprev); },
      accept(S) { this.vprev = S.v(n[0]) - S.v(n[1]); },
      report(S) {
        const v = S.v(n[0]) - S.v(n[1]);
        let estado = 'ok';
        if (p.polar && v < -1) estado = 'invertido';
        if (Math.abs(v) > (p.vmax || 50)) estado = 'sobretensão';
        return { v, i: p.c * (v - (this.vlast ?? v)) / S.dt, estado };
      } };

    case 'LED': {
      const cor = LED_CORES[p.cor] || LED_CORES.vermelho;
      const nVt = LED_N * VT, Is = LED_INOM / Math.exp(cor.vf / nVt);
      const x = idx(`${el.id}#x`);
      return { ...base, burnt: !!p.queimado,
        diode(S) { const v = S.v(x) - S.v(n[1]); return { id: Is * (expLim(v / nVt) - 1), gd: Is / nVt * dexpLim(v / nVt) }; },
        stamp(S) {
          S.g(n[0], x, 1 / LED_RS);
          if (this.burnt) { S.g(x, n[1], 1e-10); return; }
          const { id, gd } = this.diode(S); const v = S.v(x) - S.v(n[1]);
          S.g(x, n[1], gd); S.i(x, n[1], id - gd * v);
        },
        accept(S) { if (!this.burnt && this.diode(S).id > LED_IMAX) { this.burnt = true; p.queimado = true; } },
        report(S) {
          const i = this.burnt ? 0 : this.diode(S).id; const v = S.v(n[0]) - S.v(n[1]);
          const estado = this.burnt ? 'queimado' : i > 3e-4 ? 'aceso' : 'apagado';
          return { v, i, estado, brilho: this.burnt ? 0 : Math.min(1, Math.max(0, i / 0.012)) ** 0.6, cor: p.cor };
        } };
    }

    case 'NPN': { // terminais [C, B, E] — Ebers-Moll de transporte
      const Is = 1e-14, bf = p.beta || 200, br = 2;
      return { ...base,
        calc(S) {
          const vbe = S.v(n[1]) - S.v(n[2]), vbc = S.v(n[1]) - S.v(n[0]);
          const ef = expLim(vbe / VT) - 1, er = expLim(vbc / VT) - 1;
          const df = dexpLim(vbe / VT) / VT, dr = dexpLim(vbc / VT) / VT;
          const ic = Is * (ef - er) - Is / br * er, ib = Is / bf * ef + Is / br * er;
          const a1 = Is * df, a2 = -Is * dr * (1 + 1 / br), b1 = Is / bf * df, b2 = Is / br * dr;
          // derivadas em ordem a [Vc, Vb, Ve]
          const dIc = [-a2, a1 + a2, -a1], dIb = [-b2, b1 + b2, -b1];
          const dIe = dIc.map((v, k) => -(v + dIb[k]));
          return { vbe, vbc, ic, ib, dIc, dIb, dIe };
        },
        stamp(S) {
          const c = this.calc(S), V = n.map(S.v);
          const rows = [[c.ic, c.dIc], [c.ib, c.dIb], [-(c.ic + c.ib), c.dIe]];
          rows.forEach(([I, d], k) => {
            const lin = I - d.reduce((s, dv, j) => s + dv * V[j], 0);
            S.f(n[k], lin); d.forEach((dv, j) => S.j(n[k], n[j], dv));
          });
          S.g(n[1], n[2], 1e-12); S.g(n[1], n[0], 1e-12);
        },
        report(S) { const c = this.calc(S); return { ic: c.ic, ib: c.ib, i: c.ic, v: S.v(n[0]) - S.v(n[2]),
          estado: c.ic > 1e-4 ? (S.v(n[0]) - S.v(n[2]) < 0.3 ? 'saturado' : 'ativo') : 'corte' }; } };
    }

    case 'NE555': { // pinos 1..8 -> n[0..7]
      const [GND, TRIG, OUT, RST, CTRL, THR, DIS, VCC] = n;
      return { ...base, q: false,
        vcc(S) { return S.v(VCC) - S.v(GND); },
        stamp(S) {
          S.g(VCC, CTRL, 1 / 5000); S.g(CTRL, GND, 1 / 10000); S.g(VCC, GND, 1 / 10000);
          if (this.vcc(S) < 1.5) { S.g(OUT, GND, 1e-10); return; }
          const g = 1 / 10;
          if (this.q) { S.g(OUT, VCC, g); S.i(OUT, VCC, g * 1.4); }
          else { S.g(OUT, GND, g); S.i(OUT, GND, -g * 0.05); }
          S.g(DIS, GND, this.q ? 1e-10 : 1 / 5);
        },
        accept(S) {
          const v0 = S.v(GND), vc = S.v(CTRL) - v0;
          if (this.vcc(S) < 1.5 || S.v(RST) - v0 < 0.7) this.q = false;
          else if (S.v(TRIG) - v0 < vc / 2) this.q = true;
          else if (S.v(THR) - v0 > vc) this.q = false;
        },
        report(S) { return { estado: this.vcc(S) < 1.5 ? 'sem alimentação' : this.q ? 'saída ALTA' : 'saída BAIXA', q: this.q, v: S.v(OUT) - S.v(GND), i: 0 }; } };
    }

    case 'CD4017': { // pinos 1..16 -> n[0..15]
      const P = k => n[k - 1];
      const QPINS = [3, 2, 4, 7, 10, 1, 5, 6, 9, 11];
      const VDD = P(16), VSS = P(8);
      return { ...base, count: 0, clkPrev: false,
        vdd(S) { return S.v(VDD) - S.v(VSS); },
        stamp(S) {
          S.g(VDD, VSS, 1 / 100000);
          const on = this.vdd(S) > 2, g = 1 / 300;
          const drive = (pin, hi) => {
            if (!on) { S.g(P(pin), VSS, 1e-10); return; }
            if (hi) S.g(P(pin), VDD, g); else S.g(P(pin), VSS, g);
          };
          QPINS.forEach((pin, k) => drive(pin, k === this.count));
          drive(12, this.count < 5);
        },
        accept(S) {
          const vdd = this.vdd(S), v0 = S.v(VSS), half = vdd / 2;
          if (vdd <= 2) return;
          const clk = S.v(P(14)) - v0 > half;
          if (S.v(P(15)) - v0 > half) this.count = 0;
          else if (clk && !this.clkPrev && S.v(P(13)) - v0 < half) this.count = (this.count + 1) % 10;
          this.clkPrev = clk;
        },
        report(S) { return { estado: this.vdd(S) > 2 ? `Q${this.count} ativa` : 'sem alimentação', contagem: this.count, i: 0, v: this.vdd(S) }; } };
    }
    default: throw new Error(`Tipo de elemento desconhecido: ${el.type}`);
  }
}

// ---------------------------------------------------------------- álgebra
function solve(A, b, n) { // eliminação de Gauss com pivotagem parcial (A é n*n, modificado)
  for (let c = 0; c < n; c++) {
    let piv = c, best = Math.abs(A[c * n + c]);
    for (let r = c + 1; r < n; r++) { const v = Math.abs(A[r * n + c]); if (v > best) { best = v; piv = r; } }
    if (best < 1e-20) continue;
    if (piv !== c) { for (let k = 0; k < n; k++) { const t = A[c * n + k]; A[c * n + k] = A[piv * n + k]; A[piv * n + k] = t; } const t = b[c]; b[c] = b[piv]; b[piv] = t; }
    const d = A[c * n + c];
    for (let r = c + 1; r < n; r++) {
      const m = A[r * n + c] / d; if (m === 0) continue;
      for (let k = c; k < n; k++) A[r * n + k] -= m * A[c * n + k];
      b[r] -= m * b[c];
    }
  }
  const x = new Float64Array(n);
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r]; for (let k = r + 1; k < n; k++) s -= A[r * n + k] * x[k];
    const d = A[r * n + r]; x[r] = Math.abs(d) < 1e-20 ? 0 : s / d;
  }
  return x;
}

// ---------------------------------------------------------------- simulador
export class Simulator {
  constructor(netlist) {
    this.ground = netlist.ground ?? '0';
    this.names = [];
    const map = new Map();
    const idx = name => {
      if (name == null || name === this.ground) return -1;
      if (!map.has(name)) { map.set(name, this.names.length); this.names.push(name); }
      return map.get(name);
    };
    this.elements = netlist.elements.map(el => prepare(el, idx));
    this.N = this.names.length;
    this.V = new Float64Array(this.N);
    this.t = 0; this.dt = 1e-3;
    this.convergiu = true;
  }

  _ctx(V, F, J) {
    const N = this.N;
    return {
      dt: this.dt,
      v: k => (k < 0 ? 0 : V[k]),
      f: (a, val) => { if (a >= 0) F[a] += val; },
      j: (a, b, val) => { if (a >= 0 && b >= 0) J[a * N + b] += val; },
      g(a, b, g) { // condutância entre a e b
        const va = a < 0 ? 0 : V[a], vb = b < 0 ? 0 : V[b], i = g * (va - vb);
        if (a >= 0) { F[a] += i; J[a * N + a] += g; if (b >= 0) J[a * N + b] -= g; }
        if (b >= 0) { F[b] -= i; J[b * N + b] += g; if (a >= 0) J[b * N + a] -= g; }
      },
      i(a, b, cur) { if (a >= 0) F[a] += cur; if (b >= 0) F[b] -= cur; }, // corrente constante a -> b
    };
  }

  step(dt = 1e-3) {
    this.dt = dt;
    const N = this.N, V = this.V;
    if (N === 0) { this.t += dt; return; }
    let ok = false;
    for (let it = 0; it < 200; it++) {
      const F = new Float64Array(N), J = new Float64Array(N * N);
      const S = this._ctx(V, F, J);
      for (const el of this.elements) el.stamp(S);
      for (let k = 0; k < N; k++) { J[k * N + k] += GMIN; F[k] += GMIN * V[k]; }
      const dx = solve(J, F.map(v => -v), N);
      let m = 0; for (let k = 0; k < N; k++) m = Math.max(m, Math.abs(dx[k]));
      const sc = m > 0.5 ? 0.5 / m : 1;
      for (let k = 0; k < N; k++) V[k] += dx[k] * sc;
      if (m < 1e-7) { ok = true; break; }
    }
    this.convergiu = ok;
    for (let k = 0; k < N; k++) if (!Number.isFinite(V[k])) V[k] = 0;
    const S = this._ctx(V, new Float64Array(N), new Float64Array(N * N));
    for (const el of this.elements) el.accept?.(S);
    this.t += dt;
  }

  run(tEnd, dt = 1e-3, onStep) {
    while (this.t < tEnd - 1e-12) { this.step(dt); onStep?.(this); }
    return this.result();
  }

  voltage(name) { const k = this.names.indexOf(name); return name === this.ground ? 0 : k < 0 ? 0 : this.V[k]; }

  result() {
    const S = this._ctx(this.V, new Float64Array(this.N), new Float64Array(this.N * this.N));
    const nodeV = {}; this.names.forEach((nm, k) => { nodeV[nm] = this.V[k]; }); nodeV[this.ground] = 0;
    const parts = {}; let curto = false;
    for (const el of this.elements) { parts[el.id] = el.report(S); if (el.curto) curto = true; }
    return { t: this.t, nodeV, parts, curto, convergiu: this.convergiu };
  }
}

export function simulate(netlist, { tEnd = 0.05, dt = 1e-3 } = {}) {
  return new Simulator(netlist).run(tEnd, dt);
}
