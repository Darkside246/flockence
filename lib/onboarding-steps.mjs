// The farm setup flow, one short topic per page (owner, 16 Dec 2026: "easy, like a flow, next page, with an indicator
// of what page"). Which pages a farm sees depends on its animals: the two poultry pages only when it keeps poultry.
// Pure, so tested. The fields themselves are in lib/farm-setup.ts; the catalogue is docs/data-foundation/FARM_DATA_CATALOGUE.md.

export const POULTRY = Object.freeze(["CHICKEN_MEAT", "CHICKEN_EGGS", "DUCKS", "TURKEYS"]);

export const keepsPoultry = (animals) => (animals ?? []).some((a) => POULTRY.includes(a?.species));

/** The pages, in order, for a farm keeping these animals. */
export function stepsFor(animals) {
  return [
    { id: "farm", label: "Your farm", title: "Tell us about your farm" },
    { id: "animals", label: "Animals", title: "Which animals do you keep?" },
    { id: "location", label: "Location", title: "Where is your farm?" },
    ...(keepsPoultry(animals) ? [
      { id: "housing", label: "Poultry houses", title: "Your poultry houses and pens" },
      { id: "flocks", label: "Flocks", title: "The birds you have now" },
    ] : []),
    { id: "water", label: "Water and power", title: "Water and power" },
    { id: "services", label: "Services", title: "Vets and buyers" },
    { id: "review", label: "Review", title: "Check and finish" },
  ];
}

/** The poultry production type the rest of Flockence uses, from the animals chosen. No poultry is "OTHER". */
export function operationFor(animals) {
  const has = (s) => (animals ?? []).some((a) => a?.species === s);
  if (has("CHICKEN_MEAT") && has("CHICKEN_EGGS")) return "BOTH";
  if (has("CHICKEN_MEAT")) return "BROILER";
  if (has("CHICKEN_EGGS")) return "LAYER";
  return (animals ?? []).length ? "OTHER" : "";
}

/** A farm set up before animals were asked: start the animals page from its poultry type. */
export function animalsFromOperation(operation) {
  const count = null;
  if (operation === "BOTH") return [{ species: "CHICKEN_MEAT", count }, { species: "CHICKEN_EGGS", count }];
  if (operation === "BROILER") return [{ species: "CHICKEN_MEAT", count }];
  if (operation === "LAYER") return [{ species: "CHICKEN_EGGS", count }];
  return [];
}
