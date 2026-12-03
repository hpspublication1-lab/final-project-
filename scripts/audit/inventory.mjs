#!/usr/bin/env node
/**
 * Platform inventory: a static, reproducible map of samyakcee.com's code.
 *
 *   node scripts/audit/inventory.mjs [outDir]   (default: docs/platform/generated)
 *
 * Parses every file under src/ with the TypeScript compiler and records:
 *   - pages (URL patterns) and API routes (with the HTTP methods they export)
 *   - interactive elements per file: buttons, links, forms and their handlers
 *   - every internal link / navigation target, checked against the real routes and next.config redirects
 *   - every fetch() to /api/..., checked against the API routes and their methods
 *   - Supabase tables (.from) and RPCs (.rpc), checked against tables/functions created in supabase/migrations
 *   - environment variable NAMES read (never values)
 *   - API routes that use the service-role client without an auth check (candidates for review)
 *   - dead-click candidates: buttons with no handler outside a form, href="#", empty handlers, "coming soon" alerts
 *   - fabricated-data candidates: Math.random() feeding UI, hard-coded "students"/"rating" claims
 *
 * Static analysis gives evidence and candidates, not verdicts: each finding is
 * classified by a human (or a browser test) in the audit documents.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');

const ROOT = process.cwd();
const OUT = path.resolve(process.argv[2] ?? 'docs/platform/generated');
const SRC = path.join(ROOT, 'src');
const APP = path.join(SRC, 'app');

const walk = (dir, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(tsx?|jsx?|mjs)$/.test(e.name)) out.push(p);
  }
  return out;
};
const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');
const files = walk(SRC).filter((f) => !/__tests__|\.test\.|\.spec\./.test(f));

// ── Routes ──────────────────────────────────────────────────────────────────
function urlFor(file) {
  const parts = path.relative(APP, path.dirname(file)).split(path.sep).filter(Boolean);
  const segs = parts.filter((s) => !(s.startsWith('(') && s.endsWith(')')) && !s.startsWith('@'));
  return '/' + segs.join('/');
}
function toRegex(pattern) {
  const body = pattern
    .split('/')
    .map((s) => {
      if (/^\[\[\.\.\..+\]\]$/.test(s)) return '(?:/.*)?';
      if (/^\[\.\.\..+\]$/.test(s)) return '/.+';
      if (/^\[.+\]$/.test(s)) return '/[^/]+';
      return s ? '/' + s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : '';
    })
    .join('');
  return new RegExp('^' + (body || '/') + '/?$');
}
const pages = files.filter((f) => f.startsWith(APP) && /\/page\.(tsx|jsx|ts|js)$/.test(f)).map((f) => ({ file: rel(f), url: urlFor(f) }));
const apiRoutes = files
  .filter((f) => f.startsWith(APP) && /\/route\.(ts|js)$/.test(f))
  .map((f) => {
    const src = fs.readFileSync(f, 'utf8');
    const methods = [...src.matchAll(/export\s+(?:async\s+)?(?:function|const)\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g)].map((m) => m[1]);
    const reexport = [...src.matchAll(/export\s*\{([^}]*)\}/g)].flatMap((m) => m[1].split(',').map((x) => x.trim().split(/\s+as\s+/).pop()));
    for (const r of reexport) if (/^(GET|POST|PUT|PATCH|DELETE)$/.test(r)) methods.push(r);
    return { file: rel(f), url: urlFor(f), methods: [...new Set(methods)] };
  });
const pageRegex = pages.map((p) => ({ ...p, re: toRegex(p.url) }));
const apiRegex = apiRoutes.map((r) => ({ ...r, re: toRegex(r.url) }));

// next.config redirects (source paths only; patterns with :params become wildcards)
const nextCfg = fs.existsSync('next.config.mjs') ? fs.readFileSync('next.config.mjs', 'utf8') : '';
const redirectSources = [...nextCfg.matchAll(/source:\s*'([^']+)'/g)].map((m) => m[1]).filter((s) => !s.includes(':path*'));
const redirectRe = redirectSources.map((s) => new RegExp('^' + s.replace(/:[a-zA-Z]+\*?/g, '[^/]+') + '/?$'));
const publicFiles = new Set(fs.existsSync('public') ? walk(path.join(ROOT, 'public')).map((f) => '/' + path.relative(path.join(ROOT, 'public'), f)) : []);
const publicAll = new Set();
(function listPublic(dir = path.join(ROOT, 'public')) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) listPublic(p);
    else publicAll.add('/' + path.relative(path.join(ROOT, 'public'), p).split(path.sep).join('/'));
  }
})();
void publicFiles;

const resolvesToPage = (url) => {
  const clean = url.split(/[?#]/)[0].replace(/\/$/, '') || '/';
  if (publicAll.has(clean)) return 'public-file';
  if (pageRegex.some((p) => p.re.test(clean))) return 'page';
  if (redirectRe.some((r) => r.test(clean))) return 'redirect';
  if (apiRegex.some((r) => r.re.test(clean))) return 'api';
  if (/^\/admin-/.test(clean)) return 'middleware-entrance';
  return null;
};

// ── Migrations: tables and functions that exist ─────────────────────────────
const migDir = path.join(ROOT, 'supabase/migrations');
const migSql = fs.existsSync(migDir) ? fs.readdirSync(migDir).filter((f) => f.endsWith('.sql')).map((f) => fs.readFileSync(path.join(migDir, f), 'utf8')).join('\n') : '';
const createdTables = new Set(
  [...migSql.matchAll(/create\s+(?:table|view|materialized\s+view)\s+(?:if\s+not\s+exists\s+)?(?:"?public"?\.)?"?([a-z_0-9]+)"?/gi)].map((m) => m[1].toLowerCase())
);
const createdFns = new Set([...migSql.matchAll(/create\s+(?:or\s+replace\s+)?function\s+(?:"?public"?\.)?"?([a-z_0-9]+)"?/gi)].map((m) => m[1].toLowerCase()));

// ── Per-file AST pass ───────────────────────────────────────────────────────
const perFile = [];
const links = []; // {file, line, target, kind}
const apiCalls = []; // {file, line, url, method}
const tables = new Map(); // table -> Set(files)
const rpcs = new Map();
const envNames = new Map();
const deadClicks = [];
const fabricated = [];

const literalOf = (node) => {
  if (!node) return null;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return { text: node.text, dynamic: false };
  if (ts.isTemplateExpression(node)) {
    // Rebuild the whole pattern: a substitution that fills a path segment becomes "x"; one glued to text (a query string, a suffix) is dropped.
    // A template that starts with a variable (`${BASE}/api/...`) points at another host: not an internal URL.
    if (node.head.text === '') return { text: '', dynamic: true };
    let text = node.head.text;
    let prefix = false;
    for (const span of node.templateSpans) {
      if (text.endsWith('/')) text += 'x';
      else if (!text.includes('?') && /path|url|endpoint|route|suffix|sub/i.test(span.expression.getText())) prefix = true; // `/api/v1/x${path}`
      text += span.literal.text;
    }
    return { text, dynamic: true, pattern: true, prefix };
  }
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const l = literalOf(node.left);
    return l ? { text: l.text, dynamic: true } : null;
  }
  return null;
};
const attr = (el, name) => el.attributes.properties.find((p) => ts.isJsxAttribute(p) && p.name.getText() === name);
const attrInit = (a) => (a && a.initializer ? (ts.isJsxExpression(a.initializer) ? a.initializer.expression : a.initializer) : null);

for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  const sf = ts.createSourceFile(f, src, ts.ScriptTarget.Latest, true, f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const r = rel(f);
  const lineOf = (n) => sf.getLineAndCharacterOfPosition(n.getStart()).line + 1;
  const stats = { file: r, buttons: 0, buttonsWithHandler: 0, links: 0, forms: 0, formsWithHandler: 0, inputs: 0, onClicks: 0, client: /^['"]use client['"]/m.test(src) };
  let inForm = 0;

  const visit = (node) => {
    // JSX
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
      const open = ts.isJsxElement(node) ? node.openingElement : node;
      const tag = open.tagName.getText();
      const onClick = attr(open, 'onClick');
      if (onClick) stats.onClicks++;
      if (tag === 'form') {
        stats.forms++;
        if (attr(open, 'onSubmit') || attr(open, 'action')) stats.formsWithHandler++;
        else deadClicks.push({ file: r, line: lineOf(open), kind: 'form-without-handler' });
      }
      if (tag === 'button' || tag === 'Button' || /Button$/.test(tag)) {
        stats.buttons++;
        const type = literalOf(attrInit(attr(open, 'type')))?.text;
        const handled = onClick || attr(open, 'onSubmit') || type === 'submit' || attr(open, 'formAction') || attr(open, 'asChild') || attr(open, 'href');
        if (handled) stats.buttonsWithHandler++;
        else if (tag === 'button' && inForm === 0 && !attr(open, 'disabled') && !attr(open, '{...props}'))
          deadClicks.push({ file: r, line: lineOf(open), kind: 'button-without-handler', text: ts.isJsxElement(node) ? node.children.map((c) => c.getText()).join('').replace(/\s+/g, ' ').slice(0, 60) : '' });
      }
      if (['input', 'textarea', 'select', 'Input', 'Textarea', 'Select'].includes(tag)) stats.inputs++;
      if (tag === 'a' || tag === 'Link' || attr(open, 'href')) {
        const h = attr(open, 'href');
        const lit = literalOf(attrInit(h));
        if (h) stats.links++;
        if (lit && (lit.text === '#' || lit.text === '')) deadClicks.push({ file: r, line: lineOf(open), kind: 'href-hash' });
        else if (lit && lit.text.startsWith('/')) links.push({ file: r, line: lineOf(open), target: lit.text, dynamic: lit.dynamic, pattern: Boolean(lit.pattern), kind: tag });
      }
      if (onClick) {
        const fn = attrInit(onClick);
        if (fn && (ts.isArrowFunction(fn) || ts.isFunctionExpression(fn))) {
          const body = fn.body.getText(sf).replace(/\s+/g, ' ');
          if (body === '{}' || body === '{ }') deadClicks.push({ file: r, line: lineOf(open), kind: 'empty-onClick' });
          if (/coming soon|not implemented|todo/i.test(body)) deadClicks.push({ file: r, line: lineOf(open), kind: 'coming-soon-handler', text: body.slice(0, 80) });
        }
      }
      if (tag === 'form') {
        inForm++;
        ts.forEachChild(node, visit);
        inForm--;
        return;
      }
    }
    // Calls
    if (ts.isCallExpression(node)) {
      const callee = node.expression.getText(sf);
      const arg0 = node.arguments[0];
      const lit = literalOf(arg0);
      if (/(^|\.)fetch$/.test(callee) && lit && lit.text.startsWith('/api/')) {
        let method = 'GET';
        const opts = node.arguments[1];
        if (opts && ts.isObjectLiteralExpression(opts)) {
          const m = opts.properties.find((p) => ts.isPropertyAssignment(p) && p.name.getText() === 'method');
          const mv = m && literalOf(m.initializer);
          if (mv) method = mv.text.toUpperCase();
          else if (m) method = '?';
        }
        apiCalls.push({ file: r, line: lineOf(node), url: lit.text, dynamic: lit.dynamic, pattern: Boolean(lit.pattern), prefix: Boolean(lit.prefix), method });
      }
      if (/\.(push|replace|prefetch)$/.test(callee) && /router/i.test(callee) && lit && lit.text.startsWith('/'))
        links.push({ file: r, line: lineOf(node), target: lit.text, dynamic: lit.dynamic, pattern: Boolean(lit.pattern), kind: 'router.' + callee.split('.').pop() });
      if (/^(redirect|permanentRedirect)$/.test(callee) && lit && lit.text.startsWith('/')) links.push({ file: r, line: lineOf(node), target: lit.text, dynamic: lit.dynamic, kind: 'redirect' });
      if (/\.from$/.test(callee) && lit && !lit.dynamic && /^[a-z_0-9]+$/.test(lit.text) && !/storage\.from$/.test(callee) && !/Array\.from|Buffer\.from/.test(callee)) {
        if (!tables.has(lit.text)) tables.set(lit.text, new Set());
        tables.get(lit.text).add(r);
      }
      if (/\.rpc$/.test(callee) && lit && !lit.dynamic) {
        if (!rpcs.has(lit.text)) rpcs.set(lit.text, new Set());
        rpcs.get(lit.text).add(r);
      }
      if (/^(alert|window\.alert)$/.test(callee) && lit && /coming soon|not available yet|under development/i.test(lit.text))
        deadClicks.push({ file: r, line: lineOf(node), kind: 'coming-soon-alert', text: lit.text.slice(0, 80) });
    }
    // Navigation defined as data: { href: '/x' }, { path: '/x' }, { url: '/x' }, { route: '/x' }, { link: '/x' }
    if (ts.isPropertyAssignment(node) && /^(href|path|url|route|link|to|redirectTo|ctaHref|destination)$/.test(node.name.getText(sf).replace(/['"]/g, ''))) {
      const lit = literalOf(node.initializer);
      if (lit && lit.text.startsWith('/') && !lit.text.startsWith('/api/') && !/\.(png|jpe?g|svg|webp|gif|ico|mp4|pdf|json|woff2?)$/i.test(lit.text))
        links.push({ file: r, line: lineOf(node), target: lit.text, dynamic: lit.dynamic, pattern: Boolean(lit.pattern), kind: 'data:' + node.name.getText(sf).replace(/['"]/g, '') });
    }
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken && /location\.href$/.test(node.left.getText(sf))) {
      const lit = literalOf(node.right);
      if (lit && lit.text.startsWith('/')) links.push({ file: r, line: lineOf(node), target: lit.text, dynamic: lit.dynamic, kind: 'location.href' });
    }
    if (ts.isPropertyAccessExpression(node) && node.expression.getText(sf) === 'process.env') {
      const n = node.name.getText(sf);
      if (!envNames.has(n)) envNames.set(n, new Set());
      envNames.get(n).add(r);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);

  // Fabricated-data candidates (text level; reviewed by hand)
  src.split('\n').forEach((line, i) => {
    if (/Math\.random\(\)/.test(line) && !/(id|key|uuid|nonce|jitter|delay|backoff|shuffle|sample|seed|retry|color|colour|particle|confetti|position|rotation|x:|y:)/i.test(line))
      fabricated.push({ file: r, line: i + 1, kind: 'Math.random', text: line.trim().slice(0, 110) });
    if (/['"`>][^'"`<]*\b\d{1,3}(,\d{3})+\+?\s*(students|learners|users|questions solved|selections|toppers)/i.test(line) || /\b\d{2,3}(\.\d)?k\+?\s*(students|learners|users)\b/i.test(line))
      fabricated.push({ file: r, line: i + 1, kind: 'hard-coded-claim', text: line.trim().slice(0, 110) });
    if (/(mockData|MOCK_|dummyData|fakeData|DUMMY_|sampleStudents|placeholderData)/.test(line) && !/^\s*(\/\/|\*)/.test(line))
      fabricated.push({ file: r, line: i + 1, kind: 'mock-identifier', text: line.trim().slice(0, 110) });
  });

  // API route auth check (heuristic)
  if (f.startsWith(path.join(APP, 'api')) && /\/route\.(ts|js)$/.test(f)) {
    stats.api = {
      usesServiceRole: /SUPABASE_SERVICE_ROLE_KEY|createAdminClient|supabaseAdmin|getServiceClient|serviceRole|adminClient/i.test(src),
      checksAuth: /auth\.getUser|getUser\(|getSessionUser|requireUser|requireAuth|requireAdmin|requireStaff|requireArena|verifyServerPermission|guard\.authorized|staffContext|studentContext|verifyAdmin|isAdmin|getSession|withAuth|authenticate|requireRole|assertAdmin|CRON_SECRET|verifySignature|verifyStandardWebhook|verifyUnsubscribeToken|verifyFonepayNotification|getActiveImpersonationSession|x-cron|Bearer/i.test(src),
      cronOrWebhook: /cron|webhook|callback|verify|notify/i.test(r),
      rateLimited: /rateLimit|ratelimit|rate_limit/i.test(src),
      validatesInput: /zod|safeParse|\.parse\(|validate/i.test(src),
    };
  }
  perFile.push(stats);
}

// ── Checks ──────────────────────────────────────────────────────────────────
const brokenLinks = links
  .filter((l) => !l.dynamic || l.target.length > 1)
  .map((l) => {
    const target = l.dynamic && !l.pattern ? l.target.replace(/\/?$/, '/x') : l.target;
    return { ...l, resolves: resolvesToPage(target) };
  })
  .filter((l) => !l.resolves);

const disconnectedApi = apiCalls
  .map((c) => {
    const url = (c.dynamic && !c.pattern ? c.url.replace(/\/?$/, '/x') : c.url).split('?')[0];
    const match = c.prefix ? apiRegex.filter((r) => r.url.startsWith(url.replace(/\/$/, '') + '/')) : apiRegex.filter((r) => r.re.test(url.replace(/\/$/, '')));
    if (c.prefix && match.length) return { ...c, route: match[0].file, problem: null };
    const route = match[0];
    let problem = null;
    if (!route) problem = 'no-such-route';
    else if (c.method !== '?' && !route.methods.includes(c.method)) problem = `method ${c.method} not exported (has ${route.methods.join(',') || 'none'})`;
    return { ...c, route: route?.file ?? null, problem };
  })
  .filter((c) => c.problem);

const unknownTables = [...tables.keys()].filter((t) => !createdTables.has(t)).sort();
const unknownRpcs = [...rpcs.keys()].filter((t) => !createdFns.has(t.toLowerCase())).sort();
const apiRisk = perFile.filter((p) => p.api && p.api.usesServiceRole && !p.api.checksAuth).map((p) => p.file);
const apiNoAuth = perFile.filter((p) => p.api && !p.api.checksAuth).map((p) => p.file);

// Unreferenced pages: no internal link points to them (orphans)
const linkedPatterns = new Set();
for (const l of links) {
  const target = (l.dynamic ? l.target.replace(/\/?$/, '/x') : l.target).split(/[?#]/)[0].replace(/\/$/, '') || '/';
  for (const p of pageRegex) if (p.re.test(target)) linkedPatterns.add(p.url);
}
const orphanPages = pages.filter((p) => !linkedPatterns.has(p.url)).map((p) => p.url).sort();

// Duplicate-looking routes (same last segment in different places)
const bySeg = new Map();
for (const p of pages) {
  const last = p.url.split('/').filter(Boolean).pop() ?? '/';
  bySeg.set(last, [...(bySeg.get(last) ?? []), p.url]);
}
const duplicateNames = [...bySeg].filter(([, v]) => v.length > 1).map(([k, v]) => ({ segment: k, routes: v }));

const summary = {
  generatedAt: new Date().toISOString(),
  files: files.length,
  pages: pages.length,
  apiRoutes: apiRoutes.length,
  interactive: perFile.reduce(
    (a, p) => ({ buttons: a.buttons + p.buttons, buttonsWithHandler: a.buttonsWithHandler + p.buttonsWithHandler, links: a.links + p.links, forms: a.forms + p.forms, inputs: a.inputs + p.inputs, onClicks: a.onClicks + p.onClicks }),
    { buttons: 0, buttonsWithHandler: 0, links: 0, forms: 0, inputs: 0, onClicks: 0 }
  ),
  internalNavigationTargets: links.length,
  brokenLinks: brokenLinks.length,
  apiCalls: apiCalls.length,
  disconnectedApiCalls: disconnectedApi.length,
  tablesUsed: tables.size,
  tablesNotInMigrations: unknownTables.length,
  rpcsUsed: rpcs.size,
  rpcsNotInMigrations: unknownRpcs.length,
  apiRoutesWithoutAuthCheck: apiNoAuth.length,
  apiRoutesServiceRoleWithoutAuthCheck: apiRisk.length,
  deadClickCandidates: deadClicks.length,
  fabricatedDataCandidates: fabricated.length,
  orphanPages: orphanPages.length,
  envVarNames: envNames.size,
};

fs.mkdirSync(OUT, { recursive: true });
const w = (name, data) => fs.writeFileSync(path.join(OUT, name), JSON.stringify(data, null, 1) + '\n');
w('summary.json', summary);
w('pages.json', pages);
w('api-routes.json', apiRoutes.map((r) => ({ ...r, ...(perFile.find((p) => p.file === r.file)?.api ?? {}) })));
w('interactive-by-file.json', perFile.filter((p) => p.buttons || p.links || p.forms || p.onClicks));
w('broken-links.json', brokenLinks);
w('disconnected-api-calls.json', disconnectedApi);
w('tables.json', Object.fromEntries([...tables].sort().map(([t, s]) => [t, { inMigrations: createdTables.has(t), files: [...s].sort() }])));
w('rpcs.json', Object.fromEntries([...rpcs].sort().map(([t, s]) => [t, { inMigrations: createdFns.has(t.toLowerCase()), files: [...s].sort() }])));
w('env-var-names.json', Object.fromEntries([...envNames].sort().map(([n, s]) => [n, [...s].sort()])));
w('dead-click-candidates.json', deadClicks);
w('fabricated-data-candidates.json', fabricated);
w('api-auth-review.json', { serviceRoleWithoutAuthCheck: apiRisk, noAuthCheck: apiNoAuth });
w('orphan-pages.json', orphanPages);
w('duplicate-route-names.json', duplicateNames);
console.log(JSON.stringify(summary, null, 1));
