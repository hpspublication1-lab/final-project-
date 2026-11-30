import { fromZod, handle, ok, readJson } from '@/lib/cee-visual/http';
import { requireUuid } from '@/lib/cee-visual/service.server';
import { deleteObjective, ObjectiveUpdate, staffContext, updateObjective } from '@/lib/cee-visual/admin.server';

export const dynamic = 'force-dynamic';

/** Reword an objective. Refused once a lesson or question using it has left draft. */
export function PATCH(req: Request, c: { params: Promise<{ id: string }> }) {
  return handle('PATCH admin/objectives/:id', async (requestId) => {
    const ctx = await staffContext(req, requestId);
    const body = ObjectiveUpdate.safeParse(await readJson(req, 4 * 1024));
    if (!body.success) throw fromZod(body.error);
    await updateObjective(ctx, requireUuid((await c.params).id), body.data);
    return ok({ updated: true }, requestId);
  });
}

/** Delete an objective nothing uses yet. */
export function DELETE(req: Request, c: { params: Promise<{ id: string }> }) {
  return handle('DELETE admin/objectives/:id', async (requestId) => {
    const ctx = await staffContext(req, requestId);
    await deleteObjective(ctx, requireUuid((await c.params).id));
    return ok({ deleted: true }, requestId);
  });
}
