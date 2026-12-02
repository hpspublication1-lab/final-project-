import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/supabase/route-auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { isRedeemableCodeFormat } from '@/lib/billing/bulkActivationCodesEngine';
import { planAfterRedeeming } from '@/lib/billing/planExtension';
import { AuditService } from '@/lib/services/auditService';
import { enforceRateLimit } from '@/lib/security/rateLimiter';

export const dynamic = 'force-dynamic';

/**
 * POST /api/student/redeem-code
 * Allows students to redeem physical book vouchers or institutional activation codes.
 * Features client & server-side checksum verification, single-use enforcement,
 * and instant user profile plan upgrading.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ success: false, error: 'Please log in to redeem your activation voucher.' }, { status: 401 });
    }

    // Codes are guessable only by trying many: 5 attempts a minute per account.
    const rateLimit = enforceRateLimit(req, 'login', `redeem:${user.id}`);
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { success: false, error: `Too many attempts. Please wait ${rateLimit.resetSeconds}s and try again.` },
        { status: 429, headers: { 'Retry-After': String(rateLimit.resetSeconds) } }
      );
    }

    const body = await req.json().catch(() => ({}));
    const rawCode = String(body.code || '').trim().toUpperCase();

    if (!rawCode) {
      return NextResponse.json({ success: false, error: 'Activation code is required.' }, { status: 400 });
    }

    // 1. Format pre-check (checksummed codes, plus legacy single codes that
    //    have no checksum); the database lookup below is the real check.
    if (!isRedeemableCodeFormat(rawCode)) {
      return NextResponse.json({
        success: false,
        error: 'Invalid activation code format or checksum. Please verify the code printed in your book.',
      }, { status: 400 });
    }

    const admin = createAdminClient();
    if (!admin) {
      return NextResponse.json({ success: false, error: 'Database service temporarily unavailable.' }, { status: 500 });
    }

    // 2. Query code record
    const { data: codeRecord, error: fetchError } = await admin
      .from('activation_codes')
      .select('id, code, plan, duration_days, is_active, used_by, used_at, expires_at')
      .eq('code', rawCode)
      .maybeSingle();

    if (fetchError || !codeRecord) {
      return NextResponse.json({
        success: false,
        error: 'This activation code was not found in the verified ledger.',
      }, { status: 404 });
    }

    // 3. Validation checks
    if (!codeRecord.is_active || codeRecord.used_by) {
      return NextResponse.json({
        success: false,
        error: `This activation code was already redeemed on ${new Date(codeRecord.used_at || Date.now()).toLocaleDateString()}.`,
      }, { status: 409 });
    }

    if (codeRecord.expires_at && new Date(codeRecord.expires_at).getTime() < Date.now()) {
      return NextResponse.json({
        success: false,
        error: 'This activation voucher has expired.',
      }, { status: 410 });
    }

    const durationDays = codeRecord.duration_days || 30;
    const nowIso = new Date().toISOString();

    // A code adds time; it never takes any away. The days go on top of an
    // active plan, and the higher of the two plans is kept (owner decision,
    // 2 Dec 2026: a 1-year Pro student redeeming a 30-day Student code used
    // to be downgraded to Student for 30 days).
    const { data: currentProfile } = await admin
      .from('user_profiles')
      .select('subscription_plan, subscription_expires_at')
      .eq('id', user.id)
      .maybeSingle();
    const extension = planAfterRedeeming(
      { plan: currentProfile?.subscription_plan ?? null, expiresAt: currentProfile?.subscription_expires_at ?? null },
      { plan: codeRecord.plan, durationDays },
      Date.now()
    );
    if (extension.kind === 'not_needed') {
      return NextResponse.json(
        {
          success: false,
          error: `You already have ${extension.plan.toUpperCase()} with no end date, so this code isn't needed. It hasn't been used.`,
        },
        { status: 409 }
      );
    }
    if (extension.kind === 'would_replace_lifetime') {
      return NextResponse.json(
        {
          success: false,
          error: `You have ${extension.plan.toUpperCase()} with no end date. This code would replace it, so it hasn't been used. Please contact support to upgrade.`,
        },
        { status: 409 }
      );
    }
    const newPlan = extension.plan;
    const newExpiresAt = extension.expiresAt;

    // 4. Mark code as redeemed (single-use lock). The conditions make this
    //    atomic: if two people redeem the same code at once, only one update
    //    matches an unused row.
    const { data: locked, error: updateCodeError } = await admin
      .from('activation_codes')
      .update({
        used_by: user.id,
        used_at: nowIso,
        is_active: false,
      })
      .eq('id', codeRecord.id)
      .is('used_by', null)
      .eq('is_active', true)
      .select('id');

    if (updateCodeError) {
      return NextResponse.json({ success: false, error: 'Failed to process redemption lock.' }, { status: 500 });
    }
    if (!locked || locked.length === 0) {
      return NextResponse.json({ success: false, error: 'This activation code was just redeemed.' }, { status: 409 });
    }

    // 5. Upgrade student profile subscription plan
    const { error: updateUserError } = await admin
      .from('user_profiles')
      .update({
        subscription_plan: newPlan,
        subscription_expires_at: newExpiresAt,
        updated_at: nowIso,
      })
      .eq('id', user.id);

    if (updateUserError) {
      // Don't use up the code when the plan didn't change: release it so the
      // student can try again.
      console.warn('[RedeemCode] Profile upgrade failed, releasing code:', updateUserError.message);
      await admin
        .from('activation_codes')
        .update({ used_by: null, used_at: null, is_active: true })
        .eq('id', codeRecord.id)
        .eq('used_by', user.id);
      return NextResponse.json(
        { success: false, error: 'Your plan could not be activated, so the code was not used. Please try again.' },
        { status: 500 }
      );
    }

    // 6. Record audit log
    await AuditService.recordAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: 'VOUCHER_CODE_REDEEM',
      resourceType: 'activation_code',
      resourceId: codeRecord.id,
      changesDiff: {
        code: rawCode,
        codePlan: codeRecord.plan,
        previousPlan: currentProfile?.subscription_plan ?? null,
        previousExpiresAt: currentProfile?.subscription_expires_at ?? null,
        plan: newPlan,
        durationDays,
        expiresAt: newExpiresAt,
      },
    }).catch(() => null);

    const until = new Date(newExpiresAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    return NextResponse.json({
      success: true,
      plan: newPlan,
      durationDays,
      expiresAt: newExpiresAt,
      extended: extension.kind === 'extended',
      message:
        extension.kind === 'extended'
          ? `${durationDays} days added. Your ${newPlan.toUpperCase()} plan now runs until ${until}.`
          : `Your ${newPlan.toUpperCase()} plan is active until ${until}.`,
    });
  } catch (err: any) {
    console.error('[RedeemCode] Error redeeming code:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Internal server error while redeeming code.' },
      { status: 500 }
    );
  }
}
