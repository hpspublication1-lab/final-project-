/**
 * Learning objectives through the real admin routes → PostgREST → Postgres:
 * who may write them, where they may be used, how questions link to them, and
 * when their wording is fixed. Test data only (placeholder wording).
 *
 * Skipped unless scripts/cee/it-setup.sh is running (CEE_IT_URL, …).
 */
import { execSync } from 'node:child_process';
import { beforeAll, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ user: null as null | { id: string; email: string | null } }));
vi.mock('@/lib/supabase/route-auth', () => ({ getSessionUser: async () => state.user }));
vi.mock('@/lib/config/superAdmin', () => ({ SUPER_ADMINS: [], isSuperAdmin: () => false }));
vi.mock('@/lib/supabase/admin', async () => {
  const { createClient } = await import('@supabase/supabase-js');
  return {
    createAdminClient: () =>
      createClient(process.env.CEE_IT_URL!, process.env.CEE_IT_SERVICE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } }),
  };
});

const enabled = Boolean(process.env.CEE_IT_URL && process.env.CEE_IT_SERVICE_KEY && process.env.CEE_IT_PSQL);
const sql = (text: string) => execSync(`${process.env.CEE_IT_PSQL} -v ON_ERROR_STOP=1 -q -At`, { input: text }).toString().trim();

const people = {
  editor: 'a4000000-0000-4000-8000-000000000001',
  bioEditor: 'a4000000-0000-4000-8000-000000000002',
  chemEditor: 'a4000000-0000-4000-8000-000000000003',
  ieltsEditor: 'a4000000-0000-4000-8000-000000000004',
  expert: 'a4000000-0000-4000-8000-000000000005',
} as const;
type Who = keyof typeof people;
const as = (w: Who) => (state.user = { id: people[w], email: `${w}@test.invalid` });
const ID = {
  syllabus: '81000000-0000-4000-8000-000000000001',
  bio: '82000000-0000-4000-8000-000000000001',
  chapter: '82000000-0000-4000-8000-000000000002',
  topic: '82000000-0000-4000-8000-000000000003',
  otherChapter: '82000000-0000-4000-8000-000000000004',
  chem: '82000000-0000-4000-8000-000000000005',
  lesson: '83000000-0000-4000-8000-000000000001',
  revision: '84000000-0000-4000-8000-000000000001',
};

type Res = { status: number; body: any };
const call = async (p: Promise<Response>): Promise<Res> => {
  const r = await p;
  return { status: r.status, body: await r.json() };
};
const params = <T extends Record<string, string>>(v: T) => ({ params: Promise.resolve(v) });
const req = (method: string, body?: unknown, query = '') =>
  new Request(`http://test/api${query}`, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });

