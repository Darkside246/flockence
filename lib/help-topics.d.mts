export interface HelpTopic { id: string; group: string; where: string; q: string; steps: readonly string[] }
export const HELP_GROUPS: readonly string[];
export const HELP_TOPICS: readonly HelpTopic[];
