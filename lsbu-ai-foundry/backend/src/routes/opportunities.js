// /api/opportunities - Digital Front Door submissions, management, assessment and the approval workflow
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { asyncRoute, validate, HttpError, parseId } from "../lib/errors.js";
import { requireRole } from "../middleware/auth.js";
import { logActivity, notify, adminIds } from "../lib/audit.js";
import {
  CATEGORIES, PRIORITIES, OPPORTUNITY_STATUSES, RECOMMENDATIONS, CRITERIA, calculateScore,
} from "../../../shared/constants.js";

const router = Router();
const isStaff = (user) => user.role === "engineer" || user.role === "admin";

const listInclude = {
  department: { select: { id: true, name: true } },
  assignee: { select: { id: true, name: true } },
  assessments: { select: { overallScore: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 1 },
  project: { select: { id: true, status: true, progress: true } },
};

// adds latestScore and removes internal assessment data for requesters
function shape(opp, user) {
  const latestScore = opp.assessments?.[0]?.overallScore ?? null;
  const out = { ...opp, latestScore };
  delete out.assessments;
  if (!isStaff(user)) delete out.latestScore;
  return out;
}

async function loadForUser(id, user) {
  const opp = await prisma.opportunity.findUnique({ where: { id }, include: listInclude });
  if (!opp) throw new HttpError(404, "Opportunity not found.");
  if (!isStaff(user) && opp.requesterId !== user.id) throw new HttpError(404, "Opportunity not found.");
  return opp;
}

// ---------- list (search, filter, sort) ----------
const SORTABLE = { reference: "reference", title: "title", submittedAt: "submittedAt", priority: "priority", status: "status", requesterName: "requesterName" };

router.get("/", asyncRoute(async (req, res) => {
  const { search, departmentId, category, status, priority, sort = "submittedAt", order = "desc", mine } = req.query;
  const where = {};
  if (!isStaff(req.user) || mine === "true") where.requesterId = req.user.id;
  if (search) {
    where.OR = ["reference", "title", "requesterName", "problem"].map((f) => ({ [f]: { contains: String(search), mode: "insensitive" } }));
  }
  if (departmentId) where.departmentId = Number(departmentId);
  if (category) where.category = String(category);
  if (status) where.status = String(status);
  if (priority) where.priority = String(priority);

  const orderBy = SORTABLE[sort] ? { [SORTABLE[sort]]: order === "asc" ? "asc" : "desc" } : { submittedAt: "desc" };
  const rows = await prisma.opportunity.findMany({ where, include: listInclude, orderBy });
  res.json(rows.map((o) => shape(o, req.user)));
}));

// ---------- submit (Digital Front Door) ----------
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

router.post("/", asyncRoute(async (req, res) => {
  const data = validate(opportunitySchema, req.body);
  if (!(await prisma.department.findUnique({ where: { id: data.departmentId } }))) {
    throw new HttpError(400, "Choose a department.", { departmentId: "Choose a department." });
  }
  const year = new Date().getFullYear();
  const created = await prisma.$transaction(async (tx) => {
    const opp = await tx.opportunity.create({
      data: {
        ...data,
        estimatedTimeSaved: data.estimatedTimeSaved === "" || data.estimatedTimeSaved == null ? null : Number(data.estimatedTimeSaved),
        supportingInfo: data.supportingInfo || null,
        reference: `TEMP-${Date.now()}-${Math.random()}`,
        requesterId: req.user.id,
      },
    });
    // reference like AIF-2026-0042, based on the database id so it's always unique
    return tx.opportunity.update({ where: { id: opp.id }, data: { reference: `AIF-${year}-${String(opp.id).padStart(4, "0")}` } });
  });

  await logActivity(req.user.id, `Submitted opportunity ${created.reference}`, "opportunity", created.id);
  await notify(await adminIds(), "submitted", `New opportunity ${created.reference}: ${created.title}`, `/opportunities/${created.id}`);
  await notify([req.user.id], "submitted", `Your opportunity ${created.reference} was received. We'll review it soon.`, `/opportunities/${created.id}`);
  res.status(201).json(created);
}));

// ---------- detail ----------
router.get("/:id", asyncRoute(async (req, res) => {
  const id = parseId(req.params.id);
  const opp = await loadForUser(id, req.user);
  const full = await prisma.opportunity.findUnique({
    where: { id },
    include: {
      ...listInclude,
      requester: { select: { id: true, name: true, email: true } },
      assessments: isStaff(req.user)
        ? { include: { assessor: { select: { name: true, role: true } } }, orderBy: { createdAt: "desc" } }
        : { select: { overallScore: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  const history = await prisma.activityLog.findMany({
    where: { entityType: "opportunity", entityId: id },
    include: { user: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
  });
  const out = { ...shape(full, req.user), history };
  if (isStaff(req.user)) out.assessments = full.assessments;
  res.json(out);
  void opp;
}));

// ---------- edit ----------
router.put("/:id", asyncRoute(async (req, res) => {
  const id = parseId(req.params.id);
  const opp = await loadForUser(id, req.user);
  const isOwnerEditable = opp.requesterId === req.user.id && ["Submitted", "Awaiting Information"].includes(opp.status);
  if (req.user.role !== "admin" && !isOwnerEditable) throw new HttpError(403, "You can only edit your own request while it is Submitted or Awaiting Information.");
  const data = validate(opportunitySchema, req.body);
  const updated = await prisma.opportunity.update({
    where: { id },
    data: {
      ...data,
      estimatedTimeSaved: data.estimatedTimeSaved === "" || data.estimatedTimeSaved == null ? null : Number(data.estimatedTimeSaved),
      supportingInfo: data.supportingInfo || null,
    },
  });
  await logActivity(req.user.id, "Edited the opportunity details", "opportunity", id);
  res.json(updated);
}));

// ---------- assign a team member (admin) ----------
router.patch("/:id/assign", requireRole("admin"), asyncRoute(async (req, res) => {
  const id = parseId(req.params.id);
  const { assigneeId } = validate(z.object({ assigneeId: z.coerce.number().int().positive().nullable() }), req.body);
  const opp = await loadForUser(id, req.user);
  let name = null;
  if (assigneeId) {
    const person = await prisma.user.findUnique({ where: { id: assigneeId } });
    if (!person || !["engineer", "admin"].includes(person.role) || !person.isActive) throw new HttpError(400, "Choose an active AI Foundry team member.");
    name = person.name;
  }
  await prisma.opportunity.update({ where: { id }, data: { assigneeId } });
  if (opp.project && assigneeId) await prisma.project.update({ where: { id: opp.project.id }, data: { engineerId: assigneeId } });
  await logActivity(req.user.id, name ? `Assigned to ${name}` : "Removed the assigned team member", "opportunity", id);
  if (assigneeId) await notify([assigneeId], "assigned", `You have been assigned ${opp.reference}: ${opp.title}`, `/opportunities/${id}`);
  res.json({ ok: true });
}));

// ---------- assessment (engineer or admin) ----------
const assessmentSchema = z.object({
  ...Object.fromEntries(CRITERIA.map((c) => [c.key, z.coerce.number().int().min(1, `${c.label}: score 1-5.`).max(5, `${c.label}: score 1-5.`)])),
  recommendation: z.enum(RECOMMENDATIONS, { errorMap: () => ({ message: "Choose a recommendation." }) }),
  technicalNotes: z.string().trim().max(5000).optional().or(z.literal("")),
  comments: z.string().trim().max(5000).optional().or(z.literal("")),
});

router.post("/:id/assessments", requireRole("engineer", "admin"), asyncRoute(async (req, res) => {
  const id = parseId(req.params.id);
  const opp = await loadForUser(id, req.user);
  if (["Rejected", "Completed"].includes(opp.status)) throw new HttpError(400, `This opportunity is ${opp.status.toLowerCase()} and can't be assessed.`);
  const data = validate(assessmentSchema, req.body);
  const overallScore = calculateScore(data);
  const assessment = await prisma.opportunityAssessment.create({
    data: { ...data, technicalNotes: data.technicalNotes || null, comments: data.comments || null, overallScore, opportunityId: id, assessorId: req.user.id },
  });
  // being assessed means it's under review - but never approved automatically
  if (opp.status === "Submitted") await prisma.opportunity.update({ where: { id }, data: { status: "Under Review" } });
  await logActivity(req.user.id, `Assessed: score ${overallScore}/100, recommends "${data.recommendation}"`, "opportunity", id);
  res.status(201).json(assessment);
}));

// ---------- decisions (admin) ----------
const DECISIONS = {
  review: { to: "Under Review", from: ["Submitted", "Awaiting Information", "On Hold"], label: "Moved to Under Review" },
  "request-info": { to: "Awaiting Information", from: ["Submitted", "Under Review"], needsNote: true, label: "Requested more information" },
  approve: { to: "Approved", from: ["Submitted", "Under Review", "Awaiting Information", "On Hold"], label: "Approved" },
  reject: { to: "Rejected", from: ["Submitted", "Under Review", "Awaiting Information", "On Hold"], needsNote: true, label: "Rejected" },
  hold: { to: "On Hold", from: ["Submitted", "Under Review", "Awaiting Information"], label: "Put on hold" },
};

router.post("/:id/decision", requireRole("admin"), asyncRoute(async (req, res) => {
  const id = parseId(req.params.id);
  const { action, note } = validate(z.object({
    action: z.enum(Object.keys(DECISIONS)),
    note: z.string().trim().max(2000).optional().or(z.literal("")),
  }), req.body);
  const rule = DECISIONS[action];
  const opp = await prisma.opportunity.findUnique({ where: { id }, include: { project: true, _count: { select: { assessments: true } } } });
  if (!opp) throw new HttpError(404, "Opportunity not found.");
  if (opp.project) throw new HttpError(400, "This opportunity already has a project. Manage it from Project Tracking.");
  if (!rule.from.includes(opp.status)) throw new HttpError(400, `Can't do that while the status is "${opp.status}".`);
  if (rule.needsNote && !note) throw new HttpError(400, "Please add a note for the requester.", { note: "Please add a note for the requester." });
  if (action === "approve" && opp._count.assessments === 0) {
    throw new HttpError(400, "Assess the opportunity before approving it.");
  }

  await prisma.$transaction(async (tx) => {
    await tx.opportunity.update({ where: { id }, data: { status: rule.to, decisionNote: note || opp.decisionNote } });
    if (action === "approve") {
      await tx.project.create({
        data: {
          opportunityId: id, name: opp.title, description: opp.proposedImprovement,
          managerId: req.user.id, engineerId: opp.assigneeId, status: "Approved", startDate: new Date(),
        },
      });
    }
  });

  await logActivity(req.user.id, rule.label + (note ? `: "${note}"` : ""), "opportunity", id);
  const messages = {
    review: `${opp.reference} is now under review.`,
    "request-info": `More information is needed for ${opp.reference}: ${note}`,
    approve: `Good news: ${opp.reference} has been approved and will become a project.`,
    reject: `${opp.reference} was not approved: ${note}`,
    hold: `${opp.reference} has been put on hold.`,
  };
  const type = { review: "status", "request-info": "info-requested", approve: "approved", reject: "rejected", hold: "status" }[action];
  await notify([opp.requesterId], type, messages[action], `/opportunities/${id}`);
  if (action === "approve" && opp.assigneeId) await notify([opp.assigneeId], "assigned", `Project created for ${opp.reference}. You are the assigned engineer.`, `/projects`);
  res.json({ ok: true, status: rule.to });
}));

// ---------- requester replies when more information was requested ----------
router.post("/:id/respond", asyncRoute(async (req, res) => {
  const id = parseId(req.params.id);
  const opp = await loadForUser(id, req.user);
  if (opp.requesterId !== req.user.id) throw new HttpError(403, "Only the requester can reply.");
  if (opp.status !== "Awaiting Information") throw new HttpError(400, "No information has been requested for this opportunity.");
  const { message } = validate(z.object({ message: z.string().trim().min(5, "Please write a reply.").max(5000) }), req.body);
  const stamp = new Date().toLocaleDateString("en-GB");
  await prisma.opportunity.update({
    where: { id },
    data: { status: "Under Review", supportingInfo: [opp.supportingInfo, `Reply (${stamp}): ${message}`].filter(Boolean).join("\n\n") },
  });
  await logActivity(req.user.id, `Requester replied: "${message}"`, "opportunity", id);
  await notify(await adminIds(), "status", `${opp.reference}: the requester has replied with more information.`, `/opportunities/${id}`);
  res.json({ ok: true });
}));

export default router;
export { OPPORTUNITY_STATUSES };
