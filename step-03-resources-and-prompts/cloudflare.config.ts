import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		name: "learn-mcp-step-03",
		compatibilityDate: "2026-12-22",
		entrypoint,
		env: {
			NOTES: bindings.kv({ id: "7eb3fd07ec014bad87b658ca67bfab19" }),
		},
	},
});
