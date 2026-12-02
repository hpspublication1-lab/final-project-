# Admin architecture

2 December 2026 · Phase 1 (current state) and Phase 4 proposal. Nothing in the proposal is built yet.

## How the admin area works today

**Access.** `src/middleware.ts` guards every `/admin/*` page: signed-out users go to `/admin/login`; then the role decides which pages open.

| Role | Pages allowed |
|---|---|
| Full admin / super admin | all |
| Payment staff | `/admin`, orders, enrollments, coupons, activation codes, prebookings, users |
| Support staff | doubts, leads, users, announcements (otherwise sent to `/staff`) |
| Content manager, teacher | doubts, AI review, uploads, questions, lessons, chapters, subjects, resources, flashcards, exams, CEE visual (otherwise sent to `/teacher` or `/staff`) |

Admin **API routes** check permissions separately with `verifyServerPermission(req, code)` (see `SECURITY_AUDIT.md`), so hiding a page is not what protects data.

**Navigation.** There is no shared admin layout or sidebar. `/admin` (the "command centre", `AdminDashboardClient`) links to the sections, and each section page has a back button to `/admin`. A command palette (`AdminOmniCommand`) on the command centre lists 17 of the sections. The analytics page is the exception: it draws its own sidebar, and 5 of its links go to pages that don't exist (`/admin/notes`, `/admin/battles`, `/admin/subscriptions`, `/admin/payments`, `/admin/support`).

**Pages: 43** under `/admin`.

| Group (proposed) | Pages today | On the command centre? |
|---|---|---|
| Overview | `/admin` · `/admin/dashboard` (same component, alias) · `/admin/analytics` · `/admin/reports` | analytics **no**; dashboard alias not linked |
| Students & enrolment | users · enrollments · batches · leads · prebookings | leads **no**, prebookings **no** |
| Payments | orders · billing · coupons · activation codes | yes |
| Academic content | courses · subjects · chapters · lessons · questions · exams · resources · flashcards · uploads · curriculum · see-importer | chapters, flashcards, uploads, curriculum, see-importer **no** |
| CEE visual lessons | cee-visual/lessons · lessons/[id] · reviews · assets · curriculum · roles | assets, curriculum, roles **no** (reached from inside the CEE section) |
| Teaching & support | teachers · live-classes · doubts · ai-review · announcements · notifications | ai-review **no** |
| Arena | arena · arena/championship | yes |
| System | settings · roles · audit-logs · autonomous | yes |
| Sign-in | login | n/a |

So a content manager allowed into `/admin/chapters`, `/admin/flashcards` or `/admin/uploads` has to know the URL: there's no link to them (and content managers can't open `/admin` itself).

## Problems found

1. **No persistent navigation.** Every move goes back through `/admin`; roles that can't open `/admin` (support, content, teachers) have no admin menu at all.
2. **Broken sidebar** on analytics (5 dead links, a Sign Out button that does nothing).
3. **Hidden pages**: 12 admin sections aren't on the command centre; 4 of them (curriculum, flashcards, prebookings, SEE importer) aren't linked from anywhere.
4. **Two curriculum tools**: `/admin/curriculum` (general) and `/admin/cee-visual/curriculum` (verified syllabus for CEE visuals). They serve different purposes but the names collide.
5. **Two role screens**: `/admin/roles` (platform roles and permission matrix) and `/admin/cee-visual/roles` (CEE reviewer/editor scopes).
6. `/admin/dashboard` duplicates `/admin` by URL only (same component); harmless, used as a redirect target after sign-in.

## Proposal (Phase 4)

- **One admin layout** (`src/app/admin/layout.tsx`) with a grouped sidebar built from a single list of sections. Each entry carries the roles that may see it, taken from the same lists the middleware enforces, so menu and access can't drift apart. The analytics page drops its own sidebar.
- Groups as in the table above; every existing page gets a place; nothing is deleted.
- Rename in the menu only (URLs unchanged so bookmarks and mobile links keep working): "Curriculum (all programs)" vs "CEE syllabus", "Roles & permissions" vs "CEE reviewers".
- Keep `/admin/dashboard` as a redirect to `/admin`.
- Program isolation (§4 of the directive): add a program filter (CEE / SEE / English / …) to content lists, enforced in the API queries, not only in the UI. Content APIs need checking one by one before this can be claimed.

This changes layout and links only, no data, and goes out as one reviewable PR with browser tests for each role's menu.
