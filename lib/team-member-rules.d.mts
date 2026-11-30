export type MemberRemovalRefusal = "NOT_ALLOWED" | "NOT_FOUND" | "SELF" | "LAST_OWNER";
export function memberRemovalRefusal(
  actor: { id: string; role: string } | null,
  target: { id: string; role: string } | null,
  owners: number,
): MemberRemovalRefusal | null;
export function memberSettingKeys(userId: string): string[];
export function memberRowPrefix(userId: string): string;
