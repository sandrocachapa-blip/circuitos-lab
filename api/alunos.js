import { sql, send, readBody } from './_db.js';

const limpaTurma = t => String(t || '').trim().replace(/\s+/g, ' ').toUpperCase().slice(0, 40) || null;

// POST { nome, turma? } -> { id, nome, turma }  (entra ou cria o aluno; o nome é a chave, sem password)
export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return send(res, 405, { erro: 'Método não permitido' });
    const { nome, turma } = await readBody(req);
    const limpo = String(nome || '').trim().replace(/\s+/g, ' ').slice(0, 60);
    if (limpo.length < 2) return send(res, 400, { erro: 'Nome inválido' });
    const key = limpo.toLocaleLowerCase('pt'), t = limpaTurma(turma);
    const rows = await sql`INSERT INTO alunos (nome, nome_key, turma) VALUES (${limpo}, ${key}, ${t})
      ON CONFLICT (nome_key) DO UPDATE SET ultimo_acesso = now(), turma = COALESCE(${t}, alunos.turma)
      RETURNING id, nome, turma`;
    return send(res, 200, { id: String(rows[0].id), nome: rows[0].nome, turma: rows[0].turma });
  } catch (e) { console.error(e); return send(res, 500, { erro: 'Erro no servidor' }); }
}
