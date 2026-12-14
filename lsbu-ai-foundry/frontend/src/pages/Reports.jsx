// Reporting and analytics with date and department filters, plus CSV export
import { useEffect, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, Tooltip, XAxis, YAxis } from "recharts";
import { Download } from "lucide-react";
import { useAuth } from "../lib/auth.jsx";
import { api, downloadCsv, qs } from "../lib/api.js";
import { useApi } from "../lib/useApi.js";
import { Button, Card, EmptyState, ErrorState, Input, PageHeader, Select, Spinner, StatCard, useToast } from "../components/ui.jsx";
import { CHART_COLORS, fmtBenefit, fmtNum } from "../lib/format.js";
import { BENEFIT_UNITS } from "../../../shared/constants.js";
import { ChartBox } from "./Dashboard.jsx";

export default function Reports() {
  const { user } = useAuth();
  const toast = useToast();
  const [filters, setFilters] = useState({ from: "", to: "", departmentId: "" });
  const [unit, setUnit] = useState("Hours per year");
  const [departments, setDepartments] = useState([]);
  const [exporting, setExporting] = useState("");
  const { data: r, loading, error, reload } = useApi(`/reports/analytics${qs(filters)}`);

  useEffect(() => { api.get("/departments").then(setDepartments).catch(() => {}); }, []);
  const setF = (k) => (e) => setFilters({ ...filters, [k]: e.target.value });

  async function exportCsv(type) {
    setExporting(type);
    try {
      const csv = await api.get(`/reports/export/${type}${qs(filters)}`);
      downloadCsv(`ai-foundry-${type}-${new Date().toISOString().slice(0, 10)}.csv`, csv);
      toast(`Exported ${type} to CSV.`);
    } catch (err) { toast(err.message, "error"); } finally { setExporting(""); }
  }

  const benefitRows = r ? r.benefitsByCategory[unit] : [];
  const estVsReal = r ? BENEFIT_UNITS.map((u) => ({ unit: u, estimated: r.benefitTotals[u].estimated, realised: r.benefitTotals[u].realised })) : [];

  return (
    <>
      <PageHeader title="Reporting and analytics" subtitle="Live figures from the database. Use the filters to focus on a period or department, and export to CSV for governance packs."
        actions={user.role === "admin" && (
          <>
            {["opportunities", "projects", "benefits"].map((t) => (
              <Button key={t} variant="secondary" size="sm" onClick={() => exportCsv(t)} loading={exporting === t}><Download className="h-4 w-4" /> {t[0].toUpperCase() + t.slice(1)} CSV</Button>
            ))}
          </>
        )} />

      <Card>
        <div className="grid gap-3 sm:grid-cols-4">
          <Input label="Submitted from" type="date" value={filters.from} onChange={setF("from")} />
          <Input label="Submitted to" type="date" value={filters.to} onChange={setF("to")} />
          <Select label="Department" value={filters.departmentId} onChange={setF("departmentId")} placeholder="All departments" options={departments.map((d) => ({ value: d.id, label: d.name }))} />
          <div className="flex items-end"><Button variant="ghost" onClick={() => setFilters({ from: "", to: "", departmentId: "" })}>Reset filters</Button></div>
        </div>
      </Card>

      {error ? <div className="mt-6"><ErrorState error={error} onRetry={reload} /></div> : loading && !r ? <Spinner /> : (
        <>
          <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label="Total opportunities" value={fmtNum(r.kpis.total)} />
            <StatCard label="Approval rate" value={`${r.kpis.approvalRate}%`} sub={`of ${r.kpis.decided} decided`} tone="green" />
            <StatCard label="Completion rate" value={`${r.kpis.completionRate}%`} sub={`of ${r.kpis.projects} projects`} tone="green" />
            <StatCard label="Projects in progress" value={fmtNum(r.kpis.inProgress)} sub="Planning, in progress or testing" />
          </div>

          {r.kpis.total === 0 ? <Card className="mt-6"><EmptyState title="No opportunities match these filters" /></Card> : (
            <div className="mt-6 grid gap-6 lg:grid-cols-2">
              <Card title="Monthly opportunity trends" className="lg:col-span-2">
                <ChartBox>
                  <AreaChart data={r.monthly} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Area type="monotone" dataKey="submitted" name="Submitted" stroke="#132c52" fill="#132c52" fillOpacity={0.15} strokeWidth={2} />
                    <Area type="monotone" dataKey="approved" name="Approved" stroke="#c8102e" fill="#c8102e" fillOpacity={0.12} strokeWidth={2} />
                  </AreaChart>
                </ChartBox>
              </Card>

              <Card title="Opportunities by department">
                <ChartBox height={Math.max(240, r.byDepartment.length * 34)}>
                  <BarChart data={r.byDepartment} layout="vertical" margin={{ top: 0, right: 16, left: 8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} />
                    <YAxis type="category" dataKey="name" width={170} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="value" name="Opportunities" fill="#132c52" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ChartBox>
              </Card>

              <Card title="Opportunities by category">
                <ChartBox height={300}>
                  <PieChart>
                    <Pie data={r.byCategory.filter((c) => c.value > 0)} dataKey="value" nameKey="name" outerRadius={100} label={({ value }) => value}>
                      {r.byCategory.filter((c) => c.value > 0).map((c, i) => <Cell key={c.name} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                    </Pie>
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                  </PieChart>
                </ChartBox>
              </Card>

              <Card title="Benefits by category" action={<Select aria-label="Benefit unit" value={unit} onChange={(e) => setUnit(e.target.value)} options={BENEFIT_UNITS} />}>
                <ChartBox>
                  <BarChart data={benefitRows} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(v) => fmtBenefit(v, unit)} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="estimated" name="Estimated" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="realised" name="Realised" fill="#c8102e" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ChartBox>
              </Card>

              <Card title="Estimated versus realised benefits">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2">Unit</th><th className="py-2 text-right">Estimated</th><th className="py-2 text-right">Realised</th><th className="py-2 text-right">Realised %</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {estVsReal.map((row) => (
                      <tr key={row.unit}>
                        <td className="py-2.5">{row.unit}</td>
                        <td className="py-2.5 text-right tabular-nums">{fmtBenefit(row.estimated, row.unit)}</td>
                        <td className="py-2.5 text-right font-semibold tabular-nums text-emerald-700">{fmtBenefit(row.realised, row.unit)}</td>
                        <td className="py-2.5 text-right tabular-nums">{row.estimated ? Math.round((row.realised / row.estimated) * 100) + "%" : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-3 text-xs text-slate-500">Realised values are only counted once they've been measured, so in-flight projects show lower percentages.</p>
              </Card>

              <Card title="Project delivery progress" className="lg:col-span-2">
                {r.projectProgress.length === 0 ? <EmptyState title="No projects in this selection" /> : (
                  <ChartBox height={Math.max(240, r.projectProgress.length * 36)}>
                    <BarChart data={r.projectProgress} layout="vertical" margin={{ top: 0, right: 24, left: 8, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                      <XAxis type="number" domain={[0, 100]} unit="%" tick={{ fontSize: 12 }} />
                      <YAxis type="category" dataKey="name" width={300} tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(v, n, p) => [`${v}% (${p.payload.status})`, "Progress"]} />
                      <Bar dataKey="progress" radius={[0, 4, 4, 0]}>
                        {r.projectProgress.map((p) => <Cell key={p.name} fill={p.status === "Completed" ? "#059669" : p.status === "On Hold" ? "#a1a1aa" : "#132c52"} />)}
                      </Bar>
                    </BarChart>
                  </ChartBox>
                )}
              </Card>
            </div>
          )}
        </>
      )}
    </>
  );
}
