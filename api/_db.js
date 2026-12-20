import { neon } from '@neondatabase/serverless';

export const sql = neon(process.env.DATABASE_URL);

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
