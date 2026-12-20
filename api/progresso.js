import { sql, send, readBody, isId } from './_db.js';

// GET ?aluno_id= -> [{licao, concluida_em}] | POST {aluno_id, licao}
export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const id = req.query?.aluno_id; if (!isId(id)) return send(res, 400, { erro: 'aluno_id em falta' });
      return send(res, 200, await sql`SELECT licao, concluida_em FROM progresso WHERE aluno_id = ${id}`);
    }
    if (req.method === 'POST') {
      const { aluno_id, licao } = await readBody(req);
      if (!isId(aluno_id) || !/^[a-z0-9-]{2,40}$/.test(String(licao))) return send(res, 400, { erro: 'Dados inválidos' });
      await sql`INSERT INTO progresso (aluno_id, licao) VALUES (${aluno_id}, ${licao}) ON CONFLICT DO NOTHING`;
      return send(res, 200, { ok: true });
    }
    return send(res, 405, { erro: 'Método não permitido' });
  } catch (e) { console.error(e); return send(res, 500, { erro: 'Erro no servidor' }); }
}
