export interface HelpTopic { id: string; group: string; where: string; q: string; steps: readonly string[] }
export const HELP_GROUPS: readonly string[];
export const HELP_TOPICS: readonly HelpTopic[];
/** The menu's own name for the page a step or answer opens. */
export function pageName(where: string): string;
