// Stand-in for Supabase auth + REST, for local browser checks only. Never
// point a real deployment at it.
//
// - Auth: users are picked by the access token in the session cookie
//   (tok-admin, tok-finance, tok-support, tok-content, tok-teacher, tok-student).
// - REST: an in-memory database seeded from scripts/qa/fixtures.mjs (made-up
//   "QA sample" content, clearly labelled), with the subset of PostgREST the
//   app uses: select (columns ignored, embedded resources filled from simple
//   foreign keys), eq/neq/gt/gte/lt/lte/in/is/like/ilike filters, order,
//   limit/offset/Range, count=exact, single-object responses, insert, upsert,
//   update and delete. Unknown tables are empty. RPCs return null unless
//   stubbed below.
//
//   node scripts/qa/mock-supabase.mjs            # port 54399
//   GET  /__qa/tables/<table>                    # inspect rows (for tests)
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import FIXTURES, { USERS } from './fixtures.mjs';

const PORT = Number(process.env.PORT || 54399);

export { USERS };

// ── In-memory database ───────────────────────────────────────────────────────
const db = structuredClone(FIXTURES);
db.user_profiles = Object.values(USERS).map((u) => ({
  id: u.id,
  email: u.email,
  full_name: 'QA ' + u.role,
  role: u.role,
  is_admin: u.role === 'admin',
  is_banned: false,
  onboarding_completed: true,
  target_program: 'cee',
  subscription_plan: 'free',
  subscription_expires_at: null,
}));
const table = (name) => (db[name] ??= []);

function parseValue(v) {
  if (v === 'null') return null;
  if (v === 'true') return true;
  if (v === 'false') return false;
  return v;
}
const eqLoose = (a, b) => (a === null || a === undefined ? b === null : String(a) === String(b));

function matches(row, key, expr) {
  const negate = expr.startsWith('not.');
  const e = negate ? expr.slice(4) : expr;
  const dot = e.indexOf('.');
  const op = e.slice(0, dot);
  const raw = e.slice(dot + 1);
  const val = row[key];
  let ok;
  switch (op) {
    case 'eq': ok = eqLoose(val, parseValue(raw)); break;
    case 'neq': ok = !eqLoose(val, parseValue(raw)); break;
    case 'gt': ok = val !== null && val !== undefined && val > raw; break;
    case 'gte': ok = val !== null && val !== undefined && val >= raw; break;
    case 'lt': ok = val !== null && val !== undefined && val < raw; break;
    case 'lte': ok = val !== null && val !== undefined && val <= raw; break;
    case 'is': ok = raw === 'null' ? val === null || val === undefined : val === parseValue(raw); break;
    case 'in': {
      const items = raw.replace(/^\(|\)$/g, '').split(',').map((s) => s.replace(/^"|"$/g, ''));
      ok = items.some((i) => eqLoose(val, i));
      break;
    }
    case 'like':
    case 'ilike': {
      const re = new RegExp('^' + raw.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/[*%]/g, '.*') + '$', op === 'ilike' ? 'i' : '');
      ok = typeof val === 'string' && re.test(val);
      break;
    }
    default: ok = true; // unsupported operators don't filter
  }
  return negate ? !ok : ok;
}

const RESERVED = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns']);
function filterRows(rows, params) {
  let out = rows;
  for (const [k, v] of params) {
    if (RESERVED.has(k) || k === 'or' || k === 'and') continue;
    out = out.filter((r) => matches(r, k, v));
  }
  return out;
}

// Embedded resources: `subjects(display_name)` on a row with subject_id.
function embed(rows, select) {
  if (!select) return rows;
  const embeds = [...select.matchAll(/([a-z_]+)(?:!\w+)?\(([^()]*)\)/g)].map((m) => m[1]);
  if (!embeds.length) return rows;
  return rows.map((r) => {
    const copy = { ...r };
    for (const rel of embeds) {
      const fk = rel.replace(/s$/, '') + '_id';
      if (fk in r) copy[rel] = table(rel).find((x) => x.id === r[fk]) ?? null;
      else copy[rel] = table(rel).filter((x) => Object.values(x).includes(r.id));
    }
    return copy;
  });
}

function orderRows(rows, order) {
  if (!order) return rows;
  const keys = order.split(',').map((p) => {
    const [col, dir] = p.split('.');
    return { col, desc: dir === 'desc' };
  });
  return [...rows].sort((a, b) => {
    for (const { col, desc } of keys) {
      if (a[col] === b[col]) continue;
      const r = a[col] > b[col] ? 1 : -1;
      return desc ? -r : r;
    }
    return 0;
  });
}

// ── Server ───────────────────────────────────────────────────────────────────
// Browsers don't let a '*' allow-headers cover Authorization, so echo what the
// preflight asks for.
let corsHeaders = '*';
const send = (res, code, body, headers = {}) => {
  res.writeHead(code, {
    'content-type': 'application/json',
    'access-control-allow-origin': '*',
    'access-control-allow-headers': corsHeaders,
    'access-control-allow-methods': 'GET,HEAD,POST,PATCH,DELETE,OPTIONS',
    'access-control-expose-headers': 'content-range',
    ...headers,
  });
  res.end(body === undefined ? '' : JSON.stringify(body));
};
const readBody = (req) =>
  new Promise((resolve) => {
    let s = '';
    req.on('data', (c) => (s += c));
    req.on('end', () => {
      try {
        resolve(s ? JSON.parse(s) : null);
      } catch {
        resolve(null);
      }
    });
  });

const RPC = {
  // Add stubs here when a journey needs one.
};

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    if (process.env.QA_LOG) console.log(req.method, decodeURIComponent(req.url).slice(0, 200));
    corsHeaders = String(req.headers['access-control-request-headers'] || 'authorization, apikey, content-type, prefer, accept, range, x-client-info, accept-profile, content-profile');
    if (req.method === 'OPTIONS') return send(res, 204);

    if (url.pathname.startsWith('/__qa/tables/')) return send(res, 200, table(url.pathname.slice('/__qa/tables/'.length)));

    const bearer = (req.headers.authorization || '').replace(/^Bearer /, '');
    const tok = Object.keys(USERS).find((t) => bearer.includes(t));
    if (url.pathname === '/auth/v1/user') {
      if (!tok) return send(res, 401, { message: 'invalid token' });
      const u = USERS[tok];
      return send(res, 200, { id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, app_metadata: {}, user_metadata: { full_name: 'QA ' + u.role }, created_at: '2026-01-01T00:00:00Z' });
    }
    if (url.pathname.startsWith('/auth/v1/')) return send(res, 200, {});
    if (url.pathname.startsWith('/storage/v1/')) return send(res, 200, []);

    if (url.pathname.startsWith('/rest/v1/rpc/')) {
      const fn = url.pathname.slice('/rest/v1/rpc/'.length);
      const body = await readBody(req);
      return send(res, 200, RPC[fn] ? RPC[fn](body, tok && USERS[tok]) : null);
    }

    if (!url.pathname.startsWith('/rest/v1/')) return send(res, 404, { message: 'not mocked' });
    const name = url.pathname.slice('/rest/v1/'.length);
    const rows = table(name);
    const params = [...url.searchParams.entries()];
    const accept = String(req.headers.accept || '');
    const prefer = String(req.headers.prefer || '');
    const single = accept.includes('vnd.pgrst.object');
    const wantRows = prefer.includes('return=representation');

    if (req.method === 'GET' || req.method === 'HEAD') {
      let out = orderRows(filterRows(rows, params), url.searchParams.get('order'));
      const total = out.length;
      let offset = Number(url.searchParams.get('offset') || 0);
      let limit = url.searchParams.has('limit') ? Number(url.searchParams.get('limit')) : Infinity;
      const range = /^(\d+)-(\d+)$/.exec(String(req.headers.range || ''));
      if (range) {
        offset = Number(range[1]);
        limit = Number(range[2]) - offset + 1;
      }
      out = embed(out.slice(offset, offset + limit), url.searchParams.get('select'));
      const contentRange = `${out.length ? `${offset}-${offset + out.length - 1}` : '*'}/${prefer.includes('count=') ? total : '*'}`;
      if (req.method === 'HEAD') return send(res, 200, undefined, { 'content-range': contentRange });
      if (single) return out.length === 1 ? send(res, 200, out[0]) : send(res, 406, { code: 'PGRST116', message: `${out.length} rows` });
      return send(res, 200, out, { 'content-range': contentRange });
    }

    const body = await readBody(req);
    if (req.method === 'POST') {
      const upsert = prefer.includes('resolution=merge-duplicates');
      const incoming = (Array.isArray(body) ? body : [body]).filter(Boolean);
      const created = incoming.map((r) => {
        const existing = upsert && r.id ? rows.find((x) => x.id === r.id) : null;
        if (existing) return Object.assign(existing, r);
        const row = { id: randomUUID(), created_at: new Date().toISOString(), ...r };
        rows.push(row);
        return row;
      });
      if (!wantRows) return send(res, 201, undefined);
      return single ? send(res, 201, created[0]) : send(res, 201, created);
    }
    if (req.method === 'PATCH') {
      const hit = filterRows(rows, params);
      hit.forEach((r) => Object.assign(r, body || {}));
      if (!wantRows) return send(res, 204, undefined);
      return single ? (hit.length === 1 ? send(res, 200, hit[0]) : send(res, 406, { code: 'PGRST116' })) : send(res, 200, hit);
    }
    if (req.method === 'DELETE') {
      const hit = new Set(filterRows(rows, params));
      db[name] = rows.filter((r) => !hit.has(r));
      return wantRows ? send(res, 200, [...hit]) : send(res, 204, undefined);
    }
    send(res, 405, { message: 'method not mocked' });
  })
  .listen(PORT, '127.0.0.1', () => console.log('mock supabase on', PORT));
