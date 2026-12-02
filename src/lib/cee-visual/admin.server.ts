import 'server-only';

/**
 * CMS (staff) data layer for CEE visual lessons.
 *
 * Every call first resolves the caller's scoped role assignments
 * (cee_role_assignments, writable only by super admins through this API) and
 * checks them with decideScope() for the exact program and subject. Multi-step
 * changes (submit, review decision, publish) run inside database functions so
 * they are all-or-nothing; separation of duties is enforced here and again by
 * the database. Every write is audited with the request id.
 *
 * The coarse visual:* permissions in rbac.ts are not used as a gate: they come
 * from user_profiles.role, which signed-in users can still change on their own
 * account until the role-lockdown migration is applied (P2).
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { isSuperAdmin } from '@/lib/config/superAdmin';
import { decideScope, reviewAction, type CeeAction, type ReviewGate, type RoleAssignment, type RoleKey } from './authz';
import { CeeApiError, mapDbError, type DbErrorLike } from './http';
import { LessonContent, type ProgramCode } from './schemas';
import { exportSyllabusCsv, planSyllabusImport, toImportPayload, type PlannedNode } from './syllabusImport';
import { db, requireUser, type SessionUser } from './service.server';
import { z } from 'zod';

// ── Context and checks ────────────────────────────────────────────────────

export interface StaffContext {
  client: SupabaseClient;
  user: SessionUser;
  isSuperAdmin: boolean;
  assignments: (RoleAssignment & { id: string })[];
  requestId: string;
}

export function check<T>(res: { data: T; error: DbErrorLike | null }): T {
  if (res.error) throw mapDbError(res.error);
  return res.data;
}

export async function staffContext(req: Request, requestId: string): Promise<StaffContext> {
  const client = db();
  const user = await requireUser(req);
  const assignments = check(
    await client
      .from('cee_role_assignments')
      .select('id, role_key, program_code, subject_node_id, revoked_at')
      .eq('user_id', user.id)
      .is('revoked_at', null)
  ) as (RoleAssignment & { id: string })[];
  const superAdmin = isSuperAdmin(user.email);
  if (!superAdmin && assignments.length === 0) throw new CeeApiError('FORBIDDEN', 'You have no CEE content role.');
  return { client, user, isSuperAdmin: superAdmin, assignments, requestId };
}

export function authorize(ctx: StaffContext, action: CeeAction, program: ProgramCode, subjectNodeId: string | null, authorIds: string[] = []): void {
  const d = decideScope(ctx.assignments, { actorId: ctx.user.id, action, program, subjectNodeId, authorIds });
  if (!d.allowed) throw new CeeApiError(d.code, d.code === 'FORBIDDEN' ? `You can’t do this here: ${d.reason}.` : undefined);
}

/** Anyone with a role in the program (or a super admin) may read its CMS data. */
export function authorizeView(ctx: StaffContext, program: ProgramCode): void {
  if (ctx.isSuperAdmin) return;
  if (!ctx.assignments.some((a) => a.program_code === program)) throw new CeeApiError('FORBIDDEN', 'You have no role in this course.');
}

export function requireSuperAdmin(ctx: StaffContext): void {
  if (!ctx.isSuperAdmin) throw new CeeApiError('FORBIDDEN', 'Only a super admin can manage roles.');
}

export async function audit(ctx: StaffContext, action: string, entityType: string, entityId: string | null, after?: unknown, before?: unknown) {
  check(
    await ctx.client.from('cee_audit_logs').insert({
      actor_id: ctx.user.id,
      action,
      entity_type: entityType,
      entity_id: entityId,
      before_json: before ?? null,
      after_json: after ?? null,
      request_id: ctx.requestId,
    })
  );
}

// ── Curriculum helpers ────────────────────────────────────────────────────

interface NodeRow {
  id: string;
  parent_id: string | null;
  node_type: 'SUBJECT' | 'CHAPTER' | 'TOPIC';
  title: string;
  syllabus_version_id: string;
}

/** The node, its subject (top ancestor) and its program. */
async function nodeContext(client: SupabaseClient, nodeId: string): Promise<{ node: NodeRow; subjectId: string; program: ProgramCode; path: string[] }> {
  const start = check(
    await client.from('cee_curriculum_nodes').select('id, parent_id, node_type, title, syllabus_version_id').eq('id', nodeId).maybeSingle()
  ) as NodeRow | null;
  if (!start) throw new CeeApiError('NOT_FOUND', 'That curriculum topic doesn’t exist.');
  const all = check(
    await client.from('cee_curriculum_nodes').select('id, parent_id, node_type, title, syllabus_version_id').eq('syllabus_version_id', start.syllabus_version_id)
  ) as NodeRow[];
  const byId = new Map(all.map((n) => [n.id, n]));
  const path: string[] = [];
  let n: NodeRow | undefined = start;
  let subjectId = start.id;
  for (let hops = 0; n && hops < 40; hops++) { // the schema allows 32 levels; walk to the subject whatever the depth
    path.unshift(n.title);
    subjectId = n.id;
    n = n.parent_id ? byId.get(n.parent_id) : undefined;
  }
  const s = check(
    await client.from('cee_syllabus_versions').select('program_code').eq('id', start.syllabus_version_id).single()
  ) as { program_code: ProgramCode };
  return { node: start, subjectId, program: s.program_code, path };
}

interface LessonRow {
  id: string;
  program_code: ProgramCode;
  slug: string;
  title: string;
  created_by: string;
  created_at: string;
}

/** The lesson and the subject its primary (earliest) mapping sits under. */
async function lessonScope(client: SupabaseClient, lessonId: string): Promise<{ lesson: LessonRow; subjectId: string | null; topic: { id: string; path: string[] } | null }> {
  const lesson = check(
    await client.from('cee_lessons').select('id, program_code, slug, title, created_by, created_at').eq('id', lessonId).maybeSingle()
  ) as LessonRow | null;
  if (!lesson) throw new CeeApiError('NOT_FOUND');
  const maps = check(
    await client.from('cee_lesson_mappings').select('node_id, created_at').eq('lesson_id', lessonId).neq('status', 'REJECTED').order('created_at').limit(1)
  ) as { node_id: string }[];
  if (maps.length === 0) return { lesson, subjectId: null, topic: null };
  const nc = await nodeContext(client, maps[0].node_id);
  return { lesson, subjectId: nc.subjectId, topic: { id: maps[0].node_id, path: nc.path } };
}

interface RevisionRow {
  id: string;
  lesson_id: string;
  revision_number: number;
  status: string;
  content: unknown;
  created_by: string;
  created_at: string;
  submitted_at: string | null;
  updated_at: string;
}

const REVISION_COLS = 'id, lesson_id, revision_number, status, content, created_by, created_at, submitted_at, updated_at';

export async function revisionWithScope(client: SupabaseClient, revisionId: string) {
  const rev = check(await client.from('cee_lesson_revisions').select(REVISION_COLS).eq('id', revisionId).maybeSingle()) as RevisionRow | null;
  if (!rev) throw new CeeApiError('NOT_FOUND');
  const scope = await lessonScope(client, rev.lesson_id);
  return { rev, ...scope };
}

// ── Me and roles ──────────────────────────────────────────────────────────

export function me(ctx: StaffContext) {
  return {
    userId: ctx.user.id,
    email: ctx.user.email,
    isSuperAdmin: ctx.isSuperAdmin,
    assignments: ctx.assignments.map((a) => ({ id: a.id, role: a.role_key, program: a.program_code, subjectNodeId: a.subject_node_id })),
  };
}

export const RoleGrant = z.strictObject({
  email: z.email().max(320),
  role: z.enum(['ACADEMIC_DIRECTOR', 'SUBJECT_EXPERT', 'ANIMATOR', 'EDITOR', 'QUESTION_REVIEWER', 'ACCESSIBILITY_REVIEWER', 'RIGHTS_REVIEWER', 'PUBLISHER']),
  program: z.enum(['cee_medical', 'see_class_10', 'neb_class_11', 'neb_class_12', 'ioe_engineering', 'lok_sewa', 'ielts', 'digital_marketing', 'artificial_intelligence']),
  subjectNodeId: z.uuid().nullable().default(null),
});

