// Project tracking: Kanban board. Drag a card (or use its menu) to change status.
import { useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, GripVertical } from "lucide-react";
import { api } from "../lib/api.js";
import { useApi } from "../lib/useApi.js";
import { EmptyState, ErrorState, PageHeader, PriorityBadge, Spinner, useToast } from "../components/ui.jsx";
import { fmtDate, initials } from "../lib/format.js";
import { PROJECT_STATUSES } from "../../../shared/constants.js";

const COLUMN_TONE = {
  Approved: "border-t-sky-400", Planning: "border-t-indigo-400", "In Progress": "border-t-navy-800",
  Testing: "border-t-violet-500", Completed: "border-t-emerald-500", "On Hold": "border-t-zinc-400",
};

export function ProgressBar({ value }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label="Progress">
      <div className={`h-full rounded-full ${value === 100 ? "bg-emerald-500" : "bg-navy-800"}`} style={{ width: `${value}%` }} />
    </div>
  );
}

export default function Projects() {
  const toast = useToast();
  const { data, loading, error, reload, setData } = useApi("/projects");
  const [dragging, setDragging] = useState(null);
  const [over, setOver] = useState(null);

  if (loading && !data) return <Spinner />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  async function move(project, status) {
    if (!project || project.status === status) return;
    if (!project.canEdit) { toast("Only an admin or the assigned engineer can move this project.", "error"); return; }
    const previous = data;
    setData(data.map((p) => (p.id === project.id ? { ...p, status, progress: status === "Completed" ? 100 : p.progress } : p))); // move it straight away
    try {
      await api.patch(`/projects/${project.id}/status`, { status });
      toast(`"${project.name}" moved to ${status}.`);
      window.dispatchEvent(new Event("notifications:changed"));
      reload();
    } catch (err) {
      setData(previous); // put it back if the server said no
      toast(err.message, "error");
    }
  }

  return (
    <>
      <PageHeader title="Project tracking" subtitle="Approved opportunities become projects. Drag a card to another column, or use the status menu on the card. Admins can move any project; engineers can move their own." />
      {data.length === 0 ? <EmptyState title="No projects yet" message="Projects appear here when an opportunity is approved." /> : (
        <div className="scroll-thin -mx-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0">
          <div className="grid min-w-[1150px] grid-cols-6 gap-3">
            {PROJECT_STATUSES.map((status) => {
              const cards = data.filter((p) => p.status === status);
              return (
                <section key={status} aria-label={status}
                  className={`flex min-h-[420px] flex-col rounded-lg border border-t-4 bg-slate-50 ${COLUMN_TONE[status]} ${over === status ? "border-navy-600 bg-navy-50" : "border-slate-200"}`}
                  onDragOver={(e) => { e.preventDefault(); setOver(status); }}
                  onDragLeave={() => setOver(null)}
                  onDrop={(e) => { e.preventDefault(); setOver(null); move(dragging, status); setDragging(null); }}>
                  <h2 className="flex items-center justify-between px-3 py-2.5 text-sm font-semibold text-navy-900">
                    {status} <span className="rounded-full bg-white px-2 text-xs text-slate-500 ring-1 ring-slate-200">{cards.length}</span>
                  </h2>
                  <div className="flex-1 space-y-2 px-2 pb-2">
                    {cards.map((p) => (
                      <article key={p.id} draggable={p.canEdit}
                        onDragStart={() => setDragging(p)} onDragEnd={() => setDragging(null)}
                        className={`rounded-md border border-slate-200 bg-white p-3 shadow-sm ${p.canEdit ? "cursor-grab active:cursor-grabbing" : ""} ${dragging?.id === p.id ? "opacity-50" : ""}`}>
                        <div className="flex items-start justify-between gap-1">
                          <span className="font-mono text-[11px] text-slate-500">{p.opportunity.reference}</span>
                          {p.canEdit && <GripVertical className="h-4 w-4 text-slate-300" aria-hidden="true" />}
                        </div>
                        <Link to={`/projects/${p.id}`} className="mt-1 block text-sm font-semibold leading-snug text-navy-900 hover:underline">{p.name}</Link>
                        <p className="mt-1 text-xs text-slate-500">{p.opportunity.department.name} · <PriorityBadge priority={p.opportunity.priority} /></p>
                        <div className="mt-2.5 flex items-center gap-2"><ProgressBar value={p.progress} /><span className="text-xs tabular-nums text-slate-500">{p.progress}%</span></div>
                        <div className="mt-2.5 flex items-center justify-between text-xs text-slate-500">
                          <span className="flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />{fmtDate(p.targetDate)}</span>
                          {p.engineer && <span title={p.engineer.name} className="grid h-6 w-6 place-items-center rounded-full bg-navy-800 text-[10px] font-bold text-white">{initials(p.engineer.name)}</span>}
                        </div>
                        <p className="mt-1.5 text-[11px] text-slate-400">{p.tasksDone}/{p._count.tasks} tasks done</p>
                        {p.canEdit && (
                          <select aria-label={`Change status of ${p.name}`} value={p.status} onChange={(e) => move(p, e.target.value)}
                            className="mt-2 w-full rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-600">
                            {PROJECT_STATUSES.map((s) => <option key={s}>{s}</option>)}
                          </select>
                        )}
                      </article>
                    ))}
                    {cards.length === 0 && <p className="px-2 py-8 text-center text-xs text-slate-400">Drop a project here</p>}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
