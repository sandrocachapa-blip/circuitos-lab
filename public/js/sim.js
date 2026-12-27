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
  'rgb-r':  { vf: 2.0, hex: '#ff2a1f' },
  'rgb-g':  { vf: 3.0, hex: '#2bff4a' },
  'rgb-b':  { vf: 3.1, hex: '#2f6bff' },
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

    case 'DIODE': { // 1N4007
      const nVt = 1.8 * VT, Is = 2.5e-9, x = idx(`${el.id}#x`);
      const d = S => { const v = S.v(x) - S.v(n[1]); return { v, id: Is * (expLim(v / nVt) - 1), gd: Is / nVt * dexpLim(v / nVt) }; };
      return { ...base,
        stamp(S) { S.g(n[0], x, 1 / 0.05); const { v, id, gd } = d(S); S.g(x, n[1], gd); S.i(x, n[1], id - gd * v); },
        report(S) { const { id } = d(S); return { v: S.v(n[0]) - S.v(n[1]), i: id, estado: id > 1e-4 ? 'a conduzir' : 'bloqueado' }; } };
    }

    case 'BUZZ': { // buzzer: carga resistiva; ativo toca com tensão, passivo toca com sinal alternado
      const r = p.ativo ? 160 : 42;
      return { ...base, edges: [], high: false,
        stamp(S) { S.g(n[0], n[1], 1 / r); },
        accept(S) {
          const h = Math.abs(S.v(n[0]) - S.v(n[1])) > 1.5;
          if (h !== this.high) { this.edges.push(S.t); this.high = h; }
          while (this.edges.length && this.edges[0] < S.t - 0.5) this.edges.shift();
        },
        report(S) {
          const v = S.v(n[0]) - S.v(n[1]); const freq = this.edges.length; // ≈ transições/0,5s ≈ Hz
          const toca = p.ativo ? v > 2.5 : freq >= 2;
          return { v, i: v / r, estado: toca ? 'a tocar' : (!p.ativo && this.high ? 'clique' : 'silêncio'), freq: p.ativo ? 2300 : Math.max(freq, 0) };
        } };
    }

    case 'LOGIC': { // CI de portas lógicas 74HC (14 pinos). params: { fn, gates: [[[entradas], saída], ...] } (pinos 1..14)
      const P = k => n[k - 1], VCC = P(14), GND = P(7);
      const F = { AND: a => a.every(Boolean), OR: a => a.some(Boolean), NAND: a => !a.every(Boolean), NOR: a => !a.some(Boolean), XOR: a => a.filter(Boolean).length % 2 === 1, XNOR: a => a.filter(Boolean).length % 2 === 0, NOT: a => !a[0], BUF: a => !!a[0] }[p.fn];
      return { ...base, out: p.gates.map(() => false),
        vcc(S) { return S.v(VCC) - S.v(GND); },
        stamp(S) {
          S.g(VCC, GND, 1 / 200000); const on = this.vcc(S) > 2;
          p.gates.forEach(([, o], k) => { if (!on) S.g(P(o), GND, 1e-10); else S.g(P(o), this.out[k] ? VCC : GND, 1 / 50); });
        },
        accept(S) {
          const vcc = this.vcc(S); if (vcc <= 2) return;
          this.out = p.gates.map(([ins]) => F(ins.map(i => S.v(P(i)) - S.v(GND) > vcc / 2)));
        },
        report(S) { return { estado: this.vcc(S) > 2 ? `saídas: ${this.out.map(b => (b ? 1 : 0)).join(' ')}` : 'sem alimentação', i: 0, v: this.vcc(S) }; } };
    }

    case 'DIG': { // CI digital genérico com estado (contadores, descodificadores, JK, registos). params: { model }
      const M = DIG_MODELS[p.model], P = k => n[k - 1], VCC = P(M.vcc), GND = P(M.gnd);
      return { ...base, st: M.init(), o: {},
        vcc(S) { return S.v(VCC) - S.v(GND); },
        stamp(S) { S.g(VCC, GND, 1 / 200000); const on = this.vcc(S) > 2;
          for (const pin of M.outs) { const hi = !!this.o[pin];
            if (!on) S.g(P(pin), GND, 1e-10);
            else if (M.od) S.g(P(pin), GND, hi ? 1e-10 : 1 / 30); // coletor aberto: 0 = puxa ao −, 1 = solto
            else S.g(P(pin), hi ? VCC : GND, 1 / 50); } },
        accept(S) { const vcc = this.vcc(S); if (vcc <= 2) return; const hi = pin => S.v(P(pin)) - S.v(GND) > vcc / 2; this.o = M.step(this.st, hi); },
        report(S) { return { estado: this.vcc(S) > 2 ? M.estado(this.st, this.o) : 'sem alimentação', i: 0, v: this.vcc(S) }; } };
    }

    case 'DFF': { // 74HC74: 2 flip-flops D. ffs: [{d, clk, pre, clr, q, nq}] (pinos 1..14)
      const P = k => n[k - 1], VCC = P(14), GND = P(7);
      return { ...base, q: p.ffs.map(() => false), prev: p.ffs.map(() => false),
        vcc(S) { return S.v(VCC) - S.v(GND); },
        stamp(S) { S.g(VCC, GND, 1 / 200000); const on = this.vcc(S) > 2;
          p.ffs.forEach((f, k) => { for (const [pin, hi] of [[f.q, this.q[k]], [f.nq, !this.q[k]]]) { if (!on) S.g(P(pin), GND, 1e-10); else S.g(P(pin), hi ? VCC : GND, 1 / 50); } }); },
        accept(S) { const vcc = this.vcc(S); if (vcc <= 2) return; const hi = pin => S.v(P(pin)) - S.v(GND) > vcc / 2;
          p.ffs.forEach((f, k) => { const clk = hi(f.clk);
            if (!hi(f.pre)) this.q[k] = true; else if (!hi(f.clr)) this.q[k] = false; else if (clk && !this.prev[k]) this.q[k] = hi(f.d);
            this.prev[k] = clk; }); },
        report(S) { return { estado: this.vcc(S) > 2 ? `Q1=${+this.q[0]} Q2=${+this.q[1]}` : 'sem alimentação', i: 0, v: this.vcc(S) }; } };
    }

    case 'BCD7': { // CD4511: descodificador BCD → 7 segmentos (pinos 1..16)
      const P = k => n[k - 1], VDD = P(16), VSS = P(8);
      const SEG = { a: 13, b: 12, c: 11, d: 10, e: 9, f: 15, g: 14 };
      const DIG = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'cdefg', 'abc', 'abcdefg', 'abcfg'];
      return { ...base, val: 0, on: '',
        vdd(S) { return S.v(VDD) - S.v(VSS); },
        stamp(S) { S.g(VDD, VSS, 1 / 200000); const ok = this.vdd(S) > 2;
          for (const [sg, pin] of Object.entries(SEG)) { if (!ok) S.g(P(pin), VSS, 1e-10); else if (this.on.includes(sg)) S.g(P(pin), VDD, 1 / 60); else S.g(P(pin), VSS, 1 / 200); } },
        accept(S) { const vdd = this.vdd(S); if (vdd <= 2) { this.on = ''; return; } const hi = pin => S.v(P(pin)) - S.v(VSS) > vdd / 2;
          if (!hi(3)) { this.on = 'abcdefg'; return; } if (!hi(4)) { this.on = ''; return; }
          if (!hi(5)) this.val = (hi(7) ? 1 : 0) + (hi(1) ? 2 : 0) + (hi(2) ? 4 : 0) + (hi(6) ? 8 : 0);
          this.on = DIG[this.val] || ''; },
        report(S) { return { estado: this.vdd(S) > 2 ? `entrada BCD = ${this.val}` : 'sem alimentação', valor: this.val, i: 0, v: this.vdd(S) }; } };
    }

    case 'ULN': { // ULN2003: 7 Darlington. entradas 1–7, saídas 16–10, 8 GND, 9 COM (díodos)
      const P = k => n[k - 1], GND = P(8), COM = P(9), nVt = 1.8 * VT, Is = 2.5e-9;
      return { ...base, on: Array(7).fill(false),
        stamp(S) {
          for (let k = 0; k < 7; k++) {
            const inp = P(1 + k), out = P(16 - k);
            S.g(inp, GND, 1 / 2700);
            S.g(out, GND, this.on[k] ? 1 / 1.5 : 1e-10);
            const v = S.v(out) - S.v(COM), id = Is * (expLim(v / nVt) - 1), gd = Is / nVt * dexpLim(v / nVt);
            S.g(out, COM, gd); S.i(out, COM, id - gd * v);
          }
        },
        accept(S) { for (let k = 0; k < 7; k++) this.on[k] = S.v(P(1 + k)) - S.v(GND) > 1.8; },
        report() { return { estado: `saídas ativas: ${this.on.map((b, k) => (b ? k + 1 : '')).filter(Boolean).join(', ') || 'nenhuma'}`, i: 0 }; } };
    }

    case 'OPAMP': { // LM358: amps [[out, in-, in+], ...], pinos 1..8 (4 GND, 8 VCC)
      const P = k => n[k - 1], VCC = P(8), GND = P(4), A = 3000, r = 20;
      return { ...base,
        alvo(S, [o, m, pl]) {
          const vg = S.v(GND), span = Math.max(0, S.v(VCC) - vg - 1.5), vd = S.v(P(pl)) - S.v(P(m));
          const th = Math.tanh(A * vd / Math.max(span, 0.1)); const t = vg + 0.02 + span * (0.5 + 0.5 * th);
          const dt = Math.max(span * 0.5 * (1 - th * th) * A / Math.max(span, 0.1), 1); // derivada mínima: ajuda o Newton a sair da saturação
          return { t, dt };
        },
        stamp(S) {
          S.g(VCC, GND, 1 / 10000);
          for (const amp of p.amps) {
            const [o, m, pl] = amp.map(P), { t, dt } = this.alvo(S, amp), g = 1 / r;
            const i = g * (S.v(o) - t);
            S.f(o, i); S.j(o, o, g); S.j(o, pl, -g * dt); S.j(o, m, g * dt);
            S.f(GND, -i); S.j(GND, o, -g); S.j(GND, pl, g * dt); S.j(GND, m, -g * dt);
            S.g(pl, GND, 1e-9); S.g(m, GND, 1e-9);
          }
        },
        report(S) { return { estado: p.amps.map((a, k) => `saída ${k + 1}: ${(S.v(P(a[0])) - S.v(GND)).toFixed(2)}V`).join(' · '), i: 0, v: S.v(P(p.amps[0][0])) - S.v(GND) }; } };
    }

    case 'REG': { // 7805: [entrada, massa, saída]
      const [IN, G, OUT] = n, r = 0.3;
      return { ...base,
        alvo(S) { return Math.max(0, Math.min(p.v || 5, S.v(IN) - S.v(G) - 2)); },
        stamp(S) {
          const vin = S.v(IN) - S.v(G); S.g(IN, G, 1 / 50000);
          const t = this.alvo(S), sat = vin - 2 < (p.v || 5), g = 1 / r;
          const i = g * (S.v(OUT) - S.v(G) - t);           // corrente que entra na saída
          S.f(OUT, i); S.j(OUT, OUT, g); S.j(OUT, G, -g);
          if (sat && vin > 2) { S.j(OUT, IN, -g); S.j(OUT, G, g); }
          S.f(IN, -i); S.j(IN, OUT, -g); S.j(IN, G, g);    // a corrente de saída vem da entrada
          if (sat && vin > 2) { S.j(IN, IN, g); S.j(IN, G, -g); }
        },
        report(S) { const vo = S.v(OUT) - S.v(G), vin = S.v(IN) - S.v(G);
          return { v: vo, i: (this.alvo(S) - vo) / r, estado: vin < 7 ? `entrada baixa (${vin.toFixed(1)}V < 7V)` : `regulado: ${vo.toFixed(2)}V` }; } };
    }

    case 'MOTOR': { // motor DC pequeno: resistência do enrolamento ~12Ω
      const r = 12;
      return { ...base,
        stamp(S) { S.g(n[0], n[1], 1 / r); },
        report(S) { const v = S.v(n[0]) - S.v(n[1]); const i = v / r;
          return { v, i, rpm: Math.round(Math.max(-1, Math.min(1, v / 6)) * 9000), estado: Math.abs(v) > 0.8 ? (v > 0 ? 'a rodar ↻' : 'a rodar ↺') : 'parado' }; } };
    }

    case 'RELAY': { // relé 5V: [bobina+, bobina−, COM, NA, NF]; bobina 70Ω
      const [B1, B2, COM, NO, NC] = n, rc = 70;
      return { ...base, on: false,
        stamp(S) { S.g(B1, B2, 1 / rc); S.g(COM, NO, this.on ? 20 : 1e-10); S.g(COM, NC, this.on ? 1e-10 : 20); },
        accept(S) { const i = Math.abs(S.v(B1) - S.v(B2)) / rc; if (i > 0.05) this.on = true; else if (i < 0.01) this.on = false; },
        report(S) { const v = S.v(B1) - S.v(B2); return { v, i: v / rc, estado: this.on ? 'ativado (COM→NA)' : 'repouso (COM→NF)', on: this.on }; } };
    }

    case 'OPTO': { // 4N35: pinos 1 A, 2 K, 3 NC, 4 E, 5 C, 6 B
      const [A, K, , E, C] = n, x = idx(`${el.id}#x`), nVt = 1.8 * VT, Is = 0.01 / Math.exp(1.2 / (1.8 * VT)), CTR = 1.0;
      const d = S => { const v = S.v(x) - S.v(K); return { v, id: Is * (expLim(v / nVt) - 1), gd: Is / nVt * dexpLim(v / nVt) }; };
      return { ...base, ifLag: 0,
        stamp(S) {
          S.g(A, x, 1 / 5); const { v, id, gd } = d(S); S.g(x, K, gd); S.i(x, K, id - gd * v);
          const vce = S.v(C) - S.v(E), th = Math.tanh(Math.max(vce, 0) / 0.15);
          const ic = CTR * this.ifLag * th, dd = vce > 0 ? CTR * this.ifLag * (1 - th * th) / 0.15 : 0;
          S.f(C, ic); S.f(E, -ic); S.j(C, C, dd); S.j(C, E, -dd); S.j(E, C, -dd); S.j(E, E, dd);
          S.g(C, E, 1e-10);
        },
        accept(S) { this.ifLag = Math.max(0, d(S).id); },
        report(S) { const vce = S.v(C) - S.v(E); const ic = CTR * this.ifLag * Math.tanh(Math.max(vce, 0) / 0.15);
          return { if: this.ifLag, ic, i: ic, v: vce, estado: this.ifLag > 5e-4 ? 'LED interno aceso — saída a conduzir' : 'desligado' }; } };
    }

    case 'HC595': { // pinos 1..16
      const P = k => n[k - 1], OUT = [15, 1, 2, 3, 4, 5, 6, 7], VCC = P(16), GND = P(8);
      return { ...base, sr: 0, latch: 0, pSr: false, pR: false,
        vcc(S) { return S.v(VCC) - S.v(GND); },
        stamp(S) {
          S.g(VCC, GND, 1 / 100000);
          const on = this.vcc(S) > 2, oe = on && S.v(P(13)) - S.v(GND) < this.vcc(S) / 2, g = 1 / 50;
          OUT.forEach((pin, k) => {
            if (!oe) { S.g(P(pin), GND, 1e-10); return; }
            S.g(P(pin), (this.latch >> k) & 1 ? VCC : GND, g);
          });
          if (on) S.g(P(9), (this.sr >> 7) & 1 ? VCC : GND, g);
        },
        accept(S) {
          const vcc = this.vcc(S); if (vcc <= 2) return;
          const hi = pin => S.v(P(pin)) - S.v(GND) > vcc / 2;
          const sck = hi(11), rck = hi(12);
          if (!hi(10)) this.sr = 0;
          else if (sck && !this.pSr) this.sr = ((this.sr << 1) | (hi(14) ? 1 : 0)) & 0xff;
          if (rck && !this.pR) this.latch = this.sr;
          this.pSr = sck; this.pR = rck;
        },
        report(S) {
          const bits = [...Array(8)].map((_, k) => (this.latch >> k) & 1 ? '1' : '0').join('');
          return { estado: this.vcc(S) > 2 ? `QA…QH = ${bits}` : 'sem alimentação', bits, i: 0, v: this.vcc(S) };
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
          const c = this.calc(S);
          const rows = [[c.ic, c.dIc], [c.ib, c.dIb], [-(c.ic + c.ib), c.dIe]];
          rows.forEach(([I, d], k) => { S.f(n[k], I); d.forEach((dv, j) => S.j(n[k], n[j], dv)); });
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
// ---------- modelos dos CI digitais com estado (DIG) ----------
const bits = (v, pins) => Object.fromEntries(pins.map((pin, k) => [pin, !!(v >> k & 1)]));
const SEG7 = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'cdefg', 'abc', 'abcdefg', 'abcfg'];
export const DIG_MODELS = {
  c90: { vcc: 5, gnd: 10, outs: [12, 9, 8, 11], init: () => ({ a: 0, b: 0, pa: false, pb: false }), // contador de décadas
    step(s, hi) { const ca = hi(14), cb = hi(1);
      if (hi(6) && hi(7)) { s.a = 1; s.b = 4; } else if (hi(2) && hi(3)) { s.a = 0; s.b = 0; }
      else { if (s.pa && !ca) s.a ^= 1; if (s.pb && !cb) s.b = (s.b + 1) % 5; }
      s.pa = ca; s.pb = cb; return { 12: !!s.a, ...bits(s.b, [9, 8, 11]) }; },
    estado: s => `conta ${s.a + 2 * s.b} (QA=${s.a})` },
  c93: { vcc: 5, gnd: 10, outs: [12, 9, 8, 11], init: () => ({ a: 0, b: 0, pa: false, pb: false }), // contador binário de 4 bits
    step(s, hi) { const ca = hi(14), cb = hi(1);
      if (hi(2) && hi(3)) { s.a = 0; s.b = 0; } else { if (s.pa && !ca) s.a ^= 1; if (s.pb && !cb) s.b = (s.b + 1) % 8; }
      s.pa = ca; s.pb = cb; return { 12: !!s.a, ...bits(s.b, [9, 8, 11]) }; },
    estado: s => `conta ${s.a + 2 * s.b} (QA=${s.a})` },
  c107: { vcc: 14, gnd: 7, outs: [3, 2, 5, 6], init: () => ({ q: [false, false], p: [false, false] }), // 2× flip-flop JK (flanco descendente)
    step(s, hi) { [[1, 4, 12, 13], [8, 11, 9, 10]].forEach(([j, k, clk, clr], i) => { const c = hi(clk);
        if (!hi(clr)) s.q[i] = false; else if (s.p[i] && !c) { const J = hi(j), K = hi(k); s.q[i] = J && K ? !s.q[i] : J ? true : K ? false : s.q[i]; }
        s.p[i] = c; });
      return { 3: s.q[0], 2: !s.q[0], 5: s.q[1], 6: !s.q[1] }; },
    estado: s => `Q1=${+s.q[0]} Q2=${+s.q[1]}` },
  c164: { vcc: 14, gnd: 7, outs: [3, 4, 5, 6, 10, 11, 12, 13], init: () => ({ q: 0, p: false }), // registo de deslocamento 8 bits
    step(s, hi) { const c = hi(8);
      if (!hi(9)) s.q = 0; else if (c && !s.p) s.q = ((s.q << 1) | (hi(1) && hi(2) ? 1 : 0)) & 255;
      s.p = c; return bits(s.q, [3, 4, 5, 6, 10, 11, 12, 13]); },
    estado: s => `QA…QH = ${[...Array(8).keys()].map(k => s.q >> k & 1).join('')}` },
  c138: { vcc: 16, gnd: 8, outs: [15, 14, 13, 12, 11, 10, 9, 7], init: () => ({ sel: -1 }), // descodificador 3→8 (saídas ativas a 0)
    step(s, hi) { const en = hi(6) && !hi(4) && !hi(5); s.sel = en ? (hi(1) ? 1 : 0) + (hi(2) ? 2 : 0) + (hi(3) ? 4 : 0) : -1;
      return Object.fromEntries([15, 14, 13, 12, 11, 10, 9, 7].map((pin, k) => [pin, k !== s.sel])); },
    estado: s => s.sel < 0 ? 'desativado (G1=1, G2A=G2B=0 para ativar)' : `saída Y${s.sel} ativa (0)` },
  c47: { vcc: 16, gnd: 8, outs: [13, 12, 11, 10, 9, 15, 14], od: true, init: () => ({ on: '' }), // BCD → 7 seg (ânodo comum, saídas a 0)
    step(s, hi) { const v = (hi(7) ? 1 : 0) + (hi(1) ? 2 : 0) + (hi(2) ? 4 : 0) + (hi(6) ? 8 : 0);
      s.on = !hi(3) ? 'abcdefg' : !hi(4) ? '' : (SEG7[v] || ''); s.v = v;
      return Object.fromEntries(Object.entries({ a: 13, b: 12, c: 11, d: 10, e: 9, f: 15, g: 14 }).map(([sg, pin]) => [pin, !s.on.includes(sg)])); },
    estado: s => `mostra ${s.v ?? 0} (segmentos ${s.on || '—'})` },
};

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
      dt: this.dt, t: this.t,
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
      const lim = it < 25 ? 0.5 : Math.max(1e-7, 0.5 * 0.7 ** ((it - 25) / 3)); // amortecimento adaptativo (oscilações)
      const sc = m > lim ? lim / m : 1;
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
