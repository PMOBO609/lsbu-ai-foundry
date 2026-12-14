// /api/departments - list is public (needed on the register form); adding one is admin only
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { asyncRoute, validate, HttpError } from "../lib/errors.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { logActivity } from "../lib/audit.js";

const router = Router();

router.get("/", asyncRoute(async (req, res) => {
  res.json(await prisma.department.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }));
}));

router.post("/", requireAuth, requireRole("admin"), asyncRoute(async (req, res) => {
  const { name } = validate(z.object({ name: z.string().trim().min(2, "Enter a department name.").max(100) }), req.body);
  if (await prisma.department.findUnique({ where: { name } })) throw new HttpError(409, "That department already exists.");
  const dept = await prisma.department.create({ data: { name } });
  await logActivity(req.user.id, `Added department ${name}`, "department", dept.id);
  res.status(201).json(dept);
}));

export default router;
