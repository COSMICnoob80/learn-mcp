Live /mcp URL: https://learn-mcp-step-02.cosmicnoob80.workers.dev/mcp

# Step 02 notes: Designing Good Tools

Route: FDE Hackathon
Hours: in class ___ · at home ___ · total ___
Defence video: n/a (step 02 is not a milestone)

## What I built and how to run it

I replaced the step 01 demo tools (`greet`, `get_time`) with Stockroom's notes toolset on a Cloudflare Worker named `learn-mcp-step-02`, served over Streamable HTTP at `/mcp`:

- `list_notes` — lists account notes (metadata summaries), newest first by default, with `sort` enum and `limit` 1–50.
- `get_note` — returns one note's full text by its UUID id.
- `create_note` — saves a note with required `title` (1–120 chars) and `text` (1–4000 chars), returning its generated id.
- `delete_note` — permanently deletes one note by id.

Notes live in the Workers KV namespace `learn-mcp-step-02-notes` (id `8785e10de35f46f38366382fb779c267`), bound as `NOTES` in `cloudflare.config.ts`. Every tool validates input with Zod 4 schemas, returns an output schema + `structuredContent` + a short text summary, and returns clear `isError` results for missing notes or invalid input. The stateless `createMcpHandler` is built once at module level in `src/index.ts`; the per-request factory creates a fresh `McpServer` and passes `env.NOTES` into `registerTools`.

```bash
cd step-02-tool-design
npm install
npm test          # vitest in the Workers runtime
npm run typecheck # cf workers types && tsc
npm run build     # cf build
npm run deploy    # cf deploy
```

## My decisions

- **Workers KV, not Worker memory.** Cloudflare runs many copies of a Worker and may replace them at any time, so an in-memory `Map` is per-copy and can vanish between calls: a note created in one copy would be missing in another. KV is a shared store every copy can read. KV is eventually consistent (a write can take up to a minute to reach another region), which is fine for notes; business data moves to Neon/Postgres in step 5.
- **Stateless handler.** `createMcpHandler` is created once at module level; no request state lives in module scope, and the tools receive only the `NOTES` KV binding.
- **Tight schemas.** IDs use a UUID pattern, `create_note` requires bounded `title`/`text`, and `list_notes` uses a `sort` enum with a default and a bounded integer `limit`.
- **Errors are results, not throws.** Missing notes return `isError: true` text that names the id and tells the model to call `list_notes` (or `create_note`); Zod validation failures come back as `isError` results with the specific field message. Thrown exceptions would only give the model an opaque failure.
- **Compatibility date.** The task asked for `2026-12-27`, but the pinned local `workerd` (1.20261208.1 from `cf` 1.1.0) rejects that date: "This Worker requires compatibility date \"2026-12-27\", but the newest date supported by this server binary is \"2026-12-22\"." I used `2026-12-22`, the newest supported date, because the bootcamp pins `cf` and I did not add or upgrade a dependency.
- **Bad example kept separate.** The deliberately bad tool is in `src/bad-tool-example.ts` and is not registered; the comparison is in `bad-vs-good-tool-design.md`.

## Annotations, and how Claude and ChatGPT use them

- `list_notes`, `get_note`: `readOnlyHint: true` (read-only, change nothing).
- `delete_note`: `destructiveHint: true`, `readOnlyHint: false` (removes data).
- `create_note`: `readOnlyHint: false`, `destructiveHint: false`, `idempotentHint: false` (writes a new note each call).
- All four: `openWorldHint: false` (no outside services).

Claude (claude.ai/Claude Desktop custom connectors) and ChatGPT (custom MCP server) read these annotations as hints for their safety UX: read-only tools can be run with less friction, while a destructive tool like `delete_note` can trigger a confirmation/permission prompt before the call. They are hints, not enforcement, which is why `delete_note`'s description also says "cannot be undone" and asks the model to call `list_notes` first.

## Bad vs. good comparison

See [`bad-vs-good-tool-design.md`](bad-vs-good-tool-design.md). The bad tool (`doNotes` in `src/bad-tool-example.ts`) has a vague name, no description, `action` as free text, `z.any()` data and optional id. The good tools use the rep's words in their names and descriptions, required bounded fields, UUID and enum constraints, annotations, structured output and actionable errors, so the model finds and calls the right one.

