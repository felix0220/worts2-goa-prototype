# PRISM self-guided study

The [GOA prototype](https://worts2-furniture-prototype.vercel.app/) includes a [public self-guided preview](https://worts2-furniture-prototype.vercel.app/study/). The research workspace and the separately configured response-collecting pilot run locally. The public four-task preview is separate from the two local pilot examples.

## Start here for development

Use a full Git clone of this repository with Node.js 24 or newer. The study reads the committed prototype at `7e8e183` from Git. A downloaded ZIP lacks that history. From the repository root, run the following command.

```sh
npm --prefix self-guided run preview
```

Open [the four-task preview](http://127.0.0.1:8933/study/). Edit the title, starting route and completion check for each task in [preview/tasks.js](preview/tasks.js). Restart the preview to rebuild. The shared flow handles progress, skip, completion and required feedback.

Run `npm --prefix self-guided start` separately for the [two-task pilot preview](http://127.0.0.1:8931/s/pilot?preview=1) and [simulated reports](http://127.0.0.1:8932/demo). Keep all responses and reports out of Git. Other commands below assume the `self-guided/` folder.

## Public preview

Choose **Self-guided study** on the sign-in screen or PRISM home. Run `npm run preview` to open the same flow locally at [/study/](http://127.0.0.1:8933/study/). Use fictional data only. Each attempt gets a fresh in-memory workspace. The public build excludes the recorder, API client, stored responses and team dashboard. It discards answers and blocks personal file uploads.

| Task | Starting point | Provisional completion check |
| --- | --- | --- |
| 01 | Existing draft, Review & Submit | The draft's simulated submission receipt appears |
| 02 | Dashboard | A request's status is displayed. Understanding requires separate review |
| 03 | Request awaiting information | A reply is saved to the local outbox. Delivery is unverified |
| 04 | Existing proposal | A new active sharing link appears. Client approval is separate |

These checks demonstrate transitions only. For each new task, use a unique key and a start route in [preview/tasks.js](preview/tasks.js), then exercise both the action and a near miss in [preview/check.mjs](preview/check.mjs).

The 30 December 2026 release combines the original WORTS 2 app at `7e8e183` with a preview built here. The main project is manually deployed. Publishing the product's plain `app/` directory again would remove this entry. The previous independent self-guided site is a separate deployment.

For a subsequent combined release, check the current product and GitHub revision first. The builder uses the pinned revision in `catalog.mjs`. Recheck the entry selectors, sample data and task flow before advancing that pin. Run `npm run build:preview` in this source folder to create a fresh static directory under `test-results/`. Use only the printed directory as the upload root. Never upload this whole folder, the local runtime archive or the research database.

The public build adds a single script reference to the served copy of `requester.html`. The remaining original product files are unchanged. The builder fails if the script insertion point changes. Verify the combined site with `node preview/check.mjs <new-evidence-directory> <site-origin>` from this folder. For a local regression run, put the combined build in the matching isolated product checkout's `app/` and run its `npm run check` and `npm test` as well.

## Researcher walkthrough

Open [Simulated results](http://127.0.0.1:8932/demo) on the team server. The eight fictional sessions and their comments are generated from `team/examples.mjs` without reading or changing saved responses. Choose a task and session to see selected actions, screen changes, elapsed times and answers. P01 opens a different order before finding the target, P03 gets stuck and P08 reaches the second target without submitting its feedback. The session filter applies to the list. CSV and JSON cover all sessions in the selected study and mark simulated output.

Choose **Run a rehearsal**, enter a fictional name and responsibility, complete the two tasks and select **Send sample report**. Rehearsals are loopback-only and separate from the eight examples. The last eight rehearsal reports stay in process memory for up to 30 minutes or until restart. Reopen the demo to refresh.

In the local pilot, participants enter their name and GOA responsibilities before starting. This is self-identification without password verification. The team workspace shows a report for every submitted session under **Results → View report**. Print or save a PDF there. Reports use the saved response and never email it. Existing anonymous sessions remain anonymous.

## Run locally

Double-click `start-study.command` in the source folder, or run `npm start` there using Node.js 24 or newer. Leave the process running. A local restart reopens the same database. No npm packages are needed at runtime.

- [Team workspace](http://127.0.0.1:8932/) lets you configure studies, copy links, pause entry, review sessions and export CSV or JSON.
- [Preview](http://127.0.0.1:8931/s/pilot?preview=1) runs the sample flow without saving a response.
- [Participant pilot](http://127.0.0.1:8931/s/pilot) records a response after agreement. Anyone on this Mac who can access the team port can see results. These local URLs do not work from another device.

## Create a study

1. Choose **New study** for a blank task list or **Edit as new study** for a copy. Each saved study gets a new link. Earlier responses stay with the earlier instructions.
2. Select up to eight tasks. Edit their instructions, order and written follow-up. Keep each target aligned with the task. If you want to test a different goal, choose **Open exploration** or add a new observed event in the source.
3. Set the last question and create a link. Use **Preview** first. Check every action with sample data. Open the participant link in a separate tab when you want to exercise collection.
4. Open **Results** and refresh to see the latest saved paths and answers. Select a session to inspect it. CSV has one row per attempted task. The final comment repeats across the rows for that session. JSON includes the study, paths in milliseconds and event labels.
5. **Pause new sessions** blocks new participants. Anyone who already saved progress can still submit.

### Task catalogue

| Template | Starting screen | Observable target |
| --- | --- | --- |
| Find a work order | Dashboard | PR-2026-1060 opens |
| Read a conversation | Work order 1038 | Messages opens for PR-2026-1038 |
| Resume a draft | Dashboard | DRAFT-2026-002 opens |
| Preview an attachment | Work order 1038 | The text preview opens in Messages |
| Save an outbox reply | Work order 1038 | A simulated reply appears in the outbox |
| Open exploration | Dashboard, My Requests or work order 1038 | Self-report only |

For a guided task, reaching the target automatically shows a checkmark and the next step. Seeing a work order in search results does not count. Opening it through search, the dashboard or My Requests does. Each attempt requires an ease rating and confidence rating from 1–5 and a short answer. Closing the dialog returns to the workspace with a Give feedback button. Skipped and blocked tasks use different prompts. The final overall comment is optional. The task bar keeps the next step available. Only open exploration asks participants to judge completion.

Each task starts in a fresh copy of Kevin’s demo workspace. Demo sign-in and the first-use tour are bypassed. Work from one task does not carry into the next. Uploads are disabled. Outbox actions never send messages.

## Interpret the evidence

- A target hit means the configured UI state was observed at least once. Reading comprehension, answer quality and task suitability still require interpretation. Guided tasks use the automatic outcome. Earlier self-reports are preserved and the dashboard flags differences in those records. The CSV outcome column replaces self_report.
- Sessions can include repeat visitors. Names and responsibilities are self-reported and are included in local results and exports. Unfinished attempts are visible, with their last update, even if the browser closed. A pause, browser crash and voluntary departure may look alike.
- Each first hit counts immediately even if the participant leaves before continuing. The denominator also includes skips and unsuccessful attempts. Attempts with a load error or a truncated path and no observed target are inconclusive. Open exploration has no automatic target. Mean ease uses only submitted ratings, from 1 (very difficult) to 5 (very easy). The median time is for observed successes only. A pending review after the goal counts as a hit and does not contribute a rating.
- Automatic timing runs from the first prototype screen to the first target hit. A skip or exploration ends at the review the participant submits. Time away from the tab is included. Refreshing restores synced or tab-cached progress, restarts the current prototype and resumes timing at the last recorded event. Unsubmitted comments may be lost on refresh.
- Only selected actions and screens are tracked. There is no video, audio, screenshot capture, keystroke logging or collection of prototype field values. Timing includes leaving and returning to the tab. Explicit study answers may contain personal information if a participant volunteers it.
- A request is made at the start, at task transitions, after short batches of events and on final submission. The current tab keeps an unsynced copy until acknowledgement. Closing while offline can lose unsynced changes. The path is capped at 400 events per task. A guided task reserves its final slot for the target.
- SQLite stores the study definitions and responses in `data/study.sqlite` (or `STUDY_DATA`). Keep the directory, its WAL files and exports private. No automatic deletion schedule is set. Agree on access, retention, consent text and hosting with the team before collecting client responses.

## Implementation and verification

`catalog.mjs` holds the task library, approved event names and product revision. `product.mjs` reads the committed WORTS 2 runtime at `7e8e183` from this repository’s `app/` history into memory. Only the served copy gains a study adapter and omits external font requests. GOA's fallback fonts apply. The original product and previous self-guided export stay unchanged.

`public/targets.js` pairs each goal with confirmation text. `public/guidance.js` observes rendered state and handles task transitions. `public/frame.js` adds selected click events for local sessions only. To add a new feature, define a safe event code, observe its resulting state, add the corresponding task, then test both a correct and an incorrect path. Avoid sending DOM text, user input or raw URLs. The server recomputes hits from the submitted allowlisted events. These are client-side observations, not independent proof of authenticity. The pinned product must match the study revision.

In the source folder, `npm run check` checks syntax and `npm test` uses the parent project’s Playwright installation and disposable Chromium profiles. Test databases and screenshots live under `test-results/` and never feed the study. Tests cover the six templates, preview, separation of studies, partial sessions, network failure, persistence, access boundaries and exports.

## Moving the local research framework

Run `npm run bundle` in the source directory. The generated archive includes the runtime, pinned prototype, notices and default pilot. It excludes the local database, custom studies, exported responses and test output. Recreate the desired study on the destination host. The source-only launcher, bundler and automated tests are not needed there.

Extract the archive on a persistent Node.js 24+ host and run `npm start` from the extracted directory. The default listener addresses are loopback only. For a future deployment set `STUDY_ORIGIN` to the participant HTTPS origin without a trailing slash and `STUDY_DATA` to a private persistent directory. Proxy only port 8931 and preserve the public Host and Origin. Use a dedicated origin. Keep port 8932 private, for example behind an authenticated tunnel to the host. Do not publish the database or serve the project as a static folder.

The data-collecting pilot has no identity provider, public rate limiting, managed backups or verified external deployment. Before collecting client feedback, confirm the host and data arrangements, protect access, disable the sample link if unused and run a separate-device rehearsal on the actual URL. Anyone with an active participant link can use it repeatedly.
