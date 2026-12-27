import { env } from "cloudflare:workers";
import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { registerTools } from "./tools.ts";

const handler = createMcpHandler(
	() => {
		const server = new McpServer({ name: "learn-mcp-step-02", version: "1.0.0" });
		registerTools(server, env.NOTES);
		return server;
	},
	{ route: "/mcp" },
);

export default {
	fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
		return handler(request, env, ctx);
	},
} satisfies ExportedHandler<Env>;
