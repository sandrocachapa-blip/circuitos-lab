// Ligação ao servidor (Vercel + Neon) com sessão do aluno; alternativa local quando não há rede.
const LS = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem armazenamento */ } },
};
export const store = LS;

// Na app Android (páginas servidas dentro da app) a API está no servidor público.
export const API_BASE = /appassets\.androidplatform\.net$/.test(location.hostname) ? 'https://circuitos-lab-chi.vercel.app' : '';
let token = null, onExpira = null;
export function setSessao(t, cb) { token = t; if (cb) onExpira = cb; }

/** Pedido à API. Devolve {ok, status, data}. status 0 = sem rede. */
async function call(path, { method = 'GET', body, auth = token } = {}) {
  try {
    const r = await fetch(`${API_BASE}/api/${path}`, { method, headers: { 'content-type': 'application/json', ...(auth ? { authorization: `Bearer ${auth}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const data = await r.json().catch(() => ({}));
    if (r.status === 401 && auth && auth === token && path !== 'alunos') onExpira?.();
    return { ok: r.ok, status: r.status, data };
  } catch { return { ok: false, status: 0, data: {} }; }
}
const req = async (path, opts) => { const r = await call(path, opts); return r.ok ? r.data : null; };

export const api = {
  /** acao: 'entrar' | 'registar' | 'definirPassword'. Devolve {aluno} | {precisaPassword} | {erro} | {offline}. */
  async conta(acao, nome, password, turma) {
    const r = await call('alunos', { method: 'POST', body: { acao, nome, password, turma }, auth: null });
    if (r.status === 0) return { offline: true };
    if (!r.ok) return { erro: r.data.erro || `Erro ${r.status}` };
    if (r.data.precisaPassword) return { precisaPassword: true, nome: r.data.nome };
    return { aluno: r.data };
  },
  async eu() { const r = await call('alunos', { method: 'POST', body: { acao: 'eu' } }); return r.status === 0 ? 'offline' : r.ok ? r.data : null; },
  async sair() { await call('alunos', { method: 'POST', body: { acao: 'sair' } }); },
  localAluno: nome => ({ id: `local:${nome.toLowerCase()}`, nome, local: true }),

  async tentativa(aluno, licao, ok, nota) { if (aluno && !aluno.local) await req('progresso', { method: 'POST', body: { licao, ok, nota, tentativa: true } }); },
  async listar(aluno) {
    const r = aluno.local ? null : await req('circuitos');
    const locais = LS.get('cl_circuitos', []).filter(c => c.aluno === aluno.id);
    return [...(r || []), ...locais.filter(l => !(r || []).some(x => x.nome === l.nome))];
  },
  async abrir(item, authExtra) { if (item.dados) return item; return await req(`circuitos?id=${encodeURIComponent(item.id)}`, authExtra ? { auth: authExtra } : undefined); },
  async guardar(aluno, { id, nome, dados }) {
    const r = aluno.local ? null : await req('circuitos', { method: 'POST', body: { id, nome, dados } });
    if (r) return r;
    const all = LS.get('cl_circuitos', []); const local = { id: id && String(id).startsWith('l') ? id : `l${Date.now()}`, aluno: aluno.id, nome, dados, atualizado: new Date().toISOString() };
    LS.set('cl_circuitos', [...all.filter(c => !(c.aluno === aluno.id && (c.nome === nome || c.id === local.id))), local]);
    return { ...local, local: true };
  },
  async apagar(item) {
    if (item.aluno || item.local) { LS.set('cl_circuitos', LS.get('cl_circuitos', []).filter(c => c.id !== item.id)); return true; }
    return !!(await req(`circuitos?id=${encodeURIComponent(item.id)}`, { method: 'DELETE' }));
  },
  async progresso(aluno) {
    const r = aluno.local ? null : await req('progresso');
    return new Set([...(r || []).map(x => x.licao), ...LS.get(`cl_prog_${aluno.id}`, [])]);
  },
  async concluir(aluno, licao, nota = null, registado = false) {
    LS.set(`cl_prog_${aluno.id}`, [...new Set([...LS.get(`cl_prog_${aluno.id}`, []), licao])]);
    if (!aluno.local && !registado) await req('progresso', { method: 'POST', body: { licao, nota } });
  },
};
