// /api/reports - dashboard figures, analytics with filters, and CSV export.
// Everything here is calculated from the database on each request.
import { Router } from "express";
import { prisma } from "../db.js";
import { asyncRoute, HttpError } from "../lib/errors.js";
import { requireRole } from "../middleware/auth.js";
import {
  OPPORTUNITY_STATUSES, CATEGORIES, BENEFIT_CATEGORIES, BENEFIT_UNITS, PROJECT_STATUSES,
} from "../../../shared/constants.js";

const router = Router();

const PENDING = ["Submitted", "Under Review", "Awaiting Information"];
const APPROVED_OR_LATER = ["Approved", "In Progress", "On Hold", "Completed"];

const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

function lastMonths(n, end = new Date()) {
  const out = [];
  const d = new Date(end.getFullYear(), end.getMonth(), 1);
  for (let i = n - 1; i >= 0; i--) {
    const m = new Date(d.getFullYear(), d.getMonth() - i, 1);
    out.push(monthKey(m));
  }
  return out;
}

function countBy(items, key, allKeys) {
  const counts = Object.fromEntries((allKeys || []).map((k) => [k, 0]));
  for (const it of items) counts[it[key]] = (counts[it[key]] || 0) + 1;
  return Object.entries(counts).map(([name, value]) => ({ name, value }));
}

// totals per unit: { "Hours per year": { estimated, realised }, ... }
function benefitTotals(benefits) {
  const totals = Object.fromEntries(BENEFIT_UNITS.map((u) => [u, { estimated: 0, realised: 0 }]));
  for (const b of benefits) {
    totals[b.unit].estimated += b.estimatedValue;
    totals[b.unit].realised += b.realisedValue || 0;
  }
  return totals;
}

function benefitsByCategory(benefits, unit) {
  return BENEFIT_CATEGORIES.map((category) => {
    const rows = benefits.filter((b) => b.category === category && b.unit === unit);
    return {
      name: category,
      estimated: rows.reduce((s, b) => s + b.estimatedValue, 0),
      realised: rows.reduce((s, b) => s + (b.realisedValue || 0), 0),
    };
  });
}

function monthlyTrend(opps, months) {
  const keys = lastMonths(months);
  const counts = Object.fromEntries(keys.map((k) => [k, { submitted: 0, approved: 0 }]));
  for (const o of opps) {
    const k = monthKey(new Date(o.submittedAt));
    if (!counts[k]) continue;
    counts[k].submitted++;
    if (APPROVED_OR_LATER.includes(o.status)) counts[k].approved++;
  }
  return keys.map((k) => {
    const [y, m] = k.split("-");
    return { month: new Date(Number(y), Number(m) - 1, 1).toLocaleDateString("en-GB", { month: "short", year: "2-digit" }), ...counts[k] };
  });
}

