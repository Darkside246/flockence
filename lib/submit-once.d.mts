export function createSubmitGate(onChange?: (busy: boolean) => void): { readonly busy: boolean; wrap<A extends any[]>(handler: (...args: A) => unknown): (...args: A) => Promise<void> };
