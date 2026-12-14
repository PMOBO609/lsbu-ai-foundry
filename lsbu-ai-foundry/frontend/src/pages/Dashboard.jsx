import { Link } from "react-router-dom";
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { CheckCircle2, Clock3, FileStack, Hammer, PauseCircle, PiggyBank, ThumbsUp, XCircle } from "lucide-react";
import { useAuth } from "../lib/auth.jsx";
import { useApi } from "../lib/useApi.js";
import { Card, EmptyState, ErrorState, PageHeader, PriorityBadge, Spinner, StatCard, StatusBadge, Button } from "../components/ui.jsx";
import { CHART_COLORS, fmtDate, fmtGBP, fmtNum, timeAgo } from "../lib/format.js";

const STATUS_COLORS = {
  Submitted: "#94a3b8", "Under Review": "#f59e0b", "Awaiting Information": "#fb923c", Approved: "#38bdf8",
  Rejected: "#c8102e", "In Progress": "#132c52", "On Hold": "#71717a", Completed: "#059669",
};

export function ChartBox({ height = 260, children }) {
  return <div style={{ height }} className="w-full">{<ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer>}</div>;
}

export default function Dashboard() {
  const { user } = useAuth();
  const { data: d, loading, error, reload } = useApi("/reports/dashboard");

  if (loading && !d) return <Spinner />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const mine = d.scope === "mine";
  const hours = d.benefitTotals["Hours per year"];
  const money = d.benefitTotals["GBP per year"];
  const statusData = d.byStatus.filter((s) => s.value > 0);

  return (
    <>
      <PageHeader
        title={`Welcome back, ${user.name.split(" ")[0]}`}
        subtitle={mine ? "Here's where your opportunities are up to." : "An overview of every opportunity, project and benefit in the AI Foundry."}
        actions={<Link to="/submit"><Button>Submit an opportunity</Button></Link>}
      />

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard label={mine ? "My opportunities" : "Total submitted"} value={fmtNum(d.kpis.total)} icon={FileStack} />
        <StatCard label="Pending review" value={fmtNum(d.kpis.pending)} sub="Submitted, under review or awaiting info" icon={Clock3} tone="amber" />
        <StatCard label="Approved" value={fmtNum(d.kpis.approved)} sub="Waiting to start" icon={ThumbsUp} tone="navy" />
        <StatCard label="In progress" value={fmtNum(d.kpis.inProgress)} icon={Hammer} tone="navy" />
        <StatCard label="Completed" value={fmtNum(d.kpis.completed)} icon={CheckCircle2} tone="green" />
        <StatCard label="Rejected" value={fmtNum(d.kpis.rejected)} icon={XCircle} tone="red" />
        <StatCard label="Estimated benefits" value={`${fmtNum(hours.estimated)} hrs`} sub={`${fmtGBP(money.estimated)} per year`} icon={PiggyBank} tone="slate" />
        <StatCard label="Realised benefits" value={`${fmtNum(hours.realised)} hrs`} sub={`${fmtGBP(money.realised)} per year`} icon={PiggyBank} tone="green" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card title="Opportunities by status">
          {statusData.length === 0 ? <EmptyState title="No opportunities yet" /> : (
            <ChartBox>
              <PieChart>
                <Pie data={statusData} dataKey="value" nameKey="name" innerRadius={60} outerRadius={95} paddingAngle={2}>
                  {statusData.map((s) => <Cell key={s.name} fill={STATUS_COLORS[s.name]} />)}
                </Pie>
                <Tooltip />
                <Legend layout="vertical" align="right" verticalAlign="middle" iconType="circle" wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ChartBox>
          )}
        </Card>

        <Card title="Monthly submissions (last 6 months)">
          <ChartBox>
            <LineChart data={d.monthly} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="month" tick={{ fontSize: 12 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line type="monotone" dataKey="submitted" name="Submitted" stroke="#132c52" strokeWidth={2.5} dot={{ r: 3 }} />
              <Line type="monotone" dataKey="approved" name="Approved" stroke="#c8102e" strokeWidth={2.5} dot={{ r: 3 }} />
            </LineChart>
          </ChartBox>
        </Card>

        <Card title="Opportunities by department">
          {d.byDepartment.length === 0 ? <EmptyState /> : (
            <ChartBox height={Math.max(220, d.byDepartment.length * 34)}>
              <BarChart data={d.byDepartment} layout="vertical" margin={{ top: 0, right: 16, left: 8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} />
                <YAxis type="category" dataKey="name" width={170} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="value" name="Opportunities" fill="#132c52" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ChartBox>
          )}
        </Card>

        <Card title="Opportunities by category">
          <ChartBox height={320}>
            <BarChart data={d.byCategory} margin={{ top: 10, right: 8, left: 24, bottom: 10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="name" interval={0} angle={-30} textAnchor="end" tick={{ fontSize: 11 }} height={90} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
              <Tooltip />
              <Bar dataKey="value" name="Opportunities" radius={[4, 4, 0, 0]}>
                {d.byCategory.map((c, i) => <Cell key={c.name} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
              </Bar>
            </BarChart>
          </ChartBox>
        </Card>

        <Card title="Benefits by category (hours per year)" className="lg:col-span-2">
          <ChartBox>
            <BarChart data={d.benefitsByCategory.hours} margin={{ top: 10, right: 16, left: -8, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip formatter={(v) => `${fmtNum(v)} hrs/yr`} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="estimated" name="Estimated" fill="#94a3b8" radius={[4, 4, 0, 0]} />
              <Bar dataKey="realised" name="Realised" fill="#c8102e" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ChartBox>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card title="Recently submitted" className="lg:col-span-2" padded={false}
          action={<Link to={mine ? "/my-requests" : "/opportunities"} className="text-sm font-semibold text-navy-700 hover:underline">View all</Link>}>
          {d.recent.length === 0 ? <EmptyState title="No opportunities yet" action={<Link to="/submit"><Button size="sm">Submit one</Button></Link>} /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr><th className="px-5 py-2.5">Reference</th><th className="px-3 py-2.5">Title</th><th className="px-3 py-2.5">Department</th><th className="px-3 py-2.5">Priority</th><th className="px-3 py-2.5">Status</th><th className="px-5 py-2.5">Submitted</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {d.recent.map((o) => (
                    <tr key={o.id} className="hover:bg-slate-50">
                      <td className="whitespace-nowrap px-5 py-3 font-mono text-xs text-slate-500">{o.reference}</td>
                      <td className="px-3 py-3"><Link to={`/opportunities/${o.id}`} className="font-medium text-navy-800 hover:underline">{o.title}</Link></td>
                      <td className="px-3 py-3 text-slate-600">{o.department}</td>
                      <td className="px-3 py-3"><PriorityBadge priority={o.priority} /></td>
                      <td className="px-3 py-3"><StatusBadge status={o.status} /></td>
                      <td className="whitespace-nowrap px-5 py-3 text-slate-500">{fmtDate(o.submittedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Recent activity">
          {d.activity.length === 0 ? <EmptyState title="No activity yet" /> : (
            <ol className="space-y-4">
              {d.activity.map((a) => (
                <li key={a.id} className="relative border-l-2 border-slate-200 pl-4">
                  <span className="absolute -left-[5px] top-1.5 h-2 w-2 rounded-full bg-brand" aria-hidden="true" />
                  <p className="text-sm text-slate-700"><span className="font-semibold text-navy-900">{a.user}</span> · {a.action}</p>
                  <p className="text-xs text-slate-400">
                    {timeAgo(a.createdAt)} ·{" "}
                    <Link className="hover:underline" to={a.entityType === "project" ? `/projects/${a.entityId}` : `/opportunities/${a.entityId}`}>{a.entityType} #{a.entityId}</Link>
                  </p>
                </li>
              ))}
            </ol>
          )}
          {d.kpis.onHold > 0 && <p className="mt-4 flex items-center gap-1.5 text-xs text-slate-500"><PauseCircle className="h-3.5 w-3.5" /> {d.kpis.onHold} on hold</p>}
        </Card>
      </div>
    </>
  );
}
