import type { GetPromptResult, McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

export function registerPrompts(server: McpServer): void {
	server.registerPrompt(
		"summarize_notes",
		{
			title: "Summarize account notes",
			description:
				"Summarize Stockroom's account notes for the sales team, optionally limited to one tag or topic. The prompt tells the model to use the notes tools and note:// resources.",
			argsSchema: z.object({
				tag: z
					.string()
					.trim()
					.min(1, "Tag must be at least 1 character.")
					.max(50, "Keep the tag to 50 characters or fewer.")
					.optional()
					.describe(
						'Optional tag or topic to focus the summary, such as "pricing" or "Karachi". Omit to summarize all notes.',
					),
			}),
		},
		({ tag }): GetPromptResult => {
			const scope = tag
				? `Only include notes that mention or are tagged "${tag}".`
				: "Cover all current account notes.";
			const intro = tag
				? `Summarize Stockroom's account notes for "${tag}" for the sales team.`
				: "Summarize Stockroom's account notes for the sales team.";
			return {
				description: tag ? `Summarize notes for ${tag}` : "Summarize all account notes",
				messages: [
					{
						role: "user",
						content: {
							type: "text",
							text: [
								intro,
								scope,
								"Use the notes tools and resources: call list_notes to see which notes exist and get_note to read the full text of any note you need. When a note is attached as a note://<id> resource, read it with resources/read instead of guessing its contents.",
								"Group the summary by account or customer, include clear follow-ups and dates, and cite each note by its id. If no notes match, say so plainly.",
							].join("\n"),
						},
					},
				],
			};
		},
	);
}
