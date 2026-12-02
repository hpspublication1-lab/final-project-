import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { adminAreaFor, canOpenAdminPath, type AdminArea } from '../adminAccess';
import { ADMIN_NAV, activeAdminHref, adminNavFor } from '../adminNav';

const APP = path.resolve(__dirname, '../../../app');
const pageExists = (href: string) => fs.existsSync(path.join(APP, href, 'page.tsx'));

/** Every /admin page in the app, as a URL. */
function adminPages(): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name === 'page.tsx') out.push('/' + path.relative(APP, path.dirname(p)).split(path.sep).join('/'));
    }
  };
  walk(path.join(APP, 'admin'));
  return out;
}

describe('who may open which admin page', () => {
  it('maps roles to areas', () => {
    expect(adminAreaFor('super_admin')).toBe('full');
    expect(adminAreaFor('admin')).toBe('full');
    expect(adminAreaFor('payment_staff')).toBe('finance');
    expect(adminAreaFor('support_staff')).toBe('support');
    expect(adminAreaFor('content_manager')).toBe('content');
    expect(adminAreaFor('teacher')).toBe('content');
    expect(adminAreaFor('student_free')).toBeNull();
    expect(adminAreaFor(null)).toBeNull();
  });

  it('payment staff: finance pages only (the old "/admin" prefix let them open everything)', () => {
    for (const p of ['/admin', '/admin/orders', '/admin/orders/abc', '/admin/activation-codes', '/admin/users'])
      expect(canOpenAdminPath('finance', p), p).toBe(true);
    for (const p of ['/admin/settings', '/admin/roles', '/admin/audit-logs', '/admin/questions', '/admin/autonomous', '/admin/dashboard'])
      expect(canOpenAdminPath('finance', p), p).toBe(false);
  });

  it('support and content staff keep exactly their lists', () => {
    expect(canOpenAdminPath('support', '/admin/doubts')).toBe(true);
    expect(canOpenAdminPath('support', '/admin')).toBe(false);
    expect(canOpenAdminPath('support', '/admin/orders')).toBe(false);
    expect(canOpenAdminPath('content', '/admin/cee-visual/lessons/123')).toBe(true);
    expect(canOpenAdminPath('content', '/admin/questions')).toBe(true);
    expect(canOpenAdminPath('content', '/admin/orders')).toBe(false);
    expect(canOpenAdminPath('content', '/admin')).toBe(false);
  });

  it('full admins open everything', () => {
    for (const p of adminPages()) expect(canOpenAdminPath('full', p)).toBe(true);
  });
});

describe('admin menu', () => {
  const items = ADMIN_NAV.flatMap((g) => g.items);

  it('every menu entry is a real page', () => {
    for (const i of items) expect(pageExists(i.href), i.href).toBe(true);
  });

  it('every admin page is in the menu (except sign-in, the /admin/dashboard alias and detail pages)', () => {
    const hrefs = new Set(items.map((i) => i.href));
    const missing = adminPages().filter((p) => !['/admin/login', '/admin/dashboard'].includes(p) && !p.includes('[') && !hrefs.has(p));
    expect(missing).toEqual([]);
  });

  it('no duplicates', () => {
    expect(new Set(items.map((i) => i.href)).size).toBe(items.length);
  });

  it.each<AdminArea>(['full', 'finance', 'support', 'content'])('the %s menu offers only pages that role may open', (area) => {
    const menu = adminNavFor(area).flatMap((g) => g.items);
    expect(menu.length).toBeGreaterThan(0);
    for (const i of menu) expect(canOpenAdminPath(area, i.href), i.href).toBe(true);
    expect(menu.every((i) => i.href !== '/admin/settings') || area === 'full').toBe(true);
  });

  it('content staff can now find their hidden pages (chapters, flashcards, uploads, CEE visual)', () => {
    const menu = adminNavFor('content').flatMap((g) => g.items.map((i) => i.href));
    expect(menu).toEqual(expect.arrayContaining(['/admin/chapters', '/admin/flashcards', '/admin/uploads', '/admin/cee-visual/lessons']));
    expect(adminNavFor('content').map((g) => g.label)).not.toContain('Payments');
  });

  it('highlights the right entry', () => {
    expect(activeAdminHref('/admin')).toBe('/admin');
    expect(activeAdminHref('/admin/dashboard')).toBe('/admin');
    expect(activeAdminHref('/admin/arena/championship')).toBe('/admin/arena/championship');
    expect(activeAdminHref('/admin/arena')).toBe('/admin/arena');
    expect(activeAdminHref('/admin/cee-visual/lessons/abc')).toBe('/admin/cee-visual/lessons');
    expect(activeAdminHref('/admin/orders')).toBe('/admin/orders');
  });
});
