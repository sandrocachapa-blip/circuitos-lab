import { randomBytes } from 'node:crypto';
import { sql, send, readBody, isId, hash, confere, cors } from './_db.js';
const pinValido = p => /^\d{4,8}$/.test(String(p || ''));

async function novaSessao() {
  const token = randomBytes(32).toString('hex');
  await sql`DELETE FROM formador_sessoes WHERE expira < now()`;
  await sql`INSERT INTO formador_sessoes (token, expira) VALUES (${token}, now() + interval '12 hours')`;
  return token;
}
async function autenticado(req) {
  const t = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!/^[a-f0-9]{64}$/.test(t)) return false;
  return (await sql`SELECT 1 FROM formador_sessoes WHERE token = ${t} AND expira > now()`).length > 0;
}
async function bloqueado() {
  const r = await sql`SELECT count(*)::int AS n FROM formador_falhas WHERE em > now() - interval '10 minutes'`;
  return r[0].n >= 8;
}

export default async function handler(req, res) {
  if (cors(req, res)) return;
  try {
    const b = req.method === 'POST' ? await readBody(req) : {};
    const acao = b.acao || req.query?.acao;
    const pinRow = async () => (await sql`SELECT valor FROM config WHERE chave = 'formador_pin'`)[0]?.valor;

    if (acao === 'estado') return send(res, 200, { temPin: !!(await pinRow()) });
    if (acao === 'definirPin') {
      if (await pinRow()) return send(res, 409, { erro: 'O PIN já foi definido.' });
      if (!pinValido(b.pin)) return send(res, 400, { erro: 'O PIN deve ter 4 a 8 algarismos.' });
      await sql`INSERT INTO config (chave, valor) VALUES ('formador_pin', ${hash(b.pin)}) ON CONFLICT DO NOTHING`;
      return send(res, 200, { token: await novaSessao() });
    }
    if (acao === 'entrar') {
      if (await bloqueado()) return send(res, 429, { erro: 'Demasiadas tentativas. Aguarde 10 minutos.' });
      const g = await pinRow(); if (!g) return send(res, 409, { erro: 'Ainda não há PIN definido.' });
      if (!confere(b.pin, g)) { await sql`INSERT INTO formador_falhas DEFAULT VALUES`; return send(res, 401, { erro: 'PIN errado.' }); }
      return send(res, 200, { token: await novaSessao() });
    }

    if (!(await autenticado(req))) return send(res, 401, { erro: 'Sessão inválida ou expirada.' });

    if (acao === 'resumo') {
      const alunos = await sql`SELECT a.id, a.nome, a.turma, a.criado_em, a.ultimo_acesso, (a.pin_hash IS NOT NULL) AS tem_password,
          (SELECT count(*)::int FROM circuitos c WHERE c.aluno_id = a.id) AS circuitos
        FROM alunos a ORDER BY a.turma NULLS LAST, a.nome`;
      const prog = await sql`SELECT aluno_id, licao, nota, concluida_em FROM progresso`;
      const tent = await sql`SELECT aluno_id, licao, count(*) FILTER (WHERE NOT ok)::int AS falhas, count(*)::int AS total, max(em) AS ultima
        FROM tentativas GROUP BY aluno_id, licao`;
      return send(res, 200, {
        alunos: alunos.map(a => ({ ...a, id: String(a.id) })),
        progresso: prog.map(p => ({ ...p, aluno_id: String(p.aluno_id) })),
        tentativas: tent.map(t => ({ ...t, aluno_id: String(t.aluno_id) })),
      });
    }
    if (acao === 'circuitos') {
      if (!isId(b.aluno_id)) return send(res, 400, { erro: 'aluno_id em falta' });
      const r = await sql`SELECT id, nome, atualizado FROM circuitos WHERE aluno_id = ${b.aluno_id} ORDER BY atualizado DESC`;
      return send(res, 200, r.map(x => ({ ...x, id: String(x.id) })));
    }
    if (acao === 'mudarTurma') {
      if (!isId(b.aluno_id)) return send(res, 400, { erro: 'aluno_id em falta' });
      const t = String(b.turma || '').trim().toUpperCase().slice(0, 40) || null;
      await sql`UPDATE alunos SET turma = ${t} WHERE id = ${b.aluno_id}`; return send(res, 200, { ok: true });
    }
    if (acao === 'reporPassword') {
      if (!isId(b.aluno_id)) return send(res, 400, { erro: 'aluno_id em falta' });
      await sql`UPDATE alunos SET pin_hash = NULL WHERE id = ${b.aluno_id}`; await sql`DELETE FROM aluno_sessoes WHERE aluno_id = ${b.aluno_id}`;
      return send(res, 200, { ok: true });
    }
    if (acao === 'apagarAluno') {
      if (!isId(b.aluno_id)) return send(res, 400, { erro: 'aluno_id em falta' });
      await sql`DELETE FROM alunos WHERE id = ${b.aluno_id}`; return send(res, 200, { ok: true });
    }
    if (acao === 'mudarPin') {
      if (!pinValido(b.novo)) return send(res, 400, { erro: 'O PIN deve ter 4 a 8 algarismos.' });
      if (!confere(b.pin, await pinRow())) return send(res, 401, { erro: 'PIN atual errado.' });
      await sql`UPDATE config SET valor = ${hash(b.novo)} WHERE chave = 'formador_pin'`; return send(res, 200, { ok: true });
    }
    if (acao === 'sair') { await sql`DELETE FROM formador_sessoes WHERE token = ${String(req.headers.authorization || '').replace(/^Bearer\s+/i, '')}`; return send(res, 200, { ok: true }); }
    return send(res, 400, { erro: 'Ação desconhecida' });
  } catch (e) { console.error(e); return send(res, 500, { erro: 'Erro no servidor' }); }
}
