# Verification for the 26 changes

[Open the screenshot index](README.md) · [Read the new regression tests](../../../tests/check-information.cjs) · [Run the suite](../../../CONTRIBUTING.md#run-and-check-the-prototype)

**Local result · Passed on product commit `2d7d494`.** The separate GitHub Actions result is available in the pull request under **Checks**. The evidence commit changes only this review folder.

| Check | Result | What was exercised |
| --- | --- | --- |
| `npm run check` | Passed | Syntax and asset references for 32 scripts, plus policy JSON. |
| `npm test` | Exit 0 | 334 passing output lines across 330 distinct labels. Some checks run on more than one device. Full output below. |
| A · Intake | Passed | Recycle and Combination, single and split dates, mixed quantities, same-name attachments distinguished by ID, recovery after a failed read, Review and a read-only receipt. |
| B · Coordination | Passed | Two requested lines reach staff. An incomplete estimate is blocked. Correcting quantity immediately before submission uses the final quantity once. The estimate covers new items and their delivery only. |
| B · Handoffs | Passed | Incoming notices on 1060 and 1027, a reply on 1038, two recipients, local outbox, client feedback, expired links, withholding internal notes and request files, receiving damage and all eight milestones. |
| C · Workspace | Passed | Dashboard jump targets, My Requests filters and paging, keyboard focus, global search close and Escape, draft recovery and a return from Messages. |
| Checklist | Passed | In both request types, scrolling after entering quantity reaches Timing. Manual scroll, follow resumption and completed-item collapse still work. The two implementation blocks and two dedicated style blocks match `0a03b93` byte for byte. |
| Slow connection | Passed | The CMAC receiving form opened and evidence saved and restored under simulated 3G. |

## Existing data across a version change

Two extra checks used separate disposable Chromium profiles and the same local address before and after a server switch. Both started on `0a03b93` with four recycled chairs, two new tables, a sample photo and a sample PDF. One stopped at a saved draft and the other at the submitted receipt. Each then loaded `2d7d494` on the original address.

| Reopened | What stayed identical | What the reviewer could do |
| --- | --- | --- |
| Draft | Raw requester and handoff stores, two IndexedDB file keys, lengths and byte digests | See both file purposes, download `IMG_0042.jpg` and `A-201.pdf` and compare both files byte for byte with the fixtures. |
| Submitted receipt | The same two stores, receipt data and both stored files | Read the chair and table lines and download both original files with unchanged names and bytes. |

These checks used only demo records. The official GOA bundle, GOA stylesheet, timing policy and status policy are unchanged. No archive of user data, participant results, local acceptance pages or Self-guided code is included.

## Visual coverage and limits

The local acceptance run captured 121 states per configuration. The seven configurations were light mode at 320, 390, 768, 1024 and 1440 px and dark mode at 390 and 1440 px. Touch was emulated at 320, 390 and 768 px. The automated layout checks flagged no page or workspace overflow or visible text clipping in those 847 captures. A further 54 mixed-order and milestone views were spot-checked after the final corrections.

The review folder contains 26 focused pairs from the accepted iteration plus three desktop and three phone comparisons with the GitHub base. Screenshots use the same demo scenarios and a fixed clock. Crops follow the relevant section. The proposal and recipient comparisons use a taller viewport to show all lines. Comparison labels are outside the captured interface.

The suite ran locally with Node 24.14.1 and Playwright 1.62.1 in isolated Chromium contexts. Some optional network fonts fell back to system fonts. Physical devices, other engines, live submissions and real email delivery were outside this run. These checks establish behaviour in the demo. They do not measure usability with real participants.

<details>
<summary><strong>Full local npm test output</strong></summary>

```text
> worts2-goa-prototype@0.1.0 test
> node scripts/test.cjs

PASS source syntax, static script/style references and policy JSON (32 scripts)
PASS No fixed inactivity threshold is shipped
PASS Requested dates and estimates passing do not create a confirmed-delivery alert
PASS An arrangement flag is not a confirmed delivery date
PASS An attributed past confirmed date produces a seven-day overdue alert
PASS Summary and overdue monitoring accept the same attributed confirmation
PASS Coordinated timing wins without inheriting the original estimate
PASS Original timing wins when top-level coordination timing is absent
PASS Legacy fulfilment timing applies when both higher-priority sources are absent
PASS A coordination estimate preserves the existing confirmed booking
PASS A partial coordination confirmation does not revive a lower-priority confirmation
PASS Empty timing does not withdraw a booking
PASS A native estimate and a legacy confirmed booking coexist
PASS An explicit cancellation supersedes the earlier booking
PASS A cleared native booking does not revive the legacy confirmation
PASS The confirmed date is not overdue on its own day
PASS A future confirmed date is not overdue
PASS Missing attribution leaves a date unconfirmed
PASS Invalid calendar dates are not treated as confirmed dates
PASS Closed orders never generate delivery or inactivity alerts
PASS A configured threshold flags a dated stage entry
PASS A recent reply does not reset stage-entry time
PASS Changing configuration changes monitoring without a source edit
PASS Missing entry history stays unknown instead of inventing a start date
PASS Invalid policy cannot replace the working policy
PASS Case handler remains separate from next action by the client
PASS Coordination status and client responsibility override stale native proposal instructions
PASS A historical client decision names the recorded client without claiming delivery
PASS Last update uses chronological timestamps including UTC offsets
PASS Unknown case assignment remains Not assigned
PASS The requester owns a required reply while the coordinator remains the handler
PASS A matching outbox reply is local-only and gives the shared status no attention flag or next actor
PASS A missing or unrelated outbox reply leaves the clarification open
PASS Local reply detail shows the saved outcome without assigning a delivery actor
PASS Incomplete legacy responsibility stays unknown without inventing a wait or an obligation
PASS Only a locally saved share for the current version sets the local-share outcome
PASS Local proposal instructions use the latest saved recipients for the current version and retain attention
PASS An inherited intake queue is not displayed as a fulfilment assignment
PASS Projection never mutates the saved native or coordination object
PASS Overdue uses the configured Alberta day, not UTC midnight
PASS Default policy is explicitly provisional and has no invented closure periods
PASS A legacy shared Combination date is read without migration
PASS Read-only date projection does not mutate existing data
PASS Explicit split preserves the previously shared required date
PASS Recycled and new dates remain independent
PASS Returning to shared mode restores the original shared date without deleting source dates
PASS A missing source date stays missing and leaves the compatibility date incomplete
PASS Plain Combination starts with one date and still supports two
PASS Explicitly splitting a plain Combination retains both date fields
PASS A move with a layout change asks for one date and no warehouse list
PASS A guided mixed request defaults to separate dates without overwriting saved choices
PASS A typed purchase in plain Combination can reveal split dates
PASS Warehouse and a move request a single date
PASS An all-recycled multi-item request retains one required date
PASS Known recycled plus new sources select the separate-date mode
PASS Invalid dates and leap days are checked strictly
PASS Configured closures move a suggestion to the next open date with its reason
PASS Changing configuration changes the calculation without changing application code
PASS Overlapping closures and configured weekends are skipped
PASS An unconfigured calendar never claims to validate or apply closures
PASS Invalid policy is rejected without replacing the working policy
PASS Proposal estimates and generic arrangement confirmation do not become a confirmed delivery date
PASS Explicit estimated and confirmed dates stay distinct and attributed
PASS An incomplete confirmation remains unconfirmed
PASS Fictional delivery and receipt dates use Alberta civil time across UTC midnight
PASS Recycled receipt, mixed settlement and recorded closure remain distinct
PASS File-only clarification reaches FRC, rejects a stale retry and supports a second question
PASS first visit, five anchors, scroll clipping, repeat entry and replay at 1440
PASS first visit, five anchors, scroll clipping, repeat entry and replay at 390
PASS CMAC opens directly without a role switch controller, Client inbox or iframe
PASS Loading optional examples preserves all existing native and furniture records
PASS Loading examples twice does not overwrite or duplicate any furniture record
PASS Dashboard counts a dated closure from the coordination record
PASS Dashboard shows an unrecorded handler for the fulfilment sample
PASS Receipt detail agrees with Dashboard and distinguishes the CMAC next actor
PASS Current stage leads the page: status panel with next action, eight milestones and eight records
PASS Detail preserves Request Summary
PASS Detail preserves Messages
PASS Detail preserves Activity
PASS Detail preserves Documents and evidence
PASS Timeline opens with the underlying delivery details collapsed
PASS Request submitted does not contain controls for later events
PASS A recorded sourcing decision has no duplicate details panel
PASS The sample proposal names its recorded coordinator
PASS Detail preserves Delivery and receipt
PASS Damage creates an open issue and does not close the request
PASS Actual proof bytes restore and remain downloadable after reload
PASS Restored file has its original bytes
PASS One work-order timeline records receipt and damage with supporting evidence
PASS Request history fits a phone viewport
PASS Opening an issue reveals its details within the recorded event
PASS Vendor opens only a single-purpose external form
PASS External vendor cannot over-report the outstanding replacement quantity
PASS External delivery response returns to the same CMAC work order
PASS Replacement delivery brings accepted quantity to four without double counting
PASS CMAC records resolution but does not invent coordinator closure or payment
PASS Accepted recycled items stay at Verified until a closure is recorded
PASS An unconfirmed handoff stays at pending clearance despite the original Fulfilling stage
PASS Mixed request clearly waits for purchasing authorisation and has no payment confirmation
PASS Purchasing authorisation pending cannot be bypassed by an external delivery link
PASS Invoice receipt remains distinct from payment and shows a dated source
PASS Milestone status announces both the viewed step and the actual current step
PASS Opening a different work order removes the previous milestone announcement
PASS Recorded closure appears in Closed without a second history section
PASS Closed example is read-only and retains closure source
PASS A historical proposal share without a response link has no link controls
PASS The current proposal expands within its own timeline entry
PASS Proposal history attributes the original version to its recorded preparer
PASS Recipient names and emails have separate, spaced lines at 1440
PASS Recipient names and emails have separate, spaced lines at 390
PASS Recipient names and emails have separate, spaced lines at 320
PASS Proposal links require selection from the permitted demo contacts
PASS Selecting a client clears the validation message
PASS The preview icon opens the selected proposal PDF for the chosen recipient
PASS The print document itemizes the proposal without repeating the email message
PASS Print preview uses the same furniture photos as the work order
PASS The client proposal can be printed to PDF before a link exists
PASS The download icon saves a PDF file
PASS The sharing event owns two usable recipient links and one Alberta timestamp
PASS One message and one first-decision rule apply to both recipients
PASS Switching email previews shows the selected recipient only
PASS A mail preview can be collapsed without revoking a link
PASS A revoked proposal needs a new link from CMAC
PASS Reissued proposal assigns the actual recipient and retains the case handler
PASS The direct shortcut focuses the current recipient and explains how to show the local proposal before waiting
PASS My Requests shows Alex as next actor and Joy as handler
PASS FRC shows the current proposal recipient in its existing status without CMAC-specific instructions
PASS Other response forms and previous versions cannot take the client action
PASS External client gets photos and dimensions without internal notes or site contacts
PASS Proposal is addressed to Alex
PASS External changes request requires meaningful feedback
PASS External response receipt persists across reload
PASS External client files return with real downloadable bytes
PASS Client response is attached to the correct proposal and visible in CMAC
PASS Completed external link cannot submit a second response
PASS Changes return the next action to the coordinator
PASS FRC decision history uses the submitted name
PASS Activity credits the respondent
PASS An existing FRC action invalidates a stale CMAC form revision
PASS FRC and CMAC use independent links and sessions with shared work-order updates
PASS A revised proposal shows the coordinator’s matching note on the proposed item
PASS Old proposal link cannot act on a newer version
PASS Shared item cards use the F03 layout and expose only recipient timing
PASS The existing recipient view keeps its original proposal content
PASS A revised proposal uses its own recipient
PASS Multiple active links identify both clients
PASS Selection confirmation does not automatically deliver, pay or close
PASS A decision closes the other link in request history without repeating it in Costed
PASS Confirmation returns the next action to the coordinator
PASS Delivery being arranged agrees with F02 for a future booking
PASS Delivery being arranged agrees with F02 for an overdue booking
PASS Delivery being arranged agrees with F02 for an estimate only
PASS Closed records with stale proposal states show no sharing action
PASS Revoked links cannot submit
PASS Independent external tasks have their own instructions and leave the case action alone
PASS An expired information card loses its action while a concurrent delivery link stays open
PASS Stale saves and edits to closed work orders are rejected
PASS Shared F03 proposal uses the items and evidence for PR-2026-1027
PASS Shared F03 proposal uses the items and evidence for PR-2026-1016
PASS Shared F03 proposal uses the items and evidence for PR-2026-1011
PASS Shared F03 proposal uses the items and evidence for CMAC-2026-2101
PASS Shared F03 proposal uses the items and evidence for CMAC-2026-2102
PASS Shared F03 proposal uses the items and evidence for CMAC-2026-2103
PASS Shared F03 proposal uses the items and evidence for CMAC-2026-2104
PASS Shared F03 proposal uses the items and evidence for CMAC-2026-2105
PASS Shared F03 proposal uses the items and evidence for CMAC-2026-2106
PASS Saving to outbox keeps the approved decision and pairs each name with its address
PASS A saved proposal identifies both recipients and leaves CMAC follow-up actionable
PASS The current outbox preserves both addresses for later follow-up
PASS The saved proposal action fits the 320 px outbox
PASS Reopening the saved proposal retains the original recipients and work order
PASS Saving a proposal locally keeps it in the pending queue without changing the Dashboard count
PASS My Requests agrees with the outbox detail and Dashboard pending queue
PASS Original creation Checklist is present
PASS Checklist restores Room photo with its original filename
PASS Checklist restores Floor plan with its original filename
PASS Review shows IMG_0042.jpg with its saved purpose
PASS Review shows A-201.pdf with its saved purpose
PASS Submitted receipt shows IMG_0042.jpg with its saved purpose
PASS Submitted receipt shows A-201.pdf with its saved purpose
PASS Creation still submits a demo request and produces a read-only receipt
PASS CMAC reply retains the original information-request transition
PASS Reply persists after reopening
PASS Combination scroll selects Timing with quantity still focused
PASS Combination collapses completed furniture details
PASS Combination keeps the manual Checklist scroll position
PASS Combination brings Timing back into view after resuming follow
PASS Recycle scroll selects Timing with quantity still focused
PASS Recycle collapses completed furniture details
PASS Recycle keeps the manual Checklist scroll position
PASS Recycle brings Timing back into view after resuming follow
PASS Reject future actual date without changing the record
PASS Reject invalid calendar date without changing the record
PASS Reject negative quantity without changing the record
PASS Reject fractional quantity without changing the record
PASS Reject excess quantity without changing the record
PASS Reject missing confirmation person without changing the record
PASS Reject missing evidence source without changing the record
PASS File write failure preserves the receiving form and does not save a false receipt
PASS Retry saves the same selected evidence after a file write failure
PASS Pending file recovery is shown as loading, never missing
PASS Evidence does not leak into another work order
PASS Unknown external links expose no form or internal workspace
PASS Expired external links cannot submit
PASS Typed global search returns the matching new work order only
PASS Keyboard can open search and Escape returns to the work order
PASS My Requests search filters to the correct work order
PASS Query result opens its own current stage and details
PASS Screen uses the existing milestone navigation
PASS Print identifies the actual current step even while inspecting a different milestone
PASS Browser PDF output produces a nonempty record document
PASS No page or content overflow at 1440
PASS No page or content overflow at 1024
PASS No page or content overflow at 768
PASS No page or content overflow at 390
PASS Receipt action opens its form with touch
PASS Dark mode retains the fulfilment content
PASS No page or content overflow at 320
PASS Low-height view retains a scrollable workspace
PASS Throttled 3G reaches a working CMAC receipt form
PASS Evidence saves and recovers under throttled 3G
PASS No browser runtime errors
PASS Cards omit next actor and instruction
PASS Cards retain handler, current status and last update
PASS Location is shown once in its own row
PASS Draft cards share the location hierarchy
PASS Title deduplication preserves purpose and unmatched location text
PASS Desktop list retains full next-action context
PASS Desktop and Dashboard timestamp agree
PASS List keeps focus on the same request at 901
PASS List keeps focus on the same request at 900
PASS List keeps focus on the same request at 1280
PASS No page/workspace overflow at 320
PASS No page/workspace overflow at 390
PASS Mobile card has the same title/status/time without next-action detail
PASS No page/workspace overflow at 768
PASS No page/workspace overflow at 1440
PASS Rendering cards and lists does not rewrite saved records
PASS Opened detail retains next actor and complete instruction
PASS Original submitted title is retained
PASS Coordinated detail displays saved native estimate and attributed confirmation
PASS Stored warehouse booking and its overdue alert survive a separate estimate
PASS The open proposal, summary and alert agree after a booking update
PASS Withdrawing a booking clears the date and alert together
PASS Information requests show who acts and one Messages shortcut with its unread marker
PASS Milestones are the only section selector
PASS Reply is in the status area and Files starts collapsed
PASS Files control follows the action at 1440
PASS Recorded check stays inside the tile at 1440
PASS Files control follows the action at 1024
PASS Recorded check stays inside the tile at 1024
PASS Files control follows the action at 768
PASS Recorded check stays inside the tile at 768
PASS Files control follows the action at 390
PASS Recorded check stays inside the tile at 390
PASS Files control follows the action at 320
PASS Recorded check stays inside the tile at 320
PASS Inspecting another milestone preserves the true current step
PASS The inspected milestone has a separate marker from the current step
PASS Message history keeps the original note and the reply shows the full question once
PASS Distinct pending note remains available in request details
PASS Reply opens only Messages and uses the single composer
PASS Files remains available after closing Messages
PASS A second activation collapses the panel
PASS PR-2026-1027 has an unread original message
PASS PR-2026-1027 shows its real incoming message and sender once
PASS PR-2026-1027 marks the opened conversation read
PASS PR-2026-1060 has an unread original message
PASS PR-2026-1060 shows its real incoming message and sender once
PASS PR-2026-1060 marks the opened conversation read
PASS Mirrored question appears once, with its original reference and separate reply
PASS Only a new incoming message or question restores the reminder
PASS Closing Messages while switching work orders keeps the next dialog usable
PASS No interface runtime errors
PASS Desktop shared search, drafts, keyboard focus, filter and sort composition, pagination and clear
PASS 390 px touch search opens the matching work order from both entry points
PASS Exact references lead default search results and respect saved explicit sorting and stage filters
PASS Dashboard titles agree, the current reply opens directly, and saved replies make the old link historical
PASS On mobile a signed-out reply link survives sample sign-in and receipt stays read-only
PASS Only the current proposal notification opens the proposal directly
PASS A proposal link opens the correct proposal after sample sign-in
PASS A coordinator information request opens its question and reply form
PASS Unavailable, malformed and draft-as-request links render only the unavailable state
PASS Messages preview, Escape, keep and discard draft at 1440
PASS Local reply status agrees across detail, My Requests and Dashboard keyboard
PASS Pending filter, question preview, local outbox, unchanged receipt and pending count keyboard
PASS Matching question file, demo response and consistent activity across surfaces
PASS Messages preview, Escape, keep and discard draft at 390
PASS Local reply status agrees across detail, My Requests and Dashboard touch
PASS Pending filter, question preview, local outbox, unchanged receipt and pending count touch
PASS Matching question file, demo response and consistent activity across surfaces
PASS Messages preview, Escape, keep and discard draft at 320
PASS Local reply status agrees across detail, My Requests and Dashboard touch
PASS Pending filter, question preview, local outbox, unchanged receipt and pending count touch
PASS Matching question file, demo response and consistent activity across surfaces
PASS Closed period does not change the other three metrics
PASS All four metric buttons move keyboard focus to their destination
PASS Global search finds requests and drafts. Close and Escape both dismiss it
PASS A sourcing conflict appears once. The receipt and coordination record retain both original values
PASS One reset restores the list and clears the empty search
PASS Dark theme, account, accessible help and replay work together
PASS Returning after sign-out retains the chosen theme without forcing the tour
PASS At 320 px each category count is fully inside its touch target
PASS Labels fit the expanded tablet specifications
PASS Touch selection retains four chairs and two recycled tables as two separate rows
PASS With planning policy unavailable, a manually entered date remains usable without invented guidance
PASS A pre-grid receipt projects the typed purchase without changing the files or original object
PASS Identical names are resolved by attachment id, with no fabricated purpose for unknown ids
PASS An equal grand total cannot substitute a wrong source or furniture type
PASS Incomplete quantities do not create a purchase
PASS New items require a positive amount and valid optional measurements. Free delivery is explicit
PASS Unknown amounts stay unknown. Recycled furniture stays free, including old estimates
PASS One issue reconciles three accepted and one damaged. Conflicting receipts do not infer a count
PASS Only actionable links from this proposal count. Missing expiry returns action to CMAC
PASS Changing the date mode restores both source-specific dates
PASS Two identically named attachments are distinct
PASS An oversize attachment cannot displace an existing file
PASS A transient read failure and retry target one specific attachment, preserving the other
PASS Saved draft restores both file purposes by id
PASS Review and read-only receipt retain both purposes
PASS FRC receives the two original byte sequences and two requested lines, with different dates
PASS At 320 px the assignment and open question stay inside the decision panel
PASS Opening and closing the question preserves unsent text
PASS A missing estimate cannot publish a partial proposal
PASS Above-stock quantity cannot advance the request
PASS Immediate submission after a stock correction uses the last quantity exactly once
PASS CMAC sees the item notes and the estimate covers only the two purchased items
PASS Recipient snapshots omit both internal notes, source attachments and their names
PASS External view preserves the recipient message and furniture, with no private text
PASS Go to response moves focus to the decision heading
PASS A change request cannot be submitted without an explanation
PASS The recipient, CMAC and FRC see one timestamp for the same feedback including the Alberta zone
PASS CMAC and the coordinator receive the actual feedback, keeping the prior values for revision
PASS No runtime errors in the requester, staff and recipient pages
Verification complete: test-results/2026-12-29T01-53-45-772Z
```

</details>