export async function listRoles(ctx: StaffContext, program: ProgramCode) {
  requireSuperAdmin(ctx);
  const rows = check(
    await ctx.client
      .from('cee_role_assignments')
      .select('id, user_id, role_key, program_code, subject_node_id, granted_at')
      .eq('program_code', program)
      .is('revoked_at', null)
      .order('granted_at')
  ) as { id: string; user_id: string; role_key: RoleKey; program_code: ProgramCode; subject_node_id: string | null; granted_at: string }[];
  const ids = [...new Set(rows.map((r) => r.user_id))];
  const profiles = ids.length
    ? ((check(await ctx.client.from('user_profiles').select('id, email, full_name').in('id', ids)) ?? []) as { id: string; email: string | null; full_name: string | null }[])
    : [];
  const who = new Map(profiles.map((p) => [p.id, p]));
  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    email: who.get(r.user_id)?.email ?? null,
    name: who.get(r.user_id)?.full_name ?? null,
    role: r.role_key,
    program: r.program_code,
    subjectNodeId: r.subject_node_id,
    grantedAt: r.granted_at,
  }));
}

export async function grantRole(ctx: StaffContext, input: z.infer<typeof RoleGrant>) {
  requireSuperAdmin(ctx);
  const escaped = input.email.replace(/[\\%_]/g, (c) => `\\${c}`);
  const users = check(await ctx.client.from('user_profiles').select('id, email').ilike('email', escaped).limit(2)) as { id: string }[];
  if (users.length !== 1) throw new CeeApiError('INVALID_REQUEST', 'No single account has that email.');
  if (input.subjectNodeId) {
    const nc = await nodeContext(ctx.client, input.subjectNodeId);
    if (nc.node.node_type !== 'SUBJECT' || nc.program !== input.program) {
      throw new CeeApiError('INVALID_REQUEST', 'subjectNodeId must be a subject in the same course.');
    }
  }
  const row = check(
    await ctx.client
      .from('cee_role_assignments')
      .insert({ user_id: users[0].id, role_key: input.role, program_code: input.program, subject_node_id: input.subjectNodeId, granted_by: ctx.user.id })
      .select('id')
      .single()
  ) as { id: string };
  await audit(ctx, 'ROLE_GRANT', 'ROLE_ASSIGNMENT', row.id, { userId: users[0].id, role: input.role, program: input.program, subjectNodeId: input.subjectNodeId });
  return { id: row.id, userId: users[0].id };
}

export async function revokeRole(ctx: StaffContext, assignmentId: string) {
  requireSuperAdmin(ctx);
  const data = check(
    await ctx.client.from('cee_role_assignments').update({ revoked_at: new Date().toISOString() }).eq('id', assignmentId).is('revoked_at', null).select('id')
  ) as { id: string }[];
  if (data.length === 0) throw new CeeApiError('NOT_FOUND');
  await audit(ctx, 'ROLE_REVOKE', 'ROLE_ASSIGNMENT', assignmentId);
}

// ── Syllabus and curriculum ───────────────────────────────────────────────

export const SyllabusCreate = z.strictObject({
  program: RoleGrant.shape.program,
  label: z.string().min(3).max(120),
  sourceUrl: z.url().max(500).optional(),
  effectiveDate: z.iso.date().optional(),
  notes: z.string().max(2000).optional(),
});

export async function createSyllabus(ctx: StaffContext, input: z.infer<typeof SyllabusCreate>) {
  authorize(ctx, 'syllabus:create', input.program, null);
  const row = check(
    await ctx.client
      .from('cee_syllabus_versions')
      .insert({
        program_code: input.program,
        label: input.label,
        source_url: input.sourceUrl ?? null,
        effective_date: input.effectiveDate ?? null,
        notes: input.notes ?? null,
        created_by: ctx.user.id,
      })
      .select('id')
      .single()
  ) as { id: string };
  await audit(ctx, 'SYLLABUS_CREATE', 'SYLLABUS_VERSION', row.id, input);
  return { id: row.id };
}

export const SyllabusVerify = z.strictObject({
  sourceUrl: z.url().max(500),
  sourceSha256: z.string().regex(/^[0-9a-f]{64}$/, 'lowercase hex SHA-256 of the official document'),
});

interface SyllabusRow {
  id: string;
  program_code: ProgramCode;
  status: string;
  created_by: string;
  source_sha256: string | null;
}

async function syllabusRow(client: SupabaseClient, syllabusId: string): Promise<SyllabusRow> {
  const s = check(
    await client.from('cee_syllabus_versions').select('id, program_code, status, created_by, source_sha256').eq('id', syllabusId).maybeSingle()
  ) as SyllabusRow | null;
  if (!s) throw new CeeApiError('NOT_FOUND');
  return s;
}

/** Everyone who entered part of the syllabus: none of them may verify it. */
async function syllabusAuthors(client: SupabaseClient, s: SyllabusRow): Promise<string[]> {
  const rows = check(await client.from('cee_curriculum_nodes').select('created_by').eq('syllabus_version_id', s.id)) as { created_by: string }[];
  return [...new Set([s.created_by, ...rows.map((r) => r.created_by)])];
}

/**
 * Verification by a program-wide academic director who neither created nor
 * entered the syllabus. The database function repeats every check, compares
 * the document fingerprint with the one recorded while drafting, and freezes
 * the tree.
 */
export async function verifySyllabus(ctx: StaffContext, syllabusId: string, input: z.infer<typeof SyllabusVerify>) {
  const s = await syllabusRow(ctx.client, syllabusId);
  authorize(ctx, 'syllabus:verify', s.program_code, null, await syllabusAuthors(ctx.client, s));
  if (s.status !== 'DRAFT') throw new CeeApiError('STATE_CONFLICT', 'Only a draft syllabus can be verified.');
  if (s.source_sha256 && s.source_sha256 !== input.sourceSha256) throw new CeeApiError('SOURCE_MISMATCH');
  check(
    await ctx.client.rpc('cee_verify_syllabus', {
      p_syllabus: syllabusId,
      p_verifier: ctx.user.id,
      p_source_url: input.sourceUrl,
      p_sha256: input.sourceSha256,
      p_request_id: ctx.requestId,
    })
  );
}

