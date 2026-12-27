import { env } from "cloudflare:workers";
import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { registerPrompts } from "./prompts.ts";
import { registerResources } from "./resources.ts";
import { registerTools } from "./tools.ts";

export const handler = createMcpHandler(
	() => {
		const server = new McpServer({ name: "learn-mcp-step-03", version: "1.0.0" });
		registerTools(server, env.NOTES, () => handler.notify.resourcesChanged());
		registerResources(server, env.NOTES);
		registerPrompts(server);
		return server;
	},
	{ route: "/mcp" },
);

export default {
	fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
		return handler(request, env, ctx);
	},
} satisfies ExportedHandler<Env>;
