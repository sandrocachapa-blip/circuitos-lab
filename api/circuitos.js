import { sql, send, readBody, isId } from './_db.js';

// GET ?aluno_id= -> lista | GET ?id= -> circuito | POST {id?, aluno_id, nome, dados} | DELETE ?id=
export default async function handler(req, res) {
  try {
    const q = req.query || {};
    if (req.method === 'GET') {
      if (isId(q.id)) {
        const r = await sql`SELECT id, aluno_id, nome, dados, atualizado FROM circuitos WHERE id = ${q.id}`;
        return r.length ? send(res, 200, { ...r[0], id: String(r[0].id) }) : send(res, 404, { erro: 'Não encontrado' });
      }
      if (!isId(q.aluno_id)) return send(res, 400, { erro: 'aluno_id em falta' });
      const r = await sql`SELECT id, nome, atualizado FROM circuitos WHERE aluno_id = ${q.aluno_id} ORDER BY atualizado DESC LIMIT 200`;
      return send(res, 200, r.map(x => ({ ...x, id: String(x.id) })));
    }
    if (req.method === 'POST') {
      const b = await readBody(req);
      if (!isId(b.aluno_id) || !b.dados || !Array.isArray(b.dados.parts)) return send(res, 400, { erro: 'Dados inválidos' });
      const nome = String(b.nome || 'Sem nome').trim().slice(0, 80);
      const dados = JSON.stringify(b.dados);
      if (dados.length > 500000) return send(res, 413, { erro: 'Circuito demasiado grande' });
      let r = [];
      if (isId(b.id)) r = await sql`UPDATE circuitos SET nome = ${nome}, dados = ${dados}::jsonb, atualizado = now()
        WHERE id = ${b.id} AND aluno_id = ${b.aluno_id} RETURNING id, nome, atualizado`;
      if (!r.length) r = await sql`INSERT INTO circuitos (aluno_id, nome, dados) VALUES (${b.aluno_id}, ${nome}, ${dados}::jsonb) RETURNING id, nome, atualizado`;
      return send(res, 200, { ...r[0], id: String(r[0].id) });
    }
    if (req.method === 'DELETE') {
      if (!isId(q.id)) return send(res, 400, { erro: 'id em falta' });
      await sql`DELETE FROM circuitos WHERE id = ${q.id}`;
      return send(res, 200, { ok: true });
    }
    return send(res, 405, { erro: 'Método não permitido' });
  } catch (e) { console.error(e); return send(res, 500, { erro: 'Erro no servidor' }); }
}
