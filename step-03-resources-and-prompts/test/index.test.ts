import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { handler } from "../src/index.ts";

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

async function parseRpcResponse(response: Response): Promise<{ status: number; body: RpcBody }> {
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

function rpcRequest(method: string, name: string | undefined, params: Record<string, unknown>, id: number): Request {
	return new Request(MCP_URL, {
		method: "POST",
		headers: mcpHeaders(method, name),
		body: JSON.stringify({
			jsonrpc: "2.0",
			id,
			method,
			params: { ...params, _meta: envelope() },
		}),
	});
}

async function rpc(
	method: string,
	name: string | undefined,
	params: Record<string, unknown>,
	id: number,
): Promise<{ status: number; body: RpcBody }> {
	const response = await exports.default.fetch(rpcRequest(method, name, params, id));
	return parseRpcResponse(response);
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

type SseMessage = { method?: string; params?: Record<string, unknown> };

function createSseReader(reader: ReadableStreamDefaultReader<Uint8Array>) {
	const decoder = new TextDecoder();
	let buffer = "";
	return {
		async next(timeoutMs = 3000): Promise<SseMessage | null> {
			const deadline = Date.now() + timeoutMs;
			while (true) {
				const boundary = buffer.indexOf("\n\n");
				if (boundary !== -1) {
					const frame = buffer.slice(0, boundary);
					buffer = buffer.slice(boundary + 2);
					const data = frame
						.split("\n")
						.filter((line) => line.startsWith("data:"))
						.map((line) => line.slice(5).trim())
						.join("");
					if (data.startsWith("{")) return JSON.parse(data) as SseMessage;
					continue;
				}
				const remaining = deadline - Date.now();
				if (remaining <= 0) return null;
				const result = await Promise.race([
					reader.read(),
					new Promise<null>((resolve) => setTimeout(() => resolve(null), remaining)),
				]);
				if (result === null || result.done) return null;
				buffer += decoder.decode(result.value, { stream: true });
			}
		},
	};
}

describe("resources, prompts and list-changed notifications", () => {
	it("lists notes as resources, serves the note://{id} template and reads the note text", async () => {
		const text = "Attach this Karachi Foods note text to the conversation.";
		const created = await callTool("create_note", { title: "Karachi Foods resource note", text }, 1);
		expect(created.body.error).toBeUndefined();
		const structured = created.body.result?.structuredContent as { note?: { id: string } } | undefined;
		const note = structured?.note;
		expect(note?.id).toMatch(UUID_V4);

		const list = await rpc("resources/list", undefined, {}, 2);
		expect(list.status).toBe(200);
		expect(list.body.error).toBeUndefined();
		type Resource = { uri: string; name: string; description?: string; mimeType?: string };
		const resources = (list.body.result?.resources ?? []) as Resource[];
		const listed = resources.find((resource) => resource.uri === `note://${note!.id}`);
		expect(listed).toBeDefined();
		expect(listed?.name).toBe("Karachi Foods resource note");
		expect(listed?.mimeType).toBe("text/plain");

		const templates = await rpc("resources/templates/list", undefined, {}, 3);
		expect(templates.status).toBe(200);
		expect(templates.body.error).toBeUndefined();
		type Template = { name: string; uriTemplate: string; mimeType?: string };
		const resourceTemplates = (templates.body.result?.resourceTemplates ?? []) as Template[];
		const template = resourceTemplates.find((entry) => entry.uriTemplate === "note://{id}");
		expect(template).toBeDefined();
		expect(template?.mimeType).toBe("text/plain");

		const uri = `note://${note!.id}`;
		const read = await rpc("resources/read", uri, { uri }, 4);
		expect(read.status).toBe(200);
		expect(read.body.error).toBeUndefined();
		type Contents = { uri: string; mimeType?: string; text?: string };
		const contents = (read.body.result?.contents ?? []) as Contents[];
		expect(contents).toHaveLength(1);
		expect(contents[0].uri).toBe(uri);
		expect(contents[0].mimeType).toBe("text/plain");
		expect(contents[0].text).toBe(text);

		const missingUri = `note://${MISSING_ID}`;
		const missing = await rpc("resources/read", missingUri, { uri: missingUri }, 5);
		expect(missing.status).toBe(200);
		expect(missing.body.error).toBeDefined();
		expect(missing.body.error?.message).toContain(MISSING_ID);

		await callTool("delete_note", { id: note!.id }, 6);
	});

	it("lists summarize_notes and returns messages with and without the optional tag", async () => {
		const list = await rpc("prompts/list", undefined, {}, 1);
		expect(list.status).toBe(200);
		expect(list.body.error).toBeUndefined();
		type PromptArgument = { name: string; description?: string; required?: boolean };
		type Prompt = { name: string; description?: string; arguments?: PromptArgument[] };
		const prompts = (list.body.result?.prompts ?? []) as Prompt[];
		const prompt = prompts.find((entry) => entry.name === "summarize_notes");
		expect(prompt).toBeDefined();
		expect(prompt?.description?.length ?? 0).toBeGreaterThan(20);
		const tagArgument = prompt?.arguments?.find((argument) => argument.name === "tag");
		expect(tagArgument).toBeDefined();
		expect(tagArgument?.required).not.toBe(true);

		type PromptMessage = { role: string; content: { type: string; text?: string } };
		const withoutTag = await rpc("prompts/get", "summarize_notes", { name: "summarize_notes" }, 2);
		expect(withoutTag.status).toBe(200);
		expect(withoutTag.body.error).toBeUndefined();
		const withoutMessages = (withoutTag.body.result?.messages ?? []) as PromptMessage[];
		expect(withoutMessages.length).toBeGreaterThan(0);
		const withoutText = withoutMessages.map((message) => message.content.text ?? "").join("\n");
		expect(withoutText).toContain("list_notes");
		expect(withoutText).toContain("get_note");
		expect(withoutText).toContain("note://");

		const withTag = await rpc(
			"prompts/get",
			"summarize_notes",
			{ name: "summarize_notes", arguments: { tag: "Karachi pricing" } },
			3,
		);
		expect(withTag.status).toBe(200);
		expect(withTag.body.error).toBeUndefined();
		const withMessages = (withTag.body.result?.messages ?? []) as PromptMessage[];
		expect(withMessages.length).toBeGreaterThan(0);
		const withText = withMessages.map((message) => message.content.text ?? "").join("\n");
		expect(withText).toContain("Karachi pricing");
	});

	it("publishes resource list-changed notifications on an open subscriptions/listen stream", async () => {
		const listenResponse = await handler.fetch(
			rpcRequest("subscriptions/listen", undefined, {
				notifications: { resourcesListChanged: true },
			}, 900),
		);
		expect(listenResponse.status).toBe(200);
		expect(listenResponse.body).not.toBeNull();
		const reader = listenResponse.body!.getReader();
		const sse = createSseReader(reader);

		const ack = await sse.next();
		expect(ack?.method).toBe("notifications/subscriptions/acknowledged");
		const notifications = ack?.params?.notifications as { resourcesListChanged?: boolean } | undefined;
		expect(notifications?.resourcesListChanged).toBe(true);

		const created = await parseRpcResponse(
			await handler.fetch(
				rpcRequest(
					"tools/call",
					"create_note",
					{
						name: "create_note",
						arguments: { title: "List changed note", text: "Watchers should hear about this note." },
					},
					901,
				),
			),
		);
		expect(created.body.error).toBeUndefined();
		const structured = created.body.result?.structuredContent as { note?: { id: string } } | undefined;
		const note = structured?.note;
		expect(note?.id).toBeDefined();
		const createdChanged = await sse.next();
		expect(createdChanged?.method).toBe("notifications/resources/list_changed");

		await parseRpcResponse(
			await handler.fetch(
				rpcRequest("tools/call", "delete_note", { name: "delete_note", arguments: { id: note!.id } }, 902),
			),
		);
		const deletedChanged = await sse.next();
		expect(deletedChanged?.method).toBe("notifications/resources/list_changed");

		await reader.cancel();
	});
});
