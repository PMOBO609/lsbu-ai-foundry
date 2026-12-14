// Prototype mode only (npm run build:demo).
// A copy of the Express API rules that runs inside the browser, so the prototype can be opened
// without installing Node or PostgreSQL. Data starts from a dump of the real seeded database and
// is kept in this browser's localStorage. The real app (npm run build) never includes this file.
import { z } from "zod";
import seed from "./seed.json";
import {
  CATEGORIES, PRIORITIES, RECOMMENDATIONS, CRITERIA, calculateScore, OPPORTUNITY_STATUSES,
  PROJECT_STATUSES, TASK_STATUSES, BENEFIT_CATEGORIES, BENEFIT_UNITS, opportunityStatusForProject,
} from "../../../shared/constants.js";

const STORE_KEY = "aiFoundryPrototypeDb";
const DEMO_PASSWORD = "Password1!";
const SEED_TIME = Date.parse(seed.users[0].createdAt); // when the dump was taken

// ---------- storage ----------
const DATE_KEYS = /(At|Date)$/;
function freshDb() {
  const db = structuredClone(seed);
  // move every date forward so the demo always looks current (charts show the last six months)
  const shift = Math.max(0, Date.now() - SEED_TIME);
  for (const rows of Object.values(db)) {
    for (const row of rows) {
      for (const k of Object.keys(row)) {
        if (DATE_KEYS.test(k) && row[k]) row[k] = new Date(Date.parse(row[k]) + shift).toISOString();
      }
    }
  }
  for (const u of db.users) u.passwordHash = null; // null = the shared demo password
  return db;
}
function loadDb() {
  try {
    const saved = localStorage.getItem(STORE_KEY);
    if (saved) return JSON.parse(saved);
  } catch { /* storage blocked: fall back to memory */ }
  return freshDb();
}
let db = loadDb();
function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(db)); } catch { /* memory only */ } }
export function resetPrototypeData() { db = freshDb(); save(); }

// ---------- helpers ----------
class HttpError extends Error { constructor(status, message, fields) { super(message); this.status = status; this.fields = fields; } }
const nowIso = () => new Date().toISOString();
const nextId = (table) => db[table].reduce((m, r) => Math.max(m, r.id), 0) + 1;
const byId = (table, id) => db[table].find((r) => r.id === Number(id));
const person = (id) => { const u = byId("users", id); return u ? { id: u.id, name: u.name } : null; };
const deptName = (id) => byId("departments", id)?.name ?? null;
const isStaff = (u) => u.role === "engineer" || u.role === "admin";
const desc = (k) => (a, b) => String(b[k] ?? "").localeCompare(String(a[k] ?? ""));
const asc = (k) => (a, b) => (a[k] == null) - (b[k] == null) || String(a[k] ?? "").localeCompare(String(b[k] ?? ""));
const contains = (v, s) => String(v ?? "").toLowerCase().includes(s.toLowerCase());
const toIso = (v) => (v === "" || v == null ? null : new Date(v).toISOString());

function validate(schema, data) {
  const r = schema.safeParse(data ?? {});
  if (!r.success) {
    const fields = {};
    for (const i of r.error.issues) { const k = i.path.join(".") || "form"; if (!fields[k]) fields[k] = i.message; }
    throw new HttpError(400, "Please check the highlighted fields.", fields);
  }
  return r.data;
}
const parseId = (v) => { const id = Number(v); if (!Number.isInteger(id) || id < 1) throw new HttpError(400, "Invalid id."); return id; };
function requireRole(user, ...roles) { if (!roles.includes(user.role)) throw new HttpError(403, "You don't have permission to do that."); }

function logActivity(userId, action, entityType, entityId) {
  db.activity.push({ id: nextId("activity"), userId: userId ?? null, action, entityType, entityId: entityId ?? null, details: null, createdAt: nowIso() });
}
function notify(userIds, type, message, link) {
  for (const userId of [...new Set(userIds.filter(Boolean))]) {
    db.notifications.push({ id: nextId("notifications"), userId, type, message, link: link ?? null, isRead: false, createdAt: nowIso() });
  }
}
const adminIds = () => db.users.filter((u) => u.role === "admin" && u.isActive).map((u) => u.id);

async function hash(pw) {
  try {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("aif:" + pw));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch { return "plain:" + pw; }
}
async function passwordOk(user, pw) { return user.passwordHash ? user.passwordHash === (await hash(pw)) : pw === DEMO_PASSWORD; }

const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, jobTitle: u.jobTitle, departmentId: u.departmentId, department: deptName(u.departmentId) });
const tokenFor = (u) => `prototype.${u.id}.${Date.now()}`;

// ---------- shapes (match the Prisma includes in the real routes) ----------
const latestAssessment = (oppId) => db.assessments.filter((a) => a.opportunityId === oppId).sort(desc("createdAt"))[0];
const projectFor = (oppId) => db.projects.find((p) => p.opportunityId === oppId);
function oppListShape(o, user) {
  const p = projectFor(o.id);
  const out = {
    ...o, department: { id: o.departmentId, name: deptName(o.departmentId) }, assignee: person(o.assigneeId),
    project: p ? { id: p.id, status: p.status, progress: p.progress } : null,
  };
  if (isStaff(user)) out.latestScore = latestAssessment(o.id)?.overallScore ?? null;
  return out;
}
function loadOppForUser(id, user) {
  const o = byId("opportunities", id);
  if (!o || (!isStaff(user) && o.requesterId !== user.id)) throw new HttpError(404, "Opportunity not found.");
  return o;
}