export const SyllabusDraftUpdate = z
  .strictObject({
    label: z.string().min(3).max(120).optional(),
    sourceUrl: z.url().max(500).nullable().optional(),
    sourceSha256: z.string().regex(/^[0-9a-f]{64}$/, 'lowercase hex SHA-256 of the official document').nullable().optional(),
    effectiveDate: z.iso.date().nullable().optional(),
    notes: z.string().max(2000).nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Nothing to change.');

/** Draft details, including the fingerprint of the document it is being entered from. */
export async function updateSyllabusDraft(ctx: StaffContext, syllabusId: string, input: z.infer<typeof SyllabusDraftUpdate>) {
  const s = await syllabusRow(ctx.client, syllabusId);
  authorize(ctx, 'curriculum:edit', s.program_code, null);
  if (s.status !== 'DRAFT') throw new CeeApiError('CURRICULUM_FROZEN');
  const patch: Record<string, unknown> = {};
  if (input.label !== undefined) patch.label = input.label;
  if (input.sourceUrl !== undefined) patch.source_url = input.sourceUrl;
  if (input.sourceSha256 !== undefined) patch.source_sha256 = input.sourceSha256;
  if (input.effectiveDate !== undefined) patch.effective_date = input.effectiveDate;
  if (input.notes !== undefined) patch.notes = input.notes;
  const rows = check(await ctx.client.from('cee_syllabus_versions').update(patch).eq('id', syllabusId).eq('status', 'DRAFT').select('id')) as { id: string }[];
  if (rows.length === 0) throw new CeeApiError('CURRICULUM_FROZEN');
  await audit(ctx, 'SYLLABUS_UPDATE', 'SYLLABUS_VERSION', syllabusId, input);
}

export const CurriculumImport = z.strictObject({
  csv: z.string().min(1).max(1024 * 1024),
  dryRun: z.boolean().default(true),
  replace: z.boolean().default(false),
});

const PREVIEW_LIMIT = 1000;

/**
 * Bulk entry from a CSV outline. A dry run (the default) only validates and
 * previews; a real import replaces the draft's tree in one database
 * transaction, or changes nothing.
 */
export async function importCurriculum(ctx: StaffContext, syllabusId: string, input: z.infer<typeof CurriculumImport>) {
  const s = await syllabusRow(ctx.client, syllabusId);
  authorize(ctx, 'curriculum:edit', s.program_code, null);
  if (s.status !== 'DRAFT') throw new CeeApiError('CURRICULUM_FROZEN');
  const head = await ctx.client.from('cee_curriculum_nodes').select('id', { count: 'exact', head: true }).eq('syllabus_version_id', syllabusId);
  if (head.error) throw mapDbError(head.error);
  const existingEntries = head.count ?? 0;
  const plan = planSyllabusImport(input.csv);
  const needsReplace = existingEntries > 0 && !input.replace;

  if (input.dryRun) {
    return {
      dryRun: true as const,
      valid: plan.errors.length === 0,
      errors: plan.errors,
      warnings: plan.warnings,
      stats: plan.stats,
      existingEntries,
      needsReplace,
      preview: plan.nodes.slice(0, PREVIEW_LIMIT).map((n: PlannedNode) => ({ row: n.row, level: n.level, type: n.nodeType, code: n.code, title: n.title, sourceRef: n.sourceRef })),
      previewTruncated: plan.nodes.length > PREVIEW_LIMIT,
    };
  }
  if (plan.errors.length) throw new CeeApiError('IMPORT_INVALID', undefined, { errors: plan.errors.slice(0, 50) });
  if (needsReplace) throw new CeeApiError('STATE_CONFLICT', `This draft already has ${existingEntries} entries. Choose to replace them, or use a new draft.`);
  const imported = check(
    await ctx.client.rpc('cee_import_curriculum', {
      p_syllabus: syllabusId,
      p_actor: ctx.user.id,
      p_nodes: toImportPayload(plan.nodes, () => crypto.randomUUID()),
      p_replace: input.replace,
      p_request_id: ctx.requestId,
    })
  ) as number;
  return { dryRun: false as const, imported, replaced: existingEntries, warnings: plan.warnings, stats: plan.stats };
}

/** The tree as an import file, for checking side by side with the document or correcting in a new draft. */
export async function exportCurriculum(ctx: StaffContext, syllabusId: string): Promise<{ filename: string; csv: string }> {
  const s = check(
    await ctx.client.from('cee_syllabus_versions').select('id, program_code, label').eq('id', syllabusId).maybeSingle()
  ) as { id: string; program_code: ProgramCode; label: string } | null;
  if (!s) throw new CeeApiError('NOT_FOUND');
  authorizeView(ctx, s.program_code);
  const nodes = check(
    await ctx.client.from('cee_curriculum_nodes').select('id, parent_id, code, title, sort_key, source_ref').eq('syllabus_version_id', syllabusId)
  ) as { id: string; parent_id: string | null; code: string; title: string; sort_key: number; source_ref: string | null }[];
  const csv = exportSyllabusCsv(nodes.map((n) => ({ id: n.id, parentId: n.parent_id, code: n.code, title: n.title, sortKey: n.sort_key, sourceRef: n.source_ref })));
  return { filename: `${codeOrSyllabus(s.label)}.csv`, csv };
}

const codeOrSyllabus = (label: string) => label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'syllabus';

// ── Learning objectives ────────────────────────────────────────────────────
// Written by academic staff against a chapter or topic. A lesson may use the
// objectives of the topics it is mapped to and of everything beneath them.

interface ObjectiveRow {
  id: string;
  node_id: string;
  code: string;
  text: string;
  sort_key: number;
}

export const ObjectiveCreate = z.strictObject({
  text: z.string().trim().min(3).max(500),
  code: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/).optional(),
});
export const ObjectiveUpdate = z.strictObject({ text: z.string().trim().min(3).max(500) });

/** Who uses an objective: lesson revisions (content.objectiveIds) and question revisions. */
async function objectiveUse(client: SupabaseClient, objectiveId: string) {
  const [lessons, questions] = await Promise.all([
    client.from('cee_lesson_revisions').select('id, status').filter('content->objectiveIds', 'cs', JSON.stringify([objectiveId])),
    client.from('cee_question_revisions').select('id, status').eq('objective_id', objectiveId),
  ]);
  const l = check(lessons) as { id: string; status: string }[];
  const q = check(questions) as { id: string; status: string }[];
  return { any: l.length + q.length > 0, beyondDraft: l.some((r) => r.status !== 'DRAFT') || q.some((r) => r.status !== 'DRAFT') };
}

async function objectiveWithScope(ctx: StaffContext, objectiveId: string) {
  const o = check(await ctx.client.from('cee_learning_objectives').select('id, node_id, code, text, sort_key').eq('id', objectiveId).maybeSingle()) as ObjectiveRow | null;
  if (!o) throw new CeeApiError('NOT_FOUND');
  const nc = await nodeContext(ctx.client, o.node_id);
  authorize(ctx, 'curriculum:edit', nc.program, nc.subjectId);
  return o;
}

export async function createObjective(ctx: StaffContext, nodeId: string, input: z.infer<typeof ObjectiveCreate>) {
  const nc = await nodeContext(ctx.client, nodeId);
  authorize(ctx, 'curriculum:edit', nc.program, nc.subjectId);
  if (nc.node.node_type === 'SUBJECT') throw new CeeApiError('INVALID_REQUEST', 'Objectives belong to a chapter or topic, not a whole subject.');
  const existing = check(await ctx.client.from('cee_learning_objectives').select('code, sort_key').eq('node_id', nodeId)) as { code: string; sort_key: number }[];
  let code = input.code;
  if (!code) {
    for (let i = existing.length + 1; !code || existing.some((e) => e.code === code); i++) code = `lo-${i}`;
  }
  const row = check(
    await ctx.client
      .from('cee_learning_objectives')
      .insert({ node_id: nodeId, code, text: input.text, sort_key: Math.max(0, ...existing.map((e) => e.sort_key)) + 10 })
      .select('id, code')
      .single()
  ) as { id: string; code: string };
  await audit(ctx, 'OBJECTIVE_CREATE', 'LEARNING_OBJECTIVE', row.id, { nodeId, code: row.code });
  return row;
}

export async function updateObjective(ctx: StaffContext, objectiveId: string, input: z.infer<typeof ObjectiveUpdate>) {
  await objectiveWithScope(ctx, objectiveId);
  if ((await objectiveUse(ctx.client, objectiveId)).beyondDraft) {
    throw new CeeApiError('IN_USE', 'A lesson or question that uses this objective has been sent for review or published, so its wording is fixed. Add a new objective instead.');
  }
  check(await ctx.client.from('cee_learning_objectives').update({ text: input.text }).eq('id', objectiveId));
  await audit(ctx, 'OBJECTIVE_UPDATE', 'LEARNING_OBJECTIVE', objectiveId, input);
}

export async function deleteObjective(ctx: StaffContext, objectiveId: string) {
  await objectiveWithScope(ctx, objectiveId);
  if ((await objectiveUse(ctx.client, objectiveId)).any) throw new CeeApiError('IN_USE', 'A lesson or question uses this objective. Remove it there first.');
  check(await ctx.client.from('cee_learning_objectives').delete().eq('id', objectiveId));
  await audit(ctx, 'OBJECTIVE_DELETE', 'LEARNING_OBJECTIVE', objectiveId, {});
}

/** The objectives a lesson may use: those on its mapped topics and everything beneath them, in tree order. */
export async function objectivesForLesson(client: SupabaseClient, lessonId: string): Promise<(ObjectiveRow & { nodeTitle: string })[]> {
  const maps = check(await client.from('cee_lesson_mappings').select('node_id').eq('lesson_id', lessonId).neq('status', 'REJECTED')) as { node_id: string }[];
  if (maps.length === 0) return [];
  const mapped = check(await client.from('cee_curriculum_nodes').select('syllabus_version_id').in('id', maps.map((m) => m.node_id))) as { syllabus_version_id: string }[];
  const all = check(
    await client.from('cee_curriculum_nodes').select('id, parent_id, sort_key, title').in('syllabus_version_id', [...new Set(mapped.map((m) => m.syllabus_version_id))])
  ) as { id: string; parent_id: string | null; sort_key: number; title: string }[];
  const titles = new Map(all.map((n) => [n.id, n.title]));
  const kids = new Map<string, { id: string; sort_key: number }[]>();
  for (const n of all) if (n.parent_id) kids.set(n.parent_id, [...(kids.get(n.parent_id) ?? []), n]);
  const order: string[] = [];
  const walk = (id: string) => {
    if (order.includes(id)) return;
    order.push(id);
    for (const k of (kids.get(id) ?? []).sort((a, b) => a.sort_key - b.sort_key)) walk(k.id);
  };
  maps.forEach((m) => walk(m.node_id));
  const objs = check(await client.from('cee_learning_objectives').select('id, node_id, code, text, sort_key').in('node_id', order)) as ObjectiveRow[];
  return objs
    .sort((a, b) => order.indexOf(a.node_id) - order.indexOf(b.node_id) || a.sort_key - b.sort_key)
    .map((o) => ({ ...o, nodeTitle: titles.get(o.node_id) ?? '' }));
}

export const NodeLink = z.strictObject({ legacyChapterId: z.uuid().nullable() });

/** Link a syllabus chapter to an existing course chapter page. Allowed after verification: it isn't syllabus content. */
export async function linkNode(ctx: StaffContext, nodeId: string, input: z.infer<typeof NodeLink>) {
  const nc = await nodeContext(ctx.client, nodeId);
  authorize(ctx, 'curriculum:edit', nc.program, nc.subjectId);
  if (nc.node.node_type !== 'CHAPTER') throw new CeeApiError('INVALID_REQUEST', 'Only chapters link to course chapter pages.');
  check(await ctx.client.from('cee_curriculum_nodes').update({ legacy_chapter_id: input.legacyChapterId }).eq('id', nodeId));
  await audit(ctx, 'NODE_LINK', 'CURRICULUM_NODE', nodeId, input);
}

export const NodeCreate = z.strictObject({
  syllabusId: z.uuid(),
  parentId: z.uuid().nullable().default(null),
  nodeType: z.enum(['SUBJECT', 'CHAPTER', 'TOPIC']),
  code: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/),
  title: z.string().min(1).max(200),
  sortKey: z.number().int().min(0).max(100000).default(0),
  legacySubjectId: z.uuid().nullable().default(null),
  legacyChapterId: z.uuid().nullable().default(null),
  sourceRef: z.string().trim().min(1).max(200).nullable().default(null),
});

