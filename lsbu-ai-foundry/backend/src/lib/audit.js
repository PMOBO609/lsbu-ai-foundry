// Records important actions in activity_logs (the audit trail) and sends in-app notifications.
import { prisma } from "../db.js";

export async function logActivity(userId, action, entityType, entityId, details) {
  await prisma.activityLog.create({
    data: { userId: userId ?? null, action, entityType, entityId: entityId ?? null, details: details ?? null },
  });
}

export async function notify(userIds, type, message, link) {
  const ids = [...new Set(userIds.filter(Boolean))];
  if (ids.length === 0) return;
  await prisma.notification.createMany({
    data: ids.map((userId) => ({ userId, type, message, link: link ?? null })),
  });
}

export async function adminIds() {
  const admins = await prisma.user.findMany({ where: { role: "admin", isActive: true }, select: { id: true } });
  return admins.map((a) => a.id);
}
