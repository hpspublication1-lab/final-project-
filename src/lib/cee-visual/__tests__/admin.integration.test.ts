/**
 * CMS integration test: the whole editorial flow through the real admin route
 * handlers → supabase-js → PostgREST → Postgres with the proposed schema.
 * Only the session, enrolment, super-admin list and storage signing are stubbed.
 *
 * Skipped unless scripts/cee/it-setup.sh is running (CEE_IT_URL, …).
 */
import { execSync } from 'node:child_process';
import { beforeAll, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ user: null as null | { id: string; email: string | null } }));

vi.mock('@/lib/supabase/route-auth', () => ({ getSessionUser: async () => state.user }));
vi.mock('@/lib/config/superAdmin', () => ({
  SUPER_ADMINS: ['root@test.invalid'],
  isSuperAdmin: (e?: string | null) => e === 'root@test.invalid',
}));
vi.mock('@/lib/services/enrollmentService', () => ({
  EnrollmentService: { getStudentAccess: async () => ({ courses: { cee_medical: { canAccessFullCourse: true } } }) },
}));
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
  root: 'a1000000-0000-4000-8000-000000000001',
  director: 'a1000000-0000-4000-8000-000000000002',
  director2: 'a1000000-0000-4000-8000-000000000003',
  editor: 'a1000000-0000-4000-8000-000000000004',
  expert: 'a1000000-0000-4000-8000-000000000005',
  reviewer: 'a1000000-0000-4000-8000-000000000006',
  publisher: 'a1000000-0000-4000-8000-000000000007',
  ieltsEditor: 'a1000000-0000-4000-8000-000000000008',
  nobody: 'a1000000-0000-4000-8000-000000000009',
  student: 'a1000000-0000-4000-8000-00000000000a',
} as const;
type Who = keyof typeof people;
const email = (w: Who) => `${w}@test.invalid`;
const as = (w: Who) => (state.user = { id: people[w], email: email(w) });

