// /api/auth - login, register (staff accounts), current user
import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../db.js";
import { asyncRoute, validate, HttpError } from "../lib/errors.js";
import { requireAuth, signToken } from "../middleware/auth.js";
import { logActivity } from "../lib/audit.js";

const router = Router();

const publicUser = (u) => ({
  id: u.id, name: u.name, email: u.email, role: u.role, jobTitle: u.jobTitle,
  departmentId: u.departmentId, department: u.department?.name ?? null,
});

// very small brute-force protection: 10 failed logins per email per 15 minutes
const failedLogins = new Map();
function tooManyAttempts(email) {
  const entry = failedLogins.get(email);
  if (!entry) return false;
  if (Date.now() - entry.first > 15 * 60 * 1000) { failedLogins.delete(email); return false; }
  return entry.count >= 10;
}
function recordFailure(email) {
  const entry = failedLogins.get(email) || { count: 0, first: Date.now() };
  entry.count += 1;
  failedLogins.set(email, entry);
}

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

router.post("/login", asyncRoute(async (req, res) => {
  const { email, password } = validate(loginSchema, req.body);
  if (tooManyAttempts(email)) throw new HttpError(429, "Too many failed attempts. Please wait 15 minutes and try again.");

  const user = await prisma.user.findUnique({ where: { email }, include: { department: true } });
  const ok = user && (await bcrypt.compare(password, user.passwordHash));
  if (!ok) {
    recordFailure(email);
    throw new HttpError(401, "Email or password is incorrect.");
  }
  if (!user.isActive) throw new HttpError(403, "This account has been deactivated. Please contact the AI Foundry team.");

  failedLogins.delete(email);
  await logActivity(user.id, "Signed in", "user", user.id);
  res.json({ token: signToken(user), user: publicUser(user) });
}));

const registerSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name.").max(100),
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: z.string()
    .min(8, "Password must be at least 8 characters.")
    .regex(/[A-Za-z]/, "Password must include a letter.")
    .regex(/[0-9]/, "Password must include a number."),
  departmentId: z.coerce.number().int().positive("Choose your department."),
  jobTitle: z.string().trim().max(100).optional().or(z.literal("")),
});

// Anyone can register, but only as Staff / Requester. Admins create engineer/admin accounts.
router.post("/register", asyncRoute(async (req, res) => {
  const data = validate(registerSchema, req.body);
  const exists = await prisma.user.findUnique({ where: { email: data.email } });
  if (exists) throw new HttpError(409, "An account with this email already exists.", { email: "An account with this email already exists." });
  const dept = await prisma.department.findUnique({ where: { id: data.departmentId } });
  if (!dept) throw new HttpError(400, "Choose your department.", { departmentId: "Choose your department." });

  const user = await prisma.user.create({
    data: {
      name: data.name, email: data.email, role: "requester", departmentId: data.departmentId,
      jobTitle: data.jobTitle || null, passwordHash: await bcrypt.hash(data.password, 12),
    },
    include: { department: true },
  });
  await logActivity(user.id, "Registered an account", "user", user.id);
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
}));

router.get("/me", requireAuth, asyncRoute(async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user.id }, include: { department: true } });
  res.json(publicUser(user));
}));

export default router;
export { publicUser };
