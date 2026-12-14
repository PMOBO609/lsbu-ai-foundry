// Demonstration data - FICTIONAL ONLY. No real LSBU staff or university data.
//   node prisma/seed.js          adds the data if the database is empty
//   node prisma/seed.js --reset  deletes everything and adds the data again
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { calculateScore, opportunityStatusForProject } from "../../shared/constants.js";

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
const DEMO_PASSWORD = "Password1!";

const DEPARTMENTS = [
  "Finance", "Human Resources", "Estates and Facilities", "IT Services", "Student Services",
  "Library and Learning Resources", "Marketing and Communications", "Legal and Governance",
  "Procurement", "School of Engineering", "School of Business", "Research and Enterprise",
];

// [key, name, email, role, department, job title, active]
const USERS = [
  ["muzahidur", "Muzahidur Rashid Sadath", "muzahidur@aifoundry.test", "admin", "IT Services", "Digital Project Manager", true],
  ["mahfuzur", "Mahfuzur Rahman", "mahfuzur@aifoundry.test", "admin", "IT Services", "Head of AI Foundry", true],
  ["muhtasib", "Muhtasib Lian", "muhtasib@aifoundry.test", "engineer", "IT Services", "AI Foundry Engineer", true],
  ["sayed", "Sayed Ahmed Mustafa", "sayed@aifoundry.test", "engineer", "IT Services", "AI Foundry Engineer", true],
  ["ravi", "Ravi Chandran", "ravi.chandran@aifoundry.test", "engineer", "IT Services", "Automation Engineer", true],
  ["abir", "Abir Sezan", "abir@aifoundry.test", "requester", "Finance", "Finance Officer", true],
  ["fahmeda", "Fahmeda Akther Ema", "fahmeda@aifoundry.test", "requester", "Human Resources", "HR Advisor", true],
  ["grace", "Grace Whitfield", "grace.whitfield@aifoundry.test", "requester", "Student Services", "Student Advice Manager", true],
  ["daniel", "Daniel Okoro", "daniel.okoro@aifoundry.test", "requester", "Estates and Facilities", "Facilities Coordinator", true],
  ["leila", "Leila Haddad", "leila.haddad@aifoundry.test", "requester", "Library and Learning Resources", "Library Systems Lead", true],
  ["tom", "Tom Brennan", "tom.brennan@aifoundry.test", "requester", "School of Engineering", "School Operations Manager", true],
  ["hannah", "Hannah Price", "hannah.price@aifoundry.test", "requester", "Marketing and Communications", "Content Manager", true],
  ["peter", "Peter Lane", "peter.lane@aifoundry.test", "requester", "Procurement", "Buyer (left the university)", false],
];