// ---------- validation schemas (same rules as the server) ----------
const text = (min, label, max = 5000) => z.string().trim().min(min, `${label} must be at least ${min} characters.`).max(max);
const opportunitySchema = z.object({
  title: text(5, "Title", 150),
  problem: text(20, "The problem description"),
  departmentId: z.coerce.number({ invalid_type_error: "Choose a department." }).int().positive("Choose a department."),
  requesterName: text(2, "Requester name", 100),
  requesterEmail: z.string().trim().toLowerCase().email("Enter a valid email address."),
  category: z.enum(CATEGORIES, { errorMap: () => ({ message: "Choose a category." }) }),
  currentProcess: text(10, "Current process"),
  proposedImprovement: text(10, "Proposed improvement"),
  expectedBenefits: text(10, "Expected benefits"),
  estimatedTimeSaved: z.union([z.literal(""), z.null(), z.coerce.number().min(0, "Can't be negative.").max(10000, "That seems too high.")]).optional(),
  priority: z.enum(PRIORITIES, { errorMap: () => ({ message: "Choose a priority." }) }),
  supportingInfo: z.string().trim().max(5000).optional().or(z.literal("")),
});
const assessmentSchema = z.object({
  ...Object.fromEntries(CRITERIA.map((c) => [c.key, z.coerce.number().int().min(1, `${c.label}: score 1-5.`).max(5, `${c.label}: score 1-5.`)])),
  recommendation: z.enum(RECOMMENDATIONS, { errorMap: () => ({ message: "Choose a recommendation." }) }),
  technicalNotes: z.string().trim().max(5000).optional().or(z.literal("")),
  comments: z.string().trim().max(5000).optional().or(z.literal("")),
});
const password = z.string().min(8, "Password must be at least 8 characters.").regex(/[A-Za-z]/, "Password must include a letter.").regex(/[0-9]/, "Password must include a number.");
const baseUser = {
  name: z.string().trim().min(2, "Enter a name.").max(100),
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  role: z.enum(["requester", "engineer", "admin"], { errorMap: () => ({ message: "Choose a role." }) }),
  departmentId: z.coerce.number().int().positive().nullable().optional(),
  jobTitle: z.string().trim().max(100).optional().nullable(),
};
const dateField = z.union([z.literal(""), z.null(), z.coerce.date({ invalid_type_error: "Enter a valid date." })]).optional();
const taskSchema = z.object({
  title: z.string().trim().min(3, "Enter a task.").max(200),
  status: z.enum(TASK_STATUSES).optional(),
  assigneeId: z.coerce.number().int().positive().nullable().optional(),
  dueDate: dateField,
});
const benefitSchema = z.object({
  projectId: z.coerce.number({ invalid_type_error: "Choose a project." }).int().positive("Choose a project."),
  category: z.enum(BENEFIT_CATEGORIES, { errorMap: () => ({ message: "Choose a category." }) }),
  description: z.string().trim().min(5, "Describe the benefit.").max(2000),
  estimatedValue: z.coerce.number({ invalid_type_error: "Enter a number." }).min(0, "Can't be negative."),
  realisedValue: z.union([z.literal(""), z.null(), z.coerce.number().min(0, "Can't be negative.")]).optional(),
  unit: z.enum(BENEFIT_UNITS, { errorMap: () => ({ message: "Choose a unit." }) }),
  measurementDate: dateField,
  evidence: z.string().trim().max(5000).optional().or(z.literal("")),
  responsibleId: z.coerce.number().int().positive().nullable().optional(),
});

// ---------- route table ----------
const routes = [];
const on = (method, pattern, handler, { open = false } = {}) => {
  const keys = [];
  const re = new RegExp("^" + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return "([^/]+)"; }) + "$");
  routes.push({ method, re, keys, handler, open });
};

// ===== auth =====
on("POST", "/auth/login", async ({ body }) => {
  const { email, password: pw } = validate(z.object({ email: z.string().trim().toLowerCase().email("Enter a valid email address."), password: z.string().min(1, "Enter your password.") }), body);
  const user = db.users.find((u) => u.email === email);
  if (!user || !(await passwordOk(user, pw))) throw new HttpError(401, "Email or password is incorrect.");
  if (!user.isActive) throw new HttpError(403, "This account has been deactivated. Please contact the AI Foundry team.");
  logActivity(user.id, "Signed in", "user", user.id);
  return { token: tokenFor(user), user: publicUser(user) };
}, { open: true });

on("POST", "/auth/register", async ({ body }) => {
  const data = validate(z.object({
    name: z.string().trim().min(2, "Enter your full name.").max(100),
    email: z.string().trim().toLowerCase().email("Enter a valid email address."),
    password,
    departmentId: z.coerce.number().int().positive("Choose your department."),
    jobTitle: z.string().trim().max(100).optional().or(z.literal("")),
  }), body);
  if (db.users.some((u) => u.email === data.email)) throw new HttpError(409, "An account with this email already exists.", { email: "An account with this email already exists." });
  if (!byId("departments", data.departmentId)) throw new HttpError(400, "Choose your department.", { departmentId: "Choose your department." });
  const user = { id: nextId("users"), name: data.name, email: data.email, role: "requester", jobTitle: data.jobTitle || null, isActive: true, departmentId: data.departmentId, passwordHash: await hash(data.password), createdAt: nowIso(), updatedAt: nowIso() };
  db.users.push(user);
  logActivity(user.id, "Registered an account", "user", user.id);
  return { status: 201, data: { token: tokenFor(user), user: publicUser(user) } };
}, { open: true });

on("GET", "/auth/me", ({ user }) => publicUser(user));

// ===== departments =====
on("GET", "/departments", () => [...db.departments].sort(asc("name")).map((d) => ({ id: d.id, name: d.name })), { open: true });

