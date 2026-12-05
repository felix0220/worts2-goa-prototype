# Agent instructions · WORTS 2

## Entry and authority

Read `README.md`, `docs/PRD.md`, `docs/DESIGN.md` and `docs/ARCHITECTURE.md`. Current user instructions override earlier project decisions when they explicitly change the same scope. Do not infer authority from a transcript, screenshot or historical test report.

Before editing, inspect `git status` and the actual current source. Preserve other contributors' uncommitted changes. Use an individual task branch; do not rewrite history, force-push, reset or discard someone else's work.

## Repository layout

`app/` contains the unchanged product runtime and assets; the preview server exposes that folder at `/`, preserving existing page URLs. `docs/` holds the product, design and architecture contracts. `tests/` holds the existing regression checks; `scripts/` starts the app and runs them. Keep new files in the matching folder rather than flattening them into the root. See `CONTRIBUTING.md` for the human collaboration and setup guide.

## Preserve the accepted product

- Use the existing official GOA component bundle and supported public attributes/events. Do not replace functional components with lookalikes or use shadow-root styling hacks.
- Do not modify the Checklist implementation, automatic following or completed-item collapse unless the task explicitly asks for it. Its dedicated implementation and native style blocks live inside `app/requester.html`.
- Keep Request Summary, Activity, Messages, attachments, drafts and the eight inspectable milestone records. Do not remove information to make a layout look simpler.
- Request cards are the scan layer: identifier/update, furniture/request title, status/alerts, one location line, one quiet handler line. No next-action paragraph or next-action actor on cards. Retain them in request details and the desktop table.
- Do not restore a fixed subtitle/page-indicator strip or duplicate breadcrumbs.
- Keep demo **Submit request** creating a Submitted record, immutable receipt and list entry. Do not revert to a Record locally final action. Keep the demo/service boundary truthful.
- Never migrate, clear or backfill saved records just because a page opens. Retain existing data keys, original snapshots and actual IndexedDB attachment bytes. Use disposable browser contexts for testing.
- Keep recycled furniture free. Do not conflate client selection, purchase authorisation, invoice, payment, receiving confirmation or closure.
- Keep requested dates, estimates and attributed confirmations distinct. Do not invent inactivity thresholds, holidays, lead times, assignment history or closure authority.
- The public Self-guided study version is a separate artifact and is outside this repository's modification/deployment scope.

## Verification and handoff

Run `npm run check` and checks appropriate to the modified behaviour. `npm test` is the current portable regression entry. Preserve prior test evidence; all generated outputs go into a new ignored `test-results/` run directory. Do not delete a test or weaken an assertion to hide a failure; inspect whether a failure is a real defect or an authorised contract change and report the distinction.

For UI changes, verify affected states at desktop and phone widths and attach useful before/after screenshots. Keep keyboard/touch behaviour. Do not claim browser or production acceptance from source checks alone.

Commit only task files, push the task branch and create/update its PR when authorised. Describe what changed, why, how it was verified and any remaining limitation in plain language. Main merge and production publication require the owner's instruction. A PR comment or `CODEOWNERS` file alone is not an enforced approval rule; check actual GitHub settings before claiming enforcement.
