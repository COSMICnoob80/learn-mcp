Live /mcp URL: https://learn-mcp-step-01.cosmicnoob80.workers.dev/mcp

# Step 01: Hello World: notes

A minimal remote MCP server: two tools (`greet`, `get_time`) served over Streamable HTTP
at `/mcp` by a Cloudflare Worker named `learn-mcp-step-01`. No auth yet.

## What is here

- `src/index.ts` — builds the stateless handler **once** at module level with
  `createMcpHandler` from `agents/mcp/server` (MCP SDK v2, `@modelcontextprotocol/server`).
  Its factory creates a fresh `McpServer` and registers the tools on every request, so no
  request state lives in module scope.
- `src/tools.ts` — the `greet` and `get_time` tools with Zod 4 input schemas.
- `cloudflare.config.ts` — Worker name, compatibility date, entrypoint (`cf` typed config).
- `vite.config.ts` / `vitest.config.ts` — Cloudflare's Vite plugin for builds, and
  `@cloudflare/vitest-plugin` to run tests in the Workers runtime.
- `test/index.test.ts` — sends 20 concurrent `tools/call` requests to `greet` with
  different names and asserts each reply carries exactly its own name.

## Run locally

```bash
npm install
npm run dev          # cf dev; serves the Worker at the printed local URL
```

The MCP endpoint is `/mcp` on the dev URL `cf dev` prints. Point the MCP Inspector at
`http://localhost:5173/mcp` (check the printed port), list the tools, and call `greet`.

A manual request looks like this (the 2026-07-28 spec is stateless: protocol version and
client capabilities travel on every request, and three headers are required):

> Measured locally on 13 Dec 2026: the handler is lenient. A bare POST of
> `{"jsonrpc":"2.0","id":1,"method":"tools/list"}` with only `content-type` and `accept`
> returned both tools, and `tools/call` with no `_meta` envelope returned
> `Hello, Abdullah! Nice to meet you.` The three `MCP-*` headers and the `_meta` envelope
> below are what a spec-compliant client sends, not something this server enforces.

```bash
curl -sS -X POST http://localhost:5173/mcp \
  -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' \
  -H 'MCP-Protocol-Version: 2026-07-28' \
  -H 'Mcp-Method: tools/call' \
  -H 'Mcp-Name: greet' \
  --data '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/call",
    "params": {
      "name": "greet",
      "arguments": { "name": "Abdullah" },
      "_meta": {
        "io.modelcontextprotocol/protocolVersion": "2026-07-28",
        "io.modelcontextprotocol/clientCapabilities": {}
      }
    }
  }'
```

## Test and type-check

```bash
npm test             # vitest run, inside the Workers runtime
npm run typecheck    # cf workers types && tsc  (TypeScript 7, noEmit only)
```

TypeScript is used only to type-check; `cf` builds the Worker with Cloudflare's Vite plugin.

## Deploy

You need a Cloudflare account. Sign in yourself, in a browser:

```bash
npx cf auth login    # approve in your browser
npm run deploy       # cf deploy
```

After deploying, the public endpoint is `https://learn-mcp-step-01.<your-subdomain>.workers.dev/mcp`.
Put that URL on the first line of this file. Add it once as a custom connector in Claude
(Customize → Connectors), then as a custom MCP server in ChatGPT.

## Notes

- No secrets are used in this step; `.dev.vars.example` only documents the shape.
- `Node.js` compatibility is on by default for compatibility dates from 2026-08-04, so no
  `nodejs_compat` flag is set. The compatibility date is today's UTC date (2026-12-13).
- `cf dev`, `npm test`, `npm run typecheck` and `npm run build` were run locally; `npm test`
  passes (1 test) and the typecheck is clean.
- **Deploy verified, account pending (13 Dec 2026).** `cf deploy --temporary-account` built the
  bundle and served it publicly; the live endpoint answered `tools/list` (both tools, with their
  schemas), `greet` ("Hello, Abdullah! Nice to meet you.") and `get_time`. The temporary account
  expires 60 minutes after deploy, so its URL is *not* the graded URL: the URL below is still to
  be filled in from a deploy on my own Cloudflare account.
- **Deployed on my own Cloudflare account, 23 Dec 2026.** The account's workers.dev subdomain
  was registered (`cosmicnoob80`), then `npm run deploy` shipped the Worker. Verified live:
  `initialize` returned protocolVersion 2025-03-26 and serverInfo `learn-mcp-step-01`;
  `tools/list` returned `greet` and `get_time` with their schemas; `tools/call` on `greet`
  answered "Hello, Abdullah! Nice to meet you.". This is the graded URL.
- The live handler is **stricter than the local dev server**: with `MCP-Protocol-Version:
  2026-07-28` it rejects any request missing the `_meta` envelope (`-32602`), and it requires the
  `Mcp-Method` header on `tools/list` (`-32020`). The curl example above is correct; a request
  without `_meta` fails only against the deployed server.
- Coding partner: Command Code (`command-code`), not Claude, because this machine has no paid
  Claude plan. The repo's workflow (a Claude project that never commits or pushes) was followed
  in substance: the agent wrote code and ran local commands, the human commits and pushes.

## Submission state

- [x] `npx cf auth login` done, `npm run deploy` run on my own account (23 Dec 2026)
- [x] Live `/mcp` URL on line 1 of this file
- [x] Tag `step-01-done` pushed
- [ ] Works in claude.ai or Claude Desktop, screenshot committed as `claude.png`
- [ ] Works in ChatGPT (custom MCP server), screenshot committed as `chatgpt.png`
- [ ] Reflection lines added in my own words
- [ ] Submission form filled (fork URL, last step, live URL)

## Reflection

1. What I learned:
2. What was hard, and how I got past it:
3. What I will learn next, on my own:
