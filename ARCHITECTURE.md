# Architecture · Current local prototype

## Shape

This is a static browser application with retained GOA custom elements and plain JavaScript. It is not an npm framework migration. Node tooling in this repository serves and checks the existing application without changing its runtime files.

`index.html` opens `requester.html`. `frc.html` opens that same runtime with the staff role. `external.html` loads a task-specific response view. `serve.py` remains available for the owner's earlier local workflow; `npm start` uses the portable Node server.

| File | Responsibility |
| --- | --- |
| `requester.html` | Native record store, creation, drafts, receipt, lists/cards, navigation, Checklist and base product UI |
| `inventory-data.js` | Canonical illustrative furniture catalogue and detached selections |
| `model.js` | Coordination records, demo actors, review/proposal/decision actions |
| `fulfilment.js` | Attributed receiving, issues, supporting records, external handoffs and read-only projections |
| `proposal-pricing.js` | Shared pricing projection, including no-charge recycled lines |
| `work-order-process.js` | Eight inspectable milestone records; no automatic financial/closure authority |
| `timing.js`, `timing-policy.json` | Required/estimated/confirmed date distinctions and configurable planning policy |
| `request-status.js`, `status-policy.json` | Unified stage/status, handler/next actor, last update and overdue/inactivity projection |
| `views.js`, `cmac.js`, `requester-bridge.js` | Shared content, CMAC detail/actions and integration with native drafts/records |
| `frc-workspace.js`, `external.js` | Existing staff and external-recipient experiences |

## State and preservation

- Native records: localStorage key `worts-furniture-demo-requester-v1`.
- Coordination records: localStorage key `worts-furniture-handoffs-v1`.
- Binary files: IndexedDB stores managed by the existing native/coordination file code. Keep the existing owner/file-ID contract.
- Session/demo-account choices are local/session storage; they are not real authentication.

GitHub synchronizes tracked files, not browser records or uploaded blobs. The same URL origin must be used to reopen existing data. A different port/domain/profile produces an independent storage area; it does not delete the old one.

Existing original submission snapshots are read-only. New actions use existing revision checks and append their own evidence. There is no server database or real remote email/backend. Do not expose an external token page as a secure cross-device service until a real backend/access design is separately implemented.

## Tooling boundary

`npm test` runs source/policy checks and, in disposable browser contexts on an ephemeral local port, the established workflow and current interface checks. Output goes into a new `test-results/` directory. The historical `evidence/` archive stays on the owner's computer, outside Git tracking. Generated reports can be uploaded by CI as artifacts; they are not runtime/public pages.

There is no production deployment workflow or Vercel project credential in this repository. PR/branch creation is distinct from deployment. Configure a review preview service separately if desired.
