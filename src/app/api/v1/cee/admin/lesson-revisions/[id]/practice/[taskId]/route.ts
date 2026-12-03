import { handle, ok } from '@/lib/cee-visual/http';
import { rateLimit, requireUuid } from '@/lib/cee-visual/service.server';
import { removePracticeTask, staffContext } from '@/lib/cee-visual/admin.server';

export const dynamic = 'force-dynamic';

/** Remove a practice task from this draft. */
export function DELETE(req: Request, c: { params: Promise<{ id: string; taskId: string }> }) {
  return handle('DELETE admin/lesson-revisions/:id/practice/:taskId', async (requestId) => {
    const ctx = await staffContext(req, requestId);
    await rateLimit(ctx.user.id, 'admin-write', 120);
    const { id, taskId } = await c.params;
    return ok(await removePracticeTask(ctx, requireUuid(id), requireUuid(taskId)), requestId);
  });
}
