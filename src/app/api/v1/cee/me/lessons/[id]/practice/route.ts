import { CeeApiError, fromZod, handle, ok, readJson } from '@/lib/cee-visual/http';
import { IdempotencyKey, PracticeRequest } from '@/lib/cee-visual/schemas';
import { checkPractice, rateLimit, studentLesson } from '@/lib/cee-visual/service.server';

export const dynamic = 'force-dynamic';

/**
 * Answer a "find the part" practice task: the part clicked (or null). Checked
 * here; the correct part is told only now. Practice only, so it never changes
 * progress. Requires an Idempotency-Key header, so a retry can't record twice.
 */
export function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle('POST me/lessons/:id/practice', async (requestId) => {
    const key = IdempotencyKey.safeParse(req.headers.get('idempotency-key') ?? '');
    if (!key.success) throw new CeeApiError('INVALID_REQUEST', 'Send an Idempotency-Key header (8–128 letters, digits, - or _).');
    const { client, user, lesson } = await studentLesson(req, (await ctx.params).id);
    await rateLimit(user.id, 'practice', 60);
    const parsed = PracticeRequest.safeParse(await readJson(req, 1024));
    if (!parsed.success) throw fromZod(parsed.error);
    const result = await checkPractice(client, user.id, lesson, parsed.data, key.data);
    return ok(result, requestId, result.replay ? 200 : 201);
  });
}
