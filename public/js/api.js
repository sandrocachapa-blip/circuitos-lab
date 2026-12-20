// Ligação ao servidor (Vercel + Neon), com alternativa local (localStorage) quando não há rede.
const LS = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem armazenamento */ } },
};

async function req(path, opts = {}) {
  try {
    const r = await fetch(`/api/${path}`, { ...opts, headers: { 'content-type': 'application/json' }, body: opts.body ? JSON.stringify(opts.body) : undefined });
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; }
}

export const store = LS;

export const api = {
  online: true,
  async entrar(nome, turma) {
    const r = await req('alunos', { method: 'POST', body: { nome, turma } });
    this.online = !!r;
    return r || { id: `local:${nome.toLowerCase()}`, nome, turma, local: true };
  },
  async tentativa(aluno, licao, ok, nota) {
    if (aluno && !aluno.local) await req('progresso', { method: 'POST', body: { aluno_id: aluno.id, licao, ok, nota, tentativa: true } });
  },
  async listar(aluno) {
    const r = aluno.local ? null : await req(`circuitos?aluno_id=${encodeURIComponent(aluno.id)}`);
    const locais = LS.get('cl_circuitos', []).filter(c => c.aluno === aluno.id);
    return [...(r || []), ...locais.filter(l => !(r || []).some(x => x.nome === l.nome))];
  },
  async abrir(item) {
    if (item.dados) return item;
    return await req(`circuitos?id=${encodeURIComponent(item.id)}`);
  },
  async guardar(aluno, { id, nome, dados }) {
    const r = aluno.local ? null : await req('circuitos', { method: 'POST', body: { id, aluno_id: aluno.id, nome, dados } });
    if (r) return r;
    const all = LS.get('cl_circuitos', []); const local = { id: id || `l${Date.now()}`, aluno: aluno.id, nome, dados, atualizado: new Date().toISOString() };
    LS.set('cl_circuitos', [...all.filter(c => !(c.aluno === aluno.id && c.nome === nome)), local]);
    return { ...local, local: true };
  },
  async apagar(item) {
    if (item.aluno || item.local) { LS.set('cl_circuitos', LS.get('cl_circuitos', []).filter(c => c.id !== item.id)); return true; }
    return !!(await req(`circuitos?id=${encodeURIComponent(item.id)}`, { method: 'DELETE' }));
  },
  async progresso(aluno) {
    const r = aluno.local ? null : await req(`progresso?aluno_id=${encodeURIComponent(aluno.id)}`);
    return new Set([...(r || []).map(x => x.licao), ...LS.get(`cl_prog_${aluno.id}`, [])]);
  },
  async concluir(aluno, licao, nota = null, registado = false) {
    LS.set(`cl_prog_${aluno.id}`, [...new Set([...LS.get(`cl_prog_${aluno.id}`, []), licao])]);
    if (!aluno.local && !registado) await req('progresso', { method: 'POST', body: { aluno_id: aluno.id, licao, nota } });
  },
};
