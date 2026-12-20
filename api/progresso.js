import { sql, send, readBody, isId } from './_db.js';

// GET ?aluno_id= -> [{licao, nota, concluida_em}]
// POST {aluno_id, licao, ok?, nota?, tentativa?}  — regista a tentativa e, se ok, a conclusão (guarda a melhor nota)
export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const id = req.query?.aluno_id; if (!isId(id)) return send(res, 400, { erro: 'aluno_id em falta' });
      return send(res, 200, await sql`SELECT licao, nota, concluida_em FROM progresso WHERE aluno_id = ${id}`);
    }
    if (req.method === 'POST') {
      const body = await readBody(req); const { aluno_id, licao, nota, tentativa } = body;
      const ok = body.ok ?? true;
      if (!isId(aluno_id) || !/^[a-z0-9-]{2,40}$/.test(String(licao))) return send(res, 400, { erro: 'Dados inválidos' });
      const n = Number.isFinite(+nota) && nota !== null && nota !== undefined ? Math.max(0, Math.min(100, Math.round(+nota))) : null;
      if (tentativa) await sql`INSERT INTO tentativas (aluno_id, licao, ok, nota) VALUES (${aluno_id}, ${licao}, ${!!ok}, ${n})`;
      if (ok) await sql`INSERT INTO progresso (aluno_id, licao, nota) VALUES (${aluno_id}, ${licao}, ${n})
        ON CONFLICT (aluno_id, licao) DO UPDATE SET nota = GREATEST(progresso.nota, EXCLUDED.nota)`;
      await sql`UPDATE alunos SET ultimo_acesso = now() WHERE id = ${aluno_id}`;
      return send(res, 200, { ok: true });
    }
    return send(res, 405, { erro: 'Método não permitido' });
  } catch (e) { console.error(e); return send(res, 500, { erro: 'Erro no servidor' }); }
}
