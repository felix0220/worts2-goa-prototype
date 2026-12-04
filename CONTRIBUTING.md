# Team workflow

Fuyang is the owner/reviewer. Use your own GitHub account and authorised agent. Repository access and the agent's GitHub access are separate permissions.

## Local collaborator A

Accept the invitation, give the repository URL to your local agent and ask it to clone once, read the project documents and configure the README prerequisites. Work on a task branch. Later tasks update that checkout; no ZIP download or repeated clone is needed.

## Cloud collaborator B

Accept the invitation, connect GitHub in a supported cloud coding agent and select this repository. If a repository-specific GitHub App grant is required, the owner must enable it for this repository. The cloud agent gets a working copy and installs dependencies in the cloud. Nothing needs to be cloned to your laptop. A normal chat that merely reads a pasted link is not a write-enabled coding environment.

## One shared review conversation

Discuss a large new idea in an Issue if useful; small scoped refinements can start with a Draft PR. Ask the agent to make one coherent change, verify it and attach before/after screenshots. A preview link must be accessible to reviewers; a teammate's localhost URL is not a shared preview.

Keep subsequent feedback in that same PR. A local agent can read PR comments on request; automatic comment-triggered work needs a separately configured integration. Merely posting a comment does not run an agent.

The owner may request changes, close a proposal without merging, or approve it. Agent push/PR creation does not grant main merge or production deployment approval. Before claiming this is technically enforced, inspect actual branch-protection settings and plan support. `CODEOWNERS` requests review but does not enforce it by itself.

Do not include local browser data, tokens, private transcripts, paid skills or historical backup trees in a PR. Keep old test evidence; put new generated outputs in a new run directory. When code on main changes while a task is ongoing, have the agent update its branch and resolve conflicts without dropping either contributor's intended behaviour.
