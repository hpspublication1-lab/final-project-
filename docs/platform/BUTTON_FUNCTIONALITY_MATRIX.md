# Button and interactive-element functionality matrix

2 December 2026 · Phase 1 (static) · source: `docs/platform/generated/interactive-by-file.json`, `dead-click-candidates.json`, `broken-links.json`

## How elements are being verified

1. **Static pass (done):** every `<button>`, link, form, `onClick`, `router.push`, `redirect` and menu `href` in 720 files was parsed. 1,277 buttons, 621 JSX links, 917 navigation targets, 49 forms. A button with no handler outside a form, an empty handler, a "coming soon" handler, `href="#"`, and any link to a route that doesn't exist are flagged and then read by hand.
2. **Journey pass (next):** Playwright tests click through each user journey on a preview deployment and record the result in this matrix. Until an element has passed in a browser it is not marked WORKING.

## Verified defects (static pass, confirmed in code)

| Element | Location | Expected behaviour | Actual behaviour | Backend dependency | Test result | Status |
|---|---|---|---|---|---|---|
| Delete Account | `account/components/AccountManagementClient.tsx:1207` | Start account deletion (with confirmation) | Nothing happens: no handler | none exists yet (needs a deletion request flow) | code read | BROKEN |
| Request Data Export | `AccountManagementClient.tsx:1204` | Request a copy of the student's data | Nothing happens | none exists yet | code read | BROKEN |
| Download (purchase row) | `AccountManagementClient.tsx:1251` | Download receipt/invoice | Nothing happens | `/receipt/[invoiceNumber]` exists | code read | BROKEN |
| Join Live / Watch | `live-classes/components/LiveClassesClient.tsx:297` | Open the live class or recording | Nothing happens | `/api/live-classes`, 100ms | code read | BROKEN |
| View result details (eye icon) | `student-dashboard/components/RecentExamsTable.tsx:243` | Open the exam result | Nothing happens | exam attempts | code read | BROKEN |
| View analytics (chart icon) | `RecentExamsTable.tsx:249` | Open exam analytics | Nothing happens | exam attempts | code read | BROKEN |
| View Details | `student-dashboard/components/SubjectMasteryRings.tsx:16` | Open subject mastery detail | Nothing happens | progress tables | code read | BROKEN |
| Sign Out | `admin/analytics/components/AdminAnalyticsClient.tsx:424` | Sign the admin out | Nothing happens | Supabase auth | code read | BROKEN |
| Enter Studio | `teacher/components/TeacherDashboardClient.tsx:311` | Open the live teaching studio | Nothing happens | live classes | code read | BROKEN |
| Launch Session | `TeacherDashboardClient.tsx:363` | Start a live session | Nothing happens | live classes | code read | BROKEN |
| Choose File & Upload | `TeacherDashboardClient.tsx:427` | Upload chapter PDF | Nothing happens | uploads | code read | BROKEN |
| Notes CMS (menu) | `AdminAnalyticsClient.tsx:116` | Open notes admin | 404: `/admin/notes` doesn't exist | — | code read | BROKEN |
| Battle Arena (menu) | `AdminAnalyticsClient.tsx:122` | Open arena admin | 404: `/admin/battles` (real page: `/admin/arena`) | — | code read | BROKEN |
| Subscriptions (menu) | `AdminAnalyticsClient.tsx:129` | Open subscriptions | 404: `/admin/subscriptions` | — | code read | BROKEN |
| Payments (menu) | `AdminAnalyticsClient.tsx:130` | Open payments | 404: `/admin/payments` (real: `/admin/billing`, `/admin/orders`) | — | code read | BROKEN |
| Support (menu) | `AdminAnalyticsClient.tsx:132` | Open support | 404: `/admin/support` | — | code read | BROKEN |
| Sign In (signed-out bookmarks) | `bookmarks/components/BookmarksPageClient.tsx:178` | Go to sign-in | 404: `/auth/login` (real: `/login`) | — | code read | BROKEN |
| Task tick in CEE targets | `CeeDashboardView.tsx:245` | Toggle a target | Works: the row around it handles the click (a button inside a clickable row is an accessibility issue) | — | code read | REQUIRES REVIEW |

## Coverage by area (static)

| Area | Buttons | With a handler | Verified in browser |
|---|---|---|---|
| Admin (`/admin`) | 398 | see `generated/interactive-by-file.json` | 0 (journey pass next) |
| Shared components | 289 | | 0 |
| SEE (`/see`) | 54 | | 0 |
| English (`/english`) | 53 | | 0 |
| Student dashboard | 38 | | 0 |
| Mock tests | 35 | | 0 |
| Practice | 26 | | 0 |
| Others (40 areas) | 384 | | 0 |

Per-file counts are in `generated/interactive-by-file.json`; this table fills in as journeys are tested.
