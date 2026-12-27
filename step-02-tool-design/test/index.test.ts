import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

const MCP_URL = "https://example.com/mcp";
const PROTOCOL_VERSION = "2026-07-28";
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MISSING_ID = "00000000-0000-4000-8000-000000000000";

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

type TextBlock = { type: string; text?: string };

type CallToolResult = {
	isError?: boolean;
	content?: TextBlock[];
	structuredContent?: Record<string, unknown>;
};

type RpcBody = {
	id?: number;
	error?: { code: number; message: string };
	result?: Record<string, unknown>;
};

async function rpc(
	method: string,
	name: string | undefined,
	params: Record<string, unknown>,
	id: number,
): Promise<{ status: number; body: RpcBody }> {
	const response = await exports.default.fetch(MCP_URL, {
		method: "POST",
		headers: mcpHeaders(method, name),
		body: JSON.stringify({
			jsonrpc: "2.0",
			id,
			method,
			params: { ...params, _meta: envelope() },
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
		return { status: response.status, body: JSON.parse(frame ?? raw) as RpcBody };
	}
	return { status: response.status, body: JSON.parse(raw) as RpcBody };
}

async function callTool(name: string, args: Record<string, unknown>, id: number) {
	return rpc("tools/call", name, { name, arguments: args }, id);
}

function errorText(result: CallToolResult | undefined): string {
	return (result?.content ?? []).map((block) => block.text ?? "").join("\n");
}

describe("notes toolset on Workers KV", () => {
	it("lists all four notes tools with descriptions, schemas and annotations", async () => {
		const { status, body } = await rpc("tools/list", undefined, {}, 1);
		expect(status).toBe(200);
		expect(body.error).toBeUndefined();

		type Tool = {
			name: string;
			description?: string;
			inputSchema?: { properties?: Record<string, unknown>; required?: string[] };
			annotations?: Record<string, boolean>;
		};
		const tools = (body.result?.tools ?? []) as Tool[];
		expect(tools.map((tool) => tool.name).sort()).toEqual([
			"create_note",
			"delete_note",
			"get_note",
			"list_notes",
		]);

		const byName = Object.fromEntries(tools.map((tool) => [tool.name, tool]));
		for (const tool of tools) {
			expect(tool.description?.length ?? 0).toBeGreaterThan(40);
			expect(tool.inputSchema?.properties).toBeDefined();
		}

		expect(byName.list_notes.annotations?.readOnlyHint).toBe(true);
		expect(byName.get_note.annotations?.readOnlyHint).toBe(true);
		expect(byName.delete_note.annotations?.destructiveHint).toBe(true);
		expect(byName.delete_note.annotations?.readOnlyHint).toBe(false);
		expect(byName.create_note.annotations?.readOnlyHint).toBe(false);
		expect(byName.create_note.inputSchema?.required).toEqual(
			expect.arrayContaining(["title", "text"]),
		);
		expect(byName.get_note.inputSchema?.required).toContain("id");
	});

	it("handles 20 concurrent create_note calls, then reads, lists, deletes and missing ids concurrently", async () => {
		const count = 20;
		const payloads = Array.from({ length: count }, (_, i) => ({
			title: `Concurrent note ${i + 1}`,
			text: `Called Ali at Karachi Foods, follow-up ${i + 1}`,
		}));

		const created = await Promise.all(
			payloads.map((payload, i) => callTool("create_note", payload, i + 1)),
		);

		type Note = { id: string; title: string; text: string; createdAt: string };
		const notes: Note[] = [];
		for (let i = 0; i < created.length; i++) {
			const { status, body } = created[i];
			expect(status).toBe(200);
			expect(body.error).toBeUndefined();
			const result = body.result as CallToolResult | undefined;
			expect(result?.isError).toBeUndefined();
			const note = result?.structuredContent?.note as Note | undefined;
			expect(note).toBeDefined();
			expect(note?.id).toMatch(UUID_V4);
			expect(note?.title).toBe(payloads[i].title);
			expect(note?.text).toBe(payloads[i].text);
			notes.push(note as Note);
		}
		expect(new Set(notes.map((note) => note.id)).size).toBe(count);

		const [getResults, listResult, missingResult] = await Promise.all([
			Promise.all(notes.map((note, i) => callTool("get_note", { id: note.id }, 100 + i))),
			callTool("list_notes", { limit: 50 }, 200),
			callTool("get_note", { id: MISSING_ID }, 201),
		]);

		for (let i = 0; i < getResults.length; i++) {
			const { status, body } = getResults[i];
			expect(status).toBe(200);
			expect(body.error).toBeUndefined();
			const result = body.result as CallToolResult | undefined;
			expect(result?.isError).toBeUndefined();
			const note = result?.structuredContent?.note as Note | undefined;
			expect(note?.id).toBe(notes[i].id);
			expect(note?.text).toBe(notes[i].text);
			expect(note?.title).toBe(notes[i].title);
		}

		expect(listResult.status).toBe(200);
		expect(listResult.body.error).toBeUndefined();
		const listPayload = (listResult.body.result as CallToolResult | undefined)?.structuredContent as
			| { notes: Array<{ id: string; title: string }>; count: number; total: number }
			| undefined;
		expect(listPayload).toBeDefined();
		const listedIds = new Set((listPayload?.notes ?? []).map((note) => note.id));
		for (const note of notes) expect(listedIds.has(note.id)).toBe(true);
		expect(listPayload?.count).toBeLessThanOrEqual(50);
		expect(listPayload?.total).toBeGreaterThanOrEqual(count);

		expect(missingResult.status).toBe(200);
		expect(missingResult.body.error).toBeUndefined();
		const missing = missingResult.body.result as CallToolResult | undefined;
		expect(missing?.isError).toBe(true);
		expect(errorText(missing)).toContain(MISSING_ID);
		expect(errorText(missing)).toContain("list_notes");

		const deleted = await Promise.all(
			notes.map((note, i) => callTool("delete_note", { id: note.id }, 300 + i)),
		);
		for (let i = 0; i < deleted.length; i++) {
			const { status, body } = deleted[i];
			expect(status).toBe(200);
			expect(body.error).toBeUndefined();
			const result = body.result as CallToolResult | undefined;
			expect(result?.isError).toBeUndefined();
			expect(result?.structuredContent?.deleted).toBe(true);
			expect(result?.structuredContent?.id).toBe(notes[i].id);
			expect(result?.structuredContent?.title).toBe(notes[i].title);
		}

		const afterDelete = await Promise.all(
			notes.slice(0, 5).map((note, i) => callTool("get_note", { id: note.id }, 400 + i)),
		);
		for (const { status, body } of afterDelete) {
			expect(status).toBe(200);
			expect(body.error).toBeUndefined();
			const result = body.result as CallToolResult | undefined;
			expect(result?.isError).toBe(true);
			expect(errorText(result)).toContain("No account note found");
		}
	});

	it("returns clear, recoverable errors for invalid input and missing notes", async () => {
		const emptyCreate = await callTool("create_note", { title: "", text: "" }, 1);
		expect(emptyCreate.status).toBe(200);
		expect(emptyCreate.body.error).toBeUndefined();
		const emptyResult = emptyCreate.body.result as CallToolResult | undefined;
		expect(emptyResult?.isError).toBe(true);
		expect(errorText(emptyResult)).toMatch(/title|text/i);

		const badId = await callTool("get_note", { id: "not-a-note-id" }, 2);
		expect(badId.status).toBe(200);
		expect(badId.body.error).toBeUndefined();
		const badIdResult = badId.body.result as CallToolResult | undefined;
		expect(badIdResult?.isError).toBe(true);
		expect(errorText(badIdResult)).toContain("note id");

		const badLimit = await callTool("list_notes", { limit: 0 }, 3);
		expect(badLimit.status).toBe(200);
		expect(badLimit.body.error).toBeUndefined();
		const badLimitResult = badLimit.body.result as CallToolResult | undefined;
		expect(badLimitResult?.isError).toBe(true);
		expect(errorText(badLimitResult)).toMatch(/limit/i);

		const missingDelete = await callTool("delete_note", { id: MISSING_ID }, 4);
		expect(missingDelete.status).toBe(200);
		expect(missingDelete.body.error).toBeUndefined();
		const missingDeleteResult = missingDelete.body.result as CallToolResult | undefined;
		expect(missingDeleteResult?.isError).toBe(true);
		expect(errorText(missingDeleteResult)).toContain("list_notes");
	});
});
