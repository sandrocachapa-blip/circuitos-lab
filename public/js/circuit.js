// Modelo do circuito montado na breadboard: peças, furos ocupados e geração da netlist.
import { hole, netOf, setBoard, TIPO } from './board.js';
import { PARTS, toElements, isBateria } from './parts.js';

export class Circuit {
  constructor() { this.parts = []; this.seq = 1; this.layout = {}; }

  occupied() {
    const m = new Map();
    for (const p of this.parts) if (p.tipo !== 'crocodilo') for (const h of p.pins) m.set(h, p.id);
    return m;
  }

  /** Verifica se a peça pode ser colocada nestes furos. Devolve mensagem de erro ou null. */
  check(tipo, pins) {
    if (!PARTS[tipo]) return 'Peça desconhecida.';
    if (!pins || pins.some(h => !hole(h))) return 'A peça não cabe nessa posição.';
    if (new Set(pins).size !== pins.length) return 'Os terminais têm de ficar em furos diferentes.';
    const occ = this.occupied();
    const ocupado = tipo === 'crocodilo' ? null : pins.find(h => occ.has(h));
    if (ocupado) return `O furo ${ocupado.toUpperCase()} já está ocupado.`;
    if (tipo === 'fonte' && this.parts.some(p => p.tipo === 'fonte')) return 'Já existe uma fonte na breadboard.';
    if (PARTS[tipo].modo === 'dois' && tipo !== 'jumper' && tipo !== 'crocodilo' && netOf(pins[0]) === netOf(pins[1]))
      return 'Os dois terminais ficaram na mesma fila ligada — a peça ficaria em curto. Coloque-os em colunas diferentes.';
    return null;
  }

  add({ tipo, pins, params = {}, id }) {
    const erro = this.check(tipo, pins);
    if (erro) return { ok: false, erro };
    const part = { id: id || `${tipo}-${this.seq++}`, tipo, pins: [...pins], params: { ...PARTS[tipo].params, ...params } };
    this.parts.push(part);
    return { ok: true, part };
  }

  /** Muda os furos de uma peça já colocada. Devolve mensagem de erro ou null (e aplica a mudança). */
  move(id, pins) {
    const part = this.get(id); if (!part) return 'Peça inexistente.';
    if (!pins || pins.some(h => !hole(h))) return 'A peça não cabe nessa posição.';
    if (new Set(pins).size !== pins.length) return 'Os terminais têm de ficar em furos diferentes.';
    if (PARTS[part.tipo].modo !== 'dois' && part.tipo !== 'fonte' && pins.some(h => hole(h).rail)) return 'Esta peça não pode ficar nas calhas.';
    const occ = this.occupied(); const o = part.tipo === 'crocodilo' ? null : pins.find(h => occ.has(h) && occ.get(h) !== id);
    if (o) return `O furo ${o.toUpperCase()} já está ocupado.`;
    if (PARTS[part.tipo].modo === 'dois' && part.tipo !== 'jumper' && part.tipo !== 'crocodilo' && netOf(pins[0]) === netOf(pins[1])) return 'Os dois terminais ficariam em curto na mesma fila.';
    part.pins = [...pins]; return null;
  }

  remove(id) { this.parts = this.parts.filter(p => p.id !== id); }
  get(id) { return this.parts.find(p => p.id === id); }
  partAt(holeId) { return this.parts.find(p => p.pins.includes(holeId)); }
  clear() { this.parts = []; this.layout = {}; }

  /** Resolve redes: ligações internas da breadboard + jumpers + massa comum da fonte. */
  resolver() {
    const parent = new Map();
    const find = x => { while (parent.has(x) && parent.get(x) !== x) x = parent.get(x); return x; };
    const union = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent.set(rb, ra); };
    for (const p of this.parts) {
      for (const h of p.pins) if (!parent.has(netOf(h))) parent.set(netOf(h), netOf(h));
      if ((p.tipo === 'jumper' || p.tipo === 'crocodilo') && !p.params?.soltas?.[0] && !p.params?.soltas?.[1]) union(netOf(p.pins[0]), netOf(p.pins[1]));
      if (p.tipo === 'fonte') union(netOf(p.pins[1]), netOf(p.pins[2]));
    }
    return h => find(netOf(h));
  }

  /** Netlist para o simulador. clone=true copia os parâmetros (para verificações sem efeitos). */
  toNetlist({ clone = false, override = {} } = {}) {
    const net = this.resolver();
    const elements = [];
    for (const part of this.parts) {
      const p = clone ? { ...part, params: { ...part.params, ...(override[part.id] || {}) } } : part;
      elements.push(...toElements(p, k => net(part.pins[k])));
    }
    const fonte = this.parts.find(p => p.tipo === 'fonte');
    const pilha = this.parts.find(p => isBateria(p.tipo));
    const ground = fonte ? net(fonte.pins[1]) : pilha ? net(pilha.pins[1]) : (elements[0]?.nodes[0] ?? '0');
    return { ground, elements };
  }

  serialize() { return { versao: 1, board: TIPO, layout: this.layout, parts: this.parts.map(p => ({ id: p.id, tipo: p.tipo, pins: p.pins, params: { ...p.params, queimado: undefined } })) }; }

  static load(data) {
    setBoard(data?.board || 'inteira');
    const c = new Circuit();
    for (const p of data?.parts || []) c.add(p);
    c.layout = { ...(data?.layout || {}) };
    const nums = c.parts.map(p => +p.id.split('-').pop()).filter(Number.isFinite);
    c.seq = (nums.length ? Math.max(...nums) : 0) + 1;
    return c;
  }
}
