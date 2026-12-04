export type PageAction = readonly [label: string, href: string];
export const PAGE_ACTIONS: Record<string, { primary: PageAction; secondary?: PageAction }>;
export function pageActions(path: string): { primary: PageAction; secondary?: PageAction } | null;
