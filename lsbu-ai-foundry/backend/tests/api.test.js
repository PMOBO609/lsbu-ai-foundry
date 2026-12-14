// API tests - run against a THROWAWAY PostgreSQL database, because they reset the demo data.
//   TEST_DATABASE_URL=postgresql://... npm test
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";

if (!process.env.TEST_DATABASE_URL) throw new Error("Set TEST_DATABASE_URL to a throwaway database before running the tests.");
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret-for-automated-tests-only";

const { createApp } = await import("../src/app.js");
const { seed } = await import("../prisma/seed.js");
const { prisma } = await import("../src/db.js");
const { calculateScore } = await import("../../shared/constants.js");

const app = createApp();
const token = {};
const as = (who) => ({ Authorization: `Bearer ${token[who]}` });
const login = async (email) => (await request(app).post("/api/auth/login").send({ email, password: "Password1!" })).body.token;

beforeAll(async () => {
  await seed({ reset: true });
  token.admin = await login("muzahidur@aifoundry.test");
  token.engineer = await login("muhtasib@aifoundry.test");
  token.engineer2 = await login("sayed@aifoundry.test");
  token.abir = await login("abir@aifoundry.test");
  token.grace = await login("grace.whitfield@aifoundry.test");
}, 60000);

afterAll(async () => { await prisma.$disconnect(); });

const newOpportunity = (deptId) => ({
  title: "Automate the module feedback spreadsheet",
  problem: "Feedback is copied from emails into an Excel spreadsheet every week by hand.",
  departmentId: deptId,
  requesterName: "Abir Sezan",
  requesterEmail: "abir@aifoundry.test",
  category: "Spreadsheet Replacement",
  currentProcess: "Copy and paste from emails into Excel.",
  proposedImprovement: "A form that feeds a shared tracker automatically.",
  expectedBenefits: "About 10 hours a month saved.",
  estimatedTimeSaved: 10,
  priority: "Medium",
  supportingInfo: "",
});

describe("scoring method", () => {
  it("TC-01 best possible scores = 100, worst = 0", () => {
    expect(calculateScore({ strategicAlignment: 5, expectedBenefit: 5, speedToValue: 5, technicalComplexity: 1, resourceRequirements: 1 })).toBe(100);
    expect(calculateScore({ strategicAlignment: 1, expectedBenefit: 1, speedToValue: 1, technicalComplexity: 5, resourceRequirements: 5 })).toBe(0);
  });
  it("TC-02 higher complexity lowers the score", () => {
    const base = { strategicAlignment: 3, expectedBenefit: 3, speedToValue: 3, resourceRequirements: 3 };
    expect(calculateScore({ ...base, technicalComplexity: 1 })).toBeGreaterThan(calculateScore({ ...base, technicalComplexity: 5 }));
  });
  it("TC-03 out-of-range score is rejected", () => {
    expect(calculateScore({ strategicAlignment: 6, expectedBenefit: 3, speedToValue: 3, technicalComplexity: 3, resourceRequirements: 3 })).toBeNull();
  });
});

describe("authentication", () => {
  it("TC-04 wrong password is refused", async () => {
    const res = await request(app).post("/api/auth/login").send({ email: "abir@aifoundry.test", password: "wrong" });
    expect(res.status).toBe(401);
  });
  it("TC-05 deactivated account can't sign in", async () => {
    const res = await request(app).post("/api/auth/login").send({ email: "peter.lane@aifoundry.test", password: "Password1!" });
    expect(res.status).toBe(403);
  });
  it("TC-06 passwords are stored hashed, never in plain text", async () => {
    const u = await prisma.user.findUnique({ where: { email: "abir@aifoundry.test" } });
    expect(u.passwordHash).not.toContain("Password1!");
    expect(u.passwordHash).toMatch(/^\$2[aby]\$/);
  });
  it("TC-07 register creates a requester account and rejects weak passwords", async () => {
    const depts = (await request(app).get("/api/departments")).body;
    const weak = await request(app).post("/api/auth/register").send({ name: "Test Person", email: "new.person@aifoundry.test", password: "short", departmentId: depts[0].id });
    expect(weak.status).toBe(400);
    const ok = await request(app).post("/api/auth/register").send({ name: "Test Person", email: "new.person@aifoundry.test", password: "Longer123", departmentId: depts[0].id });
    expect(ok.status).toBe(201);
    expect(ok.body.user.role).toBe("requester");
  });
  it("TC-08 private endpoints need a token", async () => {
    expect((await request(app).get("/api/opportunities")).status).toBe(401);
    expect((await request(app).get("/api/reports/dashboard")).status).toBe(401);
  });
});

