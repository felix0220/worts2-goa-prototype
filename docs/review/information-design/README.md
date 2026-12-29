# Furniture requests from intake to client feedback

**26 changes across three journeys.** Open a desktop or phone comparison for a quick review. The numbered examples below show what to try and what changed. All screenshots use demo records.

| Journey | What to check | Desktop | Phone |
| --- | --- | --- | --- |
| [A · Create a work order](#a-create-a-work-order) | Four recycled chairs and two new tables have separate dates. | [Review & Submit](images/main-a-review.png) | [390 px](images/main-a-phone.png) |
| [B · Handle a work order](#b-handle-a-work-order) | The question on PR-2026-1038 sits beside the reply action. | [Work order](images/main-b-question.png) | [390 px](images/main-b-phone.png) |
| [C · Use the workspace](#c-use-the-workspace) | Find the next step on PR-2026-1027 without reading the same instruction twice. | [My Requests](images/main-c-list.png) | [390 px](images/main-c-phone.png) |

[Read the test results](TESTS.md) · [Run the prototype](../../../CONTRIBUTING.md#run-and-check-the-prototype) · [Compare the two product commits with main](https://github.com/felix0220/worts2-goa-prototype/compare/0a03b93fc6a7e2a10c70036756390364181422bb...2d7d494c85663f527b9c48aa235e01a4e7cc486a)

The table compares `main` at [`0a03b93`](https://github.com/felix0220/worts2-goa-prototype/commit/0a03b93fc6a7e2a10c70036756390364181422bb) with [`2d7d494`](https://github.com/felix0220/worts2-goa-prototype/commit/2d7d494c85663f527b9c48aa235e01a4e7cc486a). The 26 numbered comparisons start at [`4d03a4b`](https://github.com/felix0220/worts2-goa-prototype/commit/4d03a4b1540f423a4e0c56a75baa51044378ffbd), the earlier local revision that aligned Messages, status, milestones and sharing. Both product commits are in this proposal. The screenshot labels identify the exact builds.

Use an isolated browser profile for the examples. Keep the requester, coordinator and recipient in the same browser and on the same local address so they share demo records. The demo sends no email. No personal records are needed.

## A. Create a work order

Start in CMAC with **Create Work Order**. For the mixed example, use the black mesh task chair from inventory and add Meeting table separately as a new purchase.

<details>
<summary><strong>A1 · Guidance after choosing a type</strong></summary>

Select **Furniture** and choose **Reuse some and buy the rest**. Apply Combination.

The selected card and one short instruction replace repeated confirmation. Expand **Which files would help?** for examples. A suggestion still needs a choice.

[![Guidance after choosing a type before and after](images/a1-guidance.png)](images/a1-guidance.png)

</details>

<details>
<summary><strong>A2 · Dates that match the work</strong></summary>

Choose **Move and rearrange**, then open **Timing**. Compare it with a recycled and new order.

A move has one required date. A mixed order can use one date or two. Switching back restores the dates already entered.

[![Dates that match the work before and after](images/a2-timing.png)](images/a2-timing.png)

</details>

<details>
<summary><strong>A3 · Planning time by source</strong></summary>

Look at the Combination card before continuing.

Recycled and new furniture have separate planning estimates. The example uses the existing provisional policy. A suggested date does not confirm delivery.

[![Planning time by source before and after](images/a3-lead-times.png)](images/a3-lead-times.png)

</details>

<details>
<summary><strong>A4 · Who can meet the delivery team</strong></summary>

Open **On-site contacts** and expand the alternate contact.

The primary contact appears first. The optional contact stays available. Under Classification, the budget question distinguishes available funds from spending authority.

[![Who can meet the delivery team before and after](images/a4-contacts.png)](images/a4-contacts.png)

</details>

<details>
<summary><strong>A5 · Units and styles in the warehouse</strong></summary>

Choose **Recycle**. Add four black mesh task chairs and two rectangular meeting tables from inventory.

The warehouse list counts six units across two styles. This example uses two recycled styles. In the mixed example below, new tables stay out of the warehouse count.

[![Units and styles in the warehouse before and after](images/a5-warehouse.png)](images/a5-warehouse.png)

</details>

<details>
<summary><strong>A6 · File size and purpose</strong></summary>

Go to **Attachments**. Add a photo and a floor plan and assign their purposes.

The upload control shows the size limit once. The storage note stays below it. Each file keeps its original name and purpose through Review and the receipt.

[![File size and purpose before and after](images/a6-upload.png)](images/a6-upload.png)

</details>

<details>
<summary><strong>A7 · A line for each request</strong></summary>

Review four recycled chairs for 25 January and two new tables for 22 March 2027.

Each line groups the item, quantity, source and date. Edit before submitting. The receipt preserves the submitted values.

[![A line for each request before and after](images/a7-review.png)](images/a7-review.png)

</details>


## B. Handle a work order

Use the submitted request and the separate `/frc.html` staff entry for B1–B3. Use independent test records for each sharing path. B12 and B13 use optional fulfilment samples loaded by the browser checks, so a new browser may not list them.

<details>
<summary><strong>B1 · A complete mixed proposal</strong></summary>

Open the mixed request in the furniture workspace. Start review, assign the request and try preparing the proposal without the new-item estimate.

The previous proposal omitted both tables. The coordinator now has to cover both lines. In this demo, two tables at CAD 420 plus CAD 40 delivery each give a CAD 920 estimate. The four recycled chairs remain free.

[![A complete mixed proposal before and after](images/b1-proposal.png)](images/b1-proposal.png)

</details>

<details>
<summary><strong>B2 · What each file is for</strong></summary>

Open the submitted request as the coordinator. Find `IMG_0042.jpg` and `A-201.pdf`.

Room photo and Floor plan appear beside the original names, with preview and download. The purpose follows the file ID even when names repeat.

[![What each file is for before and after](images/b2-files.png)](images/b2-files.png)

</details>

<details>
<summary><strong>B3 · Assign or ask a question</strong></summary>

Start review on a received request. Open **Ask for more information**, type a question, close it and reopen it.

Assignment is immediately available. Asking a question is optional. An unsent question survives closing the section.

[![Assign or ask a question before and after](images/b3-assignment.png)](images/b3-assignment.png)

</details>

<details>
<summary><strong>B4 · What needs a reply</strong></summary>

Open **PR-2026-1038**, then **Reply in Messages**. Compare **PR-2026-1060**.

1038 shows the workstation and layout question before the right drawer opens. 1060 offers the incoming notice for reading without asking for a reply.

[![What needs a reply before and after](images/b4-question.png)](images/b4-question.png)

</details>

<details>
<summary><strong>B5 · Who acts next</strong></summary>

Open **PR-2026-1027** while it awaits the client. Compare a request that needs a CMAC response.

The handler and the next person are distinct. The status explains the client decision without repeating their name as an instruction.

[![Who acts next before and after](images/b5-responsibility.png)](images/b5-responsibility.png)

</details>

<details>
<summary><strong>B6 · Estimate and formal cost</strong></summary>

Inspect **Costed** on **PR-2026-1027**. Open the sources and history.

The proposal shows its CAD 7,280 estimate once. The formal cost and tax record retain their own status. No approval or payment is inferred.

[![Estimate and formal cost before and after](images/b6-costs.png)](images/b6-costs.png)

</details>

<details>
<summary><strong>B7 · A no-charge proposal</strong></summary>

Open the recipient view for the four recycled chairs. Inspect dimensions and condition.

The free status is stated once. Photos and measurements remain prominent. A missing image keeps its labelled frame.

[![A no-charge proposal before and after](images/b7-recycle.png)](images/b7-recycle.png)

</details>

<details>
<summary><strong>B8 · What the client can see</strong></summary>

Share the recycled proposal with Alex. Include a question about the 650 mm chair and inspect the recipient view.

The recipient view shows the proposal and the message addressed to the client. Internal matching notes and request attachments stay with the team.

[![What the client can see before and after](images/b8-sharing.png)](images/b8-sharing.png)

</details>

<details>
<summary><strong>B9 · An outbox entry still needs a sender</strong></summary>

Open **PR-2026-1016**, select a recipient, save the proposal to the outbox and return to the request.

The status gives CMAC the follow-up and a **View outbox** action. The entry preserves the recipients and proposal. Saving it sends no email.

[![An outbox entry still needs a sender before and after](images/b9-outbox.png)](images/b9-outbox.png)

</details>

<details>
<summary><strong>B10 · Two recipients for one version</strong></summary>

On a fresh **PR-2026-1027**, create links for Alex and Cameron. Inspect each email preview separately.

The current version shows two active links with separate preview, copy and revoke controls. One decision closes the other response link for that version.

[![Two recipients for one version before and after](images/b10-links.png)](images/b10-links.png)

</details>

<details>
<summary><strong>B11 · The reason for a revision</strong></summary>

Ask for changes as the recipient. Explain that the opening is 630 mm. Return to CMAC and open **View client feedback**.

The comment is tied to the proposal version. The coordinator can use the exact measurement when revising the proposal.

[![The reason for a revision before and after](images/b11-feedback.png)](images/b11-feedback.png)

</details>

<details>
<summary><strong>B12 · Step six and its evidence</strong></summary>

Open **CMAC-2026-2102**. Inspect **Reported**, then return to **Verified**.

The current milestone stays marked when viewing history. A delivery report can reach step six while verification is still missing.

[![Step six and its evidence before and after](images/b12-verification.png)](images/b12-verification.png)

</details>

<details>
<summary><strong>B13 · A damaged chair</strong></summary>

Inspect **CMAC-2026-2105** and the receiving record.

The status separates three accepted chairs from one damaged chair and puts follow-up with the coordinator. There is no prompt to confirm the same delivery again.

[![A damaged chair before and after](images/b13-damage.png)](images/b13-damage.png)

</details>


## C. Use the workspace

Use the same sample account for Dashboard, My Requests, Help and sign-in. Check the compact view with a phone-width viewport.

<details>
<summary><strong>C1 · What the period changes</strong></summary>

Change **Closed period** between this week and this month. Try each workload link.

The period applies only to Closed. Active, attention and draft totals still describe current work. Chart data remains available.

[![What the period changes before and after](images/c1-workload.png)](images/c1-workload.png)

</details>

<details>
<summary><strong>C2 · A shorter request row</strong></summary>

Find **PR-2026-1027** in My Requests. Compare the desktop row and phone card.

The desktop row keeps the people with the request and the action with the stage. The phone card keeps the short summary, with the instruction inside the work order.

[![A shorter request row before and after](images/c2-list.png)](images/c2-list.png)

</details>

<details>
<summary><strong>C3 · Actions and events</strong></summary>

Compare **Needs your attention** and **Recent activity**. Open a question from the task list.

Tasks lead with an action. Activity leads with the event. The reference still opens the correct work order.

[![Actions and events before and after](images/c3-attention.png)](images/c3-attention.png)

</details>

<details>
<summary><strong>C4 · Recover from an empty search</strong></summary>

Search My Requests for `unfindable-q98` and choose **Clear search and filters**.

An empty result has one recovery action. Clearing it restores the list. Drafts remain available and match counts remain available to assistive technology.

[![Recover from an empty search before and after](images/c4-recovery.png)](images/c4-recovery.png)

</details>

<details>
<summary><strong>C5 · Answer one question at a time</strong></summary>

Open **Get help** and expand **How do I count workstations?**

The answer counts affected work positions. Several furniture pieces can belong to one position. Other answers stay folded.

[![Answer one question at a time before and after](images/c5-help.png)](images/c5-help.png)

</details>

<details>
<summary><strong>C6 · First visit and return</strong></summary>

Continue as Kevin, open PRISM Requests, then skip or complete the tour and return.

Sign-in identifies the sample account. The launch page explains the task and the first visit points to specific controls. Returning users can resume work.

[![First visit and return before and after](images/c6-sign-in.png)](images/c6-sign-in.png)

</details>

[Back to the three journeys](#furniture-requests-from-intake-to-client-feedback) · [Test results](TESTS.md)
