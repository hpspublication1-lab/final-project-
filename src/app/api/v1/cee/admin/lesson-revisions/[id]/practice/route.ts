import { fromZod, handle, ok, readJson } from '@/lib/cee-visual/http';
import { rateLimit, requireUuid } from '@/lib/cee-visual/service.server';
import { addPracticeTask, PracticeTaskCreate, staffContext } from '@/lib/cee-visual/admin.server';

export const dynamic = 'force-dynamic';

/** Add a "find the part" practice task to this draft. The part must be one the main 3D visual lists. */
export function POST(req: Request, c: { params: Promise<{ id: string }> }) {
  return handle('POST admin/lesson-revisions/:id/practice', async (requestId) => {
    const ctx = await staffContext(req, requestId);
    await rateLimit(ctx.user.id, 'admin-write', 120);
    const body = PracticeTaskCreate.safeParse(await readJson(req, 8 * 1024));
    if (!body.success) throw fromZod(body.error);
    return ok(await addPracticeTask(ctx, requireUuid((await c.params).id), body.data), requestId, 201);
  });
}
