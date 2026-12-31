# WORTS 2 · Product revision

Review the product branch against [main at 2e02f4d](https://github.com/felix0220/worts2-goa-prototype/tree/2e02f4d666a11810de9ce7872058375795a9de62). Open the [paired screens](SCREENS.md) or the [verification notes](TESTS.md). These changes are for review. No production release is included.

## Three tasks to try

1. **Find work.** Sign in as Kevin. Open Needs you, search for 1027, then broaden the search. Filter by Reviewing, expand a result and open it. Go back. The filters, row and keyboard focus should still make sense. An unread message alone does not mean you owe a reply.
2. **Request furniture.** Start with four recycled chairs. Try again with four recycled chairs and two new tables. Scroll from quantity to Timing. Edit an earlier completed section. Attach a photo and a plan, give each a purpose, then change just one date from Review. Check the submitted snapshot and the read-only files.
3. **Hand off an order.** In the same browser and origin, open `/frc.html` and sign in as Jordan. Start a review and ask for desk widths. Reply as Kevin. Prepare a proposal that charges only for the new items. Inspect the recipient copy, then return to the same order and view an earlier milestone. Messages and the current status should remain in place.

The screenshots use existing demo records and newly created sample orders. New references and times can vary between runs. To exercise an external response, use a link created by this local demo. It cannot deliver email or contact a client service.

## What the comparison changed

The comparison covers tasks WORTS 2 already supports. The references describe product patterns. The observations and design choices below are our assessment of this prototype. There was no head-to-head usability study.

| Task | Reference pattern | Weak point in the previous product | Decision to test |
| --- | --- | --- | --- |
| Find a task | Jira Service Management separates a [queue](https://support.atlassian.com/jira-service-management-cloud/docs/what-are-queues/) from [customer-facing statuses](https://support.atlassian.com/jira-service-management-cloud/docs/customize-the-workflow-statuses-for-a-request-type/). | A broad stage, a specific status, alerts and a sentence about the next action competed in one row. | Keep the broad stage as a filter. Give the row one primary status. Expand it for the handoff or go straight to the action. |
| Ask for the right service | Jira supports [recognisable request types](https://support.atlassian.com/jira-service-management-cloud/docs/what-can-i-do-to-help-customers-find-the-right-request-type/) and [conditional sections](https://support.atlassian.com/jira-service-management-cloud/docs/create-or-edit-a-form/). | Service terminology came before the reason for the request. Known answers took space away from the next field. | Offer direct choices and optional everyday-language guidance. Let completed answers collapse after the person moves on. Keep all sections in the same scrollable form. |
| Correct a mixed request | Alberta’s [review page](https://design.alberta.ca/examples/review-page/) and [date picker](https://design.alberta.ca/components/date-picker/) support reviewing and entering values. | A single edit route made a one-date correction feel like reopening a whole request. | Keep the other date visible. Confirm a selected day, allow manual entry, then return to Review. Preserve requested, estimated and confirmed dates as different facts. |
| Find records during handoff | ServiceNow's [standard ticket](https://www.servicenow.com/docs/r/platform-user-interface/service-portal/standard-ticket-page.html) puts durable identity and state above configurable details. Dynamics [work order views](https://learn.microsoft.com/dynamics365/field-service/work-order-experience) group information by purpose. | Actions, supporting files and context changed order by role. Inspecting a prior step could obscure the current one. | Keep identity, status and Messages stable. Open the current step with the role’s permitted actions. Put the evidence inside the relevant step and provide a direct return. |
| Answer and share | Jira distinguishes [replies and internal communication](https://support.atlassian.com/jira-service-management-cloud/docs/talk-to-the-customer-or-team-members-from-the-new-issue-view/). MaintainX [distinguishes request review from its result](https://help.getmaintainx.com/approve-or-decline-work-requests). | Reading an update, owing a reply, saving a message and granting access were easy to conflate. | Separate read markers by role. Keep question and reply together. Distinguish the local outbox, live demo links and a completed response. Only the intended proposal snapshot is shared. |
| Verify delivery | Dynamics [tracks work order and booking states separately](https://learn.microsoft.com/en-us/dynamics365/field-service/work-order-status-booking-status). | An arranged delivery, a partial receipt and a closed order can look equally final. A matching invoice can suggest settlement. | Show counts and unresolved damage at Verification. Separate purchase clearance, receipt, invoice, payment evidence and closure. Viewing evidence never advances a step. |

## Decisions that differ from the standalone review

- Sign-in opens Dashboard or the requested deep link. The optional first-visit guide still supports skipping and replay.
- Request Details uses gentle alignment near section boundaries. There is no required stop inside a long section. Completed answers stay editable. The existing Checklist and the single Continue at the end retain separate purposes.
- The FRC workspace starts at the current milestone. A narrow Messages drawer stacks the question and reply. Phones use the available width. Conversation and Activity remain available when inspecting history.
- **Chair comparison is optional.** Record widths by room or desk in millimetres. A 540 mm opening is 20 mm wider than a 520 mm chair. A 500 mm opening is 20 mm narrower. No fit, clearance or installation decision is inferred. Drawings and replies are never parsed. A person must explicitly add the labelled openings to the reply. The calculated difference is local.

## What still needs people

Ask a requester to find an unread update that needs no action. Ask a coordinator to distinguish the step being viewed from the current step. Ask a recipient what their response authorises. Record the first place each person hesitates. Automated checks can establish that these paths work, but cannot establish whether the information hierarchy feels effortless.
