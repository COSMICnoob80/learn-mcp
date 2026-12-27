import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		name: "learn-mcp-step-02",
		compatibilityDate: "2026-12-22",
		entrypoint,
		env: {
			NOTES: bindings.kv({ id: "8785e10de35f46f38366382fb779c267" }),
		},
	},
});
