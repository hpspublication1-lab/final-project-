import { z } from 'zod';
import { CeeApiError, handle, ok, readJson } from '@/lib/cee-visual/http';
import { requireUuid } from '@/lib/cee-visual/service.server';
import { removeQuestion, setQuestionScene, staffContext } from '@/lib/cee-visual/admin.server';

export const dynamic = 'force-dynamic';

/** Unpin a question from this draft (the question revision itself is kept). */
export function DELETE(req: Request, c: { params: Promise<{ id: string; questionId: string }> }) {
  return handle('DELETE admin/lesson-revisions/:id/questions/:questionId', async (requestId) => {
    const ctx = await staffContext(req, requestId);
    const p = await c.params;
    await removeQuestion(ctx, requireUuid(p.id), requireUuid(p.questionId));
    return ok({ removed: true }, requestId);
  });
}

const SceneLink = z.strictObject({ revisitStep: z.number().int().min(0).max(99).nullable() });

/** Link the question to the scene it tests ("Review this scene" for a wrong answer), or unlink it. */
export function PATCH(req: Request, c: { params: Promise<{ id: string; questionId: string }> }) {
  return handle('PATCH admin/lesson-revisions/:id/questions/:questionId', async (requestId) => {
    const ctx = await staffContext(req, requestId);
    const p = await c.params;
    const body = SceneLink.safeParse(await readJson(req, 1024));
    if (!body.success)
      throw new CeeApiError('INVALID_REQUEST', 'Send a scene number (0–99) or null.');
    await setQuestionScene(
      ctx,
      requireUuid(p.id),
      requireUuid(p.questionId),
      body.data.revisitStep
    );
    return ok({ revisitStep: body.data.revisitStep }, requestId);
  });
}
