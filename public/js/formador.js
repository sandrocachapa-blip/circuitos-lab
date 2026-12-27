// Circuitos Lab — Painel do Formador: turmas, progresso, mapa da turma, dificuldades, exportação.
import { PACOTES } from './packages.js';
import { LESSONS } from './lessons.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const TOKEN_KEY = 'cl_formador_token';
const st = { token: localStorage.getItem(TOKEN_KEY), dados: null, turma: '__todas', busca: '', tab: 'alunos', ordem: 'nome' };

const ETAPAS = PACOTES.flatMap(p => [...p.licoes.map(id => ({ id, p: p.id })), { id: `q-${p.id}`, p: p.id, quiz: true }]);
const TITULO = Object.fromEntries([...LESSONS.map(l => [l.id, l.titulo]), ...PACOTES.map(p => [`q-${p.id}`, `Questionário — ${p.titulo}`])]);
const curto = id => { const p = PACOTES.find(x => x.licoes.includes(id) || `q-${x.id}` === id); return id.startsWith('q-') ? `Q${p.id.slice(1)}` : `${p.id.slice(1)}.${p.licoes.indexOf(id) + 1}`; };

async function api(acao, body = {}) {
  const r = await fetch(`${/appassets\.androidplatform\.net$/.test(location.hostname) ? 'https://circuitos-lab-chi.vercel.app' : ''}/api/formador`, { method: 'POST', headers: { 'content-type': 'application/json', ...(st.token ? { authorization: `Bearer ${st.token}` } : {}) }, body: JSON.stringify({ acao, ...body }) });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && acao !== 'entrar' && acao !== 'mudarPin') { sair(true); throw new Error(j.erro || 'Sessão expirada'); }
  if (!r.ok) throw new Error(j.erro || `Erro ${r.status}`);
  return j;
}

let toastT;
function toast(msg, kind = '') { const t = $('#toast'); t.textContent = msg; t.className = `toast ${kind}`; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3500); }
function modal(html, onMount) { $('#modalCard').className = 'modal-card wide'; $('#modalCard').innerHTML = html; $('#modal').hidden = false; onMount?.($('#modalCard')); }
const closeModal = () => { $('#modal').hidden = true; };
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });

// ------------------------------------------------------------------ entrada
async function ecraEntrada() {
  $('#fmActions').hidden = true;
  let temPin = true; try { temPin = (await api('estado')).temPin; } catch (e) { $('#fmMain').innerHTML = `<div class="login-card"><h2>Sem ligação</h2><p>${esc(e.message)}</p></div>`; return; }
  $('#fmMain').innerHTML = `<div class="login-card"><h2>${temPin ? '🔐 Entrar' : '🔑 Criar o PIN do formador'}</h2>
    <p>${temPin ? 'Introduza o PIN do formador.' : 'Primeiro acesso: escolha um PIN de 4 a 8 algarismos. Só quem souber o PIN poderá ver o progresso dos alunos.'}</p>
    <input type="password" id="pin1" inputmode="numeric" maxlength="8" placeholder="PIN" autocomplete="${temPin ? 'current-password' : 'new-password'}">
    ${temPin ? '' : '<input type="password" id="pin2" inputmode="numeric" maxlength="8" placeholder="Repita o PIN" autocomplete="new-password">'}
    <button class="btn gold" id="pinGo" style="width:100%">${temPin ? 'Entrar' : 'Guardar PIN e entrar'}</button>
    <p class="small" style="text-align:center;margin-top:16px"><a href="/" style="color:var(--gold)">← Voltar à app dos alunos</a></p></div>`;
  const go = async () => {
    const p1 = $('#pin1').value.trim();
    if (!/^\d{4,8}$/.test(p1)) { toast('O PIN deve ter 4 a 8 algarismos.', 'erro'); return; }
    if (!temPin && p1 !== $('#pin2').value.trim()) { toast('Os PIN não coincidem.', 'erro'); return; }
    try { const r = await api(temPin ? 'entrar' : 'definirPin', { pin: p1 }); st.token = r.token; localStorage.setItem(TOKEN_KEY, r.token); carregar(); }
    catch (e) { toast(e.message, 'erro'); }
  };
  $('#pinGo').onclick = go; document.querySelectorAll('#fmMain input').forEach(i => { i.onkeydown = e => { if (e.key === 'Enter') go(); }; });
  setTimeout(() => $('#pin1')?.focus(), 50);
}
function sair(expirou) { st.token = null; localStorage.removeItem(TOKEN_KEY); if (expirou) toast('A sessão expirou. Entre de novo.'); ecraEntrada(); }