type Res = { status: number; body: any };
const call = async (p: Promise<Response>): Promise<Res> => {
  const r = await p;
  return { status: r.status, body: await r.json() };
};
const params = <T extends Record<string, string>>(v: T) => ({ params: Promise.resolve(v) });
const req = (method: string, body?: unknown, headers: Record<string, string> = {}, query = '') =>
  new Request(`http://test/api${query}`, {
    method,
    headers: { 'content-type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

describe.skipIf(!enabled)('CEE visual CMS API (real PostgREST)', () => {
  let r: Record<string, any>;
  const ids: Record<string, string> = {};
  const legacyChapter = 'b2000000-0000-4000-8000-000000000001';

  beforeAll(async () => {
    sql(`
TRUNCATE cee_settings, cee_syllabus_versions, cee_curriculum_nodes, cee_learning_objectives, cee_lessons, cee_lesson_revisions,
  cee_lesson_mappings, cee_visual_assets, cee_asset_versions, cee_asset_jobs, cee_lesson_assets, cee_question_revisions,
  cee_lesson_questions, cee_review_requests, cee_review_decisions, cee_publications, cee_role_assignments, cee_audit_logs,
  cee_student_progress, cee_player_events, cee_attempts CASCADE;
TRUNCATE user_profiles;
INSERT INTO cee_settings (key, value) VALUES ('cee_visual_enabled', 'true');
INSERT INTO user_profiles (id, subscription_plan, status) SELECT * FROM (VALUES ${Object.values(people)
      .map((id) => `('${id}'::uuid, 'free', 'active')`)
      .join(',')}) v;
`);
    for (const [w, id] of Object.entries(people)) sql(`UPDATE user_profiles SET email = '${email(w as Who)}' WHERE id = '${id}'`);

    r = {
      me: await import('@/app/api/v1/cee/admin/me/route'),
      roles: await import('@/app/api/v1/cee/admin/roles/route'),
      revoke: await import('@/app/api/v1/cee/admin/roles/[id]/revoke/route'),
      curriculum: await import('@/app/api/v1/cee/admin/curriculum/route'),
      nodes: await import('@/app/api/v1/cee/admin/curriculum/nodes/route'),
      syllabi: await import('@/app/api/v1/cee/admin/syllabi/route'),
      verify: await import('@/app/api/v1/cee/admin/syllabi/[id]/verify/route'),
      syllabus: await import('@/app/api/v1/cee/admin/syllabi/[id]/route'),
      importCsv: await import('@/app/api/v1/cee/admin/syllabi/[id]/import/route'),
      exportCsv: await import('@/app/api/v1/cee/admin/syllabi/[id]/export/route'),
      node: await import('@/app/api/v1/cee/admin/curriculum/nodes/[id]/route'),
      lessons: await import('@/app/api/v1/cee/admin/lessons/route'),
      lesson: await import('@/app/api/v1/cee/admin/lessons/[id]/route'),
      revisions: await import('@/app/api/v1/cee/admin/lessons/[id]/revisions/route'),
      draft: await import('@/app/api/v1/cee/admin/lesson-revisions/[id]/route'),
      questions: await import('@/app/api/v1/cee/admin/lesson-revisions/[id]/questions/route'),
      questionItem: await import('@/app/api/v1/cee/admin/lesson-revisions/[id]/questions/[questionId]/route'),
      submit: await import('@/app/api/v1/cee/admin/lesson-revisions/[id]/submit/route'),
      reviews: await import('@/app/api/v1/cee/admin/reviews/route'),
      decide: await import('@/app/api/v1/cee/admin/reviews/[id]/decision/route'),
      publish: await import('@/app/api/v1/cee/admin/publications/route'),
      archive: await import('@/app/api/v1/cee/admin/publications/[id]/archive/route'),
      studentLesson: await import('@/app/api/v1/cee/lessons/[id]/route'),
      published: await import('@/app/api/v1/cee/programs/[program]/published/route'),
    };
    (await import('../service.server')).resetFlagCache();
  }, 60000);

  it('only staff get in; only a super admin grants roles', async () => {
    as('nobody');
    expect((await call(r.me.GET(req('GET')))).status).toBe(403);
    as('root');
    expect((await call(r.me.GET(req('GET')))).body.data).toMatchObject({ isSuperAdmin: true, assignments: [] });

    const grant = (who: Who, role: string, program = 'cee_medical') => call(r.roles.POST(req('POST', { email: email(who), role, program })));
    for (const [who, role] of [
      ['director', 'ACADEMIC_DIRECTOR'],
      ['director2', 'ACADEMIC_DIRECTOR'],
      ['editor', 'EDITOR'],
      ['expert', 'SUBJECT_EXPERT'],
      ['reviewer', 'QUESTION_REVIEWER'],
      ['reviewer', 'ACCESSIBILITY_REVIEWER'],
      ['reviewer', 'RIGHTS_REVIEWER'],
      ['publisher', 'PUBLISHER'],
    ] as [Who, string][]) {
      const g = await grant(who, role);
      expect(g.status, `${who} ${role}`).toBe(201);
      if (who === 'publisher') ids.publisherRole = g.body.data.id;
    }
    expect((await grant('ieltsEditor', 'EDITOR', 'ielts')).status).toBe(201);
    expect((await call(r.roles.POST(req('POST', { email: 'ghost@test.invalid', role: 'EDITOR', program: 'cee_medical' })))).status).toBe(400);

    as('director');
    const notRoot = await call(r.roles.POST(req('POST', { email: email('nobody'), role: 'PUBLISHER', program: 'cee_medical' })));
    expect(notRoot.status).toBe(403);
    as('root');
    const listed = await call(r.roles.GET(req('GET', undefined, {}, '?program=cee_medical')));
    expect(listed.body.data.roles).toHaveLength(8);
  });

  it('builds a syllabus tree; the creator cannot verify their own syllabus', async () => {
    as('director');
    const s = await call(r.syllabi.POST(req('POST', { program: 'cee_medical', label: 'MEC CEE (test)' })));
    expect(s.status).toBe(201);
    ids.syllabus = s.body.data.id;
    const node = async (parentId: string | null, nodeType: string, code: string, title: string, legacyChapterId: string | null = null) => {
      const n = await call(r.nodes.POST(req('POST', { syllabusId: ids.syllabus, parentId, nodeType, code, title, legacyChapterId })));
      expect(n.status, title).toBe(201);
      return n.body.data.id as string;
    };
    ids.biology = await node(null, 'SUBJECT', 'biology', 'Biology');
    ids.physiology = await node(ids.biology, 'CHAPTER', 'human-physiology', 'Human Physiology', legacyChapter);
    ids.circulatory = await node(ids.physiology, 'TOPIC', 'circulatory-system', 'Circulatory System');
    ids.heart = await node(ids.circulatory, 'TOPIC', 'human-heart', 'Human Heart');

    const own = await call(r.verify.POST(req('POST', { sourceUrl: 'https://example.org/mec-syllabus.pdf', sourceSha256: 'a'.repeat(64) }), params({ id: ids.syllabus })));
    expect(own.status).toBe(403);
    expect(own.body.error.code).toBe('SOD_VIOLATION');
  });

  it('imports a syllabus from CSV (dry run first), then a separate director verifies it against the same document', async () => {
    // Placeholder titles: test data, not syllabus content.
    const csv = ['level,title,code,source_ref', '1,Test subject,,p. 1', '2,Test chapter,,p. 1', '3,Test topic,,"p. 2, 1.1"'].join('\n');
    const fingerprint = 'c'.repeat(64);
    as('director');
    const s = await call(r.syllabi.POST(req('POST', { program: 'cee_medical', label: 'Import test (not a real syllabus)' })));
    const sid = s.body.data.id as string;
    const imp = (body: unknown) => call(r.importCsv.POST(req('POST', body), params({ id: sid })));

    as('ieltsEditor');
    expect((await imp({ csv })).status).toBe(403);

    as('editor');
    const patched = await call(r.syllabus.PATCH(req('PATCH', { sourceUrl: 'https://example.org/test-document.pdf', sourceSha256: fingerprint }), params({ id: sid })));
    expect(patched.status).toBe(200);
    const bad = await imp({ csv: 'level,title\n1,S\n3,Skipped' });
    expect(bad.status).toBe(200);
    expect(bad.body.data).toMatchObject({ dryRun: true, valid: false, errors: [{ row: 3 }] });
    expect((await imp({ csv: 'level,title\n1,S\n3,Skipped', dryRun: false })).body.error.code).toBe('IMPORT_INVALID');

    const dry = await imp({ csv });
    expect(dry.body.data).toMatchObject({ dryRun: true, valid: true, existingEntries: 0, stats: { subjects: 1, chapters: 1, topics: 1 } });
    expect(sql(`SELECT count(*) FROM cee_curriculum_nodes WHERE syllabus_version_id = '${sid}'`)).toBe('0');

    const real = await imp({ csv, dryRun: false });
    expect(real.status).toBe(201);
    expect(real.body.data).toMatchObject({ imported: 3, replaced: 0 });
    expect((await imp({ csv, dryRun: false })).status).toBe(409); // already has entries
    const replaced = await imp({ csv: csv.replace('Test topic', 'Test topic (corrected)'), dryRun: false, replace: true });
    expect(replaced.body.data).toMatchObject({ imported: 3, replaced: 3 });

    const exported = await r.exportCsv.GET(req('GET'), params({ id: sid }));
    expect(exported.headers.get('content-type')).toMatch(/text\/csv/);
    const text = (await exported.text()).replace(/^\uFEFF/, '');
    expect(text.split('\r\n')).toEqual([
      'level,title,code,source_ref',
      '1,Test subject,test-subject,p. 1',
      '2,Test chapter,test-chapter,p. 1',
      '3,Test topic (corrected),test-topic-corrected,"p. 2, 1.1"',
      '',
    ]);

    const verify = (sha: string) => call(r.verify.POST(req('POST', { sourceUrl: 'https://example.org/test-document.pdf', sourceSha256: sha }), params({ id: sid })));
    expect((await verify(fingerprint)).body.error.code).toBe('FORBIDDEN'); // an editor is not an academic director
    as('director');
    expect((await verify(fingerprint)).body.error.code).toBe('SOD_VIOLATION'); // the director created it
    as('director2');
    const wrongDoc = await verify('d'.repeat(64));
    expect(wrongDoc.status).toBe(409);
    expect(wrongDoc.body.error.code).toBe('SOURCE_MISMATCH');
    expect((await verify(fingerprint)).status).toBe(200);
    expect(sql(`SELECT status || ' ' || (verified_by = '${people.director2}') FROM cee_syllabus_versions WHERE id = '${sid}'`)).toBe('VERIFIED true');
    expect(sql(`SELECT count(*) FROM cee_audit_logs WHERE entity_id = '${sid}' AND action IN ('CURRICULUM_IMPORT','SYLLABUS_VERIFY') AND request_id IS NOT NULL`)).toBe('3');

    // Frozen now: no imports, no new entries, no edits to its details. Linking a chapter to a course page still works.
    as('editor');
    expect((await imp({ csv, dryRun: false, replace: true })).body.error.code).toBe('CURRICULUM_FROZEN');
    const chapterId = sql(`SELECT id FROM cee_curriculum_nodes WHERE syllabus_version_id = '${sid}' AND node_type = 'CHAPTER'`);
    expect((await call(r.nodes.POST(req('POST', { syllabusId: sid, parentId: chapterId, nodeType: 'TOPIC', code: 'late', title: 'Late' })))).body.error.code).toBe('CURRICULUM_FROZEN');
    expect((await call(r.syllabus.PATCH(req('PATCH', { label: 'Renamed' }), params({ id: sid })))).body.error.code).toBe('CURRICULUM_FROZEN');
    const link = await call(r.node.PATCH(req('PATCH', { legacyChapterId: legacyChapter }), params({ id: chapterId })));
    expect(link.status).toBe(200);
    const subjectId = sql(`SELECT id FROM cee_curriculum_nodes WHERE syllabus_version_id = '${sid}' AND node_type = 'SUBJECT'`);
    expect((await call(r.node.PATCH(req('PATCH', { legacyChapterId: legacyChapter }), params({ id: subjectId })))).status).toBe(400);
  });

  it('creates a lesson only inside the editor’s course', async () => {
    as('ieltsEditor');
    expect((await call(r.lessons.POST(req('POST', { program: 'cee_medical', title: 'Heart', slug: 'heart-x', nodeId: ids.heart })))).status).toBe(403);
    expect((await call(r.lessons.GET(req('GET', undefined, {}, '?program=cee_medical')))).status).toBe(403);

    as('editor');
    const c = await call(r.lessons.POST(req('POST', { program: 'cee_medical', title: 'Human Heart: chambers and valves', slug: 'human-heart', nodeId: ids.heart })));
    expect(c.status).toBe(201);
    ids.lesson = c.body.data.id;
    ids.rev1 = c.body.data.revisionId;
    const dup = await call(r.lessons.POST(req('POST', { program: 'cee_medical', title: 'Again', slug: 'human-heart', nodeId: ids.heart })));
    expect(dup.status).toBe(409);

    const list = await call(r.lessons.GET(req('GET', undefined, {}, '?program=cee_medical')));
    expect(list.body.data.lessons).toEqual([
      expect.objectContaining({ slug: 'human-heart', latestRevision: expect.objectContaining({ number: 1, status: 'DRAFT' }), publication: null }),
    ]);
  });

  it('saves drafts with conflict detection and refuses an incomplete submission', async () => {
    as('editor');
    const d = await call(r.lesson.GET(req('GET'), params({ id: ids.lesson })));
    expect(d.body.data.latest).toMatchObject({ number: 1, status: 'DRAFT' });
    expect(d.body.data.permissions).toEqual({ edit: true, publish: false, archive: false });
    const base = d.body.data.latest.updatedAt;

    expect((await call(r.submit.POST(req('POST'), params({ id: ids.rev1 })))).body.error.code).toBe('INVALID_REQUEST');

    const content = {
      schemaVersion: '1.0',
      summary: 'Integration-test lesson text.',
      sections: [
        { key: 'one', heading: 'One', body: 'First section.', required: true },
        { key: 'two', heading: 'Two', body: 'Second section.', required: false },
      ],
      objectiveIds: [],
      completion: { minScorePercent: 50 },
    };
    const saved = await call(r.draft.PATCH(req('PATCH', { content, baseUpdatedAt: base }), params({ id: ids.rev1 })));
    expect(saved.status).toBe(200);
    const stale = await call(r.draft.PATCH(req('PATCH', { content, baseUpdatedAt: base }), params({ id: ids.rev1 })));
    expect(stale.status).toBe(409);
    expect(stale.body.error.code).toBe('REVISION_CONFLICT');

    const noQuestions = await call(r.submit.POST(req('POST'), params({ id: ids.rev1 })));
    expect(noQuestions.body.error.message).toContain('pass mark');

    const q = await call(
      r.questions.POST(
        req('POST', { stem: 'Which test shape is in the centre?', options: ['Cube', 'Sphere', 'Cone', 'Base'], answerKey: 'B', rationale: 'The sphere is between the others.' }),
        params({ id: ids.rev1 })
      )
    );
    expect(q.status).toBe(201);
    ids.q1 = q.body.data.id;

    // "Review this scene": refused while the lesson has no visual with a guided tour; unlinking is always fine.
    const qp = params({ id: ids.rev1, questionId: ids.q1 });
    const noScene = await call(r.questionItem.PATCH(req('PATCH', { revisitStep: 0 }), qp));
    expect(noScene.status).toBe(400);
    expect(noScene.body.error.message).toContain('no scene 1');
    expect((await call(r.questionItem.PATCH(req('PATCH', { revisitStep: 100 }), qp))).status).toBe(400);
    expect((await call(r.questionItem.PATCH(req('PATCH', { revisitStep: null }), qp))).status).toBe(200);
    const withScenes = await call(r.lesson.GET(req('GET'), params({ id: ids.lesson })));
    expect(withScenes.body.data.scenes).toEqual([]);
    expect(withScenes.body.data.questions[0].revisitStep).toBeNull();

    const sub = await call(r.submit.POST(req('POST'), params({ id: ids.rev1 })));
    expect(sub.status).toBe(200);
    const after = await call(r.draft.PATCH(req('PATCH', { content, baseUpdatedAt: saved.body.data.updatedAt }), params({ id: ids.rev1 })));
    expect(after.body.error.code).toBe('STATE_CONFLICT');
    const lateQ = await call(r.questions.POST(req('POST', { stem: 'Late question?', options: ['a', 'b', 'c', 'd'], answerKey: 'A', rationale: 'Late one.' }), params({ id: ids.rev1 })));
    expect(lateQ.status).toBe(409);
    expect((await call(r.questionItem.PATCH(req('PATCH', { revisitStep: null }), params({ id: ids.rev1, questionId: ids.q1 })))).status).toBe(409);
  });

  it('routes each gate to the right reviewer and keeps authors out', async () => {
    const gatesFor = async (w: Who) => {
      as(w);
      const q = await call(r.reviews.GET(req('GET', undefined, {}, '?program=cee_medical')));
      return (q.body.data.reviews as any[]).map((x) => x.gate).sort();
    };
    expect(await gatesFor('expert')).toEqual(['SCIENTIFIC', 'VISUAL']);
    expect(await gatesFor('reviewer')).toEqual(['ACCESSIBILITY', 'ASSESSMENT', 'RIGHTS']);
    expect(await gatesFor('director')).toEqual(['SYLLABUS_MAPPING', 'VISUAL']); // VISUAL: subject expert or director
    expect(await gatesFor('editor')).toEqual([]);

    as('expert');
    const all = (await call(r.reviews.GET(req('GET', undefined, {}, '?program=cee_medical')))).body.data.reviews as any[];
    const sci = all.find((x) => x.gate === 'SCIENTIFIC');
    const noComment = await call(r.decide.POST(req('POST', { decision: 'REQUEST_CHANGES' }), params({ id: sci.id })));
    expect(noComment.status).toBe(400);
    as('editor');
    const self = await call(r.decide.POST(req('POST', { decision: 'APPROVE' }), params({ id: sci.id })));
    expect(self.status).toBe(403);
  });

  it('approves through all six gates, then publishes once, idempotently', async () => {
    const decide = async (w: Who, gate: string) => {
      as(w);
      const q = (await call(r.reviews.GET(req('GET', undefined, {}, '?program=cee_medical')))).body.data.reviews as any[];
      const item = q.find((x) => x.gate === gate);
      expect(item, `${w} sees ${gate}`).toBeTruthy();
      const d = await call(r.decide.POST(req('POST', { decision: 'APPROVE', comments: 'ok' }), params({ id: item.id })));
      expect(d.status, `${w} decides ${gate}`).toBe(200);
      return d.body.data.revisionStatus as string;
    };
    await decide('director', 'SYLLABUS_MAPPING');
    await decide('expert', 'SCIENTIFIC');
    await decide('expert', 'VISUAL');
    await decide('reviewer', 'ASSESSMENT');
    await decide('reviewer', 'ACCESSIBILITY');
    expect(await decide('reviewer', 'RIGHTS')).toBe('APPROVED');

    as('editor');
    const notPublisher = await call(r.publish.POST(req('POST', { revisionId: ids.rev1 }, { 'Idempotency-Key': 'pub-0000001' })));
    expect(notPublisher.status).toBe(403);

    as('publisher');
    const unverified = await call(r.publish.POST(req('POST', { revisionId: ids.rev1 }, { 'Idempotency-Key': 'pub-0000001' })));
    expect(unverified.status).toBe(422);
    expect(unverified.body.error.code).toBe('MAPPING_NOT_VERIFIED');

    as('director2');
    const v = await call(r.verify.POST(req('POST', { sourceUrl: 'https://example.org/mec-syllabus.pdf', sourceSha256: 'b'.repeat(64) }), params({ id: ids.syllabus })));
    expect(v.status).toBe(200);

    as('publisher');
    const p1 = await call(r.publish.POST(req('POST', { revisionId: ids.rev1 }, { 'Idempotency-Key': 'pub-0000002' })));
    expect(p1.status).toBe(201);
    const p2 = await call(r.publish.POST(req('POST', { revisionId: ids.rev1 }, { 'Idempotency-Key': 'pub-0000002' })));
    expect(p2.body.data.publicationId).toBe(p1.body.data.publicationId);
    expect(sql(`SELECT count(*) FROM cee_publications`)).toBe('1');
  });

  it('shows the published lesson to students, without answers, and links it from its chapter', async () => {
    as('student');
    const s = await call(r.studentLesson.GET(req('GET'), params({ id: ids.lesson })));
    expect(s.status).toBe(200);
    expect(s.body.data.lesson.questions).toHaveLength(1);
    expect(JSON.stringify(s.body.data)).not.toMatch(/answerKey|rationale/);
    const links = await call(r.published.GET(req('GET'), params({ program: 'cee_medical' })));
    expect(links.body.data.lessons).toEqual([{ id: ids.lesson, title: 'Human Heart: chambers and valves', topic: 'Human Heart', legacyChapterIds: [legacyChapter] }]);
  });

  it('starts revision 2 from the published one, and only one open draft at a time', async () => {
    as('editor');
    const n = await call(r.revisions.POST(req('POST'), params({ id: ids.lesson })));
    expect(n.status).toBe(201);
    expect(n.body.data.number).toBe(2);
    expect(sql(`SELECT count(*) FROM cee_lesson_questions WHERE lesson_revision_id = '${n.body.data.id}'`)).toBe('1');
    expect((await call(r.revisions.POST(req('POST'), params({ id: ids.lesson })))).status).toBe(409);
  });

  it('takes a live lesson offline: publisher or director only, with a reason; students lose it and keep their progress', async () => {
    const pubId = sql(`SELECT id FROM cee_publications WHERE lesson_id = '${ids.lesson}' AND archived_at IS NULL`);
    const archive = (w: Who, reason: string) => {
      as(w);
      return call(r.archive.POST(req('POST', { reason }), params({ id: pubId })));
    };
    const perms = async (w: Who) => {
      as(w);
      return (await call(r.lesson.GET(req('GET'), params({ id: ids.lesson })))).body.data.permissions.archive;
    };
    expect([await perms('editor'), await perms('publisher'), await perms('director')]).toEqual([false, true, true]);
    expect((await archive('editor', 'Editors cannot take lessons offline')).status).toBe(403);
    expect((await archive('ieltsEditor', 'Another course entirely, refused')).status).toBe(403);
    expect((await archive('publisher', 'too short')).status).toBe(400);
    as('student');
    expect((await call(r.studentLesson.GET(req('GET'), params({ id: ids.lesson })))).status).toBe(200);

    const done = await archive('publisher', 'Valve labels need correcting (test)');
    expect(done.status, JSON.stringify(done.body)).toBe(200);
    as('student');
    expect((await call(r.studentLesson.GET(req('GET'), params({ id: ids.lesson })))).status).toBe(404);
    expect((await call(r.published.GET(req('GET'), params({ program: 'cee_medical' })))).body.data.lessons).toEqual([]);
    expect((await archive('director', 'Clicked twice by mistake (test)')).status).toBe(200); // harmless retry
    expect(sql(`SELECT count(*) || ' ' || max(after_json->>'reason') || ' ' || (max(request_id) LIKE 'req_%') FROM cee_audit_logs WHERE action = 'ARCHIVE'`)).toBe(
      '1 Valve labels need correcting (test) true'
    );
    as('editor');
    const d = await call(r.lesson.GET(req('GET'), params({ id: ids.lesson })));
    expect(d.body.data.publications.every((p: any) => !p.active)).toBe(true);
  });

  it('audits every step and revoking a role takes effect at once', async () => {
    const actions = sql(`SELECT string_agg(action, ',' ORDER BY id) FROM cee_audit_logs`).split(',');
    for (const a of ['ROLE_GRANT', 'SYLLABUS_CREATE', 'NODE_CREATE', 'LESSON_CREATE', 'QUESTION_CREATE', 'SUBMIT', 'REVIEW_APPROVE', 'SYLLABUS_VERIFY', 'PUBLISH', 'REVISION_CREATE']) {
      expect(actions, a).toContain(a);
    }
    expect(actions.filter((a) => a === 'REVIEW_APPROVE')).toHaveLength(6);
    expect(sql(`SELECT count(*) FROM cee_audit_logs WHERE action IN ('LESSON_CREATE','ROLE_GRANT') AND request_id LIKE 'req_%'`)).not.toBe('0');

    as('root');
    expect((await call(r.revoke.POST(req('POST'), params({ id: ids.publisherRole })))).status).toBe(200);
    as('publisher');
    expect((await call(r.me.GET(req('GET')))).status).toBe(403);
  });
});