// ===== users =====
const userShape = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, jobTitle: u.jobTitle, isActive: u.isActive, departmentId: u.departmentId, department: u.departmentId ? { name: deptName(u.departmentId) } : null, createdAt: u.createdAt });
on("GET", "/users/team", ({ user }) => {
  requireRole(user, "engineer", "admin");
  return db.users.filter((u) => ["engineer", "admin"].includes(u.role) && u.isActive).sort(asc("name")).map((u) => ({ id: u.id, name: u.name, role: u.role, jobTitle: u.jobTitle }));
});
on("GET", "/users", ({ user, query }) => {
  requireRole(user, "admin");
  const s = query.get("search") || ""; const role = query.get("role") || "";
  return db.users.filter((u) => (!role || u.role === role) && (!s || contains(u.name, s) || contains(u.email, s)))
    .sort((a, b) => (b.isActive - a.isActive) || a.name.localeCompare(b.name)).map(userShape);
});
on("POST", "/users", async ({ user, body }) => {
  requireRole(user, "admin");
  const data = validate(z.object({ ...baseUser, password }), body);
  if (db.users.some((u) => u.email === data.email)) throw new HttpError(409, "That email is already used.", { email: "That email is already used." });
  const u = { id: nextId("users"), name: data.name, email: data.email, role: data.role, departmentId: data.departmentId ?? null, jobTitle: data.jobTitle || null, isActive: true, passwordHash: await hash(data.password), createdAt: nowIso(), updatedAt: nowIso() };
  db.users.push(u);
  logActivity(user.id, `Created user ${u.name} (${u.role})`, "user", u.id);
  return { status: 201, data: userShape(u) };
});
on("PUT", "/users/:id", async ({ user, body, params }) => {
  requireRole(user, "admin");
  const id = parseId(params.id);
  const data = validate(z.object({ ...baseUser, password: password.optional().or(z.literal("")) }), body);
  const existing = byId("users", id);
  if (!existing) throw new HttpError(404, "User not found.");
  if (id === user.id && data.role !== "admin") throw new HttpError(400, "You can't remove your own admin role.");
  const clash = db.users.find((u) => u.email === data.email);
  if (clash && clash.id !== id) throw new HttpError(409, "That email is already used.", { email: "That email is already used." });
  const oldRole = existing.role;
  Object.assign(existing, { name: data.name, email: data.email, role: data.role, departmentId: data.departmentId ?? null, jobTitle: data.jobTitle || null, updatedAt: nowIso() });
  if (data.password) existing.passwordHash = await hash(data.password);
  logActivity(user.id, `Updated user ${existing.name}${oldRole !== existing.role ? ` (role ${oldRole} → ${existing.role})` : ""}`, "user", id);
  return userShape(existing);
});
on("PATCH", "/users/:id/status", ({ user, body, params }) => {
  requireRole(user, "admin");
  const id = parseId(params.id);
  const { isActive } = validate(z.object({ isActive: z.boolean() }), body);
  if (id === user.id) throw new HttpError(400, "You can't deactivate your own account.");
  const u = byId("users", id); if (!u) throw new HttpError(404, "User not found.");
  u.isActive = isActive;
  logActivity(user.id, `${isActive ? "Activated" : "Deactivated"} user ${u.name}`, "user", id);
  return userShape(u);
});

// ===== opportunities =====
const SORTABLE = ["reference", "title", "submittedAt", "priority", "status", "requesterName"];
on("GET", "/opportunities", ({ user, query }) => {
  let rows = db.opportunities;
  if (!isStaff(user) || query.get("mine") === "true") rows = rows.filter((o) => o.requesterId === user.id);
  const s = query.get("search");
  if (s) rows = rows.filter((o) => ["reference", "title", "requesterName", "problem"].some((f) => contains(o[f], s)));
  if (query.get("departmentId")) rows = rows.filter((o) => o.departmentId === Number(query.get("departmentId")));
  for (const f of ["category", "status", "priority"]) if (query.get(f)) rows = rows.filter((o) => o[f] === query.get(f));
  const sort = SORTABLE.includes(query.get("sort")) ? query.get("sort") : "submittedAt";
  rows = [...rows].sort(query.get("order") === "asc" ? asc(sort) : desc(sort));
  return rows.map((o) => oppListShape(o, user));
});

on("POST", "/opportunities", ({ user, body }) => {
  const data = validate(opportunitySchema, body);
  if (!byId("departments", data.departmentId)) throw new HttpError(400, "Choose a department.", { departmentId: "Choose a department." });
  const id = nextId("opportunities");
  const o = {
    id, reference: `AIF-${new Date().getFullYear()}-${String(id).padStart(4, "0")}`, ...data,
    estimatedTimeSaved: data.estimatedTimeSaved === "" || data.estimatedTimeSaved == null ? null : Number(data.estimatedTimeSaved),
    supportingInfo: data.supportingInfo || null, status: "Submitted", decisionNote: null,
    requesterId: user.id, assigneeId: null, submittedAt: nowIso(), updatedAt: nowIso(),
  };
  db.opportunities.push(o);
  logActivity(user.id, `Submitted opportunity ${o.reference}`, "opportunity", id);
  notify(adminIds(), "submitted", `New opportunity ${o.reference}: ${o.title}`, `/opportunities/${id}`);
  notify([user.id], "submitted", `Your opportunity ${o.reference} was received. We'll review it soon.`, `/opportunities/${id}`);
  return { status: 201, data: o };
});

on("GET", "/opportunities/:id", ({ user, params }) => {
  const id = parseId(params.id);
  const o = loadOppForUser(id, user);
  const r = byId("users", o.requesterId);
  const out = { ...oppListShape(o, user), requester: r ? { id: r.id, name: r.name, email: r.email } : null };
  if (isStaff(user)) {
    out.assessments = db.assessments.filter((a) => a.opportunityId === id).sort(desc("createdAt"))
      .map((a) => { const u = byId("users", a.assessorId); return { ...a, assessor: u ? { name: u.name, role: u.role } : null }; });
  }
  out.history = db.activity.filter((a) => a.entityType === "opportunity" && a.entityId === id).sort(desc("createdAt"))
    .map((a) => ({ ...a, user: a.userId ? { name: byId("users", a.userId)?.name } : null }));
  return out;
});