## Gates (real output)

`npm test` in `step-02-tool-design`:

```text
RUN  v5.1.2 /home/cosmicnoob80/learn-mcp/step-02-tool-design
Test Files  1 passed (1)
     Tests  3 passed (3)
```

`npm run typecheck` (tsc clean):

```text
npm notice run cf workers types && tsc
{ "path": ".cloudflare/types/index.d.ts" }
```

`npm run build`:

```text
✓ 115 modules transformed.
.cloudflare/output/v1/workers/default/bundle/index.js  769.59 kB │ gzip: 181.07 kB
✓ built in 203ms
◆ Build complete
```

The tests cover `tools/list`, a concurrent batch of 20 `create_note` calls, concurrent `get_note`/`list_notes`/missing-id calls, concurrent `delete_note` calls, and recoverable errors for empty input, a malformed id, an out-of-range limit and deleting a missing note.

## Deploy and live proof

`npm run deploy` output:

```text
env.NOTES (8785e10de35f46f38366382fb779c267)      KV Namespace
Uploaded learn-mcp-step-02 (4.58 sec)
Deployed learn-mcp-step-02 triggers (1.94 sec)
  https://learn-mcp-step-02.cosmicnoob80.workers.dev
Current Version ID: 9192590b-6f62-4979-af9d-80572f3b23f8
```

Live curl against `https://learn-mcp-step-02.cosmicnoob80.workers.dev/mcp` with `MCP-Protocol-Version: 2026-07-28`, `Mcp-Method`/`Mcp-Name` headers and the `_meta` envelope:

- `tools/list` returned four tools — `list_notes`, `get_note`, `create_note`, `delete_note` — each with a description, JSON input schema, output schema and annotations (`readOnlyHint` on the two read tools, `destructiveHint: true` on `delete_note`).
- `create_note` returned `Created note "Karachi Foods pricing follow-up" with id 43932ce4-bdf0-4fb5-bfc7-470178ddd1ab.` plus `structuredContent.note` with the same id, title, text and `createdAt`.
- `get_note` with that id returned the same title/text in both the text summary and `structuredContent.note`.
- `list_notes` returned `Found 1 of 1 account note(s), newest first` with the note's id, title, `createdAt` and preview in `structuredContent.notes`.
- `get_note` with missing id `00000000-0000-4000-8000-000000000000` returned HTTP 200 JSON-RPC with `isError: true` and text: `No account note found with id "00000000-0000-4000-8000-000000000000". Call list_notes to find the right note id, or create_note to add a new note.`
- `create_note` with empty title and text returned `isError: true` and: `Input validation error: Invalid arguments for tool create_note: title: Give the note a title of at least 1 character., text: Write at least 1 character of note text.`
- `delete_note` with the created id returned `Deleted note "Karachi Foods pricing follow-up" ...` and `structuredContent { deleted: true, id, title }`; `get_note` on the same id afterwards returned the same missing-note `isError` result.

## Practice

Practice: not answered yet (add your answers before opening the key).

## Reflection

- What I learned:
- What was hard, and how I got past it:
- What I will learn next on my own:

## Submission state

- [x] All code for step 02 is in `step-02-tool-design/`; `npm test`, `npm run typecheck`, `npm run build` pass
- [x] Server is deployed to my own Cloudflare account and the live `/mcp` URL is on line 1 of this file
- [x] Live `tools/list` and all four `tools/call` paths verified over HTTP, including missing-note and invalid-input errors
- [x] No secrets are committed (`.dev.vars.example` only; the KV namespace ID in `cloudflare.config.ts` is a public resource id)
- [ ] Fork is synced with the bootcamp repo
- [ ] It works in claude.ai or Claude Desktop, screenshot committed as `claude.png`
- [ ] It works in ChatGPT (custom MCP server), screenshot committed as `chatgpt.png`
- [ ] Screenshot shows the model choosing the right notes tool in Claude and ChatGPT
- [ ] Reflection lines added in my own words
- [ ] Tagged `step-02-done` and pushed to my fork
- [ ] Submitted through the form (fork URL, last step completed, live server URL)
