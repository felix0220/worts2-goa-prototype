# WORTS 2 · Furniture coordination prototype

**Start here. You do not need to write code to help improve this prototype.**

A Team DART demo for requesting furniture, tracking work orders and coordinating proposals, built with the official Government of Alberta design-system components.

## Interactive walkthrough

[Download the HTML guide](https://github.com/felix0220/worts2-goa-prototype/raw/refs/heads/main/docs/team-guide.html), then open the downloaded file in your browser. Choose a local or cloud agent, click through seven steps, and try the review decisions. It runs offline; its buttons only simulate the process.

To learn how the prototype works, open **Inside WORTS 2** in the guide. Follow four recycled chairs from inventory to draft, submission, saved files and a coordinator’s proposal. The final exercise lets you inspect the actual records in your browser.

New to GitHub? Open **Your first pull request** in the guide to follow a real change from the homepage back to its files, tests and owner’s decision. For the buttons to click during a live review, see [How to accept a pull request](CONTRIBUTING.md#how-to-accept-a-pull-request).

## What would you like to do?

| I want to… | Start here |
| --- | --- |
| Report something broken | [Report a problem](https://github.com/felix0220/worts2-goa-prototype/issues/new?template=problem.yml) — describe what happened; add a screenshot if useful. |
| Suggest an improvement | [Suggest an improvement](https://github.com/felix0220/worts2-goa-prototype/issues/new?template=idea.yml) — explain what a person should be able to do. |
| See or discuss proposed changes | [Open change proposals](https://github.com/felix0220/worts2-goa-prototype/pulls) — each pull request (PR) is one proposal with a discussion and comparison. |
| Ask AI to make a change | Use the short prompt below. |
| Run the exact code in this repository | Ask your coding agent to follow [Run and check the prototype](CONTRIBUTING.md#run-and-check-the-prototype). |

The repository is **public**: anyone can read or download the code. A GitHub account is needed to post feedback. Direct changes to this repository require collaborator access; other contributors can propose changes from their own fork (a separate copy). You do not need collaborator access just to suggest an idea.

## Ask AI to help

Give this link to a **coding agent with a working environment**, then paste:

> Work on https://github.com/felix0220/worts2-goa-prototype. Read AGENTS.md and the linked project documents. My task is: [describe one change]. Set up and run the prototype for me. Preserve existing behaviour and saved data. Make the change on a task branch, run the relevant checks, and prepare a pull request with a clear before/after comparison. If you cannot push here, use a fork. Do not merge or deploy.

- **Agent on your computer:** let it get the code and install what it needs once. You do not need to download ZIP files or move code files yourself.
- **Agent in the cloud:** select this repository and authorise its GitHub connection. It works in its own environment; no project installation on your laptop is needed.
- A normal chat that can read a link may have no ability to edit or push code. Your agent needs those capabilities and your account's permission.

See [the collaboration guide](CONTRIBUTING.md) for the full process. A comment records feedback; it does not automatically start an AI agent.

## What happens to my suggestion?

**Describe an idea → AI or a teammate prepares a change → review the comparison → Fuyang decides whether to merge.**

You can keep discussing and improving the same PR. *Merge* means accepting code into `main`; publishing the product website is a separate step. Review conventions are not a claim that GitHub technically blocks every unapproved merge.

## Where is everything?

You can ignore these folders until you need them.

| Location | Plain-language purpose |
| --- | --- |
| [app/](app/) | The product: pages, official GOA components, furniture images and business rules. |
| [self-guided/](self-guided/) | Self-guided study framework, two sample tasks and simulated results. Run locally with Node.js 24+ and a full Git clone. |
| [docs/PRD.md](docs/PRD.md) | What the product does and what is in scope. |
| [docs/DESIGN.md](docs/DESIGN.md) | The accepted visual and interaction rules. |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How the product is connected; mainly for coding agents. |
| [AGENTS.md](AGENTS.md) | Instructions and preservation rules for AI agents. |
| [tests/](tests/) | Checks that help catch broken workflows. |
| [scripts/](scripts/) | Tools that start the prototype and run its checks. |
| [.github/](.github/) | Feedback forms, PR template and automated checks. |
| `package.json` / `package-lock.json` | Setup instructions and pinned tool versions; your agent handles these. |

## What this demo keeps

This repository starts from the **3 December 2026 local F-01/F-02 snapshot**, including card simplification and location deduplication. It does not claim to match the currently published website.

- CMAC requesting, the existing FRC workspace and task-specific external proposal responses are retained. There is no general Client inbox.
- Official GOA components, Checklist follow/collapse, eight milestones, work-order details, attachments, replies and sharing are preserved.
- Recycled warehouse furniture is free. Requested, estimated and confirmed dates remain distinct. Unconfirmed policy values remain unconfirmed.
- Demo sign-in and submission are local simulations, with no live FRC, SnapTracker, email or payment service.
- **Your work orders, drafts and uploaded files stay in your browser. GitHub does not store or sync them.** Reopen the same browser and address to see that data; a different port or domain has separate storage.
- Historical acceptance results stay in the owner's original local project. New test reports go into ignored `test-results/` folders; they do not replace older results.
- This repository does not deploy the product or the separate Self-guided study. Local review pages are not included in the app folder.

Component sources and licenses: [third-party notices](docs/THIRD_PARTY_NOTICES.md).
