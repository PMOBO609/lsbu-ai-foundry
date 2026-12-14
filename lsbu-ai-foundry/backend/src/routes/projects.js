// /api/projects - project tracking (Kanban), tasks, milestones and progress updates.
// Admins can change anything; the assigned engineer can update their own project.
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { asyncRoute, validate, HttpError, parseId } from "../lib/errors.js";
import { requireRole } from "../middleware/auth.js";
import { logActivity, notify } from "../lib/audit.js";
import { PROJECT_STATUSES, TASK_STATUSES, opportunityStatusForProject } from "../../../shared/constants.js";

const router = Router();
router.use(requireRole("engineer", "admin"));

const people = { select: { id: true, name: true } };

async function loadProject(id) {
  const project = await prisma.project.findUnique({
    where: { id },
    include: { opportunity: { select: { id: true, reference: true, title: true, requesterId: true, requesterName: true, category: true, department: { select: { name: true } } } } },
  });
  if (!project) throw new HttpError(404, "Project not found.");
  return project;
}

function canEdit(user, project) {
  return user.role === "admin" || project.engineerId === user.id;
}
function mustEdit(user, project) {
  if (!canEdit(user, project)) throw new HttpError(403, "Only an admin or the project's assigned engineer can change this project.");
}

// keeps the opportunity status in step with the project, and sends notifications
async function afterStatusChange(user, project, newStatus) {
  await prisma.opportunity.update({ where: { id: project.opportunityId }, data: { status: opportunityStatusForProject(newStatus) } });
  await logActivity(user.id, `Project moved to ${newStatus}`, "project", project.id);
  await logActivity(user.id, `Project status: ${newStatus}`, "opportunity", project.opportunityId);
  const who = [project.opportunity.requesterId, project.managerId];
  if (newStatus === "Completed") {
    await notify(who, "completed", `${project.opportunity.reference} "${project.name}" has been completed.`, `/opportunities/${project.opportunityId}`);
  } else {
    await notify(who, "progress", `${project.opportunity.reference} "${project.name}" moved to ${newStatus}.`, `/opportunities/${project.opportunityId}`);
  }
}

router.get("/", asyncRoute(async (req, res) => {
  const projects = await prisma.project.findMany({
    include: {
      opportunity: { select: { reference: true, priority: true, department: { select: { name: true } } } },
      engineer: people, manager: people,
      _count: { select: { tasks: true, milestones: true } },
      tasks: { select: { status: true } },
    },
    orderBy: { updatedAt: "desc" },
  });
  res.json(projects.map(({ tasks, ...p }) => ({ ...p, tasksDone: tasks.filter((t) => t.status === "Done").length, canEdit: canEdit(req.user, p) })));
}));

router.get("/:id", asyncRoute(async (req, res) => {
  const id = parseId(req.params.id);
  const project = await prisma.project.findUnique({
    where: { id },
    include: {
      opportunity: { select: { id: true, reference: true, title: true, requesterName: true, category: true, priority: true, department: { select: { name: true } } } },
      engineer: people, manager: people,
      tasks: { include: { assignee: people }, orderBy: [{ status: "asc" }, { dueDate: "asc" }] },
      milestones: { orderBy: { dueDate: "asc" } },
      updates: { include: { author: people }, orderBy: { createdAt: "desc" } },
      benefits: { include: { responsible: people }, orderBy: { createdAt: "desc" } },
    },
  });
  if (!project) throw new HttpError(404, "Project not found.");
  res.json({ ...project, canEdit: canEdit(req.user, project) });
}));

const dateField = z.union([z.literal(""), z.null(), z.coerce.date({ invalid_type_error: "Enter a valid date." })]).optional();
const toDate = (v) => (v === "" || v == null ? null : v);

router.put("/:id", asyncRoute(async (req, res) => {
  const id = parseId(req.params.id);
  const project = await loadProject(id);
  mustEdit(req.user, project);
  const data = validate(z.object({
    name: z.string().trim().min(3, "Enter a project name.").max(150),
    description: z.string().trim().min(5, "Enter a description.").max(5000),
    managerId: z.coerce.number().int().positive().nullable().optional(),
    engineerId: z.coerce.number().int().positive().nullable().optional(),
    startDate: dateField,
    targetDate: dateField,
    progress: z.coerce.number().int().min(0, "0-100").max(100, "0-100"),
    status: z.enum(PROJECT_STATUSES),
  }).refine((d) => !d.startDate || !d.targetDate || d.targetDate >= d.startDate, { message: "Target date must be after the start date.", path: ["targetDate"] }), req.body);

  // engineers can't reassign people - only admins can
  const people = req.user.role === "admin" ? { managerId: data.managerId ?? null, engineerId: data.engineerId ?? null } : {};
  const updated = await prisma.project.update({
    where: { id },
    data: {
      name: data.name, description: data.description, startDate: toDate(data.startDate), targetDate: toDate(data.targetDate),
      progress: data.status === "Completed" ? 100 : data.progress, status: data.status, ...people,
    },
  });
  if (req.user.role === "admin" && data.engineerId && data.engineerId !== project.engineerId) {
    await prisma.opportunity.update({ where: { id: project.opportunityId }, data: { assigneeId: data.engineerId } });
    await notify([data.engineerId], "assigned", `You have been assigned to the project "${updated.name}".`, `/projects/${id}`);
  }
  await logActivity(req.user.id, "Edited project details", "project", id);
  if (data.status !== project.status) await afterStatusChange(req.user, { ...project, managerId: updated.managerId }, data.status);
  res.json(updated);
}));

// Kanban drag and drop
router.patch("/:id/status", asyncRoute(async (req, res) => {
  const id = parseId(req.params.id);
  const project = await loadProject(id);
  mustEdit(req.user, project);
  const { status } = validate(z.object({ status: z.enum(PROJECT_STATUSES, { errorMap: () => ({ message: "Unknown status." }) }) }), req.body);
  if (status === project.status) return res.json(project);
  const updated = await prisma.project.update({
    where: { id },
    data: { status, ...(status === "Completed" ? { progress: 100 } : {}), ...(status === "Planning" && !project.startDate ? { startDate: new Date() } : {}) },
  });
  await afterStatusChange(req.user, project, status);
  res.json(updated);
}));

// progress updates / comments
router.post("/:id/updates", asyncRoute(async (req, res) => {
  const id = parseId(req.params.id);
  const project = await loadProject(id);
  mustEdit(req.user, project);
  const { message, progress } = validate(z.object({
    message: z.string().trim().min(3, "Write an update.").max(5000),
    progress: z.union([z.literal(""), z.null(), z.coerce.number().int().min(0, "0-100").max(100, "0-100")]).optional(),
  }), req.body);
  const hasProgress = progress !== "" && progress !== null && progress !== undefined;
  const update = await prisma.projectUpdate.create({ data: { projectId: id, authorId: req.user.id, message, progress: hasProgress ? progress : null } });
  if (hasProgress) await prisma.project.update({ where: { id }, data: { progress } });
  await logActivity(req.user.id, `Posted a project update${hasProgress ? ` (${progress}%)` : ""}`, "project", id);
  await notify([project.opportunity.requesterId, project.managerId].filter((u) => u !== req.user.id), "progress",
    `Update on "${project.name}"${hasProgress ? ` - now ${progress}% complete` : ""}: ${message.slice(0, 120)}`, `/opportunities/${project.opportunityId}`);
  res.status(201).json(update);
}));

// ---------- tasks ----------
const taskSchema = z.object({
  title: z.string().trim().min(3, "Enter a task.").max(200),
  status: z.enum(TASK_STATUSES).optional(),
  assigneeId: z.coerce.number().int().positive().nullable().optional(),
  dueDate: dateField,
});

router.post("/:id/tasks", asyncRoute(async (req, res) => {
  const id = parseId(req.params.id);
  const project = await loadProject(id);
  mustEdit(req.user, project);
  const data = validate(taskSchema, req.body);
  const task = await prisma.projectTask.create({
    data: { projectId: id, title: data.title, status: data.status || "To do", assigneeId: data.assigneeId ?? null, dueDate: toDate(data.dueDate) },
  });
  await logActivity(req.user.id, `Added task "${task.title}"`, "project", id);
  if (data.assigneeId && data.assigneeId !== req.user.id) await notify([data.assigneeId], "assigned", `New task for you on "${project.name}": ${task.title}`, `/projects/${id}`);
  res.status(201).json(task);
}));

router.patch("/tasks/:taskId", asyncRoute(async (req, res) => {
  const taskId = parseId(req.params.taskId);
  const task = await prisma.projectTask.findUnique({ where: { id: taskId } });
  if (!task) throw new HttpError(404, "Task not found.");
  const project = await loadProject(task.projectId);
  mustEdit(req.user, project);
  const data = validate(taskSchema.partial(), req.body);
  const updated = await prisma.projectTask.update({
    where: { id: taskId },
    data: { ...data, ...(data.dueDate !== undefined ? { dueDate: toDate(data.dueDate) } : {}) },
  });
  if (data.status && data.status !== task.status) await logActivity(req.user.id, `Task "${task.title}" → ${data.status}`, "project", project.id);
  res.json(updated);
}));

router.delete("/tasks/:taskId", asyncRoute(async (req, res) => {
  const taskId = parseId(req.params.taskId);
  const task = await prisma.projectTask.findUnique({ where: { id: taskId } });
  if (!task) throw new HttpError(404, "Task not found.");
  mustEdit(req.user, await loadProject(task.projectId));
  await prisma.projectTask.delete({ where: { id: taskId } });
  await logActivity(req.user.id, `Deleted task "${task.title}"`, "project", task.projectId);
  res.json({ ok: true });
}));

// ---------- milestones ----------
router.post("/:id/milestones", asyncRoute(async (req, res) => {
  const id = parseId(req.params.id);
  mustEdit(req.user, await loadProject(id));
  const data = validate(z.object({ title: z.string().trim().min(3, "Enter a milestone.").max(200), dueDate: dateField }), req.body);
  const m = await prisma.projectMilestone.create({ data: { projectId: id, title: data.title, dueDate: toDate(data.dueDate) } });
  await logActivity(req.user.id, `Added milestone "${m.title}"`, "project", id);
  res.status(201).json(m);
}));

router.patch("/milestones/:milestoneId", asyncRoute(async (req, res) => {
  const mid = parseId(req.params.milestoneId);
  const m = await prisma.projectMilestone.findUnique({ where: { id: mid } });
  if (!m) throw new HttpError(404, "Milestone not found.");
  mustEdit(req.user, await loadProject(m.projectId));
  const { completed } = validate(z.object({ completed: z.boolean() }), req.body);
  const updated = await prisma.projectMilestone.update({ where: { id: mid }, data: { completed } });
  await logActivity(req.user.id, `Milestone "${m.title}" ${completed ? "completed" : "reopened"}`, "project", m.projectId);
  res.json(updated);
}));

router.delete("/milestones/:milestoneId", asyncRoute(async (req, res) => {
  const mid = parseId(req.params.milestoneId);
  const m = await prisma.projectMilestone.findUnique({ where: { id: mid } });
  if (!m) throw new HttpError(404, "Milestone not found.");
  mustEdit(req.user, await loadProject(m.projectId));
  await prisma.projectMilestone.delete({ where: { id: mid } });
  res.json({ ok: true });
}));

export default router;
