import { z } from "zod";

// Deliberately bad example for comparison only. It is not registered on the server.
export const badNotesTool = {
	// Vague name, and no description at all: the model has nothing to match a rep's request against.
	name: "doNotes",
	inputSchema: z.object({
		// Free text instead of an enum: the model can send anything and the handler has to guess.
		action: z.string(),
		// z.any() is the point of this example: any value at any size gets through.
		data: z.any(),
		id: z.string().optional(),
	}),
};
