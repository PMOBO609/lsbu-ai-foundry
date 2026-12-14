// Shared by the backend (validation) and the frontend (forms, live score preview).

export const ROLES = {
  requester: "Staff / Requester",
  engineer: "AI Foundry Engineer",
  admin: "Digital Project Manager / Admin",
};

export const OPPORTUNITY_STATUSES = [
  "Submitted", "Under Review", "Awaiting Information", "Approved",
  "Rejected", "In Progress", "On Hold", "Completed",
];

export const CATEGORIES = [
  "Artificial Intelligence", "Process Automation", "Digital Transformation",
  "Reporting and Analytics", "Spreadsheet Replacement", "Workflow Improvement", "Other",
];

export const PRIORITIES = ["Low", "Medium", "High", "Critical"];

export const PROJECT_STATUSES = ["Approved", "Planning", "In Progress", "Testing", "Completed", "On Hold"];

export const TASK_STATUSES = ["To do", "In progress", "Done"];

export const BENEFIT_CATEGORIES = ["Efficiency", "Financial", "Service", "Risk Reduction", "Data", "Strategic"];

export const BENEFIT_UNITS = ["Hours per year", "GBP per year", "Percentage", "Count"];

export const RECOMMENDATIONS = ["Approve", "Reject", "Request more information", "Defer"];

/*
 * PRIORITISATION SCORING METHOD
 * -----------------------------
 * Each criterion is scored from 1 (low) to 5 (high).
 * Technical complexity and resource requirements are "cost" criteria: a high score is bad,
 * so they are reversed (6 - score) before weighting.
 * Each adjusted score is converted to 0-1 with (score - 1) / 4, multiplied by its weight,
 * and the weighted values are added together to give an overall score from 0 to 100.
 *
 *   Strategic alignment     30%
 *   Expected benefit        25%
 *   Speed to value          20%
 *   Technical complexity    15%  (reversed)
 *   Resource requirements   10%  (reversed)
 *
 * Bands: 70-100 = High priority, 45-69 = Medium, 0-44 = Low.
 * The score is advice only. It never approves anything by itself: an administrator decides.
 */
export const CRITERIA = [
  { key: "strategicAlignment", label: "Strategic alignment", weight: 30, reversed: false, help: "How well it supports university strategy" },
  { key: "expectedBenefit", label: "Expected benefit", weight: 25, reversed: false, help: "Size of the time, cost or service benefit" },
  { key: "speedToValue", label: "Speed to value", weight: 20, reversed: false, help: "How quickly benefits arrive" },
  { key: "technicalComplexity", label: "Technical complexity", weight: 15, reversed: true, help: "5 = very complex (lowers the score)" },
  { key: "resourceRequirements", label: "Resource requirements", weight: 10, reversed: true, help: "5 = needs a lot of people/time (lowers the score)" },
];

export function calculateScore(scores) {
  let total = 0;
  for (const c of CRITERIA) {
    const raw = Number(scores?.[c.key]);
    if (!Number.isInteger(raw) || raw < 1 || raw > 5) return null;
    const adjusted = c.reversed ? 6 - raw : raw;
    total += ((adjusted - 1) / 4) * c.weight;
  }
  return Math.round(total);
}

export function scoreBand(score) {
  if (score === null || score === undefined) return "Not assessed";
  if (score >= 70) return "High";
  if (score >= 45) return "Medium";
  return "Low";
}

// Opportunity status follows the project status once a project exists
export function opportunityStatusForProject(projectStatus) {
  if (projectStatus === "Completed") return "Completed";
  if (projectStatus === "On Hold") return "On Hold";
  if (projectStatus === "Approved") return "Approved";
  return "In Progress"; // Planning, In Progress, Testing
}
