import { isAdmin } from '@/lib/auth/rbac';
import type { UserRoleType } from '@/types/lms';

/**
 * Which /admin pages each staff role may open. The middleware enforces this
 * and the admin menu is built from it, so the menu can never offer a page the
 * role would be bounced from (or hide one it may open).
 *
 * The lists are the ones the middleware used before this module existed
 * (moved here unchanged, 2 Dec 2026).
 */

/** The admin areas a signed-in staff member can be in. */
export type AdminArea = 'full' | 'finance' | 'support' | 'content';

export const FINANCE_ADMIN_PATHS = [
  '/admin',
  '/admin/orders',
  '/admin/enrollments',
  '/admin/coupons',
  '/admin/activation-codes',
  '/admin/prebookings',
  '/admin/users',
] as const;

export const SUPPORT_ADMIN_PATHS = ['/admin/doubts', '/admin/leads', '/admin/users', '/admin/announcements'] as const;

export const CONTENT_ADMIN_PATHS = [
  '/admin/doubts',
  '/admin/ai-review',
  '/admin/uploads',
  '/admin/questions',
  '/admin/lessons',
  '/admin/chapters',
  '/admin/subjects',
  '/admin/resources',
  '/admin/flashcards',
  '/admin/exams',
  // CEE visual CMS: these pages hold no data themselves; every read and
  // write goes through /api/v1/cee/admin, which requires a scoped CEE role.
  '/admin/cee-visual',
] as const;

/** The admin area for a role, or null if the role has no admin access at all. */
export function adminAreaFor(role: UserRoleType | null | undefined): AdminArea | null {
  if (!role) return null;
  if (isAdmin(role)) return 'full';
  if (role === 'payment_staff') return 'finance';
  if (role === 'support_staff') return 'support';
  if (role === 'content_manager' || role === 'teacher') return 'content';
  return null;
}

// '/admin' (the command centre) matches only itself. In the middleware's old
// check it also matched as a prefix, and every admin page starts with
// '/admin/', so payment staff could open every admin page (platform audit,
// 2 Dec 2026). The other entries cover their sub-pages.
const within = (paths: readonly string[], pathname: string) =>
  paths.some((p) => pathname === p || (p !== '/admin' && pathname.startsWith(p + '/')));

/** Whether a staff member in this area may open this /admin path. */
export function canOpenAdminPath(area: AdminArea, pathname: string): boolean {
  switch (area) {
    case 'full':
      return true;
    case 'finance':
      return within(FINANCE_ADMIN_PATHS, pathname);
    case 'support':
      return within(SUPPORT_ADMIN_PATHS, pathname);
    case 'content':
      return within(CONTENT_ADMIN_PATHS, pathname);
  }
}
