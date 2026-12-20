// Código de cores das resistências (4 e 5 faixas).
export const CORES = [
  { nome: 'preto', hex: '#111111', d: 0, m: 1 },
  { nome: 'castanho', hex: '#7b3f00', d: 1, m: 10, t: '±1%' },
  { nome: 'vermelho', hex: '#d11a1a', d: 2, m: 100, t: '±2%' },
  { nome: 'laranja', hex: '#ff8000', d: 3, m: 1e3 },
  { nome: 'amarelo', hex: '#eedd00', d: 4, m: 1e4 },
  { nome: 'verde', hex: '#13a33b', d: 5, m: 1e5, t: '±0,5%' },
  { nome: 'azul', hex: '#2348d6', d: 6, m: 1e6, t: '±0,25%' },
  { nome: 'violeta', hex: '#8a2be2', d: 7, m: 1e7, t: '±0,1%' },
  { nome: 'cinzento', hex: '#8a8a8a', d: 8, t: '±0,05%' },
  { nome: 'branco', hex: '#f5f5f5', d: 9 },
  { nome: 'dourado', hex: '#c9a227', m: 0.1, t: '±5%' },
  { nome: 'prateado', hex: '#c0c0c0', m: 0.01, t: '±10%' },
];
const C = Object.fromEntries(CORES.map(c => [c.nome, c]));

/** Valor a partir das faixas (nomes). 4 faixas: d d m t; 5 faixas: d d d m t. */
export function valorDasFaixas(faixas) {
  const n = faixas.length === 5 ? 3 : 2;
  const dig = faixas.slice(0, n).map(f => C[f].d).join('');
  return { r: +dig * C[faixas[n]].m, tol: C[faixas[n + 1]]?.t || '' };
}
/** Faixas a partir do valor. */
export function faixasDoValor(r, n = 5, tol = n === 5 ? 'castanho' : 'dourado') {
  const k = n === 5 ? 3 : 2; let exp = Math.floor(Math.log10(r)) - (k - 1);
  let dig = Math.round(r / 10 ** exp); if (String(dig).length > k) { exp++; dig = Math.round(r / 10 ** exp); }
  const mult = exp === -1 ? 'dourado' : exp === -2 ? 'prateado' : CORES.find(c => c.m === 10 ** exp)?.nome;
  return [...String(dig).padStart(k, '0')].map(x => CORES[+x].nome).concat(mult, tol);
}
export function fmtValor(r) { return r >= 1e6 ? `${+(r / 1e6).toFixed(2)} MΩ` : r >= 1e3 ? `${+(r / 1e3).toFixed(2)} kΩ` : `${+r.toFixed(2)} Ω`; }

export function resistorSVG(faixas, w = 260) {
  const n = faixas.length, xs = n === 5 ? [62, 86, 110, 134, 188] : [70, 98, 126, 186];
  return `<svg viewBox="0 0 260 70" width="${w}" xmlns="http://www.w3.org/2000/svg">
    <line x1="0" y1="35" x2="260" y2="35" stroke="#b8bcc4" stroke-width="4"/>
    <rect x="40" y="14" width="180" height="42" rx="20" fill="#5a9be0" stroke="#3d78ba" stroke-width="2"/>
    ${faixas.map((f, k) => `<rect x="${xs[k]}" y="14" width="13" height="42" fill="${C[f].hex}"/>`).join('')}
    <rect x="46" y="18" width="168" height="8" rx="4" fill="#ffffff" opacity=".18"/></svg>`;
}
