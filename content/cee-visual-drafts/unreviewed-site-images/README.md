# Unreviewed site images (kept out of `public/`)

These five files arrived on the production branch with the parallel build's asset commit
`65d1768` (23 Nov 2026). The live site (`a16e0bd`) never had them. Its code already points at
three of them, and those requests return 404 today. Shipping them would change what every
visitor sees, so they stay out of `public/` until the owner approves each one.

| File | Live code points at it? | What it shows | Why it is held back |
|---|---|---|---|
| `app_logo.png` (457 × 424) | Yes: `AppLogo`, the root layout and 15 pages, as `/assets/images/app_logo.png` | A generic open-book logo with a graduation cap | Would replace the logo on every page; not confirmed as the brand logo. **Owner, 2 Dec 2026: keep the "S" monogram until the real logo is sent** |
| `og-image.png` (JPEG, 1376 × 768) | No longer: `/og-image.png` is now a plain text card made by `scripts/brand/share-card.mjs` (owner, 2 Dec 2026) | Says **“Samyak Tutor”** | **Wrong brand name**; stays unpublished |
| `no_image.png` | Yes: `AppImage` fallback, as `/assets/images/no_image.png` | Placeholder image | Unreviewed; keep live behaviour unchanged |
| `ai-tutor-avatar.png` (JPEG, 1024 × 1024) | No | Avatar | Unreviewed, unused |
| `doctors_surgery_animated_bg.png` (1024 × 1024) | No | Background | Unreviewed, unused |

To publish one: the owner approves it, then move it back to the path in the second column.
