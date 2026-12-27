import { sql, send, readBody, isId, alunoDoToken, eFormador, cors } from './_db.js';

// Requer sessão de aluno (os seus circuitos) — o formador pode abrir qualquer circuito por id.
// GET -> lista | GET ?id= -> circuito | POST {id?, nome, dados} | DELETE ?id=
export default async function handler(req, res) {
  if (cors(req, res)) return;
  try {
    const q = req.query || {};
    const aluno = await alunoDoToken(req);
    if (req.method === 'GET' && isId(q.id)) {
      const r = await sql`SELECT id, aluno_id, nome, dados, atualizado FROM circuitos WHERE id = ${q.id}`;
      if (!r.length) return send(res, 404, { erro: 'Não encontrado' });
      if (String(r[0].aluno_id) !== aluno && !(await eFormador(req))) return send(res, 403, { erro: 'Sem permissão' });
      return send(res, 200, { ...r[0], id: String(r[0].id), aluno_id: String(r[0].aluno_id) });
    }
    if (!aluno) return send(res, 401, { erro: 'Sessão expirada. Entre de novo.' });
    if (req.method === 'GET') {
      const r = await sql`SELECT id, nome, atualizado FROM circuitos WHERE aluno_id = ${aluno} ORDER BY atualizado DESC LIMIT 300`;
      return send(res, 200, r.map(x => ({ ...x, id: String(x.id) })));
    }
    if (req.method === 'POST') {
      const b = await readBody(req);
      if (!b.dados || !Array.isArray(b.dados.parts)) return send(res, 400, { erro: 'Dados inválidos' });
      const nome = String(b.nome || 'Sem nome').trim().slice(0, 80), dados = JSON.stringify(b.dados);
      if (dados.length > 500000) return send(res, 413, { erro: 'Circuito demasiado grande' });
      let r = [];
      if (isId(b.id)) r = await sql`UPDATE circuitos SET nome = ${nome}, dados = ${dados}::jsonb, atualizado = now() WHERE id = ${b.id} AND aluno_id = ${aluno} RETURNING id, nome, atualizado`;
      if (!r.length) {
        const n = (await sql`SELECT count(*)::int AS n FROM circuitos WHERE aluno_id = ${aluno}`)[0].n;
        if (n >= 300) return send(res, 429, { erro: 'Limite de 300 projetos atingido. Apague alguns.' });
        r = await sql`INSERT INTO circuitos (aluno_id, nome, dados) VALUES (${aluno}, ${nome}, ${dados}::jsonb) RETURNING id, nome, atualizado`;
      }
      return send(res, 200, { ...r[0], id: String(r[0].id) });
    }
    if (req.method === 'DELETE') {
      if (!isId(q.id)) return send(res, 400, { erro: 'id em falta' });
      await sql`DELETE FROM circuitos WHERE id = ${q.id} AND aluno_id = ${aluno}`;
      return send(res, 200, { ok: true });
    }
    return send(res, 405, { erro: 'Método não permitido' });
  } catch (e) { console.error(e); return send(res, 500, { erro: 'Erro no servidor' }); }
}
