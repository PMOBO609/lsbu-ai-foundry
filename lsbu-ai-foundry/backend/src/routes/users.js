// /api/users - user and role management (admin only), plus a team list for assignment dropdowns
import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../db.js";
import { asyncRoute, validate, HttpError, parseId } from "../lib/errors.js";
import { requireRole } from "../middleware/auth.js";
import { logActivity } from "../lib/audit.js";

const router = Router();

const userSelect = {
  id: true, name: true, email: true, role: true, jobTitle: true, isActive: true,
  departmentId: true, department: { select: { name: true } }, createdAt: true,
};

// engineers + admins, for "assign to" dropdowns (staff only)
router.get("/team", requireRole("engineer", "admin"), asyncRoute(async (req, res) => {
  const team = await prisma.user.findMany({
    where: { role: { in: ["engineer", "admin"] }, isActive: true },
    select: { id: true, name: true, role: true, jobTitle: true },
    orderBy: { name: "asc" },
  });
  res.json(team);
}));

router.get("/", requireRole("admin"), asyncRoute(async (req, res) => {
  const { search = "", role = "" } = req.query;
  const users = await prisma.user.findMany({
    where: {
      ...(role ? { role: String(role) } : {}),
      ...(search ? { OR: [{ name: { contains: String(search), mode: "insensitive" } }, { email: { contains: String(search), mode: "insensitive" } }] } : {}),
    },
    select: userSelect,
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
  });
  res.json(users);
}));

const baseUser = {
  name: z.string().trim().min(2, "Enter a name.").max(100),
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  role: z.enum(["requester", "engineer", "admin"], { errorMap: () => ({ message: "Choose a role." }) }),
  departmentId: z.coerce.number().int().positive().nullable().optional(),
  jobTitle: z.string().trim().max(100).optional().nullable(),
};
const password = z.string().min(8, "Password must be at least 8 characters.").regex(/[A-Za-z]/, "Include a letter.").regex(/[0-9]/, "Include a number.");

router.post("/", requireRole("admin"), asyncRoute(async (req, res) => {
  const data = validate(z.object({ ...baseUser, password }), req.body);
  if (await prisma.user.findUnique({ where: { email: data.email } })) {
    throw new HttpError(409, "That email is already used.", { email: "That email is already used." });
  }
  const user = await prisma.user.create({
    data: {
      name: data.name, email: data.email, role: data.role, departmentId: data.departmentId ?? null,
      jobTitle: data.jobTitle || null, passwordHash: await bcrypt.hash(data.password, 12),
    },
    select: userSelect,
  });
  await logActivity(req.user.id, `Created user ${user.name} (${user.role})`, "user", user.id);
  res.status(201).json(user);
}));

router.put("/:id", requireRole("admin"), asyncRoute(async (req, res) => {
  const id = parseId(req.params.id);
  const data = validate(z.object({ ...baseUser, password: password.optional().or(z.literal("")) }), req.body);
  const existing = await prisma.user.findUnique({ where: { id } });
  if (!existing) throw new HttpError(404, "User not found.");
  if (id === req.user.id && data.role !== "admin") throw new HttpError(400, "You can't remove your own admin role.");
  const clash = await prisma.user.findUnique({ where: { email: data.email } });
  if (clash && clash.id !== id) throw new HttpError(409, "That email is already used.", { email: "That email is already used." });

  const user = await prisma.user.update({
    where: { id },
    data: {
      name: data.name, email: data.email, role: data.role, departmentId: data.departmentId ?? null, jobTitle: data.jobTitle || null,
      ...(data.password ? { passwordHash: await bcrypt.hash(data.password, 12) } : {}),
    },
    select: userSelect,
  });
  const changes = existing.role !== user.role ? ` (role ${existing.role} → ${user.role})` : "";
  await logActivity(req.user.id, `Updated user ${user.name}${changes}`, "user", id);
  res.json(user);
}));

router.patch("/:id/status", requireRole("admin"), asyncRoute(async (req, res) => {
  const id = parseId(req.params.id);
  const { isActive } = validate(z.object({ isActive: z.boolean() }), req.body);
  if (id === req.user.id) throw new HttpError(400, "You can't deactivate your own account.");
  const user = await prisma.user.update({ where: { id }, data: { isActive }, select: userSelect });
  await logActivity(req.user.id, `${isActive ? "Activated" : "Deactivated"} user ${user.name}`, "user", id);
  res.json(user);
}));

export default router;