// ---------- main dashboard (every role; requesters only see their own data) ----------
router.get("/dashboard", asyncRoute(async (req, res) => {
  const own = req.user.role === "requester";
  const oppWhere = own ? { requesterId: req.user.id } : {};
  const opps = await prisma.opportunity.findMany({
    where: oppWhere,
    select: { id: true, reference: true, title: true, status: true, category: true, priority: true, submittedAt: true, requesterName: true, department: { select: { name: true } } },
    orderBy: { submittedAt: "desc" },
  });
  const benefits = await prisma.benefit.findMany({
    where: own ? { project: { opportunity: { requesterId: req.user.id } } } : {},
    select: { category: true, unit: true, estimatedValue: true, realisedValue: true },
  });
  const ids = opps.map((o) => o.id);
  const activity = await prisma.activityLog.findMany({
    where: own ? { entityType: "opportunity", entityId: { in: ids.length ? ids : [-1] } } : { entityType: { in: ["opportunity", "project"] } },
    include: { user: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 10,
  });

  const count = (statuses) => opps.filter((o) => statuses.includes(o.status)).length;
  res.json({
    scope: own ? "mine" : "all",
    kpis: {
      total: opps.length,
      pending: count(PENDING),
      approved: count(["Approved"]),
      inProgress: count(["In Progress"]),
      completed: count(["Completed"]),
      rejected: count(["Rejected"]),
      onHold: count(["On Hold"]),
    },
    benefitTotals: benefitTotals(benefits),
    byStatus: countBy(opps, "status", OPPORTUNITY_STATUSES),
    byDepartment: countBy(opps.map((o) => ({ dept: o.department.name })), "dept").filter((d) => d.value > 0).sort((a, b) => b.value - a.value),
    byCategory: countBy(opps, "category", CATEGORIES),
    monthly: monthlyTrend(opps, 6),
    benefitsByCategory: { hours: benefitsByCategory(benefits, "Hours per year"), money: benefitsByCategory(benefits, "GBP per year") },
    recent: opps.slice(0, 6).map((o) => ({ ...o, department: o.department.name })),
    activity: activity.map((a) => ({ id: a.id, action: a.action, user: a.user?.name ?? "System", entityType: a.entityType, entityId: a.entityId, createdAt: a.createdAt })),
  });
}));

// ---------- reporting & analytics (staff), with date and department filters ----------
function filtersFrom(query) {
  const where = {};
  if (query.departmentId) where.departmentId = Number(query.departmentId);
  if (query.from || query.to) {
    where.submittedAt = {};
    if (query.from) {
      const from = new Date(query.from);
      if (isNaN(from)) throw new HttpError(400, "Invalid 'from' date.");
      where.submittedAt.gte = from;
    }
    if (query.to) {
      const to = new Date(query.to);
      if (isNaN(to)) throw new HttpError(400, "Invalid 'to' date.");
      to.setHours(23, 59, 59, 999);
      where.submittedAt.lte = to;
    }
  }
  return where;
}

router.get("/analytics", requireRole("engineer", "admin"), asyncRoute(async (req, res) => {
  const where = filtersFrom(req.query);
  const opps = await prisma.opportunity.findMany({
    where,
    select: { id: true, status: true, category: true, submittedAt: true, department: { select: { name: true } } },
  });
  const projects = await prisma.project.findMany({
    where: { opportunity: where },
    select: { id: true, name: true, status: true, progress: true, targetDate: true, opportunity: { select: { reference: true } } },
    orderBy: { progress: "desc" },
  });
  const benefits = await prisma.benefit.findMany({
    where: { project: { opportunity: where } },
    select: { category: true, unit: true, estimatedValue: true, realisedValue: true },
  });

  const decided = opps.filter((o) => o.status === "Rejected" || APPROVED_OR_LATER.includes(o.status)).length;
  const approved = opps.filter((o) => APPROVED_OR_LATER.includes(o.status)).length;
  const completedProjects = projects.filter((p) => p.status === "Completed").length;
  const months = req.query.from && req.query.to
    ? Math.min(24, Math.max(1, Math.round((new Date(req.query.to) - new Date(req.query.from)) / (30.4 * 864e5)) + 1))
    : 12;

  res.json({
    kpis: {
      total: opps.length,
      approvalRate: decided ? Math.round((approved / decided) * 100) : 0,
      completionRate: projects.length ? Math.round((completedProjects / projects.length) * 100) : 0,
      inProgress: projects.filter((p) => ["Planning", "In Progress", "Testing"].includes(p.status)).length,
      projects: projects.length,
      decided,
    },
    byDepartment: countBy(opps.map((o) => ({ dept: o.department.name })), "dept").filter((d) => d.value > 0).sort((a, b) => b.value - a.value),
    byCategory: countBy(opps, "category", CATEGORIES),
    monthly: monthlyTrend(opps, months),
    benefitTotals: benefitTotals(benefits),
    benefitsByCategory: Object.fromEntries(BENEFIT_UNITS.map((u) => [u, benefitsByCategory(benefits, u)])),
    projectProgress: projects.map((p) => ({ name: `${p.opportunity.reference} ${p.name}`, progress: p.progress, status: p.status })),
    projectsByStatus: countBy(projects, "status", PROJECT_STATUSES),
  });
}));

// ---------- CSV export ----------
function toCsv(rows) {
  if (!rows.length) return "No data\n";
  const headers = Object.keys(rows[0]);
  const esc = (v) => {
    let s = v == null ? "" : v instanceof Date ? v.toISOString().slice(0, 10) : String(v);
    if (/^[=+\-@]/.test(s)) s = "'" + s; // stops spreadsheet formula injection
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.join(","), ...rows.map((r) => headers.map((h) => esc(r[h])).join(","))].join("\n");
}

router.get("/export/:type", requireRole("admin"), asyncRoute(async (req, res) => {
  const where = filtersFrom(req.query);
  let rows;
  if (req.params.type === "opportunities") {
    const opps = await prisma.opportunity.findMany({
      where, include: { department: true, assignee: true, assessments: { orderBy: { createdAt: "desc" }, take: 1 } }, orderBy: { submittedAt: "asc" },
    });
    rows = opps.map((o) => ({
      reference: o.reference, title: o.title, department: o.department.name, category: o.category, priority: o.priority,
      status: o.status, requester: o.requesterName, assigned_to: o.assignee?.name ?? "", latest_score: o.assessments[0]?.overallScore ?? "",
      est_hours_saved_per_month: o.estimatedTimeSaved ?? "", submitted: o.submittedAt,
    }));
  } else if (req.params.type === "projects") {
    const projects = await prisma.project.findMany({ where: { opportunity: where }, include: { opportunity: true, engineer: true, manager: true }, orderBy: { id: "asc" } });
    rows = projects.map((p) => ({
      reference: p.opportunity.reference, project: p.name, status: p.status, progress_percent: p.progress,
      manager: p.manager?.name ?? "", engineer: p.engineer?.name ?? "", start_date: p.startDate, target_date: p.targetDate,
    }));
  } else if (req.params.type === "benefits") {
    const benefits = await prisma.benefit.findMany({ where: { project: { opportunity: where } }, include: { project: { include: { opportunity: true } }, responsible: true }, orderBy: { id: "asc" } });
    rows = benefits.map((b) => ({
      reference: b.project.opportunity.reference, project: b.project.name, category: b.category, description: b.description,
      estimated: b.estimatedValue, realised: b.realisedValue ?? "", unit: b.unit, measured_on: b.measurementDate,
      responsible: b.responsible?.name ?? "", evidence: b.evidence ?? "",
    }));
  } else {
    throw new HttpError(404, "Unknown report.");
  }
  res.type("text/csv").attachment(`ai-foundry-${req.params.type}.csv`).send(toCsv(rows));
}));

// ---------- audit log (admin) ----------
router.get("/activity", requireRole("admin"), asyncRoute(async (req, res) => {
  const logs = await prisma.activityLog.findMany({ include: { user: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 100 });
  res.json(logs);
}));

export default router;