export async function createNode(ctx: StaffContext, input: z.infer<typeof NodeCreate>) {
  const s = check(
    await ctx.client.from('cee_syllabus_versions').select('program_code, status').eq('id', input.syllabusId).maybeSingle()
  ) as { program_code: ProgramCode; status: string } | null;
  if (!s) throw new CeeApiError('NOT_FOUND');
  if (s.status !== 'DRAFT') throw new CeeApiError('CURRICULUM_FROZEN');
  // Subjects are program-wide decisions; anything below is scoped to its subject.
  const subjectId = input.parentId ? (await nodeContext(ctx.client, input.parentId)).subjectId : null;
  authorize(ctx, 'curriculum:edit', s.program_code, subjectId);
  const row = check(
    await ctx.client
      .from('cee_curriculum_nodes')
      .insert({
        syllabus_version_id: input.syllabusId,
        parent_id: input.parentId,
        node_type: input.nodeType,
        code: input.code,
        title: input.title,
        sort_key: input.sortKey,
        legacy_subject_id: input.legacySubjectId,
        legacy_chapter_id: input.legacyChapterId,
        source_ref: input.sourceRef,
        created_by: ctx.user.id,
      })
      .select('id')
      .single()
  ) as { id: string };
  await audit(ctx, 'NODE_CREATE', 'CURRICULUM_NODE', row.id, input);
  return { id: row.id };
}

export async function curriculumForAdmin(ctx: StaffContext, program: ProgramCode) {
  authorizeView(ctx, program);
  const syllabi = check(
    await ctx.client
      .from('cee_syllabus_versions')
      .select('id, label, status, effective_date, source_url, source_sha256, created_by, verified_by, verified_at')
      .eq('program_code', program)
      .order('created_at')
  ) as {
    id: string;
    label: string;
    status: string;
    effective_date: string | null;
    source_url: string | null;
    source_sha256: string | null;
    created_by: string;
    verified_by: string | null;
    verified_at: string | null;
  }[];
  const nodes = syllabi.length
    ? (check(
        await ctx.client
          .from('cee_curriculum_nodes')
          .select('id, syllabus_version_id, parent_id, node_type, code, title, sort_key, legacy_chapter_id, source_ref, created_by')
          .in('syllabus_version_id', syllabi.map((s) => s.id))
          .order('sort_key')
          .order('title')
      ) as {
        id: string;
        syllabus_version_id: string;
        parent_id: string | null;
        node_type: string;
        code: string;
        title: string;
        sort_key: number;
        legacy_chapter_id: string | null;
        source_ref: string | null;
        created_by: string;
      }[])
    : [];
  // Filtered through the syllabus, not a list of node ids (a syllabus can have thousands of entries).
  const objectives = syllabi.length
    ? (check(
        await ctx.client
          .from('cee_learning_objectives')
          .select('id, node_id, code, text, sort_key, cee_curriculum_nodes!inner(syllabus_version_id)')
          .in('cee_curriculum_nodes.syllabus_version_id', syllabi.map((x) => x.id))
          .order('sort_key')
      ) as unknown as ObjectiveRow[])
    : [];
  return {
    syllabi: syllabi.map((s) => ({
      id: s.id,
      label: s.label,
      status: s.status,
      effectiveDate: s.effective_date,
      sourceUrl: s.source_url,
      sourceSha256: s.source_sha256,
      verifiedAt: s.verified_at,
      // Whether the caller entered any of it, so the screen can say who may verify.
      enteredByMe: s.created_by === ctx.user.id || nodes.some((n) => n.syllabus_version_id === s.id && n.created_by === ctx.user.id),
      nodes: nodes
        .filter((n) => n.syllabus_version_id === s.id)
        .map((n) => ({
          objectives: objectives.filter((o) => o.node_id === n.id).map((o) => ({ id: o.id, code: o.code, text: o.text })),
          id: n.id,
          parentId: n.parent_id,
          type: n.node_type,
          code: n.code,
          title: n.title,
          sortKey: n.sort_key,
          sourceRef: n.source_ref,
          legacyChapterId: n.legacy_chapter_id,
        })),
    })),
  };
}

// ── Lessons and revisions ─────────────────────────────────────────────────

/** Draft content may be incomplete; submission requires full LessonContent. */
export const LessonDraftContent = z.strictObject({
  schemaVersion: z.literal('1.0'),
  summary: z.string().max(2000),
  sections: z
    .array(
      z.strictObject({
        key: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/),
        heading: z.string().max(200),
        body: z.string().max(20000),
        required: z.boolean().default(true),
      })
    )
    .max(30),
  objectiveIds: z.array(z.uuid()).max(30).default([]),
  completion: z
    .strictObject({ requireSequenceKey: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/).optional(), minScorePercent: z.number().min(0).max(100).optional() })
    .default({}),
});

const EMPTY_DRAFT = { schemaVersion: '1.0', summary: '', sections: [], objectiveIds: [], completion: {} };

export const LessonCreate = z.strictObject({
  program: RoleGrant.shape.program,
  title: z.string().min(3).max(200),
  slug: z.string().regex(/^[a-z0-9][a-z0-9-]{1,95}$/, 'lowercase letters, digits and hyphens'),
  nodeId: z.uuid(),
});

export async function createLesson(ctx: StaffContext, input: z.infer<typeof LessonCreate>) {
  const nc = await nodeContext(ctx.client, input.nodeId);
  if (nc.program !== input.program) throw new CeeApiError('CROSS_PROGRAM_MAPPING');
  authorize(ctx, 'lesson:edit', input.program, nc.subjectId);

  const lesson = check(
    await ctx.client
      .from('cee_lessons')
      .insert({ program_code: input.program, slug: input.slug, title: input.title, created_by: ctx.user.id })
      .select('id')
      .single()
  ) as { id: string };
  // Not one transaction over PostgREST: if a later step fails, the lesson exists with
  // whatever was created so far, and the editor can finish it (mapping/revision are idempotent to add).
  check(await ctx.client.from('cee_lesson_mappings').insert({ lesson_id: lesson.id, node_id: input.nodeId, created_by: ctx.user.id }));
  const rev = check(
    await ctx.client
      .from('cee_lesson_revisions')
      .insert({ lesson_id: lesson.id, revision_number: 1, content: EMPTY_DRAFT, created_by: ctx.user.id })
      .select('id')
      .single()
  ) as { id: string };
  await audit(ctx, 'LESSON_CREATE', 'LESSON', lesson.id, { ...input, revisionId: rev.id });
  return { id: lesson.id, revisionId: rev.id };
}

