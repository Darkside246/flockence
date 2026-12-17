import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { preferencesFromSetup, PARISH_CENTRES } from "../lib/onboarding-autofill.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const farm = (extra = {}) => ({ country: "Barbados", parish: "Saint Philip", community: "Six Roads", flocks: [], ...extra });

test("a Barbados parish gives the weather pin and name when the farm has none", () => {
  assert.deepEqual(preferencesFromSetup(farm()), [
    { key: "weather_latitude", value: "13.1150" }, { key: "weather_longitude", value: "-59.4700" },
    { key: "weather_location_name", value: "Six Roads, Saint Philip" },
  ]);
  assert.equal(Object.keys(PARISH_CENTRES).length, 11);
});

test("never overwrites a pin, a name or a breed the farm set itself", () => {
  assert.deepEqual(preferencesFromSetup(farm(), { weather_latitude: "13.2", weather_longitude: "-59.5" }), []);
  const out = preferencesFromSetup(farm(), { weather_location_name: "Home farm" });
  assert.ok(!out.some((p) => p.key === "weather_location_name"));
  assert.deepEqual(preferencesFromSetup(farm({ parish: "", flocks: [{ breed: "Cobb 500" }] }), { default_breed: "Ross 308" }), []);
});

test("no parish or outside Barbados: no pin", () => {
  assert.deepEqual(preferencesFromSetup(farm({ parish: "" })), []);
  assert.deepEqual(preferencesFromSetup(farm({ country: "Trinidad and Tobago", parish: "Saint Philip" })), []);
});

test("one breed across the flocks becomes the usual breed; mixed breeds do not", () => {
  assert.deepEqual(preferencesFromSetup(farm({ parish: "", flocks: [{ breed: "Cobb 500" }, { breed: " cobb 500" }, { breed: "" }] })), [{ key: "default_breed", value: "Cobb 500" }]);
  assert.deepEqual(preferencesFromSetup(farm({ parish: "", flocks: [{ breed: "Cobb 500" }, { breed: "Ross 308" }] })), []);
});

test("finishing setup fills the farm's existing fields, and adds no new screens", () => {
  assert.match(read("app/api/farm-setup/route.ts"), /preferencesFromSetup\(profile,/);
  for (const key of ["weather_latitude", "weather_longitude", "weather_location_name", "default_breed"]) {
    assert.match(read("lib/farm-preferences.ts"), new RegExp('"' + key + '"'), key + " is an existing farm setting");
  }
});
