import { z } from "zod";

export const NOTES_PREFIX = "note:";

export const noteIdSchema = z
	.string()
	.regex(
		/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
		"Use the 36-character note id returned by create_note or list_notes.",
	)
	.describe("The id of one account note, exactly as returned by create_note or list_notes.");

export const noteSchema = z.object({
	id: noteIdSchema,
	title: z.string(),
	text: z.string(),
	createdAt: z.string(),
});

export const noteSummarySchema = z.object({
	id: noteIdSchema,
	title: z.string(),
	createdAt: z.string(),
	preview: z.string(),
});

export type Note = z.infer<typeof noteSchema>;
export type NoteSummary = z.infer<typeof noteSummarySchema>;
export type NoteMetadata = { title: string; createdAt: string; preview: string };

export function noteKey(id: string): string {
	return `${NOTES_PREFIX}${id}`;
}

export function parseNote(raw: string): Note | null {
	try {
		const result = noteSchema.safeParse(JSON.parse(raw));
		return result.success ? result.data : null;
	} catch {
		return null;
	}
}

export async function listNoteSummaries(notes: KVNamespace): Promise<NoteSummary[]> {
	const listing = await notes.list({ prefix: NOTES_PREFIX });
	return listing.keys.flatMap((key) => {
		const id = key.name.slice(NOTES_PREFIX.length);
		if (!noteIdSchema.safeParse(id).success) return [];
		const metadata = key.metadata as Partial<NoteMetadata> | null;
		if (!metadata || typeof metadata.title !== "string" || typeof metadata.createdAt !== "string") {
			return [];
		}
		return [
			{
				id,
				title: metadata.title,
				createdAt: metadata.createdAt,
				preview: typeof metadata.preview === "string" ? metadata.preview : "",
			},
		];
	});
}
