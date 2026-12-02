import { createClient } from '@/lib/supabase/server';
import { isSuperAdmin } from '@/lib/config/superAdmin';
import { normalizeRoleType } from '@/lib/auth/rbac';
import { adminAreaFor, type AdminArea } from './adminAccess';

/**
 * The signed-in staff member's admin area, worked out the same way as the
 * middleware (super-admin email list, then user_profiles role / is_admin).
 * Only decides which menu to draw: the middleware and each API route still
 * enforce access on their own.
 */
export async function currentAdminArea(): Promise<{ area: AdminArea | null; email: string | null }> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { area: null, email: null };
    if (isSuperAdmin(user.email)) return { area: 'full', email: user.email ?? null };

    const { data: profile } = await supabase
      .from('user_profiles')
      .select('*') // same as the middleware: not every database has every role column
      .eq('id', user.id)
      .maybeSingle();
    const role = normalizeRoleType((profile as any)?.role || (profile as any)?.role_name, (profile as any)?.is_admin);
    return { area: adminAreaFor(role), email: user.email ?? null };
  } catch {
    return { area: null, email: null };
  }
}
