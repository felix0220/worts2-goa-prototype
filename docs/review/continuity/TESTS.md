# Verification · Product revision

[Paired screens](SCREENS.md) · [Review tasks](README.md)

## How to repeat

Run `npm ci`, `npm run browser:install` and `npm test`. The test runner starts an isolated preview and writes a new timestamped report to ignored `test-results/`. Use a fresh browser context for manual checks. No existing browser profile, study or production environment is required.

The unchanged baseline passed before the work started. The revised product passed the local suite in Chromium, with 367 PASS lines across the scripts. Some assertions run at multiple widths. This number counts reported checks, not unique features or user tests. Check the PR's **verify** job for the independent Linux run.

| Area | Local result |
| --- | --- |
| Source and policy | Passed syntax, static references, date and status policy cases. A requested date alone does not produce a late delivery warning. |
| Entry and queues | Passed first visit, optional tour, deep links, drafts, floor search, filtered recovery, reading an update and returning to a previously expanded result. |
| Filing | Passed recycled and mixed paths, quantity limits, timing, changing one date, keyboard and scroll behaviour, manual Checklist scrolling, file purpose, failed replacement, recovery and submission. |
| Post Request | Passed requester, staff and recipient flows including information requests, replies, preserved files, proposal preparation and recipient scope, delivery issues, evidence and closed records. |
| Widths | Passed chair switching, two openings, equality, decimal difference, invalid input, explicit text sharing and legacy selections. The only shared measurements are the lines the requester inserts. |
| Responsive checks | Core continuity scenarios passed at 1440, 390 and 320 CSS px. Selected checks covered phone touch emulation, low height, keyboard and dark mode. A separate long-text measurement exercise covered 1440, 1072, 768, 568, 390 and 320 px. |

## Opening a record made on main

In a separate same-origin exercise, the unmodified base version saved a mixed draft with two different files both named `Room.pdf`. A second browser context submitted the same scenario. Each context reloaded the same address with the new product files. The original draft reopened at Attachments, and the submitted order reopened at its detail view.

Both comparisons preserved the native records, coordination records, file keys and binary digests. Both files remained distinct. The editable draft retained each purpose by file ID. This exercise used disposable profiles and did not inspect participant data.

## What the tests protect

The revision replaces three earlier expectations. Signing in no longer needs the PRISM home button. A question and reply use one column even on desktop. The detailed next action is inside the expanded desktop row. The tests check the replacement behaviour and still verify access to the original information.

Four deliberate errors in isolated copies confirmed that the new checks detect real regressions.

| Temporary error | Failing observation |
| --- | --- |
| Reverse the width subtraction | An opening 0.1 mm wider was no longer reported as wider. |
| Split Floor 3 into unrelated search terms | A Floor 7 order matched a number in the reference. |
| Share the requester and staff read marker | Reading the question incorrectly cleared the staff's unread reply at the same timestamp. |
| Defer the first work order replacement | An immediate Tender selection and Messages dialog disappeared on the next frame. |

All four errors are absent from the product branch. No generated test directory, live browser data, study page or deployment configuration is part of this change. Screenshots show demo data. These checks do not cover physical devices, real client communication, production identity, fit assessment or user acceptance.
