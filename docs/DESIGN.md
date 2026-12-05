# Design contract · GOA foundation

## Foundation and reusable sources

- `app/product-goa.js` and `app/goa.css`: retained official GOA component/token assets. They are shared dependencies, not per-screen styling targets.
- `app/requester.html`: native GOA form controls, card frame, creation/receipt, Checklist, navigation and surfaces. Preserve its supported custom-element APIs and accepted native style blocks.
- `app/furniture.css`: shared inventory, proposal and coordination layout.
- `app/work-order-process.js`: the current eight-milestone detail presentation and existing working action placement.
- `app/request-status.js` / `app/request-status.css`: F-02's read-only status projection and narrowly scoped presentation.

Use a supported official component when it fits the behaviour. When adaptation is needed, keep the established public API and function. Do not replace Checklist following/collapse with a visually similar static disclosure. Retain supported GOA file cards, dates, modal closing/focus, inputs, buttons, badges, callouts and navigation.

## Hierarchy

- Cards support scanning; the opened work order supports action and evidence review.
- Card order: identifier/update → request content → status/attention → one location line → quiet handler.
- No Next paragraph or Next action by field on cards. Full next actor/instruction stays in detail and desktop table.
- Match trailing title-location text only against structured location fields; never rewrite the stored title, guess a new request purpose or discard unmatched wording.
- Retain distinct sections for Request Summary, Activity, Messages and documents. Use internal spacing/dividers that do not cover a selected section's outer accent.
- Use the same reusable completion graphic and dividers across equivalent contexts. Keep icons optically centred; do not introduce alternate ad hoc checkmarks.
- Keep labels, controls, text baselines and dates aligned. Avoid decorative fixed subtitle strips that cover content. Dashboard and My Requests do not need breadcrumbs.

## Responsive and accessible behaviour

Use content-driven layouts that fit 320px and larger viewports. Preserve touch targets, keyboard focus, modal Escape/close behaviour, text wrapping and dark-mode contrast. Never rely on hover alone for an essential action. Honour reduced motion.

Only status/alerts should carry urgency; do not turn unknown records into warning states. Keep descriptions short at scan level and disclose supporting detail where it belongs.
