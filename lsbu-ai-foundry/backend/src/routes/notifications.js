// /api/notifications - each user's in-app notifications
import { Router } from "express";
import { prisma } from "../db.js";
import { asyncRoute, HttpError, parseId } from "../lib/errors.js";

const router = Router();

router.get("/", asyncRoute(async (req, res) => {
  const [items, unread] = await Promise.all([
    prisma.notification.findMany({ where: { userId: req.user.id }, orderBy: { createdAt: "desc" }, take: Number(req.query.limit) || 50 }),
    prisma.notification.count({ where: { userId: req.user.id, isRead: false } }),
  ]);
  res.json({ items, unread });
}));

router.patch("/:id/read", asyncRoute(async (req, res) => {
  const id = parseId(req.params.id);
  const n = await prisma.notification.findUnique({ where: { id } });
  if (!n || n.userId !== req.user.id) throw new HttpError(404, "Notification not found.");
  res.json(await prisma.notification.update({ where: { id }, data: { isRead: true } }));
}));

router.post("/read-all", asyncRoute(async (req, res) => {
  const result = await prisma.notification.updateMany({ where: { userId: req.user.id, isRead: false }, data: { isRead: true } });
  res.json({ updated: result.count });
}));

export default router;
