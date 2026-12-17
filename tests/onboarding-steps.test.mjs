import test from "node:test";
import assert from "node:assert/strict";
import { stepsFor, operationFor, keepsPoultry, animalsFromOperation } from "../lib/onboarding-steps.mjs";

const a = (...species) => species.map((s) => ({ species: s, count: null }));

test("poultry pages only for farms with poultry", () => {
  assert.deepEqual(stepsFor(a("GOATS")).map((s) => s.id), ["farm", "animals", "location", "water", "services", "review"]);
  assert.deepEqual(stepsFor(a("DUCKS", "GOATS")).map((s) => s.id), ["farm", "animals", "location", "housing", "flocks", "water", "services", "review"]);
  assert.equal(keepsPoultry([]), false);
});

test("the poultry type follows the animals", () => {
  assert.equal(operationFor(a("CHICKEN_MEAT", "CHICKEN_EGGS")), "BOTH");
  assert.equal(operationFor(a("CHICKEN_MEAT", "SHEEP_BLACKBELLY")), "BROILER");
  assert.equal(operationFor(a("CHICKEN_EGGS")), "LAYER");
  assert.equal(operationFor(a("RABBITS")), "OTHER");
  assert.equal(operationFor([]), "");
});

test("an older profile starts its animals from its poultry type", () => {
  assert.deepEqual(animalsFromOperation("BOTH").map((x) => x.species), ["CHICKEN_MEAT", "CHICKEN_EGGS"]);
  assert.deepEqual(animalsFromOperation("OTHER"), []);
});