on("PUT", "/opportunities/:id", ({ user, body, params }) => {
  const id = parseId(params.id);
  const o = loadOppForUser(id, user);
  const ownerEditable = o.requesterId === user.id && ["Submitted", "Awaiting Information"].includes(o.status);
  if (user.role !== "admin" && !ownerEditable) throw new HttpError(403, "You can only edit your own request while it is Submitted or Awaiting Information.");
  const data = validate(opportunitySchema, body);
  Object.assign(o, data, {
    estimatedTimeSaved: data.estimatedTimeSaved === "" || data.estimatedTimeSaved == null ? null : Number(data.estimatedTimeSaved),
    supportingInfo: data.supportingInfo || null, updatedAt: nowIso(),
  });
  logActivity(user.id, "Edited the opportunity details", "opportunity", id);
  return o;
});

on("PATCH", "/opportunities/:id/assign", ({ user, body, params }) => {
  requireRole(user, "admin");
  const id = parseId(params.id);
  const { assigneeId } = validate(z.object({ assigneeId: z.coerce.number().int().positive().nullable() }), body);
  const o = loadOppForUser(id, user);
  let name = null;
  if (assigneeId) {
    const p = byId("users", assigneeId);
    if (!p || !["engineer", "admin"].includes(p.role) || !p.isActive) throw new HttpError(400, "Choose an active AI Foundry team member.");
    name = p.name;
  }
  o.assigneeId = assigneeId; o.updatedAt = nowIso();
  const proj = projectFor(id);
  if (proj && assigneeId) proj.engineerId = assigneeId;
  logActivity(user.id, name ? `Assigned to ${name}` : "Removed the assigned team member", "opportunity", id);
  if (assigneeId) notify([assigneeId], "assigned", `You have been assigned ${o.reference}: ${o.title}`, `/opportunities/${id}`);
  return { ok: true };
});

on("POST", "/opportunities/:id/assessments", ({ user, body, params }) => {
  requireRole(user, "engineer", "admin");
  const id = parseId(params.id);
  const o = loadOppForUser(id, user);
  if (["Rejected", "Completed"].includes(o.status)) throw new HttpError(400, `This opportunity is ${o.status.toLowerCase()} and can't be assessed.`);
  const data = validate(assessmentSchema, body);
  const overallScore = calculateScore(data);
  const a = { id: nextId("assessments"), opportunityId: id, assessorId: user.id, ...data, technicalNotes: data.technicalNotes || null, comments: data.comments || null, overallScore, createdAt: nowIso() };
  db.assessments.push(a);
  if (o.status === "Submitted") { o.status = "Under Review"; o.updatedAt = nowIso(); } // never approved automatically
  logActivity(user.id, `Assessed: score ${overallScore}/100, recommends "${data.recommendation}"`, "opportunity", id);
  return { status: 201, data: a };
});

const DECISIONS = {
  review: { to: "Under Review", from: ["Submitted", "Awaiting Information", "On Hold"], label: "Moved to Under Review" },
  "request-info": { to: "Awaiting Information", from: ["Submitted", "Under Review"], needsNote: true, label: "Requested more information" },
  approve: { to: "Approved", from: ["Submitted", "Under Review", "Awaiting Information", "On Hold"], label: "Approved" },
  reject: { to: "Rejected", from: ["Submitted", "Under Review", "Awaiting Information", "On Hold"], needsNote: true, label: "Rejected" },
  hold: { to: "On Hold", from: ["Submitted", "Under Review", "Awaiting Information"], label: "Put on hold" },
};
on("POST", "/opportunities/:id/decision", ({ user, body, params }) => {
  requireRole(user, "admin");
  const id = parseId(params.id);
  const { action, note } = validate(z.object({ action: z.enum(Object.keys(DECISIONS)), note: z.string().trim().max(2000).optional().or(z.literal("")) }), body);
  const rule = DECISIONS[action];
  const o = byId("opportunities", id);
  if (!o) throw new HttpError(404, "Opportunity not found.");
  if (projectFor(id)) throw new HttpError(400, "This opportunity already has a project. Manage it from Project Tracking.");
  if (!rule.from.includes(o.status)) throw new HttpError(400, `Can't do that while the status is "${o.status}".`);
  if (rule.needsNote && !note) throw new HttpError(400, "Please add a note for the requester.", { note: "Please add a note for the requester." });
  if (action === "approve" && !db.assessments.some((a) => a.opportunityId === id)) throw new HttpError(400, "Assess the opportunity before approving it.");
  o.status = rule.to; o.decisionNote = note || o.decisionNote; o.updatedAt = nowIso();
  if (action === "approve") {
    db.projects.push({ id: nextId("projects"), opportunityId: id, name: o.title, description: o.proposedImprovement, managerId: user.id, engineerId: o.assigneeId, startDate: nowIso(), targetDate: null, progress: 0, status: "Approved", createdAt: nowIso(), updatedAt: nowIso() });
  }
  logActivity(user.id, rule.label + (note ? `: "${note}"` : ""), "opportunity", id);
  const messages = {
    review: `${o.reference} is now under review.`,
    "request-info": `More information is needed for ${o.reference}: ${note}`,
    approve: `Good news: ${o.reference} has been approved and will become a project.`,
    reject: `${o.reference} was not approved: ${note}`,
    hold: `${o.reference} has been put on hold.`,
  };
  const type = { review: "status", "request-info": "info-requested", approve: "approved", reject: "rejected", hold: "status" }[action];
  notify([o.requesterId], type, messages[action], `/opportunities/${id}`);
  if (action === "approve" && o.assigneeId) notify([o.assigneeId], "assigned", `Project created for ${o.reference}. You are the assigned engineer.`, "/projects");
  return { ok: true, status: rule.to };
});

on("POST", "/opportunities/:id/respond", ({ user, body, params }) => {
  const id = parseId(params.id);
  const o = loadOppForUser(id, user);
  if (o.requesterId !== user.id) throw new HttpError(403, "Only the requester can reply.");
  if (o.status !== "Awaiting Information") throw new HttpError(400, "No information has been requested for this opportunity.");
  const { message } = validate(z.object({ message: z.string().trim().min(5, "Please write a reply.").max(5000) }), body);
  o.status = "Under Review";
  o.supportingInfo = [o.supportingInfo, `Reply (${new Date().toLocaleDateString("en-GB")}): ${message}`].filter(Boolean).join("\n\n");
  o.updatedAt = nowIso();
  logActivity(user.id, `Requester replied: "${message}"`, "opportunity", id);
  notify(adminIds(), "status", `${o.reference}: the requester has replied with more information.`, `/opportunities/${id}`);
  return { ok: true };
});

