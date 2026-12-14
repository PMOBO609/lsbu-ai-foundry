// Checks the JWT on every protected request and loads the current user from the database.
import jwt from "jsonwebtoken";
import { prisma } from "../db.js";
import { HttpError } from "../lib/errors.js";

export function signToken(user) {
  return jwt.sign({ sub: user.id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || "8h" });
}

export async function requireAuth(req, res, next) {
  try {
    const header = req.get("authorization") || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : null;
    if (!token) throw new HttpError(401, "Please sign in.");
    let payload;
    try {
      payload = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      throw new HttpError(401, "Your session has expired. Please sign in again.");
    }
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, name: true, email: true, role: true, isActive: true, departmentId: true, jobTitle: true },
    });
    if (!user || !user.isActive) throw new HttpError(401, "This account is not active.");
    req.user = user; // the role always comes from the database, never from the browser
    next();
  } catch (err) {
    next(err);
  }
}

// Usage: router.get("/x", requireRole("admin"), handler)
export const requireRole = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) return next(new HttpError(403, "You don't have permission to do that."));
  next();
};