describe("role-based access", () => {
  it("TC-09 requesters only see their own opportunities and no scores", async () => {
    const res = await request(app).get("/api/opportunities").set(as("abir"));
    expect(res.body.length).toBeGreaterThan(0);
    expect(res.body.every((o) => o.requesterEmail === "abir@aifoundry.test")).toBe(true);
    expect(res.body[0].latestScore).toBeUndefined();
  });
  it("TC-10 requester can't open someone else's opportunity", async () => {
    const graces = await request(app).get("/api/opportunities").set(as("grace"));
    expect((await request(app).get(`/api/opportunities/${graces.body[0].id}`).set(as("abir"))).status).toBe(404);
  });
  it("TC-11 requester can't approve, assess, manage users or see projects", async () => {
    const mine = (await request(app).get("/api/opportunities").set(as("abir"))).body[0];
    expect((await request(app).post(`/api/opportunities/${mine.id}/decision`).set(as("abir")).send({ action: "approve" })).status).toBe(403);
    expect((await request(app).post(`/api/opportunities/${mine.id}/assessments`).set(as("abir")).send({})).status).toBe(403);
    expect((await request(app).get("/api/users").set(as("abir"))).status).toBe(403);
    expect((await request(app).get("/api/projects").set(as("abir"))).status).toBe(403);
  });
  it("TC-12 engineers can't approve or manage users", async () => {
    const any = (await request(app).get("/api/opportunities").set(as("engineer"))).body[0];
    expect((await request(app).post(`/api/opportunities/${any.id}/decision`).set(as("engineer")).send({ action: "approve" })).status).toBe(403);
    expect((await request(app).get("/api/users").set(as("engineer"))).status).toBe(403);
  });
  it("TC-13 engineer can't move a project assigned to someone else", async () => {
    const projects = (await request(app).get("/api/projects").set(as("engineer"))).body;
    const notMine = projects.find((p) => p.engineer?.name === "Ravi Chandran");
    expect((await request(app).patch(`/api/projects/${notMine.id}/status`).set(as("engineer")).send({ status: "Testing" })).status).toBe(403);
  });
});

