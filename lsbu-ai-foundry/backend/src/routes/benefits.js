// /api/benefits - benefits tracking per project (estimated vs realised)
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { asyncRoute, validate, HttpError, parseId } from "../lib/errors.js";
import { requireRole } from "../middleware/auth.js";
import { logActivity } from "../lib/audit.js";
import { BENEFIT_CATEGORIES, BENEFIT_UNITS } from "../../../shared/constants.js";

const router = Router();
router.use(requireRole("engineer", "admin"));

const benefitSchema = z.object({
  projectId: z.coerce.number({ invalid_type_error: "Choose a project." }).int().positive("Choose a project."),
  category: z.enum(BENEFIT_CATEGORIES, { errorMap: () => ({ message: "Choose a category." }) }),
  description: z.string().trim().min(5, "Describe the benefit.").max(2000),
  estimatedValue: z.coerce.number({ invalid_type_error: "Enter a number." }).min(0, "Can't be negative."),
  realisedValue: z.union([z.literal(""), z.null(), z.coerce.number().min(0, "Can't be negative.")]).optional(),
  unit: z.enum(BENEFIT_UNITS, { errorMap: () => ({ message: "Choose a unit." }) }),
  measurementDate: z.union([z.literal(""), z.null(), z.coerce.date({ invalid_type_error: "Enter a valid date." })]).optional(),
  evidence: z.string().trim().max(5000).optional().or(z.literal("")),
  responsibleId: z.coerce.number().int().positive().nullable().optional(),
});

function clean(data) {
  return {
    ...data,
    realisedValue: data.realisedValue === "" || data.realisedValue == null ? null : Number(data.realisedValue),
    measurementDate: data.measurementDate === "" || data.measurementDate == null ? null : data.measurementDate,
    evidence: data.evidence || null,
    responsibleId: data.responsibleId ?? null,
  };
}

async function checkCanRecord(user, projectId) {
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) throw new HttpError(400, "Choose a project.", { projectId: "Choose a project." });
  if (user.role !== "admin" && project.engineerId !== user.id) throw new HttpError(403, "Only an admin or the project's engineer can record benefits.");
  return project;
}

router.get("/", asyncRoute(async (req, res) => {
  const { projectId, category, unit } = req.query;
  const benefits = await prisma.benefit.findMany({
    where: {
      ...(projectId ? { projectId: Number(projectId) } : {}),
      ...(category ? { category: String(category) } : {}),
      ...(unit ? { unit: String(unit) } : {}),
    },
    include: { project: { select: { id: true, name: true, opportunity: { select: { reference: true } } } }, responsible: { select: { id: true, name: true } } },
    orderBy: { createdAt: "desc" },
  });
  res.json(benefits);
}));

router.post("/", asyncRoute(async (req, res) => {
  const data = clean(validate(benefitSchema, req.body));
  const project = await checkCanRecord(req.user, data.projectId);
  const benefit = await prisma.benefit.create({ data });
  await logActivity(req.user.id, `Recorded ${data.category} benefit: ${data.estimatedValue} ${data.unit} estimated`, "project", project.id);
  res.status(201).json(benefit);
}));

router.put("/:id", asyncRoute(async (req, res) => {
  const id = parseId(req.params.id);
  const existing = await prisma.benefit.findUnique({ where: { id } });
  if (!existing) throw new HttpError(404, "Benefit not found.");
  const data = clean(validate(benefitSchema, req.body));
  await checkCanRecord(req.user, existing.projectId);
  if (data.projectId !== existing.projectId) await checkCanRecord(req.user, data.projectId);
  const benefit = await prisma.benefit.update({ where: { id }, data });
  const realised = data.realisedValue != null && existing.realisedValue !== data.realisedValue ? ` - realised ${data.realisedValue} ${data.unit}` : "";
  await logActivity(req.user.id, `Updated ${data.category} benefit${realised}`, "project", data.projectId);
  res.json(benefit);
}));

router.delete("/:id", requireRole("admin"), asyncRoute(async (req, res) => {
  const id = parseId(req.params.id);
  const existing = await prisma.benefit.findUnique({ where: { id } });
  if (!existing) throw new HttpError(404, "Benefit not found.");
  await prisma.benefit.delete({ where: { id } });
  await logActivity(req.user.id, `Deleted a ${existing.category} benefit`, "project", existing.projectId);
  res.json({ ok: true });
}));

export default router;
