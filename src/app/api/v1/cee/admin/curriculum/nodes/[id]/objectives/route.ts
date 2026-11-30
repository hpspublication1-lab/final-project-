import { fromZod, handle, ok, readJson } from '@/lib/cee-visual/http';
import { requireUuid } from '@/lib/cee-visual/service.server';
import { createObjective, ObjectiveCreate, staffContext } from '@/lib/cee-visual/admin.server';

export const dynamic = 'force-dynamic';

/** Add a learning objective to a chapter or topic. */
export function POST(req: Request, c: { params: Promise<{ id: string }> }) {
  return handle('POST admin/curriculum/nodes/:id/objectives', async (requestId) => {
    const ctx = await staffContext(req, requestId);
    const body = ObjectiveCreate.safeParse(await readJson(req, 4 * 1024));
    if (!body.success) throw fromZod(body.error);
    return ok(await createObjective(ctx, requireUuid((await c.params).id), body.data), requestId, 201);
  });
}
