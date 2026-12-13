# Step 00 — Readiness check

Recorded 2026-12-13, before Step 01. Step 00 is not graded; this file is the record the
bootcamp asks for, and the operator edits any row he has not tried himself.

## Tool versions

| Tool | Version | Source |
| --- | --- | --- |
| node | v26.13.1 | system `node` (Node 24.22.1 or later required; 26 satisfies it) |
| npm | 12.2.3 | system `npm` |
| git | 2.56.1 | system `git` |
| cf (Cloudflare CLI) | installed per step as a dev dependency; run as `npx cf` inside `step-01-hello-world/` and later | step `package.json` |
| OS | Omarchy, kernel 7.3.6-17-omarchy | this machine |

## The seven checks

| Check | Passed? | What I read |
| --- | --- | --- |
| 1. Git and GitHub | yes | Fork exists at github.com/COSMICnoob80/learn-mcp; cloned to `~/learn-mcp` with `origin` = fork and `upstream` = panaversity/learn-mcp. A tag is a fixed name for one commit; a diff is read before it is accepted; `push` is the command that needs a pause. This bootcamp never opens a pull request to the bootcamp repo. |
| 2. The terminal | yes | `cd` moves into a folder, `command --version` prints the version. An environment variable is a name-value pair the shell passes to programs it starts; `export STOCKROOM_ENV=dev` makes it visible to later commands in that shell only, so a new terminal window does not have it. |
| 3. Reading TypeScript | ? | Self-test: read `checkStock` in the step README and answer its three questions (return value and why, why `await` before `fetch`, what a 404 returns). Fill in after trying it. |
| 4. HTTP, JSON and APIs | ? | Self-test: `curl -i` an API, name method, URL, headers, status code and body; say what `Authorization: Bearer <token>` is for. Fill in after trying it. |
| 5. SQL basics | ? | Self-test: read the two-table `SELECT ... WHERE ... JOIN ... GROUP BY` in the step README and say what a primary key and a foreign key are. Fill in after trying it. |
| 6. Keeping secrets safe | yes | Local values go in `.dev.vars` (git-ignored, `.dev.vars.example` committed instead); deployed values go in with `cf workers secrets update`; git ignores both through `.gitignore` lines 12-14. If a real secret is committed: rotate it at the provider first, then remove it and rewrite history — deleting the file is not enough. |
| 7. Working with Claude in a Claude project | ? | This machine has no Claude account or Claude Desktop. Substitute used: Command Code (`command-code`) as the coding partner, working in `~/learn-mcp`, with the rule that it never commits or pushes. Fill in after setting up the project, or record the substitution. |

## Reflection

Three lines, in the operator's own words, after the step:

1. What I learned:
2. What was hard, and how I got past it:
3. What I will learn next, on my own:
