// Who may remove whom from a farm. Pure, so the rules are tested without a database.

/**
 * Why `actor` may not remove `target`, or null when the removal is allowed.
 * actor: { id, role }; target: { id, role } | null; owners: how many owners the farm has now.
 */
export function memberRemovalRefusal(actor, target, owners) {
  if (!actor || (actor.role !== "OWNER" && actor.role !== "MANAGER")) return "NOT_ALLOWED";
  if (!target) return "NOT_FOUND";
  if (target.id === actor.id) return "SELF";
  // Supervisors look after Farm Hands and Read Only people; owners and supervisors are the owner's to remove.
  if (actor.role === "MANAGER" && (target.role === "OWNER" || target.role === "MANAGER")) return "NOT_ALLOWED";
  if (target.role === "OWNER" && owners <= 1) return "LAST_OWNER";
  return null;
}

/** The setting keys that belong to one person alone: password, preferences, two-factor and pen access. */
export function memberSettingKeys(userId) {
  return ["AUTH_PASSWORD::", "ACCOUNT_PREFERENCES_V1::", "TWO_FACTOR_V1::", "PEN_ASSIGN_V1::"].map((prefix) => prefix + userId);
}

/** How a session or password-reset row starts when it belongs to this person (they are written with userId first). */
export function memberRowPrefix(userId) {
  return '{"userId":' + JSON.stringify(userId) + ",";
}
