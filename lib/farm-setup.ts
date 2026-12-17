import { z } from "zod";

export const barbadosParishes = [
  "Christ Church", "Saint Andrew", "Saint George", "Saint James", "Saint John",
  "Saint Joseph", "Saint Lucy", "Saint Michael", "Saint Peter", "Saint Philip", "Saint Thomas",
] as const;

export const operationLabels = {
  BROILER: "Broilers",
  LAYER: "Layers",
  BOTH: "Broilers and layers",
  OTHER: "Other poultry",
} as const;

// Onboarding (owner, 16 Dec 2026; docs/data-foundation/FARM_DATA_CATALOGUE.md, steps 1 and 2). Codes, never free text,
// so answers can be added up. Every list has a count that fills its grid evenly.
export const roleLabels = { OWNER: "Owner", MANAGER: "Manager", FAMILY: "Family member", EMPLOYEE: "Employee" } as const;
export const purposeLabels = { BUSINESS: "A business", FAMILY: "Food for my family", BOTH: "Both", HOBBY: "A hobby" } as const;
export const speciesLabels = {
  CHICKEN_MEAT: "Chickens for meat", CHICKEN_EGGS: "Chickens for eggs", DUCKS: "Ducks", TURKEYS: "Turkeys",
  SHEEP_BLACKBELLY: "Blackbelly sheep", SHEEP_OTHER: "Other sheep", GOATS: "Goats", CATTLE_BEEF: "Beef cattle",
  CATTLE_DAIRY: "Dairy cattle", PIGS: "Pigs", RABBITS: "Rabbits", BEES: "Bees",
} as const;
export const waterLabels = { MAINS: "Mains water", WELL: "Well", RAINWATER: "Rainwater tank", STANDPIPE: "Standpipe", TRUCKED: "Trucked in", OTHER: "Other" } as const;
export const treatmentLabels = { NONE: "No treatment", CHLORINE: "Chlorine", FILTER: "Filter", OTHER: "Other", UNKNOWN: "Not sure" } as const;
export const powerLabels = { MAINS: "Mains electricity", SOLAR: "Solar", GENERATOR: "Generator", NONE: "No power" } as const;
export const vetLabels = { REGULAR: "Yes, a regular vet", WHEN_NEEDED: "Only when needed", NONE: "No vet" } as const;
export const buyerLabels = { PROCESSOR: "Processor", BUTCHER: "Butcher", MARKET: "Market or roadside", SHOPS: "Shops and restaurants", NEIGHBOURS: "Neighbours and friends", HOUSEHOLD: "Our own household" } as const;
const codes = <T extends Record<string, string>>(labels: T) => Object.keys(labels) as [keyof T & string, ...(keyof T & string)[]];
const animalSchema = z.object({ species: z.enum(codes(speciesLabels)), count: z.number().int().min(0).max(1000000).nullable() }).strict();
export type SetupAnimal = z.infer<typeof animalSchema>;

export const housingLabels = { OPEN_SIDED_HOT: "Open-sided, hot climate", OPEN_SIDED_GOOD: "Open-sided, ventilated", CONTROLLED: "Controlled environment" } as const;
const setupPenSchema = z.object({
  id: z.uuid(), name: z.string().trim().min(1).max(80),
  housingMode: z.enum(["OPEN_SIDED_HOT", "OPEN_SIDED_GOOD", "CONTROLLED"]),
  length: z.number().positive().max(10000), width: z.number().positive().max(10000),
  unit: z.enum(["ft", "m"]), status: z.enum(["ACTIVE", "EMPTY", "MAINTENANCE", "INACTIVE"]),
  capacity: z.number().int().min(0).max(1000000).nullable(),
  occupants: z.number().int().min(0).max(1000000).nullable(),
  notes: z.string().trim().max(500),
}).strict();
export type SetupPen = z.infer<typeof setupPenSchema>;
export const metres = (dimension: number, unit: SetupPen["unit"]) => unit === "ft" ? dimension * 0.3048 : dimension;

