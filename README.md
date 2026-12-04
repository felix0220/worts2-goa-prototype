# WORTS 2 · GOA furniture prototype

A runnable furniture-request and coordination prototype for Team DART. It uses the official Government of Alberta design-system component bundle retained in this project. This is a demonstration, with sample accounts and local browser storage.

## Run it

Prerequisite: **Node.js 20 or newer**, including npm. A coding agent can help install the prerequisite and run these commands.

```sh
npm ci
npm start
```

Open **http://127.0.0.1:8911/**. If that port is already occupied, use `npm start -- --port 8912`. Do not stop another person's running preview.

| Entry | Experience |
| --- | --- |
| `/` or `/requester.html` | Kevin / CMAC: Dashboard, My Requests, drafts, creation, status, replies and sharing |
| `/frc.html` | FRC / Furniture Coordinator review and proposal workspace |
| `/external.html#<token>` | A task-specific external proposal or response link created in the demo |

The external page needs a real **demo-generated token**, not a guessed example. It uses the same browser-origin demo state; it is not a remotely connected client/vendor service.

## Verify a change

```sh
npm run browser:install
npm test
```

`npm test` checks source syntax/assets, date/status policies, then starts an isolated temporary preview and runs the existing creation, lookup, messaging, sharing and fulfilment browser regression. It also checks the latest card hierarchy. It does not open your normal browser profile or reuse your saved participant data.

- `npm run check`: source syntax and asset references; no browser installation needed.
- `npm run test:unit`: source checks and date/status policy cases.
- `npm run test:browser`: workflows and interface smoke checks.
- New reports/screenshots are written under ignored `test-results/<run>/` directories. Previous outputs are not replaced.
- If Chromium is missing, run `npm run browser:install`. On Linux CI, use `npx playwright install --with-deps chromium`.

## Start collaborating

1. Accept the repository invitation using your own GitHub account.
2. Give the repository URL and a concrete task to your coding agent.
3. **Local route:** let the agent clone once, run `npm ci` and start the app. Later tasks reuse that checkout.
4. **Cloud route:** connect GitHub in a supported cloud agent and select this repository. The agent gets the code and installs dependencies in its cloud environment; you do not need to download a ZIP or install the project on your laptop.
5. Work on a task branch and open a Draft PR. Keep screenshots, review comments and further updates in that same PR.
6. Fuyang reviews the completed change before merge. Production publication is a separate instruction.

Read [AGENTS.md](AGENTS.md), [PRD.md](PRD.md), [DESIGN.md](DESIGN.md), [ARCHITECTURE.md](ARCHITECTURE.md) and [CONTRIBUTING.md](CONTRIBUTING.md) before editing. They contain the project contract, so contributors do not need the original chat history.

## Data and current scope

This repository starts from the **3 December 2026 local F-01/F-02 snapshot, including the later card simplification and location deduplication**. It is not a claim that those changes are on the public site. Existing historical acceptance results remain with the owner's original local project; new verification is reproducible with the commands above.

- GOA components, the existing Checklist follow/collapse behaviour, eight milestone records and original submitted snapshots are retained.
- Recycled warehouse furniture is no-charge. Mixed/new-item costs remain separately attributed.
- Required, estimated and confirmed dates are distinct. Timing and inactivity rules are configured in `timing-policy.json` and `status-policy.json`. No inactivity day threshold is invented.
- Cards show identification, status, location, handler and update time. Detailed next action/actor remains in the opened request and desktop table.
- Demo submission creates a local Submitted record and receipt; it does not send a request to a live FRC service. Demo sign-in is not production authentication.
- Browser-entered work orders, drafts and attachment bytes are stored locally in localStorage/IndexedDB, **not synchronized through GitHub**. Another origin, port, browser or computer starts its own demo state. Never reset an existing profile to prepare a change.
- No production deployment or Self-guided study project is configured by this repository bootstrap. GitHub preview deployments and enforced owner approval require separate account/integration setup.

## Useful first task for an agent

> Read the project documents. Inspect the current checkout and preserve uncommitted changes. Create a branch for [task], make only that change, run relevant checks, attach before/after screenshots to a Draft PR, and leave main and production unchanged until the owner approves.

Upstream component attribution is recorded in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
