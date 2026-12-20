import { sql, send, readBody } from './_db.js';

// POST { nome } -> { id, nome }  (entra ou cria o aluno; o nome é a chave, sem password)
export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return send(res, 405, { erro: 'Método não permitido' });
    const { nome } = await readBody(req);
    const limpo = String(nome || '').trim().replace(/\s+/g, ' ').slice(0, 60);
    if (limpo.length < 2) return send(res, 400, { erro: 'Nome inválido' });
    const key = limpo.toLocaleLowerCase('pt');
    const rows = await sql`INSERT INTO alunos (nome, nome_key) VALUES (${limpo}, ${key})
      ON CONFLICT (nome_key) DO UPDATE SET nome_key = EXCLUDED.nome_key RETURNING id, nome`;
    return send(res, 200, { id: String(rows[0].id), nome: rows[0].nome });
  } catch (e) { console.error(e); return send(res, 500, { erro: 'Erro no servidor' }); }
}
