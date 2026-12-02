import { expect, test } from "vitest";
import { isRecord } from "./objects";

test("isRecord rejects null and primitives", () => {
	expect(isRecord({})).toBe(true);
	expect(isRecord(null)).toBe(false);
	expect(isRecord("positions")).toBe(false);
});
