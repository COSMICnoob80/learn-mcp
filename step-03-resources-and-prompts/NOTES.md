Live /mcp URL: https://learn-mcp-step-03.cosmicnoob80.workers.dev/mcp

# Step 03 notes: Resources and Prompts: The Other Two MCP Primitives

Route: FDE Hackathon
Hours: in class ___ · at home ___ · total ___
Defence video: n/a (step 03 is not a milestone)

## What I built and how to run it

I extended the step 02 notes server for Stockroom on a new Cloudflare Worker named `learn-mcp-step-03`, served over Streamable HTTP at `/mcp`, using its own Workers KV namespace `learn-mcp-step-03-notes` (id `7eb3fd07ec014bad87b658ca67bfab19`, bound as `NOTES` in `cloudflare.config.ts`). Step 02 and its namespace are untouched.

The four notes tools still work unchanged: `list_notes`, `get_note`, `create_note`, `delete_note`. On top of them the server now offers:

- **Resources** — every note is a `note://{id}` resource through one resource template. `resources/list` lists each note's URI, title, preview and `text/plain` MIME type; `resources/templates/list` lists the template `note://{id}`; `resources/read` returns the note's text. Creating or deleting a note calls `handler.notify.resourcesChanged()`, which publishes `notifications/resources/list_changed` to open `subscriptions/listen` streams.
- **One prompt** — `summarize_notes` with an optional `tag` argument. `prompts/list` lists it (with `tag` marked `required: false`), and `prompts/get` returns one user message telling the model to use the notes tools (`list_notes`, `get_note`) and the `note://` resources, scoped to the tag when one is given.
- **Shared note helpers** — `src/notes.ts` holds the note Zod schemas, KV key, parse helper and listing helper, used by both `src/tools.ts` and `src/resources.ts`.

```bash
cd step-03-resources-and-prompts
npm install
npm test          # vitest in the Workers runtime (6 tests)
npm run typecheck # cf workers types && tsc
npm run build     # cf build
npm run deploy    # cf deploy
```

## My decisions

