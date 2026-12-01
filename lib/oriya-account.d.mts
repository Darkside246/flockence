export declare function farmIdForBusiness(businessId: string): string;
export declare function readProvisionRequest(body: unknown): { requestId: string; businessId: string; farmId: string; farmName: string; link: { keyId: string; secret: string } } | null;
export declare function newSignIn(): { state: string; verifier: string; challenge: string };
export declare function sealSignIn(secret: string, value: { state: string; verifier: string; businessId?: string }, nowMs?: number): string;
export declare function openSignIn(secret: string, cookie: string | null | undefined, nowMs?: number): { state: string; verifier: string; businessId?: string } | null;
export declare function sameState(a: unknown, b: unknown): boolean;
export type OriyaIdentity = { oriyaUserId: string; name: string; role: "OWNER" | "MANAGER" | "WORKER" | "READ_ONLY"; businessId: string; businessName: string; farmId: string };
export declare function readIdentity(json: unknown, binding?: {businessId: string; farmId: string} | null): OriyaIdentity | null;
export declare function oriyaUserEmail(oriyaUserId: string, farmId: string): string;

export declare function farmLinkId(businessId: string): string;
export declare function farmOwnershipProof(secret: string, businessId: string, requestId: string, keyHash: string): string;
export type ResolveRequest = { businessId: string; requestId: string; proof: {keyHash: string; mac: string} | null };
export declare function readResolveRequest(body: unknown): ResolveRequest | null;
export declare function matchingFarmIds(ask: ResolveRequest, candidates: Array<{farmId: string; keyId: string; secret: string}>): string[];
