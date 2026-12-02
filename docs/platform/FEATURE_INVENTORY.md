# Feature inventory

2 December 2026 · Phase 1 · counts from `docs/platform/generated/` (static). **"Verified" is empty on purpose:** no feature is marked working until its journey passes in a browser (Phase 8). The "Known issues" column lists what the static pass and code reading already confirmed.

| Module | Pages | API routes | Buttons | Known issues (confirmed in code) |
|---|---|---|---|---|
| **Public site** — home, about, contact, FAQ, pricing, blog, policies (privacy, terms, refund), results, free resources, course landing pages (CEE, IELTS, AI-Python, digital marketing, gate, app feature), pre-booking | 21 | 5 (lead capture, pre-booking, events, digital) | 28 | `/results` shows named student results that may be fabricated (B4); `/about` not linked |
| **Sign-in & onboarding** — login, password reset, OAuth callback, onboarding, plan activation | 4 | 5 | 32 | none found yet |
| **Student home** — dashboard, my courses, profile, account, progress, rewards, study plan, bookmarks, friends, support, parent dashboard | 14 | 6 | 82 | Delete Account, Data Export and receipt Download do nothing; exam row view/analytics and "View Details" do nothing; "Among 14,200 Students" hard-coded; bookmarks, support, parent dashboard not linked; bookmarks sign-in link broken |
| **Courses & lectures** — courses, batches, lecture videos, learn, subjects | 9 | 5 (video, Bunny, resources) | 54 | Bunny video list open to anyone (S4) |
| **Practice & exams** — practice, mock tests, question bank, revision, flashcards, mistake analyser, MCQ generator, rank predictor | 11 (incl. the `/mock`, `/revise` redirects) | 12 | 115 | none confirmed yet (mock-test answers are redacted server-side, verified) |
| **CEE** — CEE dashboard, CEE visual lesson and heart preview | 2 (+ dashboard view) | 41 under `/api/v1` | 2 + dashboard | "1,840 Students" hard-coded; CEE visual migration not applied (expected, behind a flag) |
| **SEE** | 5 | 8 | 54 | not yet reviewed |
| **English / IELTS** | 13 | 7 | 53 | band predictor, syllabus and speaking simulator not linked |
| **Battle arena** — arena, match lobby, post-match summary, leaderboard | 4 | 21 | 53 | S1–S3 (fixed in PR #8); answers sent to the browser (S7); client-set ratings (S6); AI coach report is invented (same for everyone); "40,000+ students" hard-coded |
| **AI tools** — AI studio, AI tutor, vision marker | 3 | 9 | 35 | generated images lack attribution (licence review) |
| **Live classes** — live classes, live teacher | 2 | 2 | 10 | Join Live / Watch does nothing |
| **Doubts** | 1 | 2 | 8 | not yet reviewed |
| **Payments** — checkout, payment success, receipt, verify receipt, billing | 5 | 10 | 16 | gateway verification verified OK; activation codes use `Math.random` (S5) |
| **Teacher** | 2 | 1 | 19 | Enter Studio, Launch Session, Upload do nothing; sample class titles shown as if real |
| **Staff** | 1 | 0 | 1 | not linked; reached by redirect for staff roles |
| **Admin** | 43 | 29 + CEE admin API | 398 | see `ADMIN_ARCHITECTURE.md`: no shared navigation, broken analytics sidebar, hidden pages |
| **Background** — cron jobs, email unsubscribe, mobile, notifications, student APIs, curriculum | — | 11 | — | not yet reviewed |

Shared components hold another 289 buttons (navigation, modals, cards); they are counted where they're used during journey testing.

## Data the modules depend on

Tables that the code uses but no tracked migration creates (`DATABASE_INTEGRITY_REPORT.md`): announcements (admin), courses (admin courses), study_plans (onboarding/study plan), feedback (practice), subscriptions (enrolment service), ai_usage_daily (AI tutor) and the championship tables (arena). Whether these modules work on the live site depends on whether those tables exist there (blocker B2).
