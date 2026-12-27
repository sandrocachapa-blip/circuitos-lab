import { sql, send, readBody, hash, confere, novoToken, tokenDe, alunoDoToken, cors } from './_db.js';

const limpaNome = n => String(n || '').trim().replace(/\s+/g, ' ').slice(0, 60);
const limpaTurma = t => String(t || '').trim().replace(/\s+/g, ' ').toUpperCase().slice(0, 40) || null;
const chave = n => n.toLocaleLowerCase('pt');
const passValida = p => String(p || '').length >= 4 && String(p).length <= 64;

async function sessao(a) {
  const token = novoToken();
  await sql`DELETE FROM aluno_sessoes WHERE expira < now()`;
  await sql`INSERT INTO aluno_sessoes (token, aluno_id, expira) VALUES (${token}, ${a.id}, now() + interval '30 days')`;
  await sql`UPDATE alunos SET ultimo_acesso = now() WHERE id = ${a.id}`;
  return { id: String(a.id), nome: a.nome, turma: a.turma, token };
}
async function bloqueado(key) {
  const r = await sql`SELECT count(*)::int AS n FROM aluno_falhas WHERE nome_key = ${key} AND em > now() - interval '10 minutes'`;
  return r[0].n >= 8;
}

// POST {acao:'registar', nome, turma, password} | {acao:'entrar', nome, password} | {acao:'definirPassword', nome, password}
//      | {acao:'eu'} (valida a sessão) | {acao:'turma', turma} | {acao:'sair'}
export default async function handler(req, res) {
  if (cors(req, res)) return;
  try {
    if (req.method !== 'POST') return send(res, 405, { erro: 'Método não permitido' });
    const b = await readBody(req); const acao = b.acao || 'entrar';
    const nome = limpaNome(b.nome), key = chave(nome);

    if (acao === 'eu' || acao === 'turma' || acao === 'sair') {
      const id = await alunoDoToken(req); if (!id) return send(res, 401, { erro: 'Sessão expirada. Entre de novo.' });
      if (acao === 'sair') { await sql`DELETE FROM aluno_sessoes WHERE token = ${tokenDe(req)}`; return send(res, 200, { ok: true }); }
      if (acao === 'turma') await sql`UPDATE alunos SET turma = ${limpaTurma(b.turma)} WHERE id = ${id}`;
      const r = await sql`SELECT id, nome, turma FROM alunos WHERE id = ${id}`;
      return send(res, 200, { id: String(r[0].id), nome: r[0].nome, turma: r[0].turma });
    }

    if (nome.length < 2) return send(res, 400, { erro: 'Escreva o nome completo (pelo menos 2 letras).' });
    if (!passValida(b.password)) return send(res, 400, { erro: 'A palavra-passe deve ter pelo menos 4 caracteres.' });
    const existe = (await sql`SELECT id, nome, turma, pin_hash FROM alunos WHERE nome_key = ${key}`)[0];

    if (acao === 'registar') {
      if (existe) return send(res, 409, { erro: `Já existe um aluno chamado «${existe.nome}». Se é você, use «Entrar». Se não, acrescente outro apelido para se distinguir (ex.: ${existe.nome} Silva).` });
      const r = await sql`INSERT INTO alunos (nome, nome_key, turma, pin_hash) VALUES (${nome}, ${key}, ${limpaTurma(b.turma)}, ${hash(b.password)})
        ON CONFLICT (nome_key) DO NOTHING RETURNING id, nome, turma`;
      if (!r.length) return send(res, 409, { erro: 'Esse nome acabou de ser registado. Escolha outro.' });
      return send(res, 200, await sessao(r[0]));
    }
    if (!existe) return send(res, 404, { erro: 'Não existe nenhum aluno com esse nome. Verifique a escrita ou crie uma conta.' });
    if (acao === 'definirPassword') {
      if (existe.pin_hash) return send(res, 409, { erro: 'Este aluno já tem palavra-passe.' });
      await sql`UPDATE alunos SET pin_hash = ${hash(b.password)} WHERE id = ${existe.id} AND pin_hash IS NULL`;
      return send(res, 200, await sessao(existe));
    }
    // entrar
    if (!existe.pin_hash) return send(res, 200, { precisaPassword: true, nome: existe.nome });
    if (await bloqueado(key)) return send(res, 429, { erro: 'Demasiadas tentativas erradas. Aguarde 10 minutos.' });
    if (!confere(b.password, existe.pin_hash)) { await sql`INSERT INTO aluno_falhas (nome_key) VALUES (${key})`; return send(res, 401, { erro: 'Palavra-passe errada.' }); }
    return send(res, 200, await sessao(existe));
  } catch (e) { console.error(e); return send(res, 500, { erro: 'Erro no servidor' }); }
}