describe("full workflow", () => {
  let oppId;
  let projectId;

  it("TC-14 submission is validated", async () => {
    const res = await request(app).post("/api/opportunities").set(as("abir")).send({ title: "x" });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.fields)).toEqual(expect.arrayContaining(["title", "problem", "departmentId", "category", "priority"]));
  });

  it("TC-15 submission is saved with a reference and admins are notified", async () => {
    const depts = (await request(app).get("/api/departments")).body;
    const before = (await request(app).get("/api/notifications").set(as("admin"))).body.unread;
    const res = await request(app).post("/api/opportunities").set(as("abir")).send(newOpportunity(depts[0].id));
    expect(res.status).toBe(201);
    expect(res.body.reference).toMatch(/^AIF-\d{4}-\d{4}$/);
    expect(res.body.status).toBe("Submitted");
    oppId = res.body.id;
    const after = (await request(app).get("/api/notifications").set(as("admin"))).body.unread;
    expect(after).toBe(before + 1);
  });

  it("TC-16 approval is blocked until the opportunity is assessed", async () => {
    const res = await request(app).post(`/api/opportunities/${oppId}/decision`).set(as("admin")).send({ action: "approve" });
    expect(res.status).toBe(400);
  });

  it("TC-17 a high score does NOT approve automatically", async () => {
    const res = await request(app).post(`/api/opportunities/${oppId}/assessments`).set(as("engineer")).send({
      strategicAlignment: 5, expectedBenefit: 5, speedToValue: 5, technicalComplexity: 1, resourceRequirements: 1,
      recommendation: "Approve", technicalNotes: "Simple Power Automate flow", comments: "Quick win",
    });
    expect(res.status).toBe(201);
    expect(res.body.overallScore).toBe(100);
    const opp = (await request(app).get(`/api/opportunities/${oppId}`).set(as("admin"))).body;
    expect(opp.status).toBe("Under Review");
  });

  it("TC-18 rejecting or requesting information needs a note", async () => {
    expect((await request(app).post(`/api/opportunities/${oppId}/decision`).set(as("admin")).send({ action: "reject" })).status).toBe(400);
    expect((await request(app).post(`/api/opportunities/${oppId}/decision`).set(as("admin")).send({ action: "request-info" })).status).toBe(400);
  });

  it("TC-19 request info -> requester replies -> back under review", async () => {
    expect((await request(app).post(`/api/opportunities/${oppId}/decision`).set(as("admin")).send({ action: "request-info", note: "How many emails a week?" })).status).toBe(200);
    const notes = (await request(app).get("/api/notifications").set(as("abir"))).body.items;
    expect(notes[0].type).toBe("info-requested");
    expect((await request(app).post(`/api/opportunities/${oppId}/respond`).set(as("abir")).send({ message: "About 200 emails a week." })).status).toBe(200);
    expect((await request(app).get(`/api/opportunities/${oppId}`).set(as("abir"))).body.status).toBe("Under Review");
  });

  it("TC-20 assign + approve creates a project and notifies the requester", async () => {
    const engineer = (await request(app).get("/api/users/team").set(as("admin"))).body.find((t) => t.name === "Muhtasib Lian");
    expect((await request(app).patch(`/api/opportunities/${oppId}/assign`).set(as("admin")).send({ assigneeId: engineer.id })).status).toBe(200);
    const res = await request(app).post(`/api/opportunities/${oppId}/decision`).set(as("admin")).send({ action: "approve", note: "Good quick win" });
    expect(res.status).toBe(200);
    const opp = (await request(app).get(`/api/opportunities/${oppId}`).set(as("admin"))).body;
    expect(opp.status).toBe("Approved");
    projectId = opp.project.id;
    const notes = (await request(app).get("/api/notifications").set(as("abir"))).body.items;
    expect(notes[0].type).toBe("approved");
  });

  it("TC-21 assigned engineer moves the project; opportunity status follows", async () => {
    expect((await request(app).patch(`/api/projects/${projectId}/status`).set(as("engineer")).send({ status: "In Progress" })).status).toBe(200);
    expect((await request(app).get(`/api/opportunities/${oppId}`).set(as("abir"))).body.status).toBe("In Progress");
  });

  it("TC-22 tasks, milestones and progress updates are saved", async () => {
    const task = await request(app).post(`/api/projects/${projectId}/tasks`).set(as("engineer")).send({ title: "Build the form", dueDate: "2027-01-15" });
    expect(task.status).toBe(201);
    expect((await request(app).patch(`/api/projects/tasks/${task.body.id}`).set(as("engineer")).send({ status: "Done" })).status).toBe(200);
    expect((await request(app).post(`/api/projects/${projectId}/milestones`).set(as("engineer")).send({ title: "Pilot live", dueDate: "2027-02-01" })).status).toBe(201);
    expect((await request(app).post(`/api/projects/${projectId}/updates`).set(as("engineer")).send({ message: "First version built", progress: 60 })).status).toBe(201);
    const p = (await request(app).get(`/api/projects/${projectId}`).set(as("admin"))).body;
    expect(p.progress).toBe(60);
    expect(p.tasks.find((t) => t.title === "Build the form").status).toBe("Done");
    expect(p.milestones.some((m) => m.title === "Pilot live")).toBe(true);
  });

  it("TC-23 benefits change the dashboard totals", async () => {
    const before = (await request(app).get("/api/reports/dashboard").set(as("admin"))).body.benefitTotals["Hours per year"];
    const res = await request(app).post("/api/benefits").set(as("engineer")).send({
      projectId, category: "Efficiency", description: "Copy and paste removed", estimatedValue: 120, realisedValue: 100, unit: "Hours per year", measurementDate: "2027-03-01",
    });
    expect(res.status).toBe(201);
    const after = (await request(app).get("/api/reports/dashboard").set(as("admin"))).body.benefitTotals["Hours per year"];
    expect(after.estimated - before.estimated).toBe(120);
    expect(after.realised - before.realised).toBe(100);
  });

  it("TC-24 completing the project completes the opportunity and notifies the requester", async () => {
    expect((await request(app).patch(`/api/projects/${projectId}/status`).set(as("engineer")).send({ status: "Completed" })).status).toBe(200);
    const opp = (await request(app).get(`/api/opportunities/${oppId}`).set(as("abir"))).body;
    expect(opp.status).toBe("Completed");
    const notes = (await request(app).get("/api/notifications").set(as("abir"))).body.items;
    expect(notes[0].type).toBe("completed");
  });

  it("TC-25 every admin action is in the audit log", async () => {
    const history = (await request(app).get(`/api/opportunities/${oppId}`).set(as("admin"))).body.history.map((h) => h.action);
    expect(history.some((a) => a.startsWith("Approved"))).toBe(true);
    expect(history.some((a) => a.startsWith("Assigned to"))).toBe(true);
    expect(history.some((a) => a.startsWith("Requested more information"))).toBe(true);
  });
});

describe("reports and admin", () => {
  it("TC-26 dashboard figures come from the database", async () => {
    const d = (await request(app).get("/api/reports/dashboard").set(as("admin"))).body;
    expect(d.kpis.total).toBe(await prisma.opportunity.count());
    expect(d.kpis.rejected).toBe(await prisma.opportunity.count({ where: { status: "Rejected" } }));
  });
  it("TC-27 analytics filters by department and date", async () => {
    const depts = (await request(app).get("/api/departments")).body;
    const finance = depts.find((d) => d.name === "Finance");
    const all = (await request(app).get("/api/reports/analytics").set(as("admin"))).body;
    const fin = (await request(app).get(`/api/reports/analytics?departmentId=${finance.id}`).set(as("admin"))).body;
    expect(fin.kpis.total).toBeLessThan(all.kpis.total);
    const dec = (await request(app).get("/api/reports/analytics?from=2026-12-01&to=2026-12-31").set(as("admin"))).body;
    expect(dec.kpis.total).toBeLessThan(all.kpis.total);
  });
  it("TC-28 CSV export works for admins only", async () => {
    const res = await request(app).get("/api/reports/export/opportunities").set(as("admin"));
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("text/csv");
    expect(res.text.split("\n")[0]).toContain("reference,title,department");
    expect((await request(app).get("/api/reports/export/opportunities").set(as("abir"))).status).toBe(403);
  });
  it("TC-29 admin can create, edit and deactivate users", async () => {
    const created = await request(app).post("/api/users").set(as("admin")).send({ name: "New Engineer", email: "new.engineer@aifoundry.test", role: "engineer", password: "Engineer1" });
    expect(created.status).toBe(201);
    const edited = await request(app).put(`/api/users/${created.body.id}`).set(as("admin")).send({ name: "New Engineer", email: "new.engineer@aifoundry.test", role: "admin", password: "" });
    expect(edited.body.role).toBe("admin");
    expect((await request(app).patch(`/api/users/${created.body.id}/status`).set(as("admin")).send({ isActive: false })).body.isActive).toBe(false);
    expect((await request(app).post("/api/auth/login").send({ email: "new.engineer@aifoundry.test", password: "Engineer1" })).status).toBe(403);
  });
  it("TC-30 SQL injection attempts are treated as plain text", async () => {
    const res = await request(app).get("/api/opportunities?search=' OR 1=1; DROP TABLE users; --").set(as("admin"));
    expect(res.status).toBe(200);
    expect(res.body.length).toBe(0);
    expect(await prisma.user.count()).toBeGreaterThan(0);
  });
});