// ===== projects =====
const canEdit = (user, p) => user.role === "admin" || p.engineerId === user.id;
function loadProject(id) { const p = byId("projects", id); if (!p) throw new HttpError(404, "Project not found."); return p; }
function mustEdit(user, p) { if (!canEdit(user, p)) throw new HttpError(403, "Only an admin or the project's assigned engineer can change this project."); }
const oppOf = (p) => byId("opportunities", p.opportunityId);
const touch = (p) => { p.updatedAt = nowIso(); };

function afterStatusChange(user, p, status) {
  const o = oppOf(p);
  o.status = opportunityStatusForProject(status); o.updatedAt = nowIso();
  logActivity(user.id, `Project moved to ${status}`, "project", p.id);
  logActivity(user.id, `Project status: ${status}`, "opportunity", p.opportunityId);
  const who = [o.requesterId, p.managerId];
  if (status === "Completed") notify(who, "completed", `${o.reference} "${p.name}" has been completed.`, `/opportunities/${o.id}`);
  else notify(who, "progress", `${o.reference} "${p.name}" moved to ${status}.`, `/opportunities/${o.id}`);
}

on("GET", "/projects", ({ user }) => {
  requireRole(user, "engineer", "admin");
  return [...db.projects].sort(desc("updatedAt")).map((p) => {
    const o = oppOf(p); const tasks = db.tasks.filter((t) => t.projectId === p.id);
    return {
      ...p, opportunity: { reference: o.reference, priority: o.priority, department: { name: deptName(o.departmentId) } },
      engineer: person(p.engineerId), manager: person(p.managerId),
      _count: { tasks: tasks.length, milestones: db.milestones.filter((m) => m.projectId === p.id).length },
      tasksDone: tasks.filter((t) => t.status === "Done").length, canEdit: canEdit(user, p),
    };
  });
});

on("GET", "/projects/:id", ({ user, params }) => {
  requireRole(user, "engineer", "admin");
  const p = loadProject(parseId(params.id)); const o = oppOf(p);
  return {
    ...p,
    opportunity: { id: o.id, reference: o.reference, title: o.title, requesterName: o.requesterName, category: o.category, priority: o.priority, department: { name: deptName(o.departmentId) } },
    engineer: person(p.engineerId), manager: person(p.managerId),
    tasks: db.tasks.filter((t) => t.projectId === p.id).sort((a, b) => asc("status")(a, b) || asc("dueDate")(a, b)).map((t) => ({ ...t, assignee: person(t.assigneeId) })),
    milestones: db.milestones.filter((m) => m.projectId === p.id).sort(asc("dueDate")),
    updates: db.updates.filter((u) => u.projectId === p.id).sort(desc("createdAt")).map((u) => ({ ...u, author: person(u.authorId) })),
    benefits: db.benefits.filter((b) => b.projectId === p.id).sort(desc("createdAt")).map((b) => ({ ...b, responsible: person(b.responsibleId) })),
    canEdit: canEdit(user, p),
  };
});

on("PUT", "/projects/:id", ({ user, body, params }) => {
  requireRole(user, "engineer", "admin");
  const id = parseId(params.id); const p = loadProject(id); mustEdit(user, p);
  const data = validate(z.object({
    name: z.string().trim().min(3, "Enter a project name.").max(150),
    description: z.string().trim().min(5, "Enter a description.").max(5000),
    managerId: z.coerce.number().int().positive().nullable().optional(),
    engineerId: z.coerce.number().int().positive().nullable().optional(),
    startDate: dateField, targetDate: dateField,
    progress: z.coerce.number().int().min(0, "0-100").max(100, "0-100"),
    status: z.enum(PROJECT_STATUSES),
  }).refine((d) => !d.startDate || !d.targetDate || d.targetDate >= d.startDate, { message: "Target date must be after the start date.", path: ["targetDate"] }), body);
  const oldStatus = p.status; const oldEngineer = p.engineerId;
  Object.assign(p, {
    name: data.name, description: data.description, startDate: toIso(data.startDate), targetDate: toIso(data.targetDate),
    progress: data.status === "Completed" ? 100 : data.progress, status: data.status,
  });
  if (user.role === "admin") { p.managerId = data.managerId ?? null; p.engineerId = data.engineerId ?? null; }
  touch(p);
  if (user.role === "admin" && data.engineerId && data.engineerId !== oldEngineer) {
    oppOf(p).assigneeId = data.engineerId;
    notify([data.engineerId], "assigned", `You have been assigned to the project "${p.name}".`, `/projects/${id}`);
  }
  logActivity(user.id, "Edited project details", "project", id);
  if (data.status !== oldStatus) afterStatusChange(user, p, data.status);
  return p;
});

on("PATCH", "/projects/:id/status", ({ user, body, params }) => {
  requireRole(user, "engineer", "admin");
  const id = parseId(params.id); const p = loadProject(id); mustEdit(user, p);
  const { status } = validate(z.object({ status: z.enum(PROJECT_STATUSES, { errorMap: () => ({ message: "Unknown status." }) }) }), body);
  if (status === p.status) return p;
  p.status = status;
  if (status === "Completed") p.progress = 100;
  if (status === "Planning" && !p.startDate) p.startDate = nowIso();
  touch(p);
  afterStatusChange(user, p, status);
  return p;
});

