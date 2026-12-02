import { NextRequest, NextResponse } from 'next/server';
import { verifyServerPermission } from '@/lib/auth/serverGuard';
import { createAdminClient } from '@/lib/supabase/admin';
import { codesToCsv, mintBulkActivationCodes } from '@/lib/billing/bulkActivationCodesEngine';
import { AuditService } from '@/lib/services/auditService';

export const dynamic = 'force-dynamic';

/**
 * POST /api/admin/activation-codes/bulk
 * Bulk mints between 10 and 10,000 high-entropy, collision-proof cryptographic activation codes.
 * Chunks insertions into PostgreSQL batches and generates downloadable CSV format.
 */
export async function POST(req: NextRequest) {
  try {
    // `user.role` on a Supabase user is always 'authenticated', so the old
    // check refused everyone. Codes unlock paid access: same permission as
    // coupons (admins and payment staff, who can open this admin page).
    const guard = await verifyServerPermission(req, 'coupons:manage');
    if (!guard.authorized) return guard.response;
    const user = guard.user;

    const body = await req.json().catch(() => ({}));
    const {
      batchName = 'INST-2082',
      count = 1000,
      plan = 'pro',
      durationDays = 365,
      notes = 'Institutional wholesale distribution',
      expiresInDays = 180,
    } = body;

    const validatedCount = Math.min(10000, Math.max(1, Number(count) || 100));
    const validatedPlan = plan === 'student' ? 'student' : 'pro';
    const validatedDuration = Math.max(1, Number(durationDays) || 30);

    // 1. Generate high-entropy cryptographic codes with checksum validation
    const { batchId, totalMinted, codes } = mintBulkActivationCodes({
      batchName: String(batchName).trim(),
      count: validatedCount,
      plan: validatedPlan,
      durationDays: validatedDuration,
      notes: String(notes).trim(),
      expiresInDays: expiresInDays === null || expiresInDays === 0 ? undefined : Number(expiresInDays) || 180,
    });

    // An exact expiry date (single-code form) overrides expiresInDays.
    if (body.expiresAt !== undefined && body.expiresAt !== null && body.expiresAt !== '') {
      const at = new Date(String(body.expiresAt));
      if (Number.isNaN(at.getTime()) || at.getTime() <= Date.now()) {
        return NextResponse.json({ success: false, error: 'Expiry date must be in the future.' }, { status: 400 });
      }
      for (const c of codes) c.expires_at = at.toISOString();
    }

    const admin = createAdminClient();
    if (!admin) {
      return NextResponse.json({ success: false, error: 'Database unavailable: no codes were created.' }, { status: 503 });
    }
    let dbInsertedCount = 0;
    const savedCodes: typeof codes = [];

    // 2. Insert into PostgreSQL in optimized chunks of 250 rows
    {
      const CHUNK_SIZE = 250;
      for (let i = 0; i < codes.length; i += CHUNK_SIZE) {
        const chunk = codes.slice(i, i + CHUNK_SIZE).map((c) => ({
          code: c.code,
          plan: c.plan,
          duration_days: c.duration_days,
          notes: c.notes,
          expires_at: c.expires_at,
          created_by: user.id,
          is_active: true,
        }));

        const { error: insertError } = await admin.from('activation_codes').insert(chunk);
        if (insertError) {
          console.warn(`[BulkCodes] Chunk ${i}-${i + chunk.length} DB insert warning:`, insertError.message);
        } else {
          dbInsertedCount += chunk.length;
          savedCodes.push(...codes.slice(i, i + chunk.length));
        }
      }
    }

    // 3. Record audit trail
    await AuditService.recordAuditEvent({
      actorId: user.id,
      actorEmail: user.email ?? undefined,
      action: 'BULK_MINT_ACTIVATION_CODES',
      resourceType: 'activation_code',
      resourceId: batchId,
      changesDiff: {
        batchName,
        totalMinted,
        dbInsertedCount,
        plan: validatedPlan,
        durationDays: validatedDuration,
      },
    }).catch(() => null);

    // Only codes that were saved can be redeemed, so only those are returned.
    const saved = {
      batchId,
      dbInsertedCount,
      plan: validatedPlan,
      durationDays: validatedDuration,
      csvContent: codesToCsv(savedCodes),
      sampleCodes: savedCodes.slice(0, 5).map((c) => c.code),
    };
    if (dbInsertedCount < totalMinted) {
      return NextResponse.json(
        {
          success: false,
          ...saved,
          totalMinted: dbInsertedCount,
          error: dbInsertedCount === 0
            ? 'No codes were saved, so none were created. Try again.'
            : `Only ${dbInsertedCount.toLocaleString()} of ${totalMinted.toLocaleString()} codes were saved (Batch ${batchId}). Only the saved codes are included in the download.`,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      ...saved,
      totalMinted,
      message: `Created ${totalMinted.toLocaleString()} activation codes (Batch ${batchId}).`,
    });
  } catch (err: any) {
    console.error('[BulkCodes] Error minting codes:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Internal server error while minting activation codes.' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/admin/activation-codes/bulk
 * Retrieves activation codes metrics, active vs redeemed stats, and recent batch summaries.
 */
export async function GET(req: NextRequest) {
  try {
    const guard = await verifyServerPermission(req, 'coupons:manage');
    if (!guard.authorized) return guard.response;

    const admin = createAdminClient();
    if (!admin) {
      return NextResponse.json({
        success: true,
        stats: { total: 0, active: 0, used: 0, expired: 0 },
        recentCodes: [],
      });
    }

    const [totalRes, activeRes, usedRes, recentRes] = await Promise.all([
      admin.from('activation_codes').select('id', { count: 'exact', head: true }),
      admin.from('activation_codes').select('id', { count: 'exact', head: true }).eq('is_active', true).is('used_by', null),
      admin.from('activation_codes').select('id', { count: 'exact', head: true }).not('used_by', 'is', null),
      admin.from('activation_codes').select('id, code, plan, duration_days, is_active, used_by, used_at, expires_at, notes, created_at').order('created_at', { ascending: false }).limit(20),
    ]);

    return NextResponse.json({
      success: true,
      stats: {
        total: totalRes.count ?? 0,
        active: activeRes.count ?? 0,
        used: usedRes.count ?? 0,
      },
      recentCodes: recentRes.data || [],
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Internal server error' },
      { status: 500 }
    );
  }
}