export async function listLessons(ctx: StaffContext, program: ProgramCode) {
  authorizeView(ctx, program);
  const lessons = check(
    await ctx.client.from('cee_lessons').select('id, program_code, slug, title, created_by, created_at').eq('program_code', program).order('created_at', { ascending: false }).limit(500)
  ) as LessonRow[];
  if (lessons.length === 0) return [];
  const ids = lessons.map((l) => l.id);
  const [revs, pubs, maps] = await Promise.all([
    ctx.client.from('cee_lesson_revisions').select('id, lesson_id, revision_number, status, updated_at').in('lesson_id', ids),
    ctx.client.from('cee_publications').select('id, lesson_id, published_at, lesson_revision_id').in('lesson_id', ids).is('superseded_at', null).is('archived_at', null),
    ctx.client.from('cee_lesson_mappings').select('lesson_id, node_id, status, created_at').in('lesson_id', ids).order('created_at'),
  ]);
  const revRows = check(revs) as { id: string; lesson_id: string; revision_number: number; status: string; updated_at: string }[];
  const pubRows = check(pubs) as { id: string; lesson_id: string; published_at: string; lesson_revision_id: string }[];
  const mapRows = check(maps) as { lesson_id: string; node_id: string; status: string }[];
  const nodeIds = [...new Set(mapRows.map((m) => m.node_id))];
  const nodes = nodeIds.length
    ? (check(await ctx.client.from('cee_curriculum_nodes').select('id, title').in('id', nodeIds)) as { id: string; title: string }[])
    : [];
  const nodeTitle = new Map(nodes.map((n) => [n.id, n.title]));

  return lessons.map((l) => {
    const latest = revRows.filter((r) => r.lesson_id === l.id).sort((a, b) => b.revision_number - a.revision_number)[0] ?? null;
    const pub = pubRows.find((p) => p.lesson_id === l.id) ?? null;
    const map = mapRows.find((m) => m.lesson_id === l.id) ?? null;
    return {
      id: l.id,
      slug: l.slug,
      title: l.title,
      topic: map ? { id: map.node_id, title: nodeTitle.get(map.node_id) ?? '', mappingStatus: map.status } : null,
      latestRevision: latest ? { id: latest.id, number: latest.revision_number, status: latest.status, updatedAt: latest.updated_at } : null,
      publication: pub
        ? { id: pub.id, publishedAt: pub.published_at, revisionNumber: revRows.find((r) => r.id === pub.lesson_revision_id)?.revision_number ?? null }
        : null,
      createdAt: l.created_at,
    };
  });
}

export async function lessonDetail(ctx: StaffContext, lessonId: string) {
  const { lesson, subjectId, topic } = await lessonScope(ctx.client, lessonId);
  authorizeView(ctx, lesson.program_code);
  const revisions = check(
    await ctx.client.from('cee_lesson_revisions').select(REVISION_COLS).eq('lesson_id', lessonId).order('revision_number', { ascending: false })
  ) as RevisionRow[];
  const latest = revisions[0] ?? null;

  let questions: unknown[] = [];
  let reviews: unknown[] = [];
  let attached: unknown[] = [];
  if (latest) {
    type QRow = { sort_key: number; revisit_step: number | null; cee_question_revisions: unknown };
    const qrows = check(
      await ctx.client
        .from('cee_lesson_questions')
        .select('sort_key, revisit_step, cee_question_revisions!inner(id, stem, options, answer_key, rationale, difficulty, status, objective_id, created_by)')
        .eq('lesson_revision_id', latest.id)
        .order('sort_key')
    ) as unknown as QRow[];
    questions = qrows.map((r) => {
      const q = (Array.isArray(r.cee_question_revisions) ? r.cee_question_revisions[0] : r.cee_question_revisions) as Record<string, unknown>;
      return {
        id: q.id,
        sortKey: r.sort_key,
        stem: q.stem,
        options: q.options,
        answerKey: q.answer_key,
        rationale: q.rationale,
        difficulty: q.difficulty,
        status: q.status,
        objectiveId: q.objective_id,
        revisitStep: r.revisit_step,
      };
    });
    reviews = await gateSummary(ctx.client, latest.id);
    const arows = check(
      await ctx.client
        .from('cee_lesson_assets')
        .select('role, sort_key, cee_asset_versions(id, version_number, status, scan_status, published_key, manifest, cee_visual_assets(id, title, kind))')
        .eq('lesson_revision_id', latest.id)
        .order('sort_key')
    ) as unknown as {
      role: string;
      sort_key: number;
      cee_asset_versions: Embed<{
        id: string;
        version_number: number;
        status: string;
        scan_status: string;
        published_key: string | null;
        manifest: Record<string, unknown>;
        cee_visual_assets: Embed<{ id: string; title: string; kind: string }>;
      }>;
    }[];
    attached = arows.flatMap((r) => {
      const v = oneEmbed(r.cee_asset_versions);
      const a = v ? oneEmbed(v.cee_visual_assets) : null;
      if (!v || !a) return [];
      const ready = v.status === 'VALIDATED' && v.scan_status === 'CLEAN' && v.published_key !== null;
      return [{ role: r.role, versionId: v.id, versionNumber: v.version_number, assetId: a.id, title: a.title, kind: a.kind, scanStatus: v.scan_status, ready, described: Object.keys(v.manifest ?? {}).length > 0 }];
    });
  }
  const pubs = check(
    await ctx.client.from('cee_publications').select('id, lesson_revision_id, published_at, superseded_at, archived_at').eq('lesson_id', lessonId).order('published_at', { ascending: false })
  ) as { id: string; lesson_revision_id: string; published_at: string; superseded_at: string | null; archived_at: string | null }[];

  const can = (action: CeeAction, authors: string[] = []) =>
    decideScope(ctx.assignments, { actorId: ctx.user.id, action, program: lesson.program_code, subjectNodeId: subjectId, authorIds: authors }).allowed;

  return {
    lesson: { id: lesson.id, slug: lesson.slug, title: lesson.title, program: lesson.program_code, createdAt: lesson.created_at, topic },
    revisions: revisions.map((r) => ({
      id: r.id,
      number: r.revision_number,
      status: r.status,
      createdBy: r.created_by,
      createdAt: r.created_at,
      submittedAt: r.submitted_at,
      updatedAt: r.updated_at,
    })),
    latest: latest ? { id: latest.id, number: latest.revision_number, status: latest.status, content: latest.content, updatedAt: latest.updated_at, createdBy: latest.created_by } : null,
    questions,
    reviews,
    attached,
    objectives: (await objectivesForLesson(ctx.client, lessonId)).map((o) => ({ id: o.id, code: o.code, text: o.text, nodeTitle: o.nodeTitle })),
    ...(await practiceForRevision(ctx.client, latest?.id ?? null)),
    /** The main visual's guided-tour steps, for "Review this scene" links on questions. */
    scenes: latest ? await primaryScenes(ctx.client, latest.id) : [],
    publications: pubs.map((p) => ({ id: p.id, revisionId: p.lesson_revision_id, publishedAt: p.published_at, active: !p.superseded_at && !p.archived_at })),
    permissions: {
      edit: can('lesson:edit'),
      archive: can('publication:archive'),
      publish: latest ? can('publish', [latest.created_by]) : false,
    },
  };
}

async function gateSummary(client: SupabaseClient, revisionId: string) {
  const reqs = check(
    await client
      .from('cee_review_requests')
      .select('id, gate, status, requested_at')
      .eq('entity_type', 'LESSON_REVISION')
      .eq('entity_id', revisionId)
      .order('requested_at')
  ) as { id: string; gate: string; status: string; requested_at: string }[];
  const decisions = reqs.length
    ? (check(
        await client
          .from('cee_review_decisions')
          .select('request_id, decision, comments, reviewer_id, decided_at')
          .in('request_id', reqs.map((r) => r.id))
      ) as { request_id: string; decision: string; comments: string | null; reviewer_id: string; decided_at: string }[])
    : [];
  return reqs.map((r) => {
    const d = decisions.find((x) => x.request_id === r.id);
    return {
      requestId: r.id,
      gate: r.gate,
      status: r.status,
      requestedAt: r.requested_at,
      decision: d ? { decision: d.decision, comments: d.comments, reviewerId: d.reviewer_id, decidedAt: d.decided_at } : null,
    };
  });
}

