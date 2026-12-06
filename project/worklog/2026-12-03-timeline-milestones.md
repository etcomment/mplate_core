# 2026-12-03 — Stacked milestone roadmap (`timeline:milestones`) for 0.1.4

Agent: Antigravity, at the maintainer's request.

## Done

- **New `timeline:milestones` template (`packages/core/src/templates/timeline/milestones.ts`)**:
  - Added `@timeline style:milestones` (aliases `@milestones`, `@jalons`, `@milestone-chart`) rendering stacked milestone cards above a horizontal time axis with an upward Y-axis arrow (optional `y` label), defaulting to all 12 months with automatic FR/EN detection and preserving empty periods.
  - Added `sizing fixed|auto` setting (before `periods`) so all milestone cards automatically share the tallest card's height when `fixed` is set, plus visual highlighting (column band, X-axis pill/dot, bold border) for `current` milestones.
  - Added bilingual FR/EN smart date-to-period matching (exact period, ISO `YYYY-MM-DD`/`YYYY-MM`, `DD/MM`, `"15 Jan"`, quarters `Q1`–`Q4` / `T1`–`T4`), `label:` code badges, `date:` text, `icon:` support, and status flags (`done`, `current`, `risk`, `late`).
  - Registered in `packages/core/src/templates/registry.ts` (now 26 built-in templates) and exposed `label:` in `apps/studio/src/templates/elementFields.ts`.
- **Tests, docs & release prep (`0.1.4`)**:
  - Added smart date & layout unit test in `packages/core/tests/render.test.ts` (plus automatic coverage via `packages/core/tests/templates.test.ts`).
  - Updated `README.md`, `README.fr.md`, `CHANGELOG.md`, and bumped package versions (`@mplate/core`, `@mplate/studio`, `version.ts`, `package-lock.json`) to `0.1.4`.

## Verification

- Verified `npm run typecheck && npm test && npm run gallery && npm run build`, and visually inspected `docs/gallery/timeline-milestones.svg` via PNG render.
