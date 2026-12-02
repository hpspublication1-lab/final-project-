import { canOpenAdminPath, type AdminArea } from './adminAccess';

/**
 * The admin menu: every admin page, grouped. A role sees only the pages it may
 * open (see adminAccess.ts). URLs are unchanged; only menu labels are new.
 */

export type AdminNavIcon =
  | 'overview' | 'analytics' | 'reports'
  | 'users' | 'enrollments' | 'batches' | 'leads' | 'prebookings'
  | 'orders' | 'billing' | 'coupons' | 'codes'
  | 'courses' | 'subjects' | 'chapters' | 'lessons' | 'questions' | 'exams' | 'resources' | 'flashcards' | 'uploads' | 'curriculum' | 'importer'
  | 'visual' | 'reviews' | 'assets' | 'syllabus' | 'reviewers'
  | 'teachers' | 'live' | 'doubts' | 'aiReview' | 'announcements' | 'notifications'
  | 'arena' | 'championship'
  | 'settings' | 'roles' | 'audit' | 'automations';

export type AdminNavItem = { label: string; href: string; icon: AdminNavIcon };
export type AdminNavGroup = { label: string; items: AdminNavItem[] };

export const ADMIN_NAV: AdminNavGroup[] = [
  {
    label: 'Overview',
    items: [
      { label: 'Command centre', href: '/admin', icon: 'overview' },
      { label: 'Analytics', href: '/admin/analytics', icon: 'analytics' },
      { label: 'Reports', href: '/admin/reports', icon: 'reports' },
    ],
  },
  {
    label: 'Students',
    items: [
      { label: 'Users', href: '/admin/users', icon: 'users' },
      { label: 'Enrollments', href: '/admin/enrollments', icon: 'enrollments' },
      { label: 'Batches', href: '/admin/batches', icon: 'batches' },
      { label: 'Leads', href: '/admin/leads', icon: 'leads' },
      { label: 'Pre-bookings', href: '/admin/prebookings', icon: 'prebookings' },
    ],
  },
  {
    label: 'Payments',
    items: [
      { label: 'Orders', href: '/admin/orders', icon: 'orders' },
      { label: 'Billing', href: '/admin/billing', icon: 'billing' },
      { label: 'Coupons', href: '/admin/coupons', icon: 'coupons' },
      { label: 'Activation codes', href: '/admin/activation-codes', icon: 'codes' },
    ],
  },
  {
    label: 'Content',
    items: [
      { label: 'Courses', href: '/admin/courses', icon: 'courses' },
      { label: 'Subjects', href: '/admin/subjects', icon: 'subjects' },
      { label: 'Chapters', href: '/admin/chapters', icon: 'chapters' },
      { label: 'Lessons', href: '/admin/lessons', icon: 'lessons' },
      { label: 'Questions', href: '/admin/questions', icon: 'questions' },
      { label: 'Exams', href: '/admin/exams', icon: 'exams' },
      { label: 'PDFs & handouts', href: '/admin/resources', icon: 'resources' },
      { label: 'Flashcards', href: '/admin/flashcards', icon: 'flashcards' },
      { label: 'Uploads', href: '/admin/uploads', icon: 'uploads' },
      { label: 'Curriculum (all programs)', href: '/admin/curriculum', icon: 'curriculum' },
      { label: 'SEE importer', href: '/admin/see-importer', icon: 'importer' },
    ],
  },
  {
    label: 'CEE visual lessons',
    items: [
      { label: 'Visual lessons', href: '/admin/cee-visual/lessons', icon: 'visual' },
      { label: 'Reviews', href: '/admin/cee-visual/reviews', icon: 'reviews' },
      { label: 'Visual library', href: '/admin/cee-visual/assets', icon: 'assets' },
      { label: 'CEE syllabus', href: '/admin/cee-visual/curriculum', icon: 'syllabus' },
      { label: 'CEE reviewers', href: '/admin/cee-visual/roles', icon: 'reviewers' },
    ],
  },
  {
    label: 'Teaching & support',
    items: [
      { label: 'Teachers & staff', href: '/admin/teachers', icon: 'teachers' },
      { label: 'Live classes', href: '/admin/live-classes', icon: 'live' },
      { label: 'Doubts', href: '/admin/doubts', icon: 'doubts' },
      { label: 'AI answer review', href: '/admin/ai-review', icon: 'aiReview' },
      { label: 'Announcements', href: '/admin/announcements', icon: 'announcements' },
      { label: 'Notifications', href: '/admin/notifications', icon: 'notifications' },
    ],
  },
  {
    label: 'Battle arena',
    items: [
      { label: 'Arena', href: '/admin/arena', icon: 'arena' },
      { label: 'Daily championship', href: '/admin/arena/championship', icon: 'championship' },
    ],
  },
  {
    label: 'System',
    items: [
      { label: 'Settings', href: '/admin/settings', icon: 'settings' },
      { label: 'Roles & permissions', href: '/admin/roles', icon: 'roles' },
      { label: 'Audit log', href: '/admin/audit-logs', icon: 'audit' },
      { label: 'Automations', href: '/admin/autonomous', icon: 'automations' },
    ],
  },
];

/** The menu for one admin area: groups with at least one page the area may open. */
export function adminNavFor(area: AdminArea): AdminNavGroup[] {
  return ADMIN_NAV.map((g) => ({ ...g, items: g.items.filter((i) => canOpenAdminPath(area, i.href)) })).filter(
    (g) => g.items.length > 0
  );
}

/** The menu item a path belongs to: the longest href that is the path or its parent. */
export function activeAdminHref(pathname: string): string | null {
  let best: string | null = null;
  for (const g of ADMIN_NAV) {
    for (const i of g.items) {
      const match = pathname === i.href || (i.href !== '/admin' && pathname.startsWith(i.href + '/'));
      if (match && (!best || i.href.length > best.length)) best = i.href;
    }
  }
  if (!best && (pathname === '/admin' || pathname === '/admin/dashboard')) best = '/admin';
  return best;
}
