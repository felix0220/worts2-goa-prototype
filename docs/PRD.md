# Product contract · WORTS 2

## Purpose

Help CMAC requesters and the furniture team coordinate furniture needs with enough visible information to reduce repeated follow-up. This build demonstrates the flow; it does not connect to live WORTS, SnapTracker, purchasing, identity, email or finance services.

## Current experiences

- CMAC: demo sign-in, Dashboard, My Requests, searchable/filterable records, independent work-order details and drafts, creation/review/submission, read-only receipt, replies, proposal review/sharing and delivery confirmation.
- FRC / Furniture Coordinator: a separate entry for review, information requests, assignment and proposal preparation. Retain the existing capability; a broader FRC redesign is not implied by CMAC work.
- External recipients: a task-specific, tokenized demo page with the shared proposal or requested response. No general Client inbox or Client workspace login.
- Furniture inventory: shared illustrative inventory for requests and proposals; photos, dimensions, condition and specifications; filters, grid/list browsing and held multi-item selections.

## Accepted invariants

1. An independent work-order ID opens that work order's own facts, documents, activity and applicable actions. Existing drafts/files are retained.
2. Submit is distinct from Save draft. Demo submission creates Submitted state, an original snapshot/receipt and a list record while stating that no live service received it.
3. Recycled warehouse furniture is no-charge. A pure-recycle proposal communicates suitability, appearance and specifications rather than a purchase price.
4. Sharing is distinct from client decision, which is distinct from expenditure authority. Invoice receipt is not payment; delivery reporting is not receiving confirmation; neither is automatic closure.
5. The eight retained milestones are Reported, Costed, Tender, Cleared to start, Work done, Verified, Claimed and Closed. Unknown evidence stays unknown; not-applicable outcomes show their reason. Do not change lifecycle mapping without a separate requirement.

## F-01 · Date requirements

Mixed-source requirements can use distinct recycled/new required dates. Older shared dates remain shared until explicitly edited. Required dates describe the requester's need; proposal timing is estimated; a confirmed delivery date needs an explicit valid date, confirmer and source.

Lead times and closure periods come from `app/timing-policy.json`, with their actual provisional/unconfigured standing retained. Suggestions do not rewrite entered dates or become promises.

## F-02 · Visibility and responsibility

Dashboard, My Requests and detail use one status/update projection. The handling person/team is distinct from the next-action actor. New successful assignment/stage actions retain additive tracking metadata; opening old records does not fabricate history.

Cards intentionally omit detailed next action/actor. They show identity/update, request title, stage/status/alerts, one location row and a quiet handler. The displayed title suppresses recognised trailing location duplicates; original saved titles remain unchanged. Details and the desktop table retain full next-action context.

A past attributed confirmed delivery date on an open record produces an overdue alert without advancing stage or creating a new requester obligation. Requested dates, estimates and generic readiness flags do not qualify. Closed records are excluded. `status-policy.json.stageInactivityDays` remains `null` pending a policy decision; a message does not reset a known overall-stage clock.

## Change boundaries

New business authority, thresholds, automatic notifications, real authentication, shared persistence, external email delivery, new integrations and a broader staff workflow need explicit requirements. Existing local behaviour must be inspected before replacing it with a different GOA component: visual similarity alone is not functional equivalence.
