// Minimal stand-in for Supabase auth + REST so admin pages can be rendered
// signed in as each staff role, locally, with no real data.
import http from 'node:http';
const PORT = Number(process.env.PORT || 54399);
export const USERS = {
  'tok-admin':   { id: '00000000-0000-4000-8000-0000000000a1', email: 'qa.admin@example.test',   role: 'admin' },
  'tok-finance': { id: '00000000-0000-4000-8000-0000000000a2', email: 'qa.finance@example.test', role: 'payment_staff' },
  'tok-support': { id: '00000000-0000-4000-8000-0000000000a3', email: 'qa.support@example.test', role: 'support_staff' },
  'tok-content': { id: '00000000-0000-4000-8000-0000000000a4', email: 'qa.content@example.test', role: 'content_manager' },
  'tok-teacher': { id: '00000000-0000-4000-8000-0000000000a5', email: 'qa.teacher@example.test', role: 'teacher' },
  'tok-student': { id: '00000000-0000-4000-8000-0000000000b1', email: 'qa.student@example.test', role: 'student' },
};
const byId = Object.fromEntries(Object.values(USERS).map((u) => [u.id, u]));
const send = (res, code, body, headers = {}) => {
  res.writeHead(code, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', ...headers });
  res.end(body === undefined ? '' : JSON.stringify(body));
};
http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'OPTIONS') return send(res, 204);
  const bearer = (req.headers.authorization || '').replace(/^Bearer /, '');
  const tok = Object.keys(USERS).find((t) => bearer.includes(t));
  if (url.pathname === '/auth/v1/user') {
    if (!tok) return send(res, 401, { message: 'invalid token' });
    const u = USERS[tok];
    return send(res, 200, { id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' });
  }
  if (url.pathname.startsWith('/auth/v1/')) return send(res, 200, {});
  if (url.pathname === '/rest/v1/user_profiles') {
    const id = (url.searchParams.get('id') || '').replace(/^eq\./, '');
    const u = byId[id];
    const row = u ? { id: u.id, email: u.email, full_name: 'QA ' + u.role, role: u.role, is_admin: u.role === 'admin', is_banned: false, onboarding_completed: true, target_program: 'cee', subscription_plan: 'free' } : null;
    const wantsObject = String(req.headers.accept || '').includes('vnd.pgrst.object');
    if (wantsObject) return row ? send(res, 200, row) : send(res, 406, { code: 'PGRST116', message: 'no rows' });
    return send(res, 200, row ? [row] : [], { 'content-range': row ? '0-0/1' : '*/0' });
  }
  if (url.pathname.startsWith('/rest/v1/rpc/')) return send(res, 200, null);
  if (url.pathname.startsWith('/rest/v1/')) {
    const wantsObject = String(req.headers.accept || '').includes('vnd.pgrst.object');
    if (wantsObject) return send(res, 406, { code: 'PGRST116', message: 'no rows' });
    return send(res, 200, req.method === 'HEAD' ? undefined : [], { 'content-range': '*/0' });
  }
  send(res, 404, { message: 'not mocked' });
}).listen(PORT, '127.0.0.1', () => console.log('mock supabase on', PORT));