// Each opportunity: requester, department, category, priority, status, submitted date, assignee,
// scores [strategic, benefit, speed, complexity, resource] (or null), recommendation, and the text fields.
const OPPS = [
  { by: "abir", dept: "Finance", cat: "Spreadsheet Replacement", pri: "High", status: "Completed", date: "2026-06-04", to: "muhtasib", scores: [5, 5, 4, 2, 2], rec: "Approve",
    title: "Replace the supplier invoice tracker spreadsheet", hours: 45,
    problem: "Supplier invoices are logged by hand in a shared Excel workbook. Several people edit it at once, rows get overwritten and nobody is sure which invoices are still outstanding.",
    current: "Invoices arrive by email, are typed into the tracker, then chased manually each week. Month-end totals are re-keyed into the finance report.",
    proposed: "A simple web form and approval workflow that records each invoice once and shows its status, with an automatic weekly chaser email.",
    benefits: "Around 45 hours a month saved, fewer late-payment charges and a clear audit trail." },
  { by: "fahmeda", dept: "Human Resources", cat: "Workflow Improvement", pri: "High", status: "In Progress", date: "2026-06-19", to: "sayed", scores: [5, 4, 3, 3, 3], rec: "Approve", project: "In Progress",
    title: "Digital onboarding checklist for new starters", hours: 30,
    problem: "New starter paperwork is on paper and PDF. Forms are signed, scanned and typed into the HR system, and IT kit is often not ready on day one.",
    current: "HR emails a PDF pack, managers print and sign it, HR scans it back and re-keys the details.",
    proposed: "An online onboarding checklist that collects details once, routes approvals to managers and triggers IT and Estates requests automatically.",
    benefits: "Faster onboarding, fewer errors and a better first day for new staff." },
  { by: "grace", dept: "Student Services", cat: "Artificial Intelligence", pri: "Critical", status: "In Progress", date: "2026-07-02", to: "muhtasib", scores: [5, 5, 3, 4, 4], rec: "Approve", project: "Testing",
    title: "AI triage of student enquiry emails", hours: 120,
    problem: "Thousands of student emails arrive at the start of each term and are sorted by hand into team queues, so replies take days.",
    current: "Two advisers read every email in the shared mailbox and forward it to the right team.",
    proposed: "Use an AI classifier to suggest the right team and draft replies for common questions, with an adviser always checking before sending.",
    benefits: "Quicker answers for students and about 120 staff hours a month freed up in peak weeks." },
  { by: "daniel", dept: "Estates and Facilities", cat: "Process Automation", pri: "Medium", status: "In Progress", date: "2026-07-15", to: "ravi", scores: [3, 4, 4, 2, 2], rec: "Approve", project: "Planning",
    title: "Automated room booking reminders and no-show release", hours: 20,
    problem: "Booked rooms are often left empty because people forget to cancel, while others can't find space.",
    current: "Estates staff phone or email organisers when rooms look unused.",
    proposed: "Send automatic reminders the day before and release rooms that aren't checked in after 15 minutes.",
    benefits: "Better use of teaching and meeting space and less admin for Estates." },
  { by: "leila", dept: "Library and Learning Resources", cat: "Reporting and Analytics", pri: "Medium", status: "Completed", date: "2026-06-10", to: "sayed", scores: [4, 3, 4, 2, 2], rec: "Approve",
    title: "Library usage dashboard for subject teams", hours: 16,
    problem: "Subject librarians build usage reports by hand from three different systems every month.",
    current: "Exports from the library system, e-resources platform and gate counts are merged in Excel.",
    proposed: "A live dashboard that pulls the three sources together automatically.",
    benefits: "Saves a day a month and gives schools up-to-date figures." },
  { by: "tom", dept: "School of Engineering", cat: "Digital Transformation", pri: "High", status: "In Progress", date: "2026-08-05", to: "ravi", scores: [4, 4, 3, 3, 3], rec: "Approve", project: "In Progress",
    title: "Lab equipment booking and safety sign-off", hours: 25,
    problem: "Lab equipment is booked on a paper sheet and safety inductions are tracked in a separate spreadsheet, so students sometimes book kit they aren't cleared to use.",
    current: "Paper booking sheets on each lab door and a technician-maintained induction spreadsheet.",
    proposed: "An online booking system that checks the student's safety sign-off before confirming.",
    benefits: "Safer labs, fewer clashes and about 25 technician hours a month saved." },
  { by: "abir", dept: "Finance", cat: "Process Automation", pri: "Medium", status: "Completed", date: "2026-06-25", to: "ravi", scores: [3, 4, 5, 1, 1], rec: "Approve",
    title: "Automatic expense claim checks", hours: 35,
    problem: "Every expense claim is checked by hand against policy limits before payment.",
    current: "Finance officers open each claim and compare amounts to the policy document.",
    proposed: "Automatic checks that flag claims over the limit or missing receipts, so staff only review the exceptions.",
    benefits: "Faster reimbursement and around 35 hours a month saved." },
  { by: "hannah", dept: "Marketing and Communications", cat: "Artificial Intelligence", pri: "Low", status: "On Hold", date: "2026-08-20", to: "muhtasib", scores: [2, 3, 3, 3, 3], rec: "Defer", project: "On Hold",
    title: "AI first drafts for course page updates", hours: 10,
    problem: "Course pages need updating every year and the first drafts take a long time to write.",
    current: "Content officers rewrite each page from programme specifications.",
    proposed: "Generate first drafts from approved programme specifications for editors to check.",
    benefits: "Quicker page updates before open days." },
  { by: "grace", dept: "Student Services", cat: "Workflow Improvement", pri: "High", status: "Approved", date: "2026-10-01", to: "sayed", scores: [4, 4, 4, 2, 3], rec: "Approve", project: "Approved",
    title: "Extenuating circumstances request tracker", hours: 28,
    problem: "Extenuating circumstances requests are tracked in email folders, and students chase for updates.",
    current: "Requests arrive by email and are logged in a spreadsheet by the team.",
    proposed: "A request form with a status tracker that students and staff can both see.",
    benefits: "Fewer chasing emails and a consistent decision process." },
  { by: "fahmeda", dept: "Human Resources", cat: "Spreadsheet Replacement", pri: "Medium", status: "Approved", date: "2026-10-14", to: null, scores: [3, 3, 4, 2, 2], rec: "Approve", project: "Approved",
    title: "Annual leave balance tracker", hours: 12,
    problem: "Managers keep leave balances in their own spreadsheets, which often disagree with HR records.",
    current: "Each manager maintains a spreadsheet; HR reconciles them twice a year.",
    proposed: "One shared leave tracker connected to HR records.",
    benefits: "Accurate balances and less reconciliation work." },
  { by: "daniel", dept: "Estates and Facilities", cat: "Artificial Intelligence", pri: "Low", status: "Rejected", date: "2026-07-28", to: null, scores: [1, 2, 2, 5, 5], rec: "Reject",
    decision: "The cost of the sensors and the integration work is too high for the benefit. The new building management system due next year will cover this.",
    title: "Predictive maintenance for lifts using AI", hours: 6,
    problem: "Lift breakdowns cause disruption and are only fixed after they happen.",
    current: "Annual inspections and reactive repairs.",
    proposed: "Fit sensors and use AI to predict failures.",
    benefits: "Fewer breakdowns." },
  { by: "peter", dept: "Procurement", cat: "Other", pri: "Low", status: "Rejected", date: "2026-08-12", to: null, scores: [2, 2, 3, 3, 3], rec: "Reject",
    decision: "This duplicates the new university procurement portal that launches in January.",
    title: "Supplier catalogue search tool", hours: 8,
    problem: "Finding approved suppliers means searching several PDF catalogues.",
    current: "Staff search PDFs or email Procurement.",
    proposed: "A searchable supplier catalogue.",
    benefits: "Quicker purchasing." },
  { by: "leila", dept: "Library and Learning Resources", cat: "Process Automation", pri: "Medium", status: "Under Review", date: "2026-11-03", to: "ravi", scores: [3, 3, 4, 2, 2], rec: "Approve",
    title: "Automated overdue loan reminders by text", hours: 14,
    problem: "Overdue reminders are only sent by email, which many students don't read.",
    current: "A weekly email batch sent manually by library staff.",
    proposed: "Automatic SMS and email reminders at set intervals.",
    benefits: "More items returned on time and less staff time chasing." },
  { by: "tom", dept: "School of Engineering", cat: "Reporting and Analytics", pri: "High", status: "Under Review", date: "2026-11-10", to: "sayed", scores: [4, 4, 3, 3, 2], rec: "Request more information",
    title: "Module feedback analysis dashboard", hours: 22,
    problem: "Module feedback comments are copied from survey exports into spreadsheets and read by hand.",
    current: "Survey exports are cut and pasted into Excel and summarised manually.",
    proposed: "A dashboard that groups comments by theme and tracks scores over time.",
    benefits: "Quicker action on student feedback." },
  { by: "hannah", dept: "Marketing and Communications", cat: "Workflow Improvement", pri: "Medium", status: "Awaiting Information", date: "2026-11-18", to: null, scores: null, rec: null,
    decision: "Please tell us roughly how many approval requests you handle each month and which teams sign off content.",
    title: "Content approval workflow for social media posts", hours: null,
    problem: "Social posts are approved over email and it is hard to see what has been signed off.",
    current: "Drafts are emailed between the team and approvers.",
    proposed: "A simple approval queue with a calendar view.",
    benefits: "Fewer missed posts and a record of approvals." },
  { by: "abir", dept: "Finance", cat: "Reporting and Analytics", pri: "Medium", status: "Submitted", date: "2026-11-27", to: null, scores: null, rec: null,
    title: "Budget holder monthly spend summary", hours: 18,
    problem: "Budget holders ask Finance for spend figures every month by email.",
    current: "Finance officers run reports and email them individually.",
    proposed: "A self-service monthly summary each budget holder can open.",
    benefits: "Fewer requests to Finance and faster decisions." },
  { by: "grace", dept: "Student Services", cat: "Artificial Intelligence", pri: "High", status: "Submitted", date: "2026-12-02", to: null, scores: null, rec: null,
    title: "Chat assistant for accommodation questions", hours: 40,
    problem: "The accommodation team answers the same questions about deposits and contracts hundreds of times each summer.",
    current: "Phone and email enquiries answered one by one.",
    proposed: "A chat assistant trained on approved accommodation guidance, handing over to staff when needed.",
    benefits: "Faster answers for students and fewer repeat calls." },
  { by: "fahmeda", dept: "Human Resources", cat: "Process Automation", pri: "Low", status: "Submitted", date: "2026-12-05", to: null, scores: null, rec: null,
    title: "Probation review reminders", hours: 6,
    problem: "Probation reviews are sometimes missed because reminders depend on HR remembering.",
    current: "HR checks a spreadsheet of start dates each month.",
    proposed: "Automatic reminders to managers at 3 and 5 months.",
    benefits: "Reviews completed on time." },
];

