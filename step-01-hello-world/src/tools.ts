import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

export function registerTools(server: McpServer): void {
	server.registerTool(
		"greet",
		{
			title: "Greet",
			description:
				"Return a friendly greeting for a person by name. Use this when the user asks to be greeted, says hello, or asks you to greet someone.",
			inputSchema: z.object({
				name: z.string().describe("The name of the person to greet."),
			}),
		},
		async ({ name }) => ({
			content: [{ type: "text", text: `Hello, ${name}! Nice to meet you.` }],
		}),
	);

	server.registerTool(
		"get_time",
		{
			title: "Get current time",
			description:
				"Return the current date and time, optionally in a specific IANA timezone. Use this for any question about what time or date it is now.",
			inputSchema: z.object({
				timezone: z
					.string()
					.optional()
					.describe(
						"Optional IANA timezone name, such as \"Asia/Karachi\" or \"America/New_York\". Defaults to UTC.",
					),
			}),
		},
		async ({ timezone }) => {
			const zone = timezone ?? "UTC";
			try {
				const formatted = new Intl.DateTimeFormat("en-US", {
					dateStyle: "full",
					timeStyle: "long",
					timeZone: zone,
				}).format(new Date());
				return {
					content: [{ type: "text", text: `The current time in ${zone} is ${formatted}.` }],
				};
			} catch {
				return {
					isError: true,
					content: [
						{
							type: "text",
							text: `Unknown timezone "${zone}". Use an IANA name such as "Asia/Karachi".`,
						},
					],
				};
			}
		},
	);
}
