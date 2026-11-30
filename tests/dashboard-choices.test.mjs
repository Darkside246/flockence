import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// farm-preferences.ts is TypeScript; check the list check through the same rules it uses.
const source = readFileSync(new URL("../lib/farm-preferences.ts", import.meta.url), "utf8");

test("the dashboard choices are farm settings that can be saved", () => {
  assert.match(source, /"dashboard_hidden"/);
  assert.match(source, /"dashboard_cameras_hidden"/);
});

test("a saved dashboard choice must be a short list of names", async () => {
  const { isNameList } = await import("../lib/farm-preferences.ts");
  assert.equal(isNameList(JSON.stringify(["MINI", "DOOR"])), true);
  assert.equal(isNameList("[]"), true);
  assert.equal(isNameList("MINI"), false);
  assert.equal(isNameList(JSON.stringify([1])), false);
  assert.equal(isNameList(JSON.stringify([""])), false);
  assert.equal(isNameList(JSON.stringify(Array.from({ length: 51 }, (_, i) => "c" + i))), false);
});