// ------------------------------------------------------------------ dados
async function carregar() {
  $('#fmActions').hidden = false;
  $('#fmMain').innerHTML = '<div class="empty">A carregar…</div>';
  try { st.dados = preparar(await api('resumo')); render(); } catch (e) { if (st.token) $('#fmMain').innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
}
function preparar(d) {
  const por = new Map(d.alunos.map(a => [a.id, { ...a, prog: new Map(), tent: new Map() }]));
  d.progresso.forEach(p => por.get(p.aluno_id)?.prog.set(p.licao, p));
  d.tentativas.forEach(t => por.get(t.aluno_id)?.tent.set(t.licao, t));
  for (const a of por.values()) {
    a.feitas = ETAPAS.filter(e => a.prog.has(e.id)).length;
    a.pct = Math.round(100 * a.feitas / ETAPAS.length);
    a.aulas = LESSONS.filter(l => a.prog.has(l.id)).length;
    const notas = PACOTES.map(p => a.prog.get(`q-${p.id}`)?.nota).filter(n => n != null);
    a.quizMedia = notas.length ? Math.round(notas.reduce((s, n) => s + n, 0) / notas.length) : null; a.quizN = notas.length;
    a.falhas = [...a.tent.values()].reduce((s, t) => s + t.falhas, 0);
    a.ativo = (Date.now() - new Date(a.ultimo_acesso)) < 7 * 864e5;
  }
  return { alunos: [...por.values()], turmas: [...new Set(d.alunos.map(a => a.turma).filter(Boolean))].sort() };
}
function filtrados() {
  const q = st.busca.toLowerCase();
  return st.dados.alunos.filter(a => (st.turma === '__todas' || (st.turma === '__sem' ? !a.turma : a.turma === st.turma)) && (!q || a.nome.toLowerCase().includes(q)))
    .sort((x, y) => st.ordem === 'progresso' ? y.pct - x.pct : st.ordem === 'acesso' ? new Date(y.ultimo_acesso) - new Date(x.ultimo_acesso) : st.ordem === 'falhas' ? y.falhas - x.falhas : x.nome.localeCompare(y.nome, 'pt'));
}
const dataPT = d => d ? new Date(d).toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';

// ------------------------------------------------------------------ interface
function render() {
  const A = filtrados(); const d = st.dados;
  const media = A.length ? Math.round(A.reduce((s, a) => s + a.pct, 0) / A.length) : 0;
  const qn = A.filter(a => a.quizMedia != null);
  $('#fmMain').innerHTML = `
    <div class="filters">
      <select id="fTurma"><option value="__todas">Todas as turmas</option>${d.turmas.map(t => `<option${st.turma === t ? ' selected' : ''}>${esc(t)}</option>`).join('')}<option value="__sem"${st.turma === '__sem' ? ' selected' : ''}>Sem turma</option></select>
      <input type="text" id="fBusca" placeholder="Procurar aluno…" value="${esc(st.busca)}">
      <select id="fOrdem">${[['nome', 'Ordenar por nome'], ['progresso', 'Por progresso'], ['acesso', 'Por último acesso'], ['falhas', 'Por dificuldades']].map(([v, t]) => `<option value="${v}"${st.ordem === v ? ' selected' : ''}>${t}</option>`).join('')}</select>
      <a class="btn ghost" href="/" target="_blank">Abrir a app ↗</a>
    </div>
    <div class="kpis">
      <div class="kpi"><small>Alunos</small><b>${A.length}</b></div>
      <div class="kpi"><small>Ativos (7 dias)</small><b>${A.filter(a => a.ativo).length}</b></div>
      <div class="kpi"><small>Progresso médio</small><b>${media}%</b></div>
      <div class="kpi"><small>Aulas concluídas</small><b>${A.reduce((s, a) => s + a.aulas, 0)}</b></div>
      <div class="kpi"><small>Média questionários</small><b>${qn.length ? Math.round(qn.reduce((s, a) => s + a.quizMedia, 0) / qn.length) + '%' : '—'}</b></div>
    </div>
    <nav class="tabs" id="fTabs">${[['alunos', '👥 Alunos'], ['mapa', '🗺 Mapa da turma'], ['dif', '⚠ Dificuldades'], ['mod', '📚 Módulos']].map(([k, t]) => `<button data-t="${k}" class="${st.tab === k ? 'on' : ''}">${t}</button>`).join('')}</nav>
    <div class="tab" ${st.tab !== 'alunos' ? 'hidden' : ''}>${tabAlunos(A)}</div>
    <div class="tab" ${st.tab !== 'mapa' ? 'hidden' : ''}>${tabMapa(A)}</div>
    <div class="tab" ${st.tab !== 'dif' ? 'hidden' : ''}>${tabDificuldades(A)}</div>
    <div class="tab" ${st.tab !== 'mod' ? 'hidden' : ''}>${tabModulos(A)}</div>`;
  $('#fTurma').onchange = e => { st.turma = e.target.value; render(); };
  $('#fOrdem').onchange = e => { st.ordem = e.target.value; render(); };
  $('#fBusca').oninput = e => { st.busca = e.target.value; clearTimeout(st.bt); st.bt = setTimeout(() => { render(); const i = $('#fBusca'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); };
  document.querySelectorAll('#fTabs button').forEach(b => b.onclick = () => { st.tab = b.dataset.t; render(); });
  document.querySelectorAll('[data-aluno]').forEach(el => el.onclick = () => detalhe(el.dataset.aluno));
}

function tabAlunos(A) {
  if (!A.length) return '<div class="empty">Ainda não há alunos. Os alunos aparecem aqui quando entram na app com o nome (e a turma).</div>';
  return `<div class="tbl-wrap"><table class="tbl"><tr><th>Aluno</th><th>Turma</th><th>Progresso</th><th>Aulas</th><th>Questionários</th><th>Tentativas falhadas</th><th>Circuitos</th><th>Último acesso</th></tr>
    ${A.map(a => `<tr class="click" data-aluno="${a.id}"><td><b>${esc(a.nome)}</b>${a.tem_password ? '' : ' <span class="tag" title="Ainda não criou palavra-passe">sem palavra-passe</span>'}</td><td>${a.turma ? `<span class="tag">${esc(a.turma)}</span>` : '<span class="muted">—</span>'}</td>
      <td><span class="pbar"><i style="width:${a.pct}%"></i></span>${a.pct}%</td><td>${a.aulas} / ${LESSONS.length}</td>
      <td>${a.quizN ? `${a.quizN}/${PACOTES.length} · média ${a.quizMedia}%` : '<span class="muted">—</span>'}</td>
      <td class="${a.falhas > 5 ? 'bad' : ''}">${a.falhas}</td><td>${a.circuitos}</td><td class="${a.ativo ? 'good' : 'muted'}">${dataPT(a.ultimo_acesso)}</td></tr>`).join('')}</table></div>`;
}

function tabMapa(A) {
  if (!A.length) return '<div class="empty">Sem alunos para mostrar.</div>';
  return `<div class="legend"><span><b class="good">✓</b> concluída (nota do questionário)</span><span><b class="bad">2</b> tentativas falhadas, ainda não concluída</span><span>· por fazer</span><span>Passe o rato nos títulos para ver o nome da aula.</span></div>
    <div class="tbl-wrap"><table class="tbl mapa"><tr><th class="name"></th>${PACOTES.map(p => `<th class="mod" colspan="${p.licoes.length + 1}">${esc(p.titulo.split('·')[0].trim())}</th>`).join('')}</tr>
    <tr><th class="name">Aluno</th>${ETAPAS.map((e, k) => `<th class="c${k === 0 || ETAPAS[k - 1].p !== e.p ? ' first' : ''}" title="${esc(TITULO[e.id])}">${curto(e.id)}</th>`).join('')}</tr>
    ${A.map(a => `<tr class="click" data-aluno="${a.id}"><td class="name"><b>${esc(a.nome)}</b> <span class="muted small">${a.pct}%</span></td>${ETAPAS.map((e, k) => {
      const f = k === 0 || ETAPAS[k - 1].p !== e.p ? ' first' : ''; const p = a.prog.get(e.id), t = a.tent.get(e.id);
      if (p) return `<td class="c ok${f}" title="${esc(TITULO[e.id])} — concluída ${dataPT(p.concluida_em)}">${e.quiz && p.nota != null ? p.nota : '✓'}</td>`;
      if (t?.falhas) return `<td class="c ko${f}" title="${esc(TITULO[e.id])} — ${t.falhas} tentativa(s) falhada(s)">${t.falhas}</td>`;
      return `<td class="c na${f}">·</td>`; }).join('')}</tr>`).join('')}</table></div>`;
}

function tabDificuldades(A) {
  const linhas = ETAPAS.map(e => {
    const tent = A.filter(a => a.tent.has(e.id) || a.prog.has(e.id)), feitos = A.filter(a => a.prog.has(e.id));
    const falhas = A.reduce((s, a) => s + (a.tent.get(e.id)?.falhas || 0), 0);
    return { e, tent: tent.length, feitos: feitos.length, falhas, taxa: tent.length ? feitos.length / tent.length : null };
  }).filter(l => l.tent).sort((x, y) => (x.taxa - y.taxa) || (y.falhas - x.falhas));
  if (!linhas.length) return '<div class="empty">Ainda não há tentativas registadas.</div>';
  return `<p class="small muted">Aulas ordenadas da mais difícil para a mais fácil (percentagem de alunos que concluíram, entre os que tentaram). Bom ponto de partida para rever matéria na aula.</p>
    <div class="tbl-wrap"><div class="diff-row"><span>Aula</span><span>Tentaram / concluíram</span><span>Falhas</span><span>Taxa de sucesso</span></div>
    ${linhas.map(l => `<div class="diff-row"><span>${esc(TITULO[l.e.id])}</span><span>${l.tent} / ${l.feitos}</span><span class="${l.falhas > 3 ? 'bad' : ''}">${l.falhas}</span>
      <span><span class="pbar" style="width:90px"><i style="width:${Math.round(100 * l.taxa)}%;background:${l.taxa < 0.5 ? 'var(--red)' : l.taxa < 0.8 ? 'var(--gold)' : 'var(--green)'}"></i></span>${Math.round(100 * l.taxa)}%</span></div>`).join('')}</div>`;
}

function tabModulos(A) {
  return `<div class="modgrid">${PACOTES.map(p => {
    const ids = [...p.licoes, `q-${p.id}`]; const n = A.length || 1;
    const pct = Math.round(100 * A.reduce((s, a) => s + ids.filter(id => a.prog.has(id)).length, 0) / (ids.length * n));
    const completos = A.filter(a => ids.every(id => a.prog.has(id))).length;
    const notas = A.map(a => a.prog.get(`q-${p.id}`)?.nota).filter(x => x != null);
    return `<div class="modcard"><h4>${esc(p.titulo)}</h4><small class="muted">${esc(p.subtitulo)} · ${p.licoes.length} aulas</small>
      <div style="margin-top:10px"><span class="pbar" style="width:70%"><i style="width:${pct}%"></i></span>${pct}%</div>
      <div class="row2"><span>Módulo completo: <b>${completos}</b> aluno(s)</span><span>Quiz: ${notas.length ? `média <b>${Math.round(notas.reduce((s, x) => s + x, 0) / notas.length)}%</b>` : '—'}</span></div></div>`;
  }).join('')}</div>`;
}

// ------------------------------------------------------------------ detalhe do aluno
async function detalhe(id) {
  const a = st.dados.alunos.find(x => x.id === id); if (!a) return;
  modal(`<div class="det"><h3>${esc(a.nome)}</h3><div class="small muted">Turma: ${esc(a.turma || '—')} · desde ${dataPT(a.criado_em)} · último acesso ${dataPT(a.ultimo_acesso)}</div>
    <div style="margin:10px 0"><span class="pbar" style="width:60%"><i style="width:${a.pct}%"></i></span><b>${a.pct}%</b> — ${a.aulas}/${LESSONS.length} aulas, ${a.quizN}/${PACOTES.length} questionários</div>
    ${PACOTES.map(p => `<div class="mod">${esc(p.titulo)}</div>${[...p.licoes, `q-${p.id}`].map(lid => { const pr = a.prog.get(lid), t = a.tent.get(lid);
      return `<div class="li"><span>${pr ? '✅' : t?.falhas ? '🔸' : '⬜'} ${esc(TITULO[lid])}</span><span class="muted">${pr ? (pr.nota != null ? `<b class="good">${pr.nota}%</b> · ` : '') + dataPT(pr.concluida_em) : ''}${t?.falhas ? ` <span class="bad">${t.falhas} falha(s)</span>` : ''}</span></div>`; }).join('')}`).join('')}
    <div class="mod">Circuitos guardados</div><div id="dCirc" class="small muted">A carregar…</div>
    <div class="row" style="margin-top:16px"><button class="btn ghost" id="dTurma">Mudar turma</button><button class="btn ghost" id="dPass">Repor palavra-passe</button><button class="btn ghost" id="dDel" style="border-color:#7a2c25;color:var(--red)">Apagar aluno</button><button class="btn gold" id="dClose">Fechar</button></div></div>`, () => {
    $('#dClose').onclick = closeModal;
    $('#dTurma').onclick = () => modal(`<h2>Mudar turma</h2><p>${esc(a.nome)}</p><input type="text" id="nt" value="${esc(a.turma || '')}" placeholder="Turma (vazio = sem turma)" style="text-transform:uppercase">
      <div class="row"><button class="btn gold" id="ntOk">Guardar</button><button class="btn ghost" id="ntNo">Cancelar</button></div>`, () => {
      $('#ntNo').onclick = () => detalhe(id);
      $('#ntOk').onclick = async () => { try { await api('mudarTurma', { aluno_id: id, turma: $('#nt').value }); toast('Turma atualizada.', 'ok'); closeModal(); carregar(); } catch (e) { toast(e.message, 'erro'); } };
    });
    $('#dPass').onclick = () => modal(`<h2>Repor palavra-passe</h2><p>${esc(a.nome)} vai escolher uma palavra-passe nova da próxima vez que entrar (o progresso mantém-se). As sessões abertas são terminadas.</p>
      <div class="row"><button class="btn gold" id="rpOk">Repor</button><button class="btn ghost" id="rpNo">Cancelar</button></div>`, () => {
      $('#rpNo').onclick = () => detalhe(id);
      $('#rpOk').onclick = async () => { try { await api('reporPassword', { aluno_id: id }); toast('Palavra-passe reposta.', 'ok'); closeModal(); carregar(); } catch (e) { toast(e.message, 'erro'); } };
    });
    $('#dDel').onclick = () => modal(`<h2>Apagar aluno</h2><p>Vai apagar <b>${esc(a.nome)}</b> com todo o progresso, tentativas e ${a.circuitos} circuito(s). Esta ação não pode ser desfeita.</p>
      <div class="row"><button class="btn gold" id="delOk" style="background:var(--red);color:#fff">Apagar definitivamente</button><button class="btn ghost" id="delNo">Cancelar</button></div>`, () => {
      $('#delNo').onclick = () => detalhe(id);
      $('#delOk').onclick = async () => { try { await api('apagarAluno', { aluno_id: id }); toast('Aluno apagado.', 'ok'); closeModal(); carregar(); } catch (e) { toast(e.message, 'erro'); } };
    });
    api('circuitos', { aluno_id: id }).then(list => {
      const el = $('#dCirc'); if (!el) return;
      el.innerHTML = list.length ? list.map(c => `<div class="li"><span>📐 ${esc(c.nome)}</span><span><span class="muted">${dataPT(c.atualizado)}</span> <a class="btn ghost small" href="/?ver=${c.id}" target="_blank">Abrir ↗</a></span></div>`).join('') : 'Nenhum circuito guardado.';
    }).catch(() => {});
  });
}

// ------------------------------------------------------------------ exportação e ações
function exportarCSV() {
  const A = filtrados(); const sep = ';';
  const cab = ['Aluno', 'Turma', 'Progresso %', 'Aulas concluídas', ...PACOTES.map(p => `${p.titulo.split('·')[0].trim()} %`), ...PACOTES.map(p => `Quiz ${p.id.slice(1)} (%)`), 'Tentativas falhadas', 'Circuitos', 'Último acesso'];
  const linhas = A.map(a => [a.nome, a.turma || '', a.pct, a.aulas,
    ...PACOTES.map(p => { const ids = [...p.licoes, `q-${p.id}`]; return Math.round(100 * ids.filter(id => a.prog.has(id)).length / ids.length); }),
    ...PACOTES.map(p => a.prog.get(`q-${p.id}`)?.nota ?? ''), a.falhas, a.circuitos, dataPT(a.ultimo_acesso)]);
  const csv = '\ufeff' + [cab, ...linhas].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(sep)).join('\r\n');
  const nome = `Circuitos Lab - progresso${st.turma.startsWith('__') ? '' : ` - ${st.turma}`}.csv`;
  if (window.AndroidApp?.saveFile) { window.AndroidApp.saveFile(nome, 'text/csv', btoa(unescape(encodeURIComponent(csv)))); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = nome; document.body.appendChild(a); a.click(); a.remove();
  toast('Ficheiro exportado (abre no Excel).', 'ok');
}
$('#fRefresh').onclick = carregar;
$('#fCsv').onclick = exportarCSV;
$('#fPrint').onclick = () => (window.AndroidApp?.printPage ? window.AndroidApp.printPage('Circuitos Lab - painel do formador') : print());
$('#fSair').onclick = async () => { try { await api('sair'); } catch { /* já saiu */ } sair(); };
$('#fPin').onclick = () => modal(`<h2>Mudar PIN</h2><input type="password" id="p0" inputmode="numeric" maxlength="8" placeholder="PIN atual"><input type="password" id="p1" inputmode="numeric" maxlength="8" placeholder="Novo PIN (4–8 algarismos)"><input type="password" id="p2" inputmode="numeric" maxlength="8" placeholder="Repita o novo PIN">
  <div class="row"><button class="btn gold" id="pOk">Guardar</button><button class="btn ghost" id="pNo">Cancelar</button></div>`, () => {
  $('#pNo').onclick = closeModal;
  $('#pOk').onclick = async () => {
    if ($('#p1').value !== $('#p2').value) { toast('Os PIN novos não coincidem.', 'erro'); return; }
    try { await api('mudarPin', { pin: $('#p0').value, novo: $('#p1').value }); toast('PIN alterado.', 'ok'); closeModal(); } catch (e) { toast(e.message, 'erro'); }
  };
});

if (st.token) carregar(); else ecraEntrada();