on("POST", "/projects/:id/updates", ({ user, body, params }) => {
  requireRole(user, "engineer", "admin");
  const id = parseId(params.id); const p = loadProject(id); mustEdit(user, p);
  const { message, progress } = validate(z.object({
    message: z.string().trim().min(3, "Write an update.").max(5000),
    progress: z.union([z.literal(""), z.null(), z.coerce.number().int().min(0, "0-100").max(100, "0-100")]).optional(),
  }), body);
  const has = progress !== "" && progress != null;
  const u = { id: nextId("updates"), projectId: id, authorId: user.id, message, progress: has ? progress : null, createdAt: nowIso() };
  db.updates.push(u);
  if (has) p.progress = progress;
  touch(p);
  logActivity(user.id, `Posted a project update${has ? ` (${progress}%)` : ""}`, "project", id);
  notify([oppOf(p).requesterId, p.managerId].filter((x) => x !== user.id), "progress",
    `Update on "${p.name}"${has ? ` - now ${progress}% complete` : ""}: ${message.slice(0, 120)}`, `/opportunities/${p.opportunityId}`);
  return { status: 201, data: u };
});

on("POST", "/projects/:id/tasks", ({ user, body, params }) => {
  requireRole(user, "engineer", "admin");
  const id = parseId(params.id); const p = loadProject(id); mustEdit(user, p);
  const data = validate(taskSchema, body);
  const t = { id: nextId("tasks"), projectId: id, title: data.title, status: data.status || "To do", assigneeId: data.assigneeId ?? null, dueDate: toIso(data.dueDate), createdAt: nowIso(), updatedAt: nowIso() };
  db.tasks.push(t); touch(p);
  logActivity(user.id, `Added task "${t.title}"`, "project", id);
  if (data.assigneeId && data.assigneeId !== user.id) notify([data.assigneeId], "assigned", `New task for you on "${p.name}": ${t.title}`, `/projects/${id}`);
  return { status: 201, data: t };
});

on("PATCH", "/projects/tasks/:taskId", ({ user, body, params }) => {
  requireRole(user, "engineer", "admin");
  const t = byId("tasks", parseId(params.taskId)); if (!t) throw new HttpError(404, "Task not found.");
  const p = loadProject(t.projectId); mustEdit(user, p);
  const data = validate(taskSchema.partial(), body);
  const old = t.status;
  Object.assign(t, data, data.dueDate !== undefined ? { dueDate: toIso(data.dueDate) } : {}, { updatedAt: nowIso() });
  touch(p);
  if (data.status && data.status !== old) logActivity(user.id, `Task "${t.title}" → ${data.status}`, "project", p.id);
  return t;
});

on("DELETE", "/projects/tasks/:taskId", ({ user, params }) => {
  requireRole(user, "engineer", "admin");
  const t = byId("tasks", parseId(params.taskId)); if (!t) throw new HttpError(404, "Task not found.");
  mustEdit(user, loadProject(t.projectId));
  db.tasks = db.tasks.filter((x) => x.id !== t.id);
  logActivity(user.id, `Deleted task "${t.title}"`, "project", t.projectId);
  return { ok: true };
});

on("POST", "/projects/:id/milestones", ({ user, body, params }) => {
  requireRole(user, "engineer", "admin");
  const id = parseId(params.id); mustEdit(user, loadProject(id));
  const data = validate(z.object({ title: z.string().trim().min(3, "Enter a milestone.").max(200), dueDate: dateField }), body);
  const m = { id: nextId("milestones"), projectId: id, title: data.title, dueDate: toIso(data.dueDate), completed: false, createdAt: nowIso() };
  db.milestones.push(m);
  logActivity(user.id, `Added milestone "${m.title}"`, "project", id);
  return { status: 201, data: m };
});

on("PATCH", "/projects/milestones/:mid", ({ user, body, params }) => {
  requireRole(user, "engineer", "admin");
  const m = byId("milestones", parseId(params.mid)); if (!m) throw new HttpError(404, "Milestone not found.");
  mustEdit(user, loadProject(m.projectId));
  const { completed } = validate(z.object({ completed: z.boolean() }), body);
  m.completed = completed;
  logActivity(user.id, `Milestone "${m.title}" ${completed ? "completed" : "reopened"}`, "project", m.projectId);
  return m;
});

on("DELETE", "/projects/milestones/:mid", ({ user, params }) => {
  requireRole(user, "engineer", "admin");
  const m = byId("milestones", parseId(params.mid)); if (!m) throw new HttpError(404, "Milestone not found.");
  mustEdit(user, loadProject(m.projectId));
  db.milestones = db.milestones.filter((x) => x.id !== m.id);
  return { ok: true };
});

// ===== benefits =====
function cleanBenefit(d) {
  return { ...d, realisedValue: d.realisedValue === "" || d.realisedValue == null ? null : Number(d.realisedValue), measurementDate: toIso(d.measurementDate), evidence: d.evidence || null, responsibleId: d.responsibleId ?? null };
}
function checkCanRecord(user, projectId) {
  const p = byId("projects", projectId);
  if (!p) throw new HttpError(400, "Choose a project.", { projectId: "Choose a project." });
  if (user.role !== "admin" && p.engineerId !== user.id) throw new HttpError(403, "Only an admin or the project's engineer can record benefits.");
  return p;
}
on("GET", "/benefits", ({ user, query }) => {
  requireRole(user, "engineer", "admin");
  return db.benefits
    .filter((b) => (!query.get("projectId") || b.projectId === Number(query.get("projectId"))) && (!query.get("category") || b.category === query.get("category")) && (!query.get("unit") || b.unit === query.get("unit")))
    .sort(desc("createdAt"))
    .map((b) => { const p = byId("projects", b.projectId); return { ...b, project: { id: p.id, name: p.name, opportunity: { reference: oppOf(p).reference } }, responsible: person(b.responsibleId) }; });
});
on("POST", "/benefits", ({ user, body }) => {
  requireRole(user, "engineer", "admin");
  const data = cleanBenefit(validate(benefitSchema, body));
  const p = checkCanRecord(user, data.projectId);
  const b = { id: nextId("benefits"), ...data, createdAt: nowIso(), updatedAt: nowIso() };
  db.benefits.push(b);
  logActivity(user.id, `Recorded ${data.category} benefit: ${data.estimatedValue} ${data.unit} estimated`, "project", p.id);
  return { status: 201, data: b };
});
on("PUT", "/benefits/:id", ({ user, body, params }) => {
  requireRole(user, "engineer", "admin");
  const b = byId("benefits", parseId(params.id)); if (!b) throw new HttpError(404, "Benefit not found.");
  const data = cleanBenefit(validate(benefitSchema, body));
  checkCanRecord(user, b.projectId);
  if (data.projectId !== b.projectId) checkCanRecord(user, data.projectId);
  const realised = data.realisedValue != null && b.realisedValue !== data.realisedValue ? ` - realised ${data.realisedValue} ${data.unit}` : "";
  Object.assign(b, data, { updatedAt: nowIso() });
  logActivity(user.id, `Updated ${data.category} benefit${realised}`, "project", data.projectId);
  return b;
});
on("DELETE", "/benefits/:id", ({ user, params }) => {
  requireRole(user, "admin");
  const b = byId("benefits", parseId(params.id)); if (!b) throw new HttpError(404, "Benefit not found.");
  db.benefits = db.benefits.filter((x) => x.id !== b.id);
  logActivity(user.id, `Deleted a ${b.category} benefit`, "project", b.projectId);
  return { ok: true };
});

