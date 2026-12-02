/**
 * What a student's plan becomes after redeeming an activation code.
 *
 * Rules (owner decision, 2 Dec 2026):
 * - A code never shortens or downgrades anything.
 * - If the current plan is still active, the code's days are added to its end
 *   date and the higher of the two plans is kept.
 * - If there is no active plan, the code's plan starts now.
 * - A plan with no end date already lasts forever; if it is at least as high
 *   as the code's plan, the code isn't needed (and isn't used up). If it is
 *   lower, the code is refused too: one plan column can't hold "lifetime
 *   Student plus 30 days of Pro", and replacing it would lose the lifetime plan.
 */

/** Order of plans, lowest first. Unknown plans rank with 'free'. */
const PLAN_RANK: Record<string, number> = { free: 0, student: 1, pro: 2, premium: 3, institution: 4 };
const rank = (plan: string | null | undefined) => PLAN_RANK[(plan || 'free').toLowerCase()] ?? 0;
const DAY_MS = 24 * 60 * 60 * 1000;

export type CurrentPlan = { plan: string | null; expiresAt: string | null };
export type CodeGrant = { plan: string; durationDays: number };
export type PlanAfterRedeem =
  | { kind: 'started' | 'extended'; plan: string; expiresAt: string }
  | { kind: 'not_needed'; plan: string }
  | { kind: 'would_replace_lifetime'; plan: string };

export function planAfterRedeeming(current: CurrentPlan, code: CodeGrant, now: number): PlanAfterRedeem {
  const days = Math.max(1, Math.round(code.durationDays || 30));
  const currentPlan = (current.plan || 'free').toLowerCase();
  const hasPaidPlan = rank(currentPlan) > 0;
  const end = current.expiresAt ? new Date(current.expiresAt).getTime() : null;
  const endValid = end !== null && Number.isFinite(end);

  if (hasPaidPlan && !current.expiresAt) {
    // No end date: active indefinitely.
    if (rank(currentPlan) >= rank(code.plan)) return { kind: 'not_needed', plan: currentPlan };
    return { kind: 'would_replace_lifetime', plan: currentPlan };
  }

  const active = hasPaidPlan && endValid && (end as number) > now;
  if (!active) {
    return { kind: 'started', plan: code.plan, expiresAt: new Date(now + days * DAY_MS).toISOString() };
  }

  const higher = rank(code.plan) > rank(currentPlan) ? code.plan : currentPlan;
  return { kind: 'extended', plan: higher, expiresAt: new Date((end as number) + days * DAY_MS).toISOString() };
}
