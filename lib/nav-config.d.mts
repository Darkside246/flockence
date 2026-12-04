export type NavItem = readonly [label: string, href: string, icon: string];
export type NavEntry = NavItem | { item: NavItem; when: "manager" | "agridataManager" };
export type Workspace = { id: string; label: string; items: readonly NavEntry[] };
export const WORKSPACES: readonly Workspace[];
export const BOTTOM_BAR: readonly NavItem[];
export function canManage(role: string | null | undefined): boolean;
export function visibleWorkspaces(session: { role?: string | null; agridata?: boolean | null; production?: { broilers: boolean; layers: boolean } | null } | null | undefined): { id: string; label: string; items: NavItem[] }[];
export function allDestinations(): NavItem[];
