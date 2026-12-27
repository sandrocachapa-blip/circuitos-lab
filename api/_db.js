import { neon } from '@neondatabase/serverless';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export const sql = neon(process.env.DATABASE_URL);

// A app Android (WebView) carrega as páginas da origem https://appassets.androidplatform.net e chama esta API.
const ORIGENS = new Set(['https://appassets.androidplatform.net']);
/** CORS para a app Android. Devolve true se o pedido era só a verificação prévia (OPTIONS). */
export function cors(req, res) {
  const o = req.headers.origin;
  if (o && ORIGENS.has(o)) {
    res.setHeader('access-control-allow-origin', o); res.setHeader('vary', 'Origin');
    res.setHeader('access-control-allow-headers', 'content-type, authorization');
    res.setHeader('access-control-allow-methods', 'GET, POST, DELETE, OPTIONS'); res.setHeader('access-control-max-age', '86400');
  }
  if (req.method === 'OPTIONS') { res.status(204).end(); return true; }
  return false;
}

export function send(res, status, body) {
  res.status(status).setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(body));
}

export async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch { return {}; } }
  return {};
}

export const isId = v => /^\d{1,18}$/.test(String(v ?? ''));

// ---- palavras-passe e sessões
export const hash = (pin, salt = randomBytes(16).toString('hex')) => `${salt}:${scryptSync(String(pin), salt, 32).toString('hex')}`;
export const confere = (pin, guardado) => {
  if (!guardado) return false;
  const [salt, h] = guardado.split(':'); const a = Buffer.from(h, 'hex'), b = scryptSync(String(pin), salt, 32);
  return a.length === b.length && timingSafeEqual(a, b);
};
export const novoToken = () => randomBytes(32).toString('hex');
const tokenDe = req => { const t = String(req.headers.authorization || '').replace(/^Bearer\s+/i, ''); return /^[a-f0-9]{64}$/.test(t) ? t : null; };

/** Devolve o id (string) do aluno autenticado, ou null. */
export async function alunoDoToken(req) {
  const t = tokenDe(req); if (!t) return null;
  const r = await sql`SELECT aluno_id FROM aluno_sessoes WHERE token = ${t} AND expira > now()`;
  return r.length ? String(r[0].aluno_id) : null;
}
/** true se o pedido traz uma sessão de formador válida. */
export async function eFormador(req) {
  const t = tokenDe(req); if (!t) return false;
  return (await sql`SELECT 1 FROM formador_sessoes WHERE token = ${t} AND expira > now()`).length > 0;
}
export { tokenDe };