describe.skipIf(!enabled)('CEE learning objectives (real PostgREST)', () => {
  let r: Record<string, any>;
  const o: Record<string, string> = {};

  beforeAll(async () => {
    sql(`
TRUNCATE cee_settings, cee_syllabus_versions, cee_curriculum_nodes, cee_learning_objectives, cee_lessons, cee_lesson_revisions,
  cee_lesson_mappings, cee_visual_assets, cee_asset_versions, cee_asset_jobs, cee_lesson_assets, cee_question_revisions,
  cee_lesson_questions, cee_review_requests, cee_review_decisions, cee_publications, cee_role_assignments, cee_audit_logs,
  cee_student_progress, cee_player_events, cee_attempts CASCADE;
INSERT INTO cee_settings (key, value) VALUES ('cee_visual_enabled', 'false');
INSERT INTO cee_syllabus_versions (id, program_code, label, created_by) VALUES ('${ID.syllabus}', 'cee_medical', 'Objectives test (not a real syllabus)', '${people.editor}');
INSERT INTO cee_curriculum_nodes (id, syllabus_version_id, parent_id, node_type, code, title, sort_key, created_by) VALUES
  ('${ID.bio}', '${ID.syllabus}', NULL, 'SUBJECT', 'test-bio', 'Test subject A', 1, '${people.editor}'),
  ('${ID.chapter}', '${ID.syllabus}', '${ID.bio}', 'CHAPTER', 'test-chapter', 'Test chapter', 1, '${people.editor}'),
  ('${ID.topic}', '${ID.syllabus}', '${ID.chapter}', 'TOPIC', 'test-topic', 'Test topic', 1, '${people.editor}'),
  ('${ID.otherChapter}', '${ID.syllabus}', '${ID.bio}', 'CHAPTER', 'other-chapter', 'Other chapter', 2, '${people.editor}'),
  ('${ID.chem}', '${ID.syllabus}', NULL, 'SUBJECT', 'test-chem', 'Test subject B', 2, '${people.editor}');
INSERT INTO cee_role_assignments (user_id, role_key, program_code, subject_node_id, granted_by) VALUES
  ('${people.editor}', 'EDITOR', 'cee_medical', NULL, '${people.expert}'),
  ('${people.bioEditor}', 'EDITOR', 'cee_medical', '${ID.bio}', '${people.expert}'),
  ('${people.chemEditor}', 'EDITOR', 'cee_medical', '${ID.chem}', '${people.expert}'),
  ('${people.ieltsEditor}', 'EDITOR', 'ielts', NULL, '${people.expert}'),
  ('${people.expert}', 'SUBJECT_EXPERT', 'cee_medical', NULL, '${people.editor}');
INSERT INTO cee_lessons (id, program_code, slug, title, created_by) VALUES ('${ID.lesson}', 'cee_medical', 'objectives-test', 'Objectives test lesson (not real content)', '${people.editor}');
INSERT INTO cee_lesson_mappings (lesson_id, node_id, created_by) VALUES ('${ID.lesson}', '${ID.chapter}', '${people.editor}');
INSERT INTO cee_lesson_revisions (id, lesson_id, revision_number, content, created_by)
  VALUES ('${ID.revision}', '${ID.lesson}', 1, '{"schemaVersion":"1.0","summary":"","sections":[],"objectiveIds":[],"completion":{}}', '${people.editor}');
`);
    r = {
      create: await import('@/app/api/v1/cee/admin/curriculum/nodes/[id]/objectives/route'),
      objective: await import('@/app/api/v1/cee/admin/objectives/[id]/route'),
      curriculum: await import('@/app/api/v1/cee/admin/curriculum/route'),
      lesson: await import('@/app/api/v1/cee/admin/lessons/[id]/route'),
      draft: await import('@/app/api/v1/cee/admin/lesson-revisions/[id]/route'),
      questions: await import('@/app/api/v1/cee/admin/lesson-revisions/[id]/questions/route'),
    };
  }, 60000);

  const create = (w: Who, nodeId: string, text: string) => {
    as(w);
    return call(r.create.POST(req('POST', { text }), params({ id: nodeId })));
  };

  it('lets editors write objectives on chapters and topics within their scope only', async () => {
    expect((await create('editor', ID.bio, 'On a whole subject')).status).toBe(400);
    expect((await create('ieltsEditor', ID.chapter, 'Other course')).status).toBe(403);
    expect((await create('chemEditor', ID.chapter, 'Other subject')).status).toBe(403);
    expect((await create('expert', ID.chapter, 'Reviewers do not write objectives')).status).toBe(403);
    const a = await create('bioEditor', ID.chapter, 'Test objective A (placeholder)');
    const b = await create('editor', ID.topic, 'Test objective B (placeholder)');
    const c = await create('editor', ID.otherChapter, 'Test objective C (placeholder)');
    const a2 = await create('editor', ID.chapter, 'Test objective A2 (placeholder)');
    expect([a, b, c, a2].map((x) => x.status)).toEqual([201, 201, 201, 201]);
    expect([a.body.data.code, a2.body.data.code]).toEqual(['lo-1', 'lo-2']);
    Object.assign(o, { a: a.body.data.id, b: b.body.data.id, c: c.body.data.id, a2: a2.body.data.id });
  });

  it('shows objectives under their entries in the curriculum view', async () => {
    as('editor');
    const cur = await call(r.curriculum.GET(req('GET', undefined, '?program=cee_medical')));
    const nodes = cur.body.data.syllabi[0].nodes;
    expect(nodes.find((n: any) => n.id === ID.chapter).objectives.map((x: any) => x.code)).toEqual(['lo-1', 'lo-2']);
    expect(nodes.find((n: any) => n.id === ID.topic).objectives).toEqual([{ id: o.b, code: 'lo-1', text: 'Test objective B (placeholder)' }]);
  });

  it('offers a lesson the objectives of its topic and everything beneath it, nothing else', async () => {
    as('editor');
    const d = await call(r.lesson.GET(req('GET'), params({ id: ID.lesson })));
    expect(d.body.data.objectives.map((x: any) => x.id)).toEqual([o.a, o.a2, o.b]);
  });

  const save = async (objectiveIds: string[]) => {
    as('editor');
    // The editor's own source of the "last saved" stamp: the lesson API.
    const iso = (await call(r.lesson.GET(req('GET'), params({ id: ID.lesson })))).body.data.latest.updatedAt as string;
    const content = { schemaVersion: '1.0', summary: 'Placeholder summary.', sections: [{ key: 'intro', heading: 'Intro', body: 'Placeholder.', required: true }], objectiveIds, completion: {} };
    return call(r.draft.PATCH(req('PATCH', { content, baseUpdatedAt: iso }), params({ id: ID.revision })));
  };

  it('refuses a lesson objective from another topic, and duplicates', async () => {
    expect((await save([o.a, o.c])).status).toBe(400);
    expect((await save([o.a, o.a])).status).toBe(400);
    expect((await save([o.a, o.b])).status).toBe(200);
  });

  it('links a question only to an objective the saved lesson uses', async () => {
    as('editor');
    const q = (objectiveId: string | null) =>
      call(
        r.questions.POST(
          req('POST', { stem: 'Placeholder question?', options: ['One', 'Two', 'Three', 'Four'], answerKey: 'A', rationale: 'Placeholder rationale.', objectiveId }),
          params({ id: ID.revision })
        )
      );
    expect((await q(o.a2)).status).toBe(400);
    expect((await q(o.a)).status).toBe(201);
    const d = await call(r.lesson.GET(req('GET'), params({ id: ID.lesson })));
    expect(d.body.data.questions.map((x: any) => x.objectiveId)).toEqual([o.a]);
    // Unticking an objective a question still checks would leave a dangling link.
    const drop = await save([o.b]);
    expect(drop.status).toBe(400);
    expect(drop.body.error.message).toMatch(/question in this draft checks/);
  });

  it('allows rewording while everything using it is a draft; refuses deleting what is used', async () => {
    as('editor');
    expect((await call(r.objective.PATCH(req('PATCH', { text: 'Test objective A, reworded (placeholder)' }), params({ id: o.a })))).status).toBe(200);
    const del = await call(r.objective.DELETE(req('DELETE'), params({ id: o.a })));
    expect(del.status).toBe(409);
    expect(del.body.error.code).toBe('IN_USE');
    expect((await call(r.objective.DELETE(req('DELETE'), params({ id: o.c })))).status).toBe(200);
    as('chemEditor');
    expect((await call(r.objective.PATCH(req('PATCH', { text: 'Not mine' }), params({ id: o.b })))).status).toBe(403);
  });

  it('fixes the wording once a lesson using it has left draft', async () => {
    sql(`UPDATE cee_lesson_revisions SET status = 'IN_REVIEW', submitted_at = now() WHERE id = '${ID.revision}'`);
    as('editor');
    const res = await call(r.objective.PATCH(req('PATCH', { text: 'Changed after review' }), params({ id: o.b })));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('IN_USE');
    expect(sql(`SELECT text FROM cee_learning_objectives WHERE id = '${o.b}'`)).toBe('Test objective B (placeholder)');
    expect(sql(`SELECT count(*) FROM cee_audit_logs WHERE action LIKE 'OBJECTIVE_%' AND request_id IS NOT NULL`)).toBe('6');
  });
});
