# learn-mcp — operating plan

Last updated: Thursday 24 Dec 2026, 11:40 PKT.

Deadline: **Sunday 17 Jan 2027, 11:59 PM PKT** (FDE Hackathon + bootcamp submission, same form).
That is 24 days, 3 weeks and 3 days.

## The product in plain words

You are building one thing: an assistant that lives inside Claude and ChatGPT and can answer
questions about one company's sales.

A sales rep opens Claude and types "what were my top products last month?". Claude asks your
server. Your server looks up only that rep's company data in a database, and sends back the
answer. If the rep is from another company, they see nothing of theirs.

Each step adds one piece: first a server that answers at all, then notes, then sign-in,
then a real database, then the guarantee that no company sees another's data, then search
by meaning, then charts inside the chat.

Stockroom is the practice client. Every step is the same product, one layer deeper.

## Where things stand (verified 24 Dec 2026)

| Item | State | Evidence |
| --- | --- | --- |
| Fork | `github.com/COSMICnoob80/learn-mcp`, public | GitHub API |
| Sync with bootcamp | up to date (`87bc649`), synced today | pushed |
| Step 00 | tagged `step-00-done` | tag on origin |
| Step 01 code | tests pass, typecheck clean | `npm test` 1/1 |
| Step 01 deploy | live on **your** Cloudflare account | https://learn-mcp-step-01.cosmicnoob80.workers.dev/mcp answers 200 |
| Step 01 tag | `step-01-done` pushed | tag on origin |
| Step 02 | code + tests (3/3) + live URL, tagged `step-02-done` | https://learn-mcp-step-02.cosmicnoob80.workers.dev/mcp |
| Step 03 | code + tests (6/6) + live URL, tagged `step-03-done` | https://learn-mcp-step-03.cosmicnoob80.workers.dev/mcp |
| Screenshots (steps 1-3) | **missing** (`claude.png`, `chatgpt.png`) | folder listing |
| Reflection lines (steps 1-3) | **missing** | NOTES.md |
| Step 04 (auth) | not started, needs a recorded defence | folder has README only |
| Submission form | not filled | no record |

The temporary deploy proved the whole path works: build, upload, live MCP endpoint, both
tools. It expires 60 minutes after deploy unless claimed. Its URL is not the graded URL.

## The rule that decides this bootcamp

Steps 4, 8, 10 (and 15, 18, 21) each need a **recorded defence**: you, on video, walking
through one tool call end to end and one tenant-isolation decision. A step does not pass
if the defence shows you cannot explain your own code.

So the division of labour is fixed:

- I set up accounts, run and verify commands, explain what each file does, and catch errors.
- You read the code, decide what goes in, take the screenshots, and record the defences.
- Nothing lands in the fork that you cannot walk me through out loud. That is not a
  formality; it is 6 of the 21 graded steps outright.

## What only you can do

| # | Action | Why it blocks | Time |
| --- | --- | --- | --- |
| 1 | Cloudflare account: claim the temporary account, or run `npx cf auth login` in `step-01-hello-world/` | every step deploys; nothing is graded without a live URL | 2 min |
| 2 | Claude plan (Pro or higher) | 2 of every step's 10 points, and all `claude.png` screenshots | 15 min |
| 3 | ChatGPT paid plan with developer mode | 2 of every step's 10 points, all `chatgpt.png` screenshots | 15 min |
| 4 | Neon account (free, from step 5) | the business database for steps 5 to 21 | 10 min |
| 5 | Fill the four `?` rows in `step-00-readiness-check/NOTES.md` | step 00 is not graded, but it is the first thing a reader sees | 20 min |
| 6 | Submission form | the only thing that makes any of this count | 10 min |

If Claude or ChatGPT is out of reach on cost, say so and we plan around it: the server can
still be tested in the MCP Inspector, and `NOTES.md` can record the client support status.
It costs 4 points per step, so it is a last resort, not a default.

## The ten steps

`NN` below means the step folder, e.g. `step-02-tool-design`.

| Step | What you build | New account / concept | Graded on | Effort |
| --- | --- | --- | --- | --- |
| 01 | `greet` + `get_time` tools on a remote Worker | Cloudflare Workers; stateless MCP; `createMcpHandler` | live URL, Claude, ChatGPT | done |
| 02 | Notes tools: `list_notes`, `get_note`, `create_note`, `delete_note` on Workers KV | KV; tool naming, schemas, annotations, recoverable errors | tool choice in both clients | 3-4 h |
| 03 | Same notes as **resources** (`note://{id}`) plus a `summarize_notes` prompt | resources vs tools vs prompts | all three reachable | 3 h |
| 04 | Sign-in behind Better Auth, companies and roles, admin-only tool | OAuth, D1, org/role model, tenant key prefixes | + **defence video** | 6-8 h |
| 05 | Neon Postgres: flat spreadsheet in, 3NF schema out, 3 read-only sales tools | Neon, migrations, normalisation, parameterised queries | 1NF/2NF/3NF walkthrough + ER diagram in NOTES | 6-8 h |
| 06 | Production server: Hyperdrive, least-privilege role, forced RLS on every table | connection pooling, row-level security | data matrix + query check pass | 6-8 h |
| 07 | Multi-tenancy by design: TENANCY.md, tenant module, enterprise tier on its own database | isolation models | cross-tenant suite passes | 8-10 h |
| 08 | Search by meaning: pgvector + Workers AI embeddings, abstention, evals | vector search, thresholds | + **defence video** | 8-10 h |
| 09 | MCP Apps: orders table, sales chart, order form rendered in the chat | Generative UI | widgets render in both clients | 6-8 h |
| 10 | Skills over MCP: shared `monthly-sales-review` + per-company playbook | Skills extension, caching rules | + **defence video** (milestone) | 6-8 h |

Total for steps 1 to 10: roughly 50 to 65 focused hours. The full bootcamp is 125+ hours.
The hackathon says an outstanding partial submission beats a rushed complete one.

**Recommended target: steps 1 to 8 solid, tag and submit, then push into 9 and 10 if the
calendar allows.** Steps 1 to 8 already give you auth, a production database, RLS,
multi-tenancy and semantic search: the exact skills the FDE selection is looking for, plus
two of the three milestone defences.

## Calendar

| Week | Dates | Goal |
| --- | --- | --- |
| 1 | 13-20 Dec | accounts live; step 01 deployed, screenshotted, tagged; step 02 built |
| 2 | 21-27 Dec | steps 03 and 04; record defence 1; tag 04 |
| 3 | 28 Dec - 3 Jan | steps 05 and 06; Neon branch per step |
| 4 | 4-10 Jan | steps 07 and 08; record defence 2; tag 08 |
| 5 | 11-17 Jan | steps 09 and 10 if possible; **submit the form by 16 Jan** |

Submit early, edit later. The form can be edited until the deadline, so an early submission
with steps 1 to 4 beats a perfect fork submitted at 23:50 on 17 January.

## Commands you will reuse

Inside `~/learn-mcp`:

```bash
git fetch upstream && git merge upstream/main      # sync before starting a step
```

Inside a step folder, e.g. `cd step-01-hello-world`:

```bash
npm install
npm test                 # vitest, in the Workers runtime
npm run typecheck
npm run dev              # local server, prints its URL
npm run deploy           # cf deploy
```

Tag a finished, deployed, screenshotted step:

```bash
git tag step-01-done
git push origin step-01-done
```

Tags are final. If a fix is needed after tagging, tag again as `step-01-done-v2`; never move a tag.

## What the fork must contain for each finished step

- the step's code, committed and pushed;
- `claude.png` and `chatgpt.png` in the step folder, showing the step working;
- `NOTES.md` whose **first line** is the live `/mcp` URL;
- a `step-NN-done` tag;
- for steps 4, 8, 10: the defence video link inside `NOTES.md`;
- three reflection lines at the end of `NOTES.md`: what you learned, what was hard, what is next.

## Submission

Form: https://forms.gle/u1m8F7UjDJxk3J9M6

Fields: your name, contact and roll number; fork URL `https://github.com/COSMICnoob80/learn-mcp`;
last step completed; live `/mcp` URL of that step; link to your latest defence video.

## Open decisions

1. Cloudflare: existing account, or claim the temporary one.
2. Claude plan: buying one, or running without and losing 2 points per step.
3. ChatGPT: same question.
4. Target: stop at step 08 and polish, or push to 10.
