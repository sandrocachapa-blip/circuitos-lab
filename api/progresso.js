import { sql, send, readBody, alunoDoToken, cors } from './_db.js';

// Requer sessão de aluno. GET -> [{licao, nota, concluida_em}] | POST {licao, ok?, nota?, tentativa?}
export default async function handler(req, res) {
  if (cors(req, res)) return;
  try {
    const aluno = await alunoDoToken(req);
    if (!aluno) return send(res, 401, { erro: 'Sessão expirada. Entre de novo.' });
    if (req.method === 'GET') return send(res, 200, await sql`SELECT licao, nota, concluida_em FROM progresso WHERE aluno_id = ${aluno}`);
    if (req.method === 'POST') {
      const b = await readBody(req); const { licao, nota, tentativa } = b; const ok = b.ok ?? true;
      if (!/^[a-z0-9-]{2,40}$/.test(String(licao))) return send(res, 400, { erro: 'Dados inválidos' });
      const n = nota !== null && nota !== undefined && Number.isFinite(+nota) ? Math.max(0, Math.min(100, Math.round(+nota))) : null;
      const recente = (await sql`SELECT count(*)::int AS n FROM tentativas WHERE aluno_id = ${aluno} AND em > now() - interval '1 minute'`)[0].n;
      if (recente > 60) return send(res, 429, { erro: 'Demasiados pedidos.' });
      if (tentativa) await sql`INSERT INTO tentativas (aluno_id, licao, ok, nota) VALUES (${aluno}, ${licao}, ${!!ok}, ${n})`;
      if (ok) await sql`INSERT INTO progresso (aluno_id, licao, nota) VALUES (${aluno}, ${licao}, ${n})
        ON CONFLICT (aluno_id, licao) DO UPDATE SET nota = GREATEST(progresso.nota, EXCLUDED.nota)`;
      await sql`UPDATE alunos SET ultimo_acesso = now() WHERE id = ${aluno}`;
      return send(res, 200, { ok: true });
    }
    return send(res, 405, { erro: 'Método não permitido' });
  } catch (e) { console.error(e); return send(res, 500, { erro: 'Erro no servidor' }); }
}