- **Own KV namespace.** I created `learn-mcp-step-03-notes` with `npx cf kv namespaces create --title learn-mcp-step-03-notes` (the pinned `cf` 1.1.0 requires `--title`) and bound its id `7eb3fd07ec014bad87b658ca67bfab19`. Step 02's namespace `8785e10de35f46f38366382fb779c267` is never reused, so earlier steps keep working while graded.
- **Compatibility date.** The task asked for `2026-12-27`, but the pinned local `workerd` (1.20261208.1 from `cf` 1.1.0) rejects that date: `This Worker requires compatibility date "2026-12-27", but the newest date supported by this server binary is "2026-12-22"`. I used `2026-12-22`, the newest supported date, same as step 02, because I did not add or upgrade a dependency.
- **Resource template does the listing.** The `note://{id}` `ResourceTemplate` provides a `list` callback that reads note metadata from KV, so the same notes show up in `resources/list` and the pattern shows up in `resources/templates/list`. Missing notes throw `ResourceNotFoundError`, which returns a clear JSON-RPC error naming the id.
- **List-changed through the handler.** The `create_note` and `delete_note` tool handlers call an `onNotesChanged` callback wired in `src/index.ts` to `handler.notify.resourcesChanged()` (the handler's notify facade over the `subscriptions/listen` bus). `registerResource` and `registerPrompt` automatically advertise `listChanged` capabilities.
- **Prompt stays small.** `summarize_notes` returns messages only; it does not do the summarising on the server. Per the bootcamp, prompts are still in the spec but rarely used, so the reusable procedure belongs in a skill over MCP in step 10.
- **Handler exported for the notification test.** `src/index.ts` exports `handler` so the tests can drive the listen stream and tool calls in one Workers request context; Vitest fails cross-request stream I/O when two separate `exports.default.fetch` calls are mixed with an open SSE stream.

## The three MCP primitives and who controls each

- **Tools** are model-controlled: the model decides when to call them (for example `list_notes`, `create_note`). Their names, descriptions and schemas are prompts to the model.
- **Resources** are application-controlled: the host app or the user decides which resource to attach or read (`note://{id}`). The model does not read resources on its own by default.
- **Prompts** are user-controlled: a person picks one, often from a slash menu, and fills in its arguments (`summarize_notes` with an optional `tag`).

## Why the list-changed notification only reaches open listeners

`handler.notify.resourcesChanged()` publishes a `resources_list_changed` event onto the handler's in-process `InMemoryServerEventBus`. Only a client that has opened a long-lived `subscriptions/listen` stream on that **same handler instance** (same Worker isolate), and opted into `resourcesListChanged: true`, is subscribed to that bus. A client that never opened a listen stream gets nothing (it still sees the new note the next time it calls `resources/list`); a request served by a different isolate has a different in-memory bus and gets nothing either.

That is fine for this step because the client can always re-list resources, the Worker is stateless per request, and the notification is an optimization rather than a source of truth. Multi-instance delivery would need a shared bus (a Durable Object or similar), which this step does not need.

**Two-curl way to watch it locally against `npm run dev`:**

1. Terminal 1 — start the dev server and note the local URL it prints (`npm run dev`; I passed `npx cf dev --port 8793`, so the URL below uses that port — substitute your printed port). Then hold a listen stream open:

```bash
curl -sS -N -X POST http://localhost:8793/mcp \
  -H 'content-type: application/json' \
  -H 'accept: text/event-stream' \
  -H 'MCP-Protocol-Version: 2026-07-28' \
  -H 'Mcp-Method: subscriptions/listen' \
  --data '{
    "jsonrpc": "2.0",
    "id": 900,
    "method": "subscriptions/listen",
    "params": {
      "notifications": { "resourcesListChanged": true },
      "_meta": {
        "io.modelcontextprotocol/protocolVersion": "2026-07-28",
        "io.modelcontextprotocol/clientCapabilities": {}
      }
    }
  }'
```

The stream first prints an acknowledgement:

```text
event: message
data: {"jsonrpc":"2.0","method":"notifications/subscriptions/acknowledged","params":{"notifications":{"resourcesListChanged":true},"_meta":{"io.modelcontextprotocol/subscriptionId":900}}}
```

2. Terminal 2 — create a note while that stream is open:

```bash
curl -sS -X POST http://localhost:8793/mcp \
  -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' \
  -H 'MCP-Protocol-Version: 2026-07-28' \
  -H 'Mcp-Method: tools/call' \
  -H 'Mcp-Name: create_note' \
  --data '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/call",
    "params": {
      "name": "create_note",
      "arguments": { "title": "Notify local note", "text": "Watching list_changed locally" },
      "_meta": {
        "io.modelcontextprotocol/protocolVersion": "2026-07-28",
        "io.modelcontextprotocol/clientCapabilities": {}
      }
    }
  }'
```

Terminal 1 then prints the change notification on the same stream:

```text
event: message
data: {"jsonrpc":"2.0","method":"notifications/resources/list_changed","params":{"_meta":{"io.modelcontextprotocol/subscriptionId":900}}}
```

I ran this locally on 27 Dec 2026 and saw both the acknowledgement and the `list_changed` notification.

## Why MCP prompts are rarely used today, and how a skill over MCP differs

Prompts are still in the MCP spec and are not deprecated, but few servers publish them and clients surface them inconsistently (some show a slash menu, some show nothing). They also require the **user** to know the prompt exists and pick it before the conversation starts.

A skill served over MCP (step 10) is different on all three points:

- **Who picks it:** a prompt is picked by the user from a menu; a skill is picked by the **model** when the task needs that procedure (it discovers it from the server and loads it on demand).
- **When it loads:** a prompt's messages are fetched only when the user runs it (`prompts/get`); a skill's instructions are loaded into context when the model needs them, mid-task.
- **Why it works better across clients:** skills are ordinary resources/content behind standard MCP APIs (`skill://` resources, or the Skills extension), so any client can expose them without building a bespoke prompt menu; the model can use the procedure without the user having to remember a prompt name. That makes a reusable procedure like "summarize the week's notes" a better fit for a skill in step 10 than for a prompt.

## For each feature: tool, resource or prompt — and why

| Feature | Primitive | Why | Should anything move? |
| --- | --- | --- | --- |
| `list_notes` | Tool | The model decides mid-task that it needs to search or list notes, with `sort` and `limit` arguments. | No. Keep as the portable route to the same data. |
| `get_note` | Tool | The model chooses to read one note by id after listing; reading is an action it takes with an argument it chooses. | No. A resource read is for user/app attachment; keeping `get_note` makes the data reachable in every client. |
| `create_note` | Tool | A write with side effects, chosen by the model when a rep says to save or log a note; annotations mark it non-destructive and non-read-only. | No. Writes belong in tools. |
| `delete_note` | Tool | A destructive write; the model calls it only on an explicit request, with `destructiveHint: true` so the host can confirm. | No. |
| Notes as `note://{id}` | Resource (template) | Read-only data with a stable address that the app or user attaches to the conversation. `resources/list` lists them and `resources/read` returns the text. | No. This is exactly the resource use case. |
| `summarize_notes` | Prompt | A user-picked, ready-made request template with an optional `tag` argument, surfaced in a client's menu. | The procedure itself should move to a **skill over MCP** in step 10, because skills are model-loaded and portable across clients; the prompt stays in this step to teach the primitive. |
| List-changed notification | Internal hook (not a primitive) | Tells listening clients to re-list resources after a note is created or deleted. | No; keep it tied to the handler's notify controls. |

## Gates (real output)

`npm test` in `step-03-resources-and-prompts`:

```text
RUN  v5.1.2 /home/cosmicnoob80/learn-mcp/step-03-resources-and-prompts

 Test Files  1 passed (1)
      Tests  6 passed (6)
```

The tests cover the four tools, `resources/list`, `resources/templates/list`, `resources/read` through `note://{id}` (and a missing-note error), `prompts/list`, `prompts/get` without and with `tag`, and the `subscriptions/listen` notification after create and delete.

`npm run typecheck` (tsc clean):

```text
npm notice run cf workers types && tsc
{
  "path": ".cloudflare/types/index.d.ts"
}
```

`npm run build`:

```text
✓ 118 modules transformed.
.cloudflare/output/v1/workers/default/bundle/index.js  779.68 kB │ gzip: 183.86 kB
✓ built in 227ms
◆ Build complete
```

## Deploy and live proof

`npm run deploy`:

```text
env.NOTES (7eb3fd07ec014bad87b658ca67bfab19)      KV Namespace
Uploaded learn-mcp-step-03 (4.69 sec)
Deployed learn-mcp-step-03 triggers (1.96 sec)
  https://learn-mcp-step-03.cosmicnoob80.workers.dev
Current Version ID: f2419ba5-361b-431d-946a-189adcb73b99
```

Live curl against `https://learn-mcp-step-03.cosmicnoob80.workers.dev/mcp` with `MCP-Protocol-Version: 2026-07-28`, `Mcp-Method`/`Mcp-Name` headers and the `_meta` envelope:

- `tools/list` returned the four notes tools: `list_notes`, `get_note`, `create_note`, `delete_note`, each with description, input/output schemas and annotations.
- `create_note` returned `Created note "Karachi Foods pricing follow-up" with id dee6e4d4-e649-4658-9f15-341a2a51487d.` and `structuredContent.note`.
- `resources/templates/list` returned `{"name":"note","uriTemplate":"note://{id}","title":"Account note","mimeType":"text/plain"}`.
- `resources/list` returned the new note as: `{"title":"Account note","uri":"note://dee6e4d4-e649-4658-9f15-341a2a51487d","name":"Karachi Foods pricing follow-up","mimeType":"text/plain","description":"Called Ali at Karachi Foods, wants a price list on Friday. Tag: pricing."}`.
- `resources/read` with `Mcp-Name: note://dee6e4d4-e649-4658-9f15-341a2a51487d` returned `contents[0] = {"uri":"note://dee6e4d4-e649-4658-9f15-341a2a51487d","mimeType":"text/plain","text":"Called Ali at Karachi Foods, wants a price list on Friday. Tag: pricing."}`.
- `prompts/list` returned `summarize_notes` with `arguments: [{"name":"tag","required":false,...}]`.
- `prompts/get` without arguments returned one user message telling the model to use `list_notes`, `get_note` and `note://` resources; with `arguments: {"tag":"pricing"}` the message began `Summarize Stockroom's account notes for "pricing" ...` and said `Only include notes that mention or are tagged "pricing".`
- Live `subscriptions/listen` with `{"resourcesListChanged":true}` returned `notifications/subscriptions/acknowledged`; creating a note (`Live notify check`, id `cbe3a132-c96a-4a00-85c7-89d2c0264ae2`) then delivered `notifications/resources/list_changed` on the open stream.
- Both live test notes were deleted afterwards (`delete_note` returned `deleted: true` for each).

## Practice

Practice: not answered yet (add your answers before opening the key).

## Reflection

- What I learned:
- What was hard, and how I got past it:
- What I will learn next on my own:

## Submission state

- [x] All code for step 03 is in `step-03-resources-and-prompts/`; `npm test` (6 tests), `npm run typecheck`, `npm run build` pass
- [x] Server is deployed to my own Cloudflare account as `learn-mcp-step-03` with its own KV namespace, and the live `/mcp` URL is on line 1 of this file
- [x] Live curl verified `tools/list` (four tools), `create_note`, `resources/templates/list`, `resources/list`, `resources/read` via `note://<id>`, `prompts/list`, `prompts/get` with and without `tag`, and the `subscriptions/listen` list-changed notification
- [x] No secrets are committed (`.dev.vars.example` only; the KV namespace ID in `cloudflare.config.ts` is a public resource id)
- [ ] Fork is synced with the bootcamp repo
- [ ] It works in claude.ai or Claude Desktop, screenshot committed as `claude.png`
- [ ] It works in ChatGPT (custom MCP server), screenshot committed as `chatgpt.png` (or NOTES records how ChatGPT shows resources and prompts today)
- [ ] Reflection lines added in my own words
- [ ] Tagged `step-03-done` and pushed to my fork
- [ ] Submitted through the form (fork URL, last step completed, live server URL)
