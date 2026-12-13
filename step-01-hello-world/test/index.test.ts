import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

const MCP_URL = "https://example.com/mcp";
const PROTOCOL_VERSION = "2026-07-28";

function mcpHeaders(method: string, name?: string): HeadersInit {
	const headers: Record<string, string> = {
		"content-type": "application/json",
		accept: "application/json, text/event-stream",
		"MCP-Protocol-Version": PROTOCOL_VERSION,
		"Mcp-Method": method,
	};
	if (name !== undefined) headers["Mcp-Name"] = name;
	return headers;
}

function envelope() {
	return {
		"io.modelcontextprotocol/protocolVersion": PROTOCOL_VERSION,
		"io.modelcontextprotocol/clientCapabilities": {},
	};
}

async function callGreet(name: string, id: number) {
	const response = await exports.default.fetch(MCP_URL, {
		method: "POST",
		headers: mcpHeaders("tools/call", "greet"),
		body: JSON.stringify({
			jsonrpc: "2.0",
			id,
			method: "tools/call",
			params: { name: "greet", arguments: { name }, _meta: envelope() },
		}),
	});

	const contentType = response.headers.get("content-type") ?? "";
	const raw = await response.text();
	if (contentType.includes("text/event-stream")) {
		const frame = raw
			.split("\n")
			.filter((line) => line.startsWith("data:"))
			.map((line) => line.slice(5).trim())
			.find((data) => data.startsWith("{"));
		return { status: response.status, body: JSON.parse(frame ?? raw) };
	}
	return { status: response.status, body: JSON.parse(raw) };
}

describe("stateless /mcp handler", () => {
	it("answers 20 concurrent greet calls with each caller's own name", async () => {
		const names = Array.from({ length: 20 }, (_, i) => `learner-${i + 1}`);

		const results = await Promise.all(names.map((name, i) => callGreet(name, i + 1)));

		for (let i = 0; i < results.length; i++) {
			const { status, body } = results[i];
			expect(status).toBe(200);
			expect(body.error).toBeUndefined();
			expect(body.id).toBe(i + 1);

			const text = body.result.content[0].text as string;
			expect(text).toBe(`Hello, ${names[i]}! Nice to meet you.`);
		}
	});
});