// benefit records for projects: [opportunity title start, category, description, estimated, realised|null, unit, date, responsible, evidence]
const BENEFITS = [
  ["Replace the supplier", "Efficiency", "Invoice logging and chasing time removed", 540, 510, "Hours per year", "2026-11-10", "muhtasib", "Time log comparison for Sept-Oct against the same months last year."],
  ["Replace the supplier", "Financial", "Late payment charges avoided", 4000, 3200, "GBP per year", "2026-11-14", "abir", "Late payment charges fell from £400 to £80 a month."],
  ["Replace the supplier", "Risk Reduction", "Full audit trail for invoice approvals", 1, 1, "Count", "2026-11-12", "muzahidur", "Internal audit confirmed the new trail meets requirements."],
  ["Automatic expense", "Efficiency", "Manual policy checks reduced", 420, 380, "Hours per year", "2026-10-30", "ravi", "Only 12% of claims now need a manual check."],
  ["Automatic expense", "Service", "Faster reimbursement for staff", 30, 35, "Percentage", "2026-10-30", "abir", "Average payment time down from 14 to 9 days."],
  ["Library usage", "Efficiency", "Monthly report preparation removed", 96, 96, "Hours per year", "2026-09-30", "sayed", "One day a month no longer needed."],
  ["Library usage", "Data", "Single source of usage data for all schools", 1, 1, "Count", "2026-09-30", "leila", null],
  ["Digital onboarding", "Efficiency", "No re-keying of new starter details", 360, null, "Hours per year", "2026-12-20", "sayed", "Estimate based on 300 new starters a year."],
  ["Digital onboarding", "Service", "New starters with IT kit on day one", 40, null, "Percentage", "2027-01-31", "fahmeda", null],
  ["AI triage", "Efficiency", "Adviser time sorting emails", 1440, null, "Hours per year", "2027-02-28", "muhtasib", "Pilot in November sorted 81% of test emails correctly."],
  ["AI triage", "Strategic", "Supports the student experience strategy", 1, null, "Count", "2027-02-28", "muzahidur", null],
  ["Lab equipment", "Risk Reduction", "Bookings blocked without safety sign-off", 100, null, "Percentage", "2027-03-31", "ravi", null],
  ["Lab equipment", "Efficiency", "Technician time on bookings", 300, null, "Hours per year", "2027-03-31", "ravi", null],
  ["Automated room", "Financial", "Better use of rooms instead of hiring external space", 6000, null, "GBP per year", "2027-04-30", "daniel", "External room hire cost £6,000 last year."],
];