export async function newRevision(ctx: StaffContext, lessonId: string) {
  const { lesson, subjectId } = await lessonScope(ctx.client, lessonId);
  authorize(ctx, 'lesson:edit', lesson.program_code, subjectId);
  const revs = check(
    await ctx.client.from('cee_lesson_revisions').select('id, revision_number, status, content').eq('lesson_id', lessonId).order('revision_number', { ascending: false }).limit(1)
  ) as { id: string; revision_number: number; status: string; content: unknown }[];
  const latest = revs[0];
  if (latest && (latest.status === 'DRAFT' || latest.status === 'IN_REVIEW')) {
    throw new CeeApiError('STATE_CONFLICT', `Revision ${latest.revision_number} is still ${latest.status === 'DRAFT' ? 'a draft' : 'in review'}.`);
  }
  const created = check(
    await ctx.client
      .from('cee_lesson_revisions')
      .insert({ lesson_id: lessonId, revision_number: (latest?.revision_number ?? 0) + 1, content: latest?.content ?? EMPTY_DRAFT, created_by: ctx.user.id })
      .select('id, revision_number')
      .single()
  ) as { id: string; revision_number: number };
  if (latest) {
    // Carry the pins over; questions keep their approved revisions until someone replaces them.
    const [assets, questions] = await Promise.all([
      ctx.client.from('cee_lesson_assets').select('asset_version_id, role, sort_key').eq('lesson_revision_id', latest.id),
      ctx.client.from('cee_lesson_questions').select('question_revision_id, sort_key, revisit_step').eq('lesson_revision_id', latest.id),
    ]);
    const a = check(assets) as { asset_version_id: string; role: string; sort_key: number }[];
    const q = check(questions) as { question_revision_id: string; sort_key: number; revisit_step: number | null }[];
    if (a.length) check(await ctx.client.from('cee_lesson_assets').insert(a.map((x) => ({ ...x, lesson_revision_id: created.id }))));
    if (q.length) check(await ctx.client.from('cee_lesson_questions').insert(q.map((x) => ({ ...x, lesson_revision_id: created.id }))));
    const t = check(
      await ctx.client.from('cee_identify_tasks').select('prompt, target_hotspot_id, explanation, sort_key').eq('lesson_revision_id', latest.id)
    ) as { prompt: string; target_hotspot_id: string; explanation: string | null; sort_key: number }[];
    if (t.length) {
      check(await ctx.client.from('cee_identify_tasks').insert(t.map((x) => ({ ...x, lesson_revision_id: created.id, created_by: ctx.user.id }))));
    }
  }
  await audit(ctx, 'REVISION_CREATE', 'LESSON_REVISION', created.id, { lessonId, from: latest?.id ?? null });
  return { id: created.id, number: created.revision_number };
}

export const DraftUpdate = z.strictObject({ content: LessonDraftContent, baseUpdatedAt: z.string().min(10).max(40) });

export async function updateDraft(ctx: StaffContext, revisionId: string, input: z.infer<typeof DraftUpdate>) {
  const { rev, lesson, subjectId } = await revisionWithScope(ctx.client, revisionId);
  authorize(ctx, 'lesson:edit', lesson.program_code, subjectId);
  if (rev.status !== 'DRAFT') throw new CeeApiError('STATE_CONFLICT', 'Only a draft can be edited. Start a new revision.');
  const keys = input.content.sections.map((s) => s.key);
  if (new Set(keys).size !== keys.length) throw new CeeApiError('INVALID_REQUEST', 'Section keys must be unique.');
  if (input.content.objectiveIds.length) {
    const allowed = new Set((await objectivesForLesson(ctx.client, lesson.id)).map((o) => o.id));
    if (new Set(input.content.objectiveIds).size !== input.content.objectiveIds.length || input.content.objectiveIds.some((id) => !allowed.has(id))) {
      throw new CeeApiError('INVALID_REQUEST', 'Every objective must belong to the topic this lesson is mapped to, and appear once.');
    }
  }
  // A question in this draft that checks an objective keeps that objective in the lesson.
  const linked = check(
    await ctx.client
      .from('cee_lesson_questions')
      .select('cee_question_revisions!inner(objective_id)')
      .eq('lesson_revision_id', revisionId)
      .not('cee_question_revisions.objective_id', 'is', null)
  ) as unknown as { cee_question_revisions: { objective_id: string } | { objective_id: string }[] }[];
  const keep = linked.map((r) => oneEmbed(r.cee_question_revisions)?.objective_id).filter((id): id is string => Boolean(id));
  if (keep.some((id) => !input.content.objectiveIds.includes(id))) {
    throw new CeeApiError('INVALID_REQUEST', 'A question in this draft checks an objective you unticked. Remove that question first, or keep the objective.');
  }

  const updated = check(
    await ctx.client
      .from('cee_lesson_revisions')
      .update({ content: input.content })
      .eq('id', revisionId)
      .eq('status', 'DRAFT')
      .eq('updated_at', input.baseUpdatedAt)
      .select('updated_at')
  ) as { updated_at: string }[];
  if (updated.length === 0) throw new CeeApiError('REVISION_CONFLICT');
  return { updatedAt: updated[0].updated_at };
}

export const QuestionCreate = z.strictObject({
  stem: z.string().min(5).max(2000),
  options: z.tuple([z.string().min(1).max(500), z.string().min(1).max(500), z.string().min(1).max(500), z.string().min(1).max(500)]),
  answerKey: z.enum(['A', 'B', 'C', 'D']),
  rationale: z.string().min(5).max(4000),
  difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
  /** One of the lesson's objectives (as saved in the draft) that this question checks. */
  objectiveId: z.uuid().nullable().optional(),
});

export async function addQuestion(ctx: StaffContext, revisionId: string, input: z.infer<typeof QuestionCreate>) {
  const { rev, lesson, subjectId, topic } = await revisionWithScope(ctx.client, revisionId);
  authorize(ctx, 'question:edit', lesson.program_code, subjectId);
  if (rev.status !== 'DRAFT') throw new CeeApiError('STATE_CONFLICT', 'Questions can only be added to a draft.');
  if (input.objectiveId) {
    const saved = LessonDraftContent.safeParse(rev.content);
    if (!saved.success || !saved.data.objectiveIds.includes(input.objectiveId)) {
      throw new CeeApiError('INVALID_REQUEST', 'That objective isn’t one of this lesson’s objectives. Choose it for the lesson and save first.');
    }
  }
  const q = check(
    await ctx.client
      .from('cee_question_revisions')
      .insert({
        question_key: crypto.randomUUID(),
        revision_number: 1,
        program_code: lesson.program_code,
        node_id: topic?.id ?? null,
        stem: input.stem,
        options: input.options,
        answer_key: input.answerKey,
        rationale: input.rationale,
        difficulty: input.difficulty ?? null,
        objective_id: input.objectiveId ?? null,
        created_by: ctx.user.id,
      })
      .select('id')
      .single()
  ) as { id: string };
  const existing = check(await ctx.client.from('cee_lesson_questions').select('sort_key').eq('lesson_revision_id', revisionId)) as { sort_key: number }[];
  check(
    await ctx.client
      .from('cee_lesson_questions')
      .insert({ lesson_revision_id: revisionId, question_revision_id: q.id, sort_key: Math.max(0, ...existing.map((e) => e.sort_key)) + 1 })
  );
  await audit(ctx, 'QUESTION_CREATE', 'QUESTION_REVISION', q.id, { lessonRevisionId: revisionId });
  return { id: q.id };
}

export async function removeQuestion(ctx: StaffContext, revisionId: string, questionRevisionId: string) {
  const { lesson, subjectId } = await revisionWithScope(ctx.client, revisionId);
  authorize(ctx, 'question:edit', lesson.program_code, subjectId);
  const removed = check(
    await ctx.client.from('cee_lesson_questions').delete().eq('lesson_revision_id', revisionId).eq('question_revision_id', questionRevisionId).select('question_revision_id')
  ) as unknown[];
  if (removed.length === 0) throw new CeeApiError('NOT_FOUND');
  await audit(ctx, 'QUESTION_UNPIN', 'LESSON_REVISION', revisionId, { questionRevisionId });
}

/** The steps of the main visual's guided tour (any kind of visual), by index and title. */
async function primaryScenes(client: SupabaseClient, revisionId: string): Promise<{ index: number; title: string }[]> {
  const rows = check(
    await client.from('cee_lesson_assets').select('cee_asset_versions!inner(manifest)').eq('lesson_revision_id', revisionId).eq('role', 'PRIMARY')
  ) as unknown as { cee_asset_versions: Embed<{ manifest: { sequences?: { steps?: { title?: string; caption?: string }[] }[] } | null }> }[];
  const steps = oneEmbed(rows[0]?.cee_asset_versions)?.manifest?.sequences?.[0]?.steps ?? [];
  return steps.map((st, index) => ({ index, title: st.title ?? (st.caption ?? '').slice(0, 60) }));
}

/** Link a pinned question to the scene it tests ("Review this scene" after a wrong answer), or unlink it. */
export async function setQuestionScene(ctx: StaffContext, revisionId: string, questionRevisionId: string, revisitStep: number | null) {
  const { rev, lesson, subjectId } = await revisionWithScope(ctx.client, revisionId);
  authorize(ctx, 'question:edit', lesson.program_code, subjectId);
  if (rev.status !== 'DRAFT') throw new CeeApiError('STATE_CONFLICT', 'Only a draft can be changed.');
  if (revisitStep !== null) {
    const scenes = await primaryScenes(ctx.client, revisionId);
    if (revisitStep >= scenes.length) throw new CeeApiError('INVALID_REQUEST', `The main visual has no scene ${revisitStep + 1}.`);
  }
  const updated = check(
    await ctx.client
      .from('cee_lesson_questions')
      .update({ revisit_step: revisitStep })
      .eq('lesson_revision_id', revisionId)
      .eq('question_revision_id', questionRevisionId)
      .select('question_revision_id')
  ) as unknown[];
  if (updated.length === 0) throw new CeeApiError('NOT_FOUND');
  await audit(ctx, 'QUESTION_SCENE', 'LESSON_REVISION', revisionId, { questionRevisionId, revisitStep });
}

