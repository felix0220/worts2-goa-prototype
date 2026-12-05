# Working together

You can contribute through feedback, design review or a coding agent. You do not have to edit code yourself.

## 1. Describe the change

Use [Report a problem](https://github.com/felix0220/worts2-goa-prototype/issues/new?template=problem.yml) or [Suggest an improvement](https://github.com/felix0220/worts2-goa-prototype/issues/new?template=idea.yml). Explain the page, what you tried, what happened and what you expected. Screenshots help. Do not upload private data, participant details, access tokens, transcripts or paid skills.

You need a GitHub account to post. Because the repository is public, an invitation is not needed to read the code or leave feedback. A public Issue is a discussion, not an automatic instruction to a coding agent.

## 2. Let an agent do the setup and editing

Give your agent the repository URL and one concrete task. It should read [AGENTS.md](AGENTS.md), [PRD](docs/PRD.md), [Design](docs/DESIGN.md) and [Architecture](docs/ARCHITECTURE.md), inspect the working copy, preserve existing changes and use a task branch.

| Your route | What the agent does | What you do |
| --- | --- | --- |
| Local coding agent | Gets a working copy once, installs tools, starts a local preview and edits the files. Reuses that working copy for later tasks. | Describe the task and open the preview. No ZIP download or manual file moving. |
| Cloud coding agent | Gets the code and installs dependencies in its cloud environment. | Select this repository and authorise the connection. No project installation on your laptop. |

A pasted link alone does not give an agent write access. Existing collaborators can push a task branch here after accepting their invitation. Others can fork the public repository, work on a branch in that copy and open a PR back here. A cloud integration may also need permission to access this repository.

## How to accept a pull request

1. Open [Pull requests](https://github.com/felix0220/worts2-goa-prototype/pulls) and select the proposal. Check that its destination is the team repository’s `main` branch.
2. Read the issue and the before/after comparison under **Conversation**. Try the specific task in the author’s preview. Open **Files changed** to see its scope and **Checks** to see whether the latest version passed.
3. To ask for revisions, use **Files changed → Review changes → Request changes → Submit review**. Describe the outcome you need. The teammate updates the same branch and PR.
4. To accept a teammate’s proposal, use **Files changed → Review changes → Approve → Submit review**. A PR created by your agent under your GitHub account counts as your own. GitHub requires someone else for a formal approving review of your own PR.
5. When ready to include the work in main, return to **Conversation → Merge pull request → Confirm merge**. Check for the **Merged** badge and the checks on main. To decline the proposal, explain why and choose **Close pull request**.
6. For the next change, sync main, create a new task branch and link the new issue. Send further revisions to an open PR on its existing branch.

For the full beginner guide, download [the HTML walkthrough](docs/team-guide.html) using **Download raw file** and open it in your browser. Under **Your first pull request**, trace the team's [actual first PR](https://github.com/felix0220/worts2-goa-prototype/pull/1), then practice the review process above. [GitHub review instructions](https://docs.github.com/en/pull-requests/how-tos/review-pull-requests/approving-a-pull-request-with-required-reviews) · [GitHub merge instructions](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/merging-a-pull-request)

## Keep feedback on the same proposal

A **pull request (PR)** is a proposed change, not a deployment. Start it as a Draft while work is incomplete. Include what changed, why, relevant checks and useful before/after screenshots or an accessible preview. A teammate's `localhost` address works only on their own computer.

Keep feedback and follow-up changes in the same PR. Ask your agent to read comments and revise it; comments do not run an agent unless a separate integration has been set up.

Fuyang may ask for revisions, close the PR without using it, or approve a merge. Contributors should not merge their own proposal or publish the product without the owner's instruction. `CODEOWNERS` routes reviews; it does not itself enforce approval. Check actual repository rules before claiming enforcement.

## Run and check the prototype

**This section is for your coding agent.** You can ask it to handle all of these steps.

Prerequisite: Node.js **20 or newer**, including npm. From the repository root:

```sh
npm ci
npm start
```

Open **http://127.0.0.1:8911/**. If the port is occupied, use `npm start -- --port 8912`; do not stop someone else's preview. The server serves `app/` at the same root URLs, so links do not gain an `/app/` prefix.

| Local address | Experience |
| --- | --- |
| `/` or `/requester.html` | Kevin / CMAC: Dashboard, requests, drafts, creation, status, replies and sharing. |
| `/frc.html` | Existing FRC / Furniture Coordinator workspace. |
| `/external.html#<token>` | A task-specific external response. Generate a real demo link through sharing; do not guess a token. |

An external link uses demo data from the same browser origin. It is not a remotely connected client/vendor service.

```sh
npm run browser:install
npm test
```

| Command | What it checks |
| --- | --- |
| `npm run check` | Source syntax and asset references; no browser installation needed. |
| `npm run test:unit` | Source checks and date/status rules. |
| `npm run test:browser` | Creation, lookup, messaging, sharing, fulfilment and interface checks. |
| `npm test` | All of the above, in disposable browser contexts. |

On Linux CI, install Chromium with `npx playwright install --with-deps chromium`. New reports/screenshots go in ignored `test-results/<run>/` directories. Preserve old outputs. Never reset a normal browser profile or use participant data to prepare a change.

The older Python startup remains available as `python3 scripts/serve-legacy.py 8910` for the owner's earlier workflow; Node is the normal team route. `private: true` in `package.json` prevents accidental publication to npm; GitHub repository visibility is a separate setting.