export const setupLayerStages = {
  CHICK: "Chick", GROWER: "Grower", PULLET: "Pullet", PRE_LAY: "Pre-lay",
  LAYING: "Laying", MOLT: "Molt", SPENT: "Spent",
} as const;

const setupFlockSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(80),
  productionType: z.enum(["BROILER", "LAYER"]),
  layerStage: z.enum(["CHICK", "GROWER", "PULLET", "PRE_LAY", "LAYING", "MOLT", "SPENT"]).nullable(),
  birds: z.number().int().positive().max(1000000),
  breed: z.string().trim().max(80),
  approximateAgeWeeks: z.number().int().min(0).max(520).nullable(),
  placementDate: z.iso.date().or(z.literal("")),
  penId: z.uuid().or(z.literal("")),
}).strict().superRefine((flock, ctx) => {
  if (flock.productionType === "LAYER" && !flock.layerStage) {
    ctx.addIssue({ code: "custom", path: ["layerStage"], message: "Choose the current stage for the layer flock." });
  }
  if (flock.placementDate && flock.placementDate > new Date().toISOString().slice(0, 10)) {
    ctx.addIssue({ code: "custom", path: ["placementDate"], message: "Placement date cannot be in the future." });
  }
});

export type SetupFlock = z.infer<typeof setupFlockSchema>;

export const farmSetupSchema = z.object({
  name: z.string().trim().max(120),
  operation: z.enum(["", "BROILER", "LAYER", "BOTH", "OTHER"]),
  country: z.string().trim().max(80),
  parish: z.string().trim().max(80),
  community: z.string().trim().max(120),
  unit: z.enum(["ft", "m"]),
  pens: z.array(setupPenSchema).max(30).default([]),
  flocks: z.array(setupFlockSchema).max(30).default([]),
  role: z.enum(["", ...codes(roleLabels)]).default(""),
  purpose: z.enum(["", ...codes(purposeLabels)]).default(""),
  animals: z.array(animalSchema).max(12).default([]),
  water: z.object({
    sources: z.array(z.enum(codes(waterLabels))).max(6),
    tankLitres: z.number().int().min(0).max(10000000).nullable(),
    treatment: z.enum(["", ...codes(treatmentLabels)]),
  }).strict().default({ sources: [], tankLitres: null, treatment: "" }),
  power: z.object({ sources: z.array(z.enum(codes(powerLabels))).max(4), backup: z.enum(["", "YES", "NO"]) }).strict().default({ sources: [], backup: "" }),
  services: z.object({ vet: z.enum(["", ...codes(vetLabels)]), buyers: z.array(z.enum(codes(buyerLabels))).max(6) }).strict().default({ vet: "", buyers: [] }),
}).strict().superRefine((profile, ctx) => {
  if (new Set(profile.animals.map((a) => a.species)).size !== profile.animals.length) {
    ctx.addIssue({ code: "custom", path: ["animals"], message: "Each kind of animal is listed once." });
  }
  if (profile.country.toLowerCase() === "barbados" && profile.parish
    && !barbadosParishes.some((parish) => parish === profile.parish)) {
    ctx.addIssue({ code: "custom", path: ["parish"], message: "Select a Barbados parish." });
  }
  if (new Set(profile.pens.map((pen) => pen.id)).size !== profile.pens.length
    || new Set(profile.pens.map((pen) => pen.name.toLowerCase())).size !== profile.pens.length) {
    ctx.addIssue({ code: "custom", path: ["pens"], message: "Each pen needs a unique name." });
  }
  if (new Set(profile.flocks.map((flock) => flock.id)).size !== profile.flocks.length) {
    ctx.addIssue({ code: "custom", path: ["flocks"], message: "Each flock must have its own setup entry." });
  }
  if (!profile.country && (profile.parish || profile.community)) {
    ctx.addIssue({ code: "custom", path: ["country"], message: "Enter a country for this location." });
  }
});

export type FarmSetup = z.infer<typeof farmSetupSchema>;
