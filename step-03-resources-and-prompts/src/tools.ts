import type { CallToolResult, McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import {
	listNoteSummaries,
	noteIdSchema,
	noteKey,
	noteSchema,
	noteSummarySchema,
	type Note,
	type NoteMetadata,
} from "./notes.ts";

function toolError(text: string): CallToolResult {
	return {
		isError: true,
		content: [{ type: "text", text }],
	};
}

export function registerTools(
	server: McpServer,
	notes: KVNamespace,
	onNotesChanged?: () => void,
): void {
	server.registerTool(
		"list_notes",
		{
			title: "List account notes",
			description:
				"List account notes for Stockroom's sales reps, newest first by default. Use this when a rep asks what notes exist, what was said about an account or customer, or needs a note's id before reading or deleting it.",
			inputSchema: z.object({
				sort: z
					.enum(["newest", "oldest"])
					.default("newest")
					.describe('Order results by creation date: "newest" first or "oldest" first.'),
				limit: z
					.number()
					.int("Limit must be a whole number.")
					.min(1, "Limit must be at least 1.")
					.max(50, "Limit can be at most 50.")
					.default(20)
					.describe("Maximum number of notes to return, between 1 and 50. Defaults to 20."),
			}),
			outputSchema: z.object({
				notes: z.array(noteSummarySchema),
				count: z.number().int(),
				total: z.number().int(),
			}),
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				idempotentHint: true,
				openWorldHint: false,
			},
		},
		async ({ sort, limit }) => {
			const summaries = await listNoteSummaries(notes);
			summaries.sort((a, b) =>
				sort === "oldest"
					? a.createdAt.localeCompare(b.createdAt)
					: b.createdAt.localeCompare(a.createdAt),
			);
			const page = summaries.slice(0, limit);

			const text =
				page.length === 0
					? "No account notes found. Use create_note to add one."
					: `Found ${page.length} of ${summaries.length} account note(s), ${sort} first:\n` +
						page.map((note) => `- ${note.title} (id ${note.id}, created ${note.createdAt})`).join("\n");

			return {
				content: [{ type: "text", text }],
				structuredContent: { notes: page, count: page.length, total: summaries.length },
			};
		},
	);

	server.registerTool(
		"get_note",
		{
			title: "Get account note",
			description:
				"Get the full text of one account note by its id. Use this when a rep asks to read or show a specific note, or after list_notes gives you the note's id.",
			inputSchema: z.object({
				id: noteIdSchema,
			}),
			outputSchema: z.object({
				note: noteSchema,
			}),
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				idempotentHint: true,
				openWorldHint: false,
			},
		},
		async ({ id }) => {
			const raw = await notes.get(noteKey(id));
			if (raw === null) {
				return toolError(
					`No account note found with id "${id}". Call list_notes to find the right note id, or create_note to add a new note.`,
				);
			}

			let parsed: unknown;
			try {
				parsed = JSON.parse(raw);
			} catch {
				return toolError(
					`The stored note "${id}" could not be read. Call list_notes to check your notes, or create_note to save it again.`,
				);
			}

			const result = noteSchema.safeParse(parsed);
			if (!result.success) {
				return toolError(
					`The stored note "${id}" is incomplete. Call list_notes to check your notes, or create_note to save it again.`,
				);
			}

			const note = result.data;
			return {
				content: [
					{
						type: "text",
						text: `Note "${note.title}" (id ${note.id}, created ${note.createdAt}):\n${note.text}`,
					},
				],
				structuredContent: { note },
			};
		},
	);

	server.registerTool(
		"create_note",
		{
			title: "Create account note",
			description:
				"Save a new account note for Stockroom's sales reps, such as \"Called Ali at Karachi Foods, wants a price list on Friday\". Use this when a rep says to add, log, save or record a note about a customer; returns the new note's id.",
			inputSchema: z.object({
				title: z
					.string()
					.trim()
					.min(1, "Give the note a title of at least 1 character.")
					.max(120, "Keep the title to 120 characters or fewer.")
					.describe('A short headline, such as "Karachi Foods pricing follow-up".'),
				text: z
					.string()
					.trim()
					.min(1, "Write at least 1 character of note text.")
					.max(4000, "Keep the note text to 4000 characters or fewer.")
					.describe(
						'The full note, such as "Called Ali at Karachi Foods, wants a price list on Friday".',
					),
			}),
			outputSchema: z.object({
				note: noteSchema,
			}),
			annotations: {
				readOnlyHint: false,
				destructiveHint: false,
				idempotentHint: false,
				openWorldHint: false,
			},
		},
		async ({ title, text }) => {
			const note: Note = {
				id: crypto.randomUUID(),
				title,
				text,
				createdAt: new Date().toISOString(),
			};
			const metadata: NoteMetadata = {
				title: note.title,
				createdAt: note.createdAt,
				preview: text.length > 120 ? `${text.slice(0, 117)}...` : text,
			};
			await notes.put(noteKey(note.id), JSON.stringify(note), { metadata });
			onNotesChanged?.();

			return {
				content: [{ type: "text", text: `Created note "${note.title}" with id ${note.id}.` }],
				structuredContent: { note },
			};
		},
	);

	server.registerTool(
		"delete_note",
		{
			title: "Delete account note",
			description:
				"Permanently delete one account note by its id. Use this only when a rep explicitly asks to remove or delete a specific note; call list_notes first if the id is unknown. This cannot be undone.",
			inputSchema: z.object({
				id: noteIdSchema,
			}),
			outputSchema: z.object({
				deleted: z.boolean(),
				id: noteIdSchema,
				title: z.string(),
			}),
			annotations: {
				readOnlyHint: false,
				destructiveHint: true,
				idempotentHint: true,
				openWorldHint: false,
			},
		},
		async ({ id }) => {
			const key = noteKey(id);
			const raw = await notes.get(key);
			if (raw === null) {
				return toolError(
					`No account note found with id "${id}", so nothing was deleted. Call list_notes to check the current note ids.`,
				);
			}

			let title = "Untitled note";
			try {
				const parsed: unknown = JSON.parse(raw);
				if (
					typeof parsed === "object" &&
					parsed !== null &&
					"title" in parsed &&
					typeof parsed.title === "string"
				) {
					title = parsed.title;
				}
			} catch {
				// The note is being deleted anyway; a missing title does not block it.
			}

			await notes.delete(key);
			onNotesChanged?.();
			return {
				content: [{ type: "text", text: `Deleted note "${title}" with id ${id}.` }],
				structuredContent: { deleted: true, id, title },
			};
		},
	);
}
