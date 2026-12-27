# Bad vs. good tool design: why the good version gets called correctly

The bad version lives in `src/bad-tool-example.ts` (not registered on the server) and the good version is in `src/tools.ts`.

| | Bad: `doNotes` | Good: `create_note` / `list_notes` / `get_note` / `delete_note` |
| --- | --- | --- |
| Name | `doNotes` — vague, not the words a sales rep uses | `create_note` — the action and the noun a rep says ("add a note") |
| Description | missing | says who it is for (Stockroom's sales reps), when to use it, and what it returns (the new note's id) |
| Input schema | `action: z.string()` (free text), `data: z.any()`, `id` optional | required `title` (1 to 120 chars) and `text` (1 to 4000 chars); `id` required and a UUID pattern where needed; `list_notes` has an enum `sort` (`newest` / `oldest`) and bounded `limit` (1 to 50) |
| Annotations | none | read tools have `readOnlyHint: true`; `delete_note` has `destructiveHint: true` and `readOnlyHint: false` |
| Output | unknown shape, nothing machine-readable | output schema plus `structuredContent` and a short text summary |
| Errors | handler would have to guess what went wrong | clear `isError` text telling the model what to do next (`list_notes`) |

## Why the bad version fails in practice

1. **The model cannot search for it.** Clients like claude.ai load a connector's tools on demand by searching names and descriptions for the user's words. A rep asking "add a note about Karachi Foods" does not match `doNotes` with no description, so the tool is never picked or is picked by mistake.
2. **The description is the only prompt.** Without one, the model has no cue for when this tool is appropriate and will either skip it or call it for unrelated work.
3. **The loose schema lets bad calls reach the handler.** `action: z.string()` accepts "make", "new", "add note", "create" and typos; `data: z.any()` accepts any value at any size; nothing stops an empty note. That means guesswork in the handler and failures deep inside the call instead of a clear rejection at the boundary.
4. **No annotations means the host cannot protect the user.** Claude and ChatGPT treat `readOnlyHint` and `destructiveHint` as hints for permission and confirmation UI. Without them, deleting a note looks like any other call.
5. **No structured output or output schema.** A widget or later step cannot reliably read note IDs and dates from prose, and the model gets no consistent shape to work with.

## Why the good version gets called correctly more often

`create_note` uses the user's own words in its name and opening description sentence, requires exactly the fields a note needs, limits their size, and returns its input schema as a guardrail. `list_notes` makes `sort` an enum with a default instead of free text, and its description tells the model when to use it. `get_note` and `delete_note` take only a required, UUID-shaped `id`, so the model gets a clear validation error instead of a silent wrong lookup. Every tool returns an output schema guardrail, `structuredContent` for code, and a short text summary for the model and user, and its `isError` message names the next step (`list_notes`) rather than throwing an opaque failure.
