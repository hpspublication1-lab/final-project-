import { fromZod, handle, ok, readJson } from '@/lib/cee-visual/http';
import { ArchiveInput, archivePublication, staffContext } from '@/lib/cee-visual/admin.server';
import { requireUuid } from '@/lib/cee-visual/service.server';

export const dynamic = 'force-dynamic';

/** Take a live lesson offline (publisher or academic director). Body: {reason}. Retrying is harmless. */
export function POST(req: Request, c: { params: Promise<{ id: string }> }) {
  return handle('POST admin/publications/:id/archive', async (requestId) => {
    const { id } = await c.params;
    const ctx = await staffContext(req, requestId);
    const body = ArchiveInput.safeParse(await readJson(req, 2 * 1024));
    if (!body.success) throw fromZod(body.error);
    return ok(await archivePublication(ctx, requireUuid(id), body.data), requestId);
  });
}