async function wipe() {
  // children first so foreign keys are respected
  await prisma.notification.deleteMany();
  await prisma.activityLog.deleteMany();
  await prisma.benefit.deleteMany();
  await prisma.projectUpdate.deleteMany();
  await prisma.projectMilestone.deleteMany();
  await prisma.projectTask.deleteMany();
  await prisma.project.deleteMany();
  await prisma.opportunityAssessment.deleteMany();
  await prisma.opportunity.deleteMany();
  await prisma.user.deleteMany();
  await prisma.department.deleteMany();
}

const day = (s, addDays = 0) => { const d = new Date(s + "T10:00:00Z"); d.setUTCDate(d.getUTCDate() + addDays); return d; };

export async function seed({ reset = false } = {}) {
  if (reset) await wipe();
  else if ((await prisma.user.count()) > 0) {
    console.log("Database already has data - nothing added. Use --reset to start again.");
    return;
  }

  const depts = {};
  for (const name of DEPARTMENTS) depts[name] = (await prisma.department.create({ data: { name } })).id;

  const hash = await bcrypt.hash(DEMO_PASSWORD, 12);
  const u = {};
  for (const [key, name, email, role, dept, jobTitle, isActive] of USERS) {
    u[key] = await prisma.user.create({ data: { name, email, role, jobTitle, isActive, departmentId: depts[dept], passwordHash: hash } });
  }
  const log = (userKey, action, entityType, entityId, createdAt) =>
    prisma.activityLog.create({ data: { userId: u[userKey].id, action, entityType, entityId, createdAt } });

  const projectsByTitle = {};
  for (const [i, o] of OPPS.entries()) {
    const requester = u[o.by];
    const submittedAt = day(o.date);
    const opp = await prisma.opportunity.create({
      data: {
        reference: `AIF-2026-${String(i + 1).padStart(4, "0")}`,
        title: o.title, problem: o.problem, currentProcess: o.current, proposedImprovement: o.proposed,
        expectedBenefits: o.benefits, estimatedTimeSaved: o.hours, priority: o.pri, category: o.cat,
        status: o.status, decisionNote: o.decision ?? null, requesterName: requester.name, requesterEmail: requester.email,
        departmentId: depts[o.dept], requesterId: requester.id, assigneeId: o.to ? u[o.to].id : null, submittedAt,
      },
    });
    await log(o.by, `Submitted opportunity ${opp.reference}`, "opportunity", opp.id, submittedAt);

    if (o.scores) {
      const [strategicAlignment, expectedBenefit, speedToValue, technicalComplexity, resourceRequirements] = o.scores;
      const scores = { strategicAlignment, expectedBenefit, speedToValue, technicalComplexity, resourceRequirements };
      const overallScore = calculateScore(scores);
      const assessor = o.to ? o.to : "muhtasib";
      await prisma.opportunityAssessment.create({
        data: {
          opportunityId: opp.id, assessorId: u[assessor].id, ...scores, overallScore, recommendation: o.rec,
          technicalNotes: "Reviewed data sources, integration points and security needs. Uses existing Microsoft 365 and university systems where possible.",
          comments: o.rec === "Approve" ? "Clear benefit and achievable in one or two sprints." : o.rec === "Reject" ? "Benefit doesn't justify the cost or effort." : "Worth revisiting once more detail is available.",
          createdAt: day(o.date, 5),
        },
      });
      await log(assessor, `Assessed: score ${overallScore}/100, recommends "${o.rec}"`, "opportunity", opp.id, day(o.date, 5));
    }
    if (["Approved", "In Progress", "On Hold", "Completed"].includes(o.status)) await log("muzahidur", "Approved", "opportunity", opp.id, day(o.date, 8));
    if (o.status === "Rejected") await log("muzahidur", `Rejected: "${o.decision}"`, "opportunity", opp.id, day(o.date, 8));
    if (o.status === "Awaiting Information") await log("muzahidur", `Requested more information: "${o.decision}"`, "opportunity", opp.id, day(o.date, 3));

    // approved and later opportunities have a project
    const projectStatus = o.project || (o.status === "Completed" ? "Completed" : null);
    if (projectStatus) {
      const start = day(o.date, 10);
      const progress = { Approved: 0, Planning: 10, "In Progress": 55, Testing: 85, Completed: 100, "On Hold": 30 }[projectStatus];
      const project = await prisma.project.create({
        data: {
          opportunityId: opp.id, name: o.title, description: o.proposed, managerId: u.muzahidur.id,
          engineerId: o.to ? u[o.to].id : null, startDate: start, targetDate: day(o.date, projectStatus === "Completed" ? 100 : 160),
          progress, status: projectStatus,
        },
      });
      projectsByTitle[o.title] = project;
      if (opportunityStatusForProject(projectStatus) !== o.status) {
        throw new Error(`Seed data mismatch for "${o.title}": project ${projectStatus} vs opportunity ${o.status}`);
      }

      const milestones = [["Requirements agreed", 14], ["Prototype ready", 45], ["User testing complete", 80], ["Go live", 100]];
      for (const [title, offset] of milestones) {
        await prisma.projectMilestone.create({
          data: { projectId: project.id, title, dueDate: day(o.date, 10 + offset), completed: progress >= offset },
        });
      }
      const tasks = [
        ["Map the current process with the requester", 25],
        ["Build the first version", 55],
        ["Test with a small group of users", 85],
        ["Write the user guide and hand over", 100],
      ];
      for (const [title, doneAt] of tasks) {
        await prisma.projectTask.create({
          data: {
            projectId: project.id, title, assigneeId: o.to ? u[o.to].id : null, dueDate: day(o.date, 10 + doneAt),
            status: progress >= doneAt ? "Done" : progress >= doneAt - 30 ? "In progress" : "To do",
          },
        });
      }
      if (progress > 0) {
        await prisma.projectUpdate.create({
          data: { projectId: project.id, authorId: (o.to ? u[o.to] : u.muzahidur).id, progress: Math.min(progress, 50), message: "Requirements agreed with the requester and a first version is being built.", createdAt: day(o.date, 30) },
        });
      }
      if (progress >= 80) {
        await prisma.projectUpdate.create({
          data: { projectId: project.id, authorId: (o.to ? u[o.to] : u.muzahidur).id, progress, message: progress === 100 ? "Live and handed over. Benefits are now being measured." : "User testing under way. Feedback so far is positive.", createdAt: day(o.date, 70) },
        });
      }
      if (projectStatus === "On Hold") {
        await prisma.projectUpdate.create({ data: { projectId: project.id, authorId: u.muzahidur.id, message: "Paused until the new web content platform is chosen.", createdAt: day(o.date, 40) } });
      }
      await log("muzahidur", `Project moved to ${projectStatus}`, "project", project.id, day(o.date, 12));
    }
  }

  for (const [titleStart, category, description, estimatedValue, realisedValue, unit, date, who, evidence] of BENEFITS) {
    const project = Object.values(projectsByTitle).find((p) => p.name.startsWith(titleStart));
    if (!project) throw new Error("No project for benefit " + titleStart);
    await prisma.benefit.create({
      data: { projectId: project.id, category, description, estimatedValue, realisedValue, unit, measurementDate: day(date), evidence, responsibleId: u[who].id },
    });
  }

  // a few notifications so the bell has something in it
  const notes = [
    ["muzahidur", "submitted", "New opportunity AIF-2026-0018: Probation review reminders", "/opportunities"],
    ["muzahidur", "submitted", "New opportunity AIF-2026-0017: Chat assistant for accommodation questions", "/opportunities"],
    ["muhtasib", "progress", "AI triage of student enquiry emails moved to Testing.", "/projects"],
    ["sayed", "assigned", "You have been assigned AIF-2026-0014: Module feedback analysis dashboard", "/opportunities"],
    ["abir", "completed", "AIF-2026-0001 \"Replace the supplier invoice tracker spreadsheet\" has been completed.", "/my-requests"],
    ["hannah", "info-requested", "More information is needed for AIF-2026-0015.", "/my-requests"],
    ["grace", "approved", "Good news: AIF-2026-0009 has been approved and will become a project.", "/my-requests"],
  ];
  for (const [who, type, message, link] of notes) {
    await prisma.notification.create({ data: { userId: u[who].id, type, message, link } });
  }

  console.log(`Seeded ${DEPARTMENTS.length} departments, ${USERS.length} users, ${OPPS.length} opportunities, ${Object.keys(projectsByTitle).length} projects, ${BENEFITS.length} benefits.`);
  console.log(`Demo password for every account: ${DEMO_PASSWORD}`);
}

// run directly: node prisma/seed.js [--reset]
if (process.argv[1] && process.argv[1].endsWith("seed.js")) {
  seed({ reset: process.argv.includes("--reset") })
    .catch((err) => { console.error(err); process.exitCode = 1; })
    .finally(() => prisma.$disconnect());
}