// ===== notifications =====
on("GET", "/notifications", ({ user, query }) => {
  const mine = db.notifications.filter((n) => n.userId === user.id);
  return { items: [...mine].sort(desc("createdAt")).slice(0, Number(query.get("limit")) || 50), unread: mine.filter((n) => !n.isRead).length };
});
on("PATCH", "/notifications/:id/read", ({ user, params }) => {
  const n = byId("notifications", parseId(params.id));
  if (!n || n.userId !== user.id) throw new HttpError(404, "Notification not found.");
  n.isRead = true; return n;
});
on("POST", "/notifications/read-all", ({ user }) => {
  let count = 0;
  for (const n of db.notifications) if (n.userId === user.id && !n.isRead) { n.isRead = true; count++; }
  return { updated: count };
});

// ===== reports =====
const PENDING = ["Submitted", "Under Review", "Awaiting Information"];
const APPROVED_OR_LATER = ["Approved", "In Progress", "On Hold", "Completed"];
const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
function lastMonths(n) {
  const e = new Date(); const out = [];
  for (let i = n - 1; i >= 0; i--) out.push(monthKey(new Date(e.getFullYear(), e.getMonth() - i, 1)));
  return out;
}
function countBy(items, key, allKeys) {
  const c = Object.fromEntries((allKeys || []).map((k) => [k, 0]));
  for (const it of items) c[it[key]] = (c[it[key]] || 0) + 1;
  return Object.entries(c).map(([name, value]) => ({ name, value }));
}
function benefitTotals(bs) {
  const t = Object.fromEntries(BENEFIT_UNITS.map((u) => [u, { estimated: 0, realised: 0 }]));
  for (const b of bs) { t[b.unit].estimated += b.estimatedValue; t[b.unit].realised += b.realisedValue || 0; }
  return t;
}
const benefitsByCategory = (bs, unit) => BENEFIT_CATEGORIES.map((name) => {
  const rows = bs.filter((b) => b.category === name && b.unit === unit);
  return { name, estimated: rows.reduce((s, b) => s + b.estimatedValue, 0), realised: rows.reduce((s, b) => s + (b.realisedValue || 0), 0) };
});
function monthlyTrend(opps, months) {
  const keys = lastMonths(months);
  const c = Object.fromEntries(keys.map((k) => [k, { submitted: 0, approved: 0 }]));
  for (const o of opps) {
    const k = monthKey(new Date(o.submittedAt)); if (!c[k]) continue;
    c[k].submitted++; if (APPROVED_OR_LATER.includes(o.status)) c[k].approved++;
  }
  return keys.map((k) => { const [y, m] = k.split("-"); return { month: new Date(+y, +m - 1, 1).toLocaleDateString("en-GB", { month: "short", year: "2-digit" }), ...c[k] }; });
}
const byDept = (opps) => countBy(opps.map((o) => ({ dept: deptName(o.departmentId) })), "dept").filter((d) => d.value > 0).sort((a, b) => b.value - a.value);

on("GET", "/reports/dashboard", ({ user }) => {
  const own = user.role === "requester";
  const opps = db.opportunities.filter((o) => !own || o.requesterId === user.id).sort(desc("submittedAt"));
  const ids = new Set(opps.map((o) => o.id));
  const benefits = db.benefits.filter((b) => !own || ids.has(byId("projects", b.projectId)?.opportunityId));
  const activity = db.activity
    .filter((a) => own ? a.entityType === "opportunity" && ids.has(a.entityId) : ["opportunity", "project"].includes(a.entityType))
    .sort(desc("createdAt")).slice(0, 10);
  const count = (s) => opps.filter((o) => s.includes(o.status)).length;
  return {
    scope: own ? "mine" : "all",
    kpis: { total: opps.length, pending: count(PENDING), approved: count(["Approved"]), inProgress: count(["In Progress"]), completed: count(["Completed"]), rejected: count(["Rejected"]), onHold: count(["On Hold"]) },
    benefitTotals: benefitTotals(benefits),
    byStatus: countBy(opps, "status", OPPORTUNITY_STATUSES),
    byDepartment: byDept(opps),
    byCategory: countBy(opps, "category", CATEGORIES),
    monthly: monthlyTrend(opps, 6),
    benefitsByCategory: { hours: benefitsByCategory(benefits, "Hours per year"), money: benefitsByCategory(benefits, "GBP per year") },
    recent: opps.slice(0, 6).map((o) => ({ id: o.id, reference: o.reference, title: o.title, status: o.status, category: o.category, priority: o.priority, submittedAt: o.submittedAt, requesterName: o.requesterName, department: deptName(o.departmentId) })),
    activity: activity.map((a) => ({ id: a.id, action: a.action, user: byId("users", a.userId)?.name ?? "System", entityType: a.entityType, entityId: a.entityId, createdAt: a.createdAt })),
  };
});

