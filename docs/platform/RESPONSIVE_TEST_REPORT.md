# Responsive test report

**Date:** 3 December 2026 · **Script:** `scripts/qa/responsive.browser.mjs` (PR #24) · **Build:** production `2e61812` plus PRs #23 and #24, built locally against `scripts/qa/mock-supabase.mjs` with the made-up "QA sample" data. No production data was used.

## Method
- 23 pages: 11 public, 8 student, the teacher dashboard and 3 admin pages. They were opened as a visitor, a student, a teacher and an admin, at **320, 375, 768, 1024, 1440 and 1920 px** (138 page-widths).
- Phone widths (320 and 375) use a 740 px tall touch viewport; the others use 900 px.
- A page-width **fails** if the page scrolls sideways or throws a page error. For sideways scrolling, the script names the outermost elements that stick out, ignoring content inside its own scroll box.
- On phone widths it also counts buttons, links and inputs smaller than 24×24 px (WCAG 2.2, 2.5.8) as candidates to review. Visually hidden links such as "Skip to main content", and links inside running text, are excluded.

## Result
**Before the fixes: 118/138 passed.** No page threw an error. Every failure was sideways scrolling:

| Problem | Pages and widths | Cause | Fix (PR #24) |
|---|---|---|---|
| 20 px sideways scroll | all 18 pages with the VIP-trial bar, at 320 px | The bar's badge, timer and "Prebook (Rs 300)" button need about 316 px; the bar has 296 | Below 360 px the bolt icon is dropped and padding is slightly tighter. The price stays |
| Extra overflow on the home page | `/` at 320 px | The announcement bar's row could not shrink: 368 px of content in 264 px | The row may shrink; below 400 px only the badge and "Launch Mock Exam" show |
| 161–216 px sideways scroll | Admin › Questions at 320 and 375 px | Title and three action buttons on one line with no wrapping | The header wraps |

**After the fixes: 138/138 pass.** The signed-in journeys (68/68) pass on the same build.

### After the fixes, page by page
| Who | Page | 320 | 375 | 768 | 1024 | 1440 | 1920 | Small targets at 375 |
|---|---|---|---|---|---|---|---|---|
| Visitor | `/` | pass | pass | pass | pass | pass | pass | 9 |
| Visitor | `/about` | pass | pass | pass | pass | pass | pass | 3 |
| Visitor | `/pricing` | pass | pass | pass | pass | pass | pass | 3 |
| Visitor | `/cee-medical-entrance` | pass | pass | pass | pass | pass | pass | 3 |
| Visitor | `/ielts-preparation` | pass | pass | pass | pass | pass | pass | 3 |
| Visitor | `/see` | pass | pass | pass | pass | pass | pass | 4 |
| Visitor | `/question-bank` | pass | pass | pass | pass | pass | pass | 0 |
| Visitor | `/login` | pass | pass | pass | pass | pass | pass | 3 |
| Visitor | `/faq` | pass | pass | pass | pass | pass | pass | 6 |
| Visitor | `/contact` | pass | pass | pass | pass | pass | pass | 3 |
| Visitor | `/blog` | pass | pass | pass | pass | pass | pass | 57 |
| Student | `/student-dashboard` | pass | pass | pass | pass | pass | pass | 5 |
| Student | `/mock-tests` | pass | pass | pass | pass | pass | pass | 0 |
| Student | `/practice` | pass | pass | pass | pass | pass | pass | 0 |
| Student | `/progress` | pass | pass | pass | pass | pass | pass | 0 |
| Student | `/account` | pass | pass | pass | pass | pass | pass | 0 |
| Student | `/lecture-videos` | pass | pass | pass | pass | pass | pass | 0 |
| Student | `/study-plan` | pass | pass | pass | pass | pass | pass | 1 |
| Student | `/leaderboard` | pass | pass | pass | pass | pass | pass | 0 |
| Teacher | `/teacher` | pass | pass | pass | pass | pass | pass | 0 |
| Admin | `/admin` | pass | pass | pass | pass | pass | pass | 0 |
| Admin | `/admin/users` | pass | pass | pass | pass | pass | pass | 7 |
| Admin | `/admin/questions` | pass | pass | pass | pass | pass | pass | 0 |

## Small tap targets (candidates, not failures)
At 375 px most pages have 0–5. They are mostly 16–20 px-high text links:
- footer email and phone,
- "Forgot password?" and "Email me a sign-in code instead" on `/login`,
- "Drill MCQs" on the dashboard,
- 16×16 row checkboxes on Admin › Users.

`/blog` has 58, mainly its "Read" links (47×16). WCAG's spacing exception usually covers text links in a list. The row checkboxes and blog "Read" links are the ones worth enlarging.

## Screenshots
- Every page at 375 px: `evidence-responsive-375.png`
- Every page at 1440 px: `evidence-responsive-1440.png`

## Not covered
- Real devices and browsers other than Chrome; landscape; zoom to 200%; very tall or very short screens.
- Pages that need real content to lay out fully: a lesson, a populated exam result, checkout.
