export const PARISH_CENTRES: Readonly<Record<string, [number, number]>>;
export function preferencesFromSetup(
  profile: { country?: string; parish?: string; community?: string; flocks?: { breed?: string }[] } | null | undefined,
  existing?: Record<string, string | undefined>,
): { key: string; value: string }[];