function filteredOpps(query) {
  let rows = db.opportunities;
  if (query.get("departmentId")) rows = rows.filter((o) => o.departmentId === Number(query.get("departmentId")));
  if (query.get("from")) { const f = new Date(query.get("from")); if (isNaN(f)) throw new HttpError(400, "Invalid 'from' date."); rows = rows.filter((o) => new Date(o.submittedAt) >= f); }
  if (query.get("to")) { const t = new Date(query.get("to")); if (isNaN(t)) throw new HttpError(400, "Invalid 'to' date."); t.setHours(23, 59, 59, 999); rows = rows.filter((o) => new Date(o.submittedAt) <= t); }
  return rows;
}

on("GET", "/reports/analytics", ({ user, query }) => {
  requireRole(user, "engineer", "admin");
  const opps = filteredOpps(query); const ids = new Set(opps.map((o) => o.id));
  const projects = db.projects.filter((p) => ids.has(p.opportunityId)).sort((a, b) => b.progress - a.progress);
  const pids = new Set(projects.map((p) => p.id));
  const benefits = db.benefits.filter((b) => pids.has(b.projectId));
  const decided = opps.filter((o) => o.status === "Rejected" || APPROVED_OR_LATER.includes(o.status)).length;
  const approved = opps.filter((o) => APPROVED_OR_LATER.includes(o.status)).length;
  const from = query.get("from"); const to = query.get("to");
  const months = from && to ? Math.min(24, Math.max(1, Math.round((new Date(to) - new Date(from)) / (30.4 * 864e5)) + 1)) : 12;
  return {
    kpis: {
      total: opps.length, approvalRate: decided ? Math.round((approved / decided) * 100) : 0,
      completionRate: projects.length ? Math.round((projects.filter((p) => p.status === "Completed").length / projects.length) * 100) : 0,
      inProgress: projects.filter((p) => ["Planning", "In Progress", "Testing"].includes(p.status)).length, projects: projects.length, decided,
    },
    byDepartment: byDept(opps),
    byCategory: countBy(opps, "category", CATEGORIES),
    monthly: monthlyTrend(opps, months),
    benefitTotals: benefitTotals(benefits),
    benefitsByCategory: Object.fromEntries(BENEFIT_UNITS.map((u) => [u, benefitsByCategory(benefits, u)])),
    projectProgress: projects.map((p) => ({ name: `${oppOf(p).reference} ${p.name}`, progress: p.progress, status: p.status })),
    projectsByStatus: countBy(projects, "status", PROJECT_STATUSES),
  };
});

function toCsv(rows) {
  if (!rows.length) return "No data\n";
  const headers = Object.keys(rows[0]);
  const esc = (v) => {
    let s = v == null ? "" : /^\d{4}-\d\d-\d\dT/.test(String(v)) ? String(v).slice(0, 10) : String(v);
    if (/^[=+\-@]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.join(","), ...rows.map((r) => headers.map((h) => esc(r[h])).join(","))].join("\n");
}
on("GET", "/reports/export/:type", ({ user, query, params }) => {
  requireRole(user, "admin");
  const opps = filteredOpps(query); const ids = new Set(opps.map((o) => o.id));
  let rows;
  if (params.type === "opportunities") {
    rows = [...opps].sort(asc("submittedAt")).map((o) => ({
      reference: o.reference, title: o.title, department: deptName(o.departmentId), category: o.category, priority: o.priority,
      status: o.status, requester: o.requesterName, assigned_to: person(o.assigneeId)?.name ?? "", latest_score: latestAssessment(o.id)?.overallScore ?? "",
      est_hours_saved_per_month: o.estimatedTimeSaved ?? "", submitted: o.submittedAt,
    }));
  } else if (params.type === "projects") {
    rows = db.projects.filter((p) => ids.has(p.opportunityId)).map((p) => ({
      reference: oppOf(p).reference, project: p.name, status: p.status, progress_percent: p.progress,
      manager: person(p.managerId)?.name ?? "", engineer: person(p.engineerId)?.name ?? "", start_date: p.startDate, target_date: p.targetDate,
    }));
  } else if (params.type === "benefits") {
    rows = db.benefits.filter((b) => ids.has(byId("projects", b.projectId)?.opportunityId)).map((b) => {
      const p = byId("projects", b.projectId);
      return { reference: oppOf(p).reference, project: p.name, category: b.category, description: b.description, estimated: b.estimatedValue, realised: b.realisedValue ?? "", unit: b.unit, measured_on: b.measurementDate, responsible: person(b.responsibleId)?.name ?? "", evidence: b.evidence ?? "" };
    });
  } else throw new HttpError(404, "Unknown report.");
  return { csv: toCsv(rows) };
});

// ---------- entry point used by lib/api.js ----------
export async function handleRequest(method, fullPath, body, token) {
  await new Promise((r) => setTimeout(r, 120)); // feels like a network call
  const url = new URL(fullPath, "http://prototype.local");
  const route = routes.find((r) => r.method === method && r.re.test(url.pathname));
  if (!route) return { status: 404, data: { error: "Not found." } };
  const m = url.pathname.match(route.re);
  const params = Object.fromEntries(route.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
  try {
    let user = null;
    if (!route.open) {
      const id = Number(String(token || "").split(".")[1]);
      user = byId("users", id);
      if (!user || !user.isActive) throw new HttpError(401, "Please sign in again.");
    }
    const result = await route.handler({ user, body, params, query: url.searchParams });
    save();
    if (result && result.csv !== undefined) return { status: 200, csv: result.csv };
    if (result && result.status && "data" in result) return result;
    return { status: 200, data: result };
  } catch (err) {
    if (err instanceof HttpError) return { status: err.status, data: { error: err.message, fields: err.fields } };
    console.error(err);
    return { status: 500, data: { error: "Something went wrong." } };
  }
}
