export declare const DQ_VERSION: string;
export declare const DQ_LIMITS: Readonly<{
  duplicateWindowMinutes: number;
  duplicateLookbackDays: number;
  maxBroilerLiveKg: number;
  weightDropShare: number;
  weightDropWithinDays: number;
  weighingGapDays: number;
  eggGapLookbackDays: number;
  sensorStaleHours: number;
  transferOpenDays: number;
}>;
export type DqArea = "FLOCK" | "DAILY_CHECK" | "FEED" | "DUPLICATE" | "WEIGHT" | "EGGS" | "SENSOR" | "MOVEMENT";
export declare const DQ_IMPACT: Readonly<Record<DqArea, string>>;

export declare function duplicateGroups<R extends { batchId: string | null; date: Date | string; createdAt: Date | string }>(
  rows: R[], what: (row: R) => string, windowMinutes?: number): R[][];

export type WeightFinding = { id: string; date: string; kind: "TOO_HEAVY" | "DROP"; detail: string };
export declare function implausibleWeights(weights: { id: string; date: Date | string; avgWeightKg: number }[]): WeightFinding[];

export declare function weighingGap(input: { ageDays: number | null; lastWeighed: Date | string | null; now: Date | string }):
  { days: number | null; detail: string } | null;

export declare function missingDays(input: { recorded: (Date | string)[]; from: Date | string; to: Date | string }): string[];

export declare function staleSensors(latest: { sensor: string; lastAt: Date | string }[], now: Date | string):
  { sensor: string; lastAt: Date | string; hours: number }[];

export declare function openTransfers<T extends { role: string; status: string; date: Date | string }>(transfers: T[], now: Date | string): T[];

export declare function sortIssues<I extends { severity: string; area: string }>(issues: I[]): I[];
export declare function withImpact<I extends { area: string; impact?: string | null }>(issue: I): I & { impact: string | null };