export async function submitRevision(ctx: StaffContext, revisionId: string) {
  const { rev, lesson, subjectId } = await revisionWithScope(ctx.client, revisionId);
  authorize(ctx, 'lesson:edit', lesson.program_code, subjectId);
  if (rev.status !== 'DRAFT') throw new CeeApiError('STATE_CONFLICT', 'Only a draft can be submitted.');
  const full = LessonContent.safeParse(rev.content);
  if (!full.success) {
    throw new CeeApiError('INVALID_REQUEST', 'The lesson isn’t ready to submit.', {
      issues: full.error.issues.slice(0, 10).map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
  }
  if (full.data.completion.minScorePercent !== undefined) {
    const qs = check(await ctx.client.from('cee_lesson_questions').select('question_revision_id').eq('lesson_revision_id', revisionId)) as unknown[];
    if (qs.length === 0) throw new CeeApiError('INVALID_REQUEST', 'A pass mark is set but the lesson has no questions.');
  }
  const practice = await practiceForRevision(ctx.client, revisionId);
  if (practice.practiceTasks.length) {
    if (!practice.practiceParts) throw new CeeApiError('PRACTICE_INVALID', 'Practice tasks need a 3D model attached as the main visual.');
    const broken = practice.practiceTasks.find((t) => !t.targetLabel);
    if (broken) throw new CeeApiError('PRACTICE_INVALID', `The practice task “${broken.prompt}” names a part the main 3D visual doesn’t have.`);
  }
  check(await ctx.client.rpc('cee_submit_revision', { p_revision: revisionId, p_actor: ctx.user.id }));
}

// ── "Find the part" practice tasks ───────────────────────────────────────────
// Practice only: never counted toward completion. The answer (a part of the
// lesson's main 3D visual) stays on the server; students click, the server says.

const MAX_PRACTICE_TASKS = 30;

/** The parts students can be asked to find: the main 3D visual's listed parts. Null without a main 3D visual. */
async function primaryModelParts(client: SupabaseClient, revisionId: string): Promise<{ id: string; label: string }[] | null> {
  const rows = check(
    await client
      .from('cee_lesson_assets')
      .select('cee_asset_versions!inner(manifest, cee_visual_assets!inner(kind))')
      .eq('lesson_revision_id', revisionId)
      .eq('role', 'PRIMARY')
  ) as unknown as { cee_asset_versions: Embed<{ manifest: { hotspots?: { id: string; label: string }[] } | null; cee_visual_assets: Embed<{ kind: string }> }> }[];
  const v = rows.map((r) => oneEmbed(r.cee_asset_versions)).find((x) => x && oneEmbed(x.cee_visual_assets)?.kind === 'MODEL_3D');
  if (!v) return null;
  return (v.manifest?.hotspots ?? []).map((h) => ({ id: h.id, label: h.label }));
}

async function practiceForRevision(client: SupabaseClient, revisionId: string | null) {
  if (!revisionId) return { practiceTasks: [], practiceParts: null };
  const [rows, parts] = await Promise.all([
    client.from('cee_identify_tasks').select('id, prompt, target_hotspot_id, explanation, sort_key').eq('lesson_revision_id', revisionId).order('sort_key'),
    primaryModelParts(client, revisionId),
  ]);
  const tasks = check(rows) as { id: string; prompt: string; target_hotspot_id: string; explanation: string | null }[];
  const label = new Map((parts ?? []).map((p) => [p.id, p.label]));
  return {
    practiceTasks: tasks.map((t) => ({
      id: t.id,
      prompt: t.prompt,
      targetHotspotId: t.target_hotspot_id,
      /** null when the main visual no longer lists this part: submitting and publishing are refused until it's fixed */
      targetLabel: label.get(t.target_hotspot_id) ?? null,
      explanation: t.explanation,
    })),
    practiceParts: parts,
  };
}

export const PracticeTaskCreate = z.strictObject({
  prompt: z.string().trim().min(3).max(300),
  targetHotspotId: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/),
  explanation: z.string().trim().max(1000).optional(),
});

export async function addPracticeTask(ctx: StaffContext, revisionId: string, input: z.infer<typeof PracticeTaskCreate>) {
  const { rev, lesson, subjectId } = await revisionWithScope(ctx.client, revisionId);
  authorize(ctx, 'lesson:edit', lesson.program_code, subjectId);
  if (rev.status !== 'DRAFT') throw new CeeApiError('STATE_CONFLICT', 'Practice tasks change only in a draft.');
  const parts = await primaryModelParts(ctx.client, revisionId);
  if (!parts) throw new CeeApiError('PRACTICE_INVALID', 'Attach a 3D model as the main visual first.');
  if (!parts.some((p) => p.id === input.targetHotspotId)) {
    throw new CeeApiError('PRACTICE_INVALID', 'Choose one of the parts listed for the main 3D visual.');
  }
  const existing = check(
    await ctx.client.from('cee_identify_tasks').select('sort_key').eq('lesson_revision_id', revisionId).order('sort_key', { ascending: false })
  ) as { sort_key: number }[];
  if (existing.length >= MAX_PRACTICE_TASKS) throw new CeeApiError('INVALID_REQUEST', `A lesson can have at most ${MAX_PRACTICE_TASKS} practice tasks.`);
  const created = check(
    await ctx.client
      .from('cee_identify_tasks')
      .insert({
        lesson_revision_id: revisionId,
        prompt: input.prompt,
        target_hotspot_id: input.targetHotspotId,
        explanation: input.explanation || null,
        sort_key: (existing[0]?.sort_key ?? 0) + 10,
        created_by: ctx.user.id,
      })
      .select('id')
      .single()
  ) as { id: string };
  await audit(ctx, 'PRACTICE_TASK_CREATE', 'LESSON_REVISION', revisionId, { taskId: created.id, target: input.targetHotspotId });
  return { id: created.id };
}

export async function removePracticeTask(ctx: StaffContext, revisionId: string, taskId: string) {
  const { rev, lesson, subjectId } = await revisionWithScope(ctx.client, revisionId);
  authorize(ctx, 'lesson:edit', lesson.program_code, subjectId);
  if (rev.status !== 'DRAFT') throw new CeeApiError('STATE_CONFLICT', 'Practice tasks change only in a draft.');
  const gone = check(await ctx.client.from('cee_identify_tasks').delete().eq('id', taskId).eq('lesson_revision_id', revisionId).select('id')) as unknown[];
  if (gone.length === 0) throw new CeeApiError('NOT_FOUND');
  await audit(ctx, 'PRACTICE_TASK_DELETE', 'LESSON_REVISION', revisionId, { taskId });
  return { deleted: true };
}

// ── Reviews ───────────────────────────────────────────────────────────────

export async function reviewQueue(ctx: StaffContext, program: ProgramCode, status: 'OPEN' | 'DONE') {
  authorizeView(ctx, program);
  const reqs = check(
    await ctx.client
      .from('cee_review_requests')
      .select('id, entity_id, gate, status, requested_at, requested_by')
      .eq('entity_type', 'LESSON_REVISION')
      .in('status', status === 'OPEN' ? ['OPEN'] : ['DECIDED', 'CANCELLED'])
      .order('requested_at', { ascending: status === 'OPEN' })
      .limit(500)
  ) as { id: string; entity_id: string; gate: ReviewGate; status: string; requested_at: string; requested_by: string }[];
  const assetItems = await assetReviewItems(ctx, program, status);
  if (reqs.length === 0) return assetItems;
  const revIds = [...new Set(reqs.map((r) => r.entity_id))];
  const revs = check(
    await ctx.client.from('cee_lesson_revisions').select('id, lesson_id, revision_number, status, created_by').in('id', revIds)
  ) as { id: string; lesson_id: string; revision_number: number; status: string; created_by: string }[];
  const lessonIds = [...new Set(revs.map((r) => r.lesson_id))];
  const scopes = new Map<string, Awaited<ReturnType<typeof lessonScope>>>();
  for (const id of lessonIds) scopes.set(id, await lessonScope(ctx.client, id));
  const decisions =
    status === 'DONE'
      ? (check(await ctx.client.from('cee_review_decisions').select('request_id, decision, comments, decided_at').in('request_id', reqs.map((r) => r.id))) as {
          request_id: string;
          decision: string;
          comments: string | null;
          decided_at: string;
        }[])
      : [];

  const lessonItems = reqs.flatMap((r) => {
    const rev = revs.find((x) => x.id === r.entity_id);
    const scope = rev ? scopes.get(rev.lesson_id) : undefined;
    if (!rev || !scope || scope.lesson.program_code !== program) return [];
    const canDecide = decideScope(ctx.assignments, {
      actorId: ctx.user.id,
      action: reviewAction(r.gate),
      program,
      subjectNodeId: scope.subjectId,
      authorIds: [rev.created_by],
    });
    // Reviewers see the gates they can decide; super admins see everything.
    if (status === 'OPEN' && !canDecide.allowed && !ctx.isSuperAdmin) return [];
    const d = decisions.find((x) => x.request_id === r.id);
    return [
      {
        subject: 'LESSON' as const,
        id: r.id,
        gate: r.gate,
        status: r.status,
        requestedAt: r.requested_at,
        lessonId: rev.lesson_id,
        lessonTitle: scope.lesson.title,
        revisionId: rev.id,
        revisionNumber: rev.revision_number,
        revisionStatus: rev.status,
        topic: scope.topic?.path.join(' › ') ?? null,
        canDecide: canDecide.allowed,
        cannotDecideReason: canDecide.allowed ? null : canDecide.code === 'SOD_VIOLATION' ? 'You wrote this revision.' : 'Not your review area.',
        decision: d ? { decision: d.decision, comments: d.comments, decidedAt: d.decided_at } : null,
      },
    ];
  });
  return [...lessonItems, ...assetItems];
}

/**
 * Visual (asset version) reviews: three gates per version. Visuals have no
 * subject, so deciding them needs a program-wide role for the gate.
 */
async function assetReviewItems(ctx: StaffContext, program: ProgramCode, status: 'OPEN' | 'DONE') {
  const reqs = check(
    await ctx.client
      .from('cee_review_requests')
      .select('id, entity_id, gate, status, requested_at')
      .eq('entity_type', 'ASSET_VERSION')
      .in('status', status === 'OPEN' ? ['OPEN'] : ['DECIDED', 'CANCELLED'])
      .order('requested_at', { ascending: status === 'OPEN' })
      .limit(500)
  ) as { id: string; entity_id: string; gate: ReviewGate; status: string; requested_at: string }[];
  if (reqs.length === 0) return [];
  const versions = check(
    await ctx.client
      .from('cee_asset_versions')
      .select('id, asset_id, version_number, created_by, cee_visual_assets(id, title, kind, program_code, license, source_credit)')
      .in('id', [...new Set(reqs.map((r) => r.entity_id))])
  ) as unknown as {
    id: string;
    version_number: number;
    created_by: string;
    cee_visual_assets: Embed<{ id: string; title: string; kind: string; program_code: ProgramCode; license: string | null; source_credit: string | null }>;
  }[];
  const decisions =
    status === 'DONE'
      ? (check(await ctx.client.from('cee_review_decisions').select('request_id, decision, comments, decided_at').in('request_id', reqs.map((r) => r.id))) as {
          request_id: string;
          decision: string;
          comments: string | null;
          decided_at: string;
        }[])
      : [];
  return reqs.flatMap((r) => {
    const v = versions.find((x) => x.id === r.entity_id);
    const a = v ? oneEmbed(v.cee_visual_assets) : null;
    if (!v || !a || a.program_code !== program) return [];
    const can = decideScope(ctx.assignments, { actorId: ctx.user.id, action: reviewAction(r.gate), program, subjectNodeId: null, authorIds: [v.created_by] });
    if (status === 'OPEN' && !can.allowed && !ctx.isSuperAdmin) return [];
    const d = decisions.find((x) => x.request_id === r.id);
    return [
      {
        subject: 'ASSET' as const,
        id: r.id,
        gate: r.gate,
        status: r.status,
        requestedAt: r.requested_at,
        assetId: a.id,
        assetTitle: a.title,
        assetKind: a.kind,
        license: a.license,
        sourceCredit: a.source_credit,
        versionId: v.id,
        versionNumber: v.version_number,
        canDecide: can.allowed,
        cannotDecideReason: can.allowed ? null : can.code === 'SOD_VIOLATION' ? 'You uploaded this version.' : 'Needs a course-wide role for this review.',
        decision: d ? { decision: d.decision, comments: d.comments, decidedAt: d.decided_at } : null,
      },
    ];
  });
}

type Embed<T> = T | T[] | null;
const oneEmbed = <T,>(e: Embed<T>): T | null => (Array.isArray(e) ? (e[0] ?? null) : e);

export const DecisionInput = z.strictObject({
  decision: z.enum(['APPROVE', 'REQUEST_CHANGES', 'REJECT']),
  comments: z.string().max(4000).optional(),
});

export async function decideReview(ctx: StaffContext, requestId: string, input: z.infer<typeof DecisionInput>) {
  const r = check(
    await ctx.client.from('cee_review_requests').select('id, entity_type, entity_id, gate, status').eq('id', requestId).maybeSingle()
  ) as { id: string; entity_type: string; entity_id: string; gate: ReviewGate; status: string } | null;
  if (!r || (r.entity_type !== 'LESSON_REVISION' && r.entity_type !== 'ASSET_VERSION')) throw new CeeApiError('NOT_FOUND');
  if (input.decision !== 'APPROVE' && !input.comments?.trim()) throw new CeeApiError('INVALID_REQUEST', 'Say what needs to change.');
  if (r.entity_type === 'ASSET_VERSION') {
    const v = check(
      await ctx.client.from('cee_asset_versions').select('id, created_by, cee_visual_assets(program_code)').eq('id', r.entity_id).single()
    ) as unknown as { id: string; created_by: string; cee_visual_assets: Embed<{ program_code: ProgramCode }> };
    const program = oneEmbed(v.cee_visual_assets)?.program_code;
    if (!program) throw new CeeApiError('NOT_FOUND');
    authorize(ctx, reviewAction(r.gate), program, null, [v.created_by]);
    const state = check(
      await ctx.client.rpc('cee_decide_asset_review', {
        p_request: requestId,
        p_reviewer: ctx.user.id,
        p_decision: input.decision,
        p_comments: input.comments?.trim() || null,
        p_request_id: ctx.requestId,
      })
    ) as string;
    return { assetReviewState: state };
  }
  const { rev, lesson, subjectId } = await revisionWithScope(ctx.client, r.entity_id);
  authorize(ctx, reviewAction(r.gate), lesson.program_code, subjectId, [rev.created_by]);
  const status = check(
    await ctx.client.rpc('cee_decide_review', {
      p_request: requestId,
      p_reviewer: ctx.user.id,
      p_decision: input.decision,
      p_comments: input.comments?.trim() || null,
    })
  ) as string;
  return { revisionStatus: status };
}

// ── Publication ───────────────────────────────────────────────────────────

export const ArchiveInput = z.strictObject({ reason: z.string().trim().min(10).max(500) });

/** Take a live lesson offline. The database re-checks the role and records the reason. */
export async function archivePublication(ctx: StaffContext, publicationId: string, input: z.infer<typeof ArchiveInput>) {
  const pub = check(await ctx.client.from('cee_publications').select('id, lesson_revision_id').eq('id', publicationId).maybeSingle()) as {
    id: string;
    lesson_revision_id: string;
  } | null;
  if (!pub) throw new CeeApiError('NOT_FOUND');
  const { lesson, subjectId } = await revisionWithScope(ctx.client, pub.lesson_revision_id);
  authorize(ctx, 'publication:archive', lesson.program_code, subjectId);
  check(
    await ctx.client.rpc('cee_archive_publication', {
      p_publication: publicationId,
      p_actor: ctx.user.id,
      p_reason: input.reason,
      p_request_id: ctx.requestId,
    })
  );
  return { archived: true };
}

export async function publish(ctx: StaffContext, revisionId: string, idempotencyKey: string) {
  const { rev, lesson, subjectId } = await revisionWithScope(ctx.client, revisionId);
  authorize(ctx, 'publish', lesson.program_code, subjectId, [rev.created_by]);
  const id = check(
    await ctx.client.rpc('cee_publish_revision', {
      p_revision: revisionId,
      p_publisher: ctx.user.id,
      p_idempotency_key: `${ctx.user.id}:${idempotencyKey}`,
    })
  ) as string;
  return { publicationId: id };
}
