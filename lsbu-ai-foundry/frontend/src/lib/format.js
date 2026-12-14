export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—");
export const fmtDateTime = (d) => (d ? new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");
export const fmtNum = (n) => (n == null ? "—" : Math.round(Number(n)).toLocaleString("en-GB"));
export const fmtGBP = (n) => (n == null ? "—" : "£" + Math.round(Number(n)).toLocaleString("en-GB"));
export const toInputDate = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");
export const initials = (name = "") => name.split(" ").filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

export function fmtBenefit(value, unit) {
  if (value == null) return "—";
  if (unit === "GBP per year") return fmtGBP(value) + "/yr";
  if (unit === "Hours per year") return fmtNum(value) + " hrs/yr";
  if (unit === "Percentage") return fmtNum(value) + "%";
  return fmtNum(value);
}

export function timeAgo(d) {
  const s = Math.floor((Date.now() - new Date(d)) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} d ago`;
  return fmtDate(d);
}

// chart colours (navy, red, then supporting blues/greys)
export const CHART_COLORS = ["#132c52", "#c8102e", "#3b6fb6", "#7b8aa3", "#e07b39", "#2a9d8f", "#8e6bbf", "#b5bfd0"];
