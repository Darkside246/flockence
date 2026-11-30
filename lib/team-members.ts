import { prisma } from "@/lib/prisma";
import { currentFarmId } from "@/lib/operations";
import { memberRemovalRefusal, memberRowPrefix, memberSettingKeys } from "@/lib/team-member-rules.mjs";

/**
 * Removes a person from this farm: signs them out everywhere and deletes their account. Their farm records stay;
 * records that named them (tasks, treatments, health cases, the audit log) keep their history with the name cleared.
 * Throws the refusal code (NOT_ALLOWED, NOT_FOUND, SELF, LAST_OWNER) when the removal is not allowed.
 */
export async function removeTeamMember(actorId: string, userId: string) {
  const farmId = currentFarmId();
  return prisma.$transaction(async (tx) => {
    // The same lock as role changes, so two owners cannot remove each other at the same moment.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${farmId}, 0))::text`;
    const actor = await tx.user.findFirst({ where: { id: actorId, farmId }, select: { id: true, role: true } });
    const target = await tx.user.findFirst({ where: { id: userId, farmId }, select: { id: true, name: true, email: true, role: true } });
    const owners = await tx.user.count({ where: { farmId, role: "OWNER" } });
    const refusal = memberRemovalRefusal(actor, target, owners);
    if (refusal || !target) throw new Error(refusal ?? "NOT_FOUND");

    const rowPrefix = memberRowPrefix(target.id);
    await tx.setting.deleteMany({
      where: {
        farmId,
        OR: [
          { key: { in: memberSettingKeys(target.id) } },
          { key: { startsWith: "AUTH_SESSION::" }, value: { startsWith: rowPrefix } },
          { key: { startsWith: "AUTH_RESET::" }, value: { startsWith: rowPrefix } },
        ],
      },
    });
    await tx.auditLog.create({
      data: {
        farmId, userId: actorId, action: "FARM_MEMBER_REMOVED", entity: "User", entityId: target.id,
        beforeJson: JSON.stringify({ name: target.name, email: target.email, role: target.role }),
      },
    });
    await tx.user.delete({ where: { id: target.id } });
    return { id: target.id, name: target.name };
  });
}
