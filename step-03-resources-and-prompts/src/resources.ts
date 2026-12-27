import {
	ResourceNotFoundError,
	type McpServer,
	ResourceTemplate,
} from "@modelcontextprotocol/server";
import { listNoteSummaries, noteIdSchema, noteKey, parseNote } from "./notes.ts";

export function registerResources(server: McpServer, notes: KVNamespace): void {
	server.registerResource(
		"note",
		new ResourceTemplate("note://{id}", {
			list: async () => {
				const summaries = await listNoteSummaries(notes);
				summaries.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
				return {
					resources: summaries.map((note) => ({
						uri: `note://${note.id}`,
						name: note.title,
						description: note.preview,
						mimeType: "text/plain",
					})),
				};
			},
		}),
		{
			title: "Account note",
			description:
				"One Stockroom account note, addressed by its UUID id as note://{id}. Read it to attach the note's text to the conversation.",
			mimeType: "text/plain",
		},
		async (uri, variables) => {
			const id = String(variables.id ?? "");
			if (!noteIdSchema.safeParse(id).success) {
				throw new ResourceNotFoundError(
					uri.href,
					`No account note found with id "${id}". Read note://<id> using an id from resources/list.`,
				);
			}
			const raw = await notes.get(noteKey(id));
			const note = raw === null ? null : parseNote(raw);
			if (note === null) {
				throw new ResourceNotFoundError(
					uri.href,
					`No account note found with id "${id}". Call list_notes to find the right note id.`,
				);
			}
			return {
				contents: [
					{
						uri: uri.href,
						mimeType: "text/plain",
						text: note.text,
					},
				],
			};
		},
	);
}
