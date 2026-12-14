// One project: details, progress, milestones, tasks, updates and its benefits
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Check, Pencil, Plus, Trash2 } from "lucide-react";
import { useAuth } from "../lib/auth.jsx";
import { api } from "../lib/api.js";
import { useApi } from "../lib/useApi.js";
import { Button, Card, EmptyState, ErrorState, Input, Modal, PageHeader, Select, Spinner, StatusBadge, Textarea, useToast } from "../components/ui.jsx";
import { fmtBenefit, fmtDate, fmtDateTime, toInputDate } from "../lib/format.js";
import { PROJECT_STATUSES, TASK_STATUSES } from "../../../shared/constants.js";
import { ProgressBar } from "./Projects.jsx";
import { BenefitModal } from "./Benefits.jsx";

function EditProject({ project, open, onClose, onSaved, team, isAdmin }) {
  const toast = useToast();
  const [form, setForm] = useState({});
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setForm({
      name: project.name, description: project.description, managerId: project.manager?.id || "", engineerId: project.engineer?.id || "",
      startDate: toInputDate(project.startDate), targetDate: toInputDate(project.targetDate), progress: project.progress, status: project.status,
    });
  }, [open, project]);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  async function save() {
    setBusy(true);
    try {
      await api.put(`/projects/${project.id}`, { ...form, managerId: form.managerId ? Number(form.managerId) : null, engineerId: form.engineerId ? Number(form.engineerId) : null });
      toast("Project saved.");
      onSaved();
    } catch (err) { setErrors(err.fields || {}); toast(err.message, "error"); } finally { setBusy(false); }
  }
  const people = team.map((t) => ({ value: t.id, label: t.name }));
  return (
    <Modal open={open} title="Edit project" onClose={onClose} wide footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={save} loading={busy}>Save</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input className="sm:col-span-2" label="Project name" required value={form.name || ""} onChange={set("name")} error={errors.name} />
        <Textarea className="sm:col-span-2" label="Project description" required rows={3} value={form.description || ""} onChange={set("description")} error={errors.description} />
        <Select label="Project manager" value={form.managerId} onChange={set("managerId")} placeholder="None" options={people} disabled={!isAdmin} hint={isAdmin ? undefined : "Only admins can change people."} />
        <Select label="Assigned engineer" value={form.engineerId} onChange={set("engineerId")} placeholder="None" options={people} disabled={!isAdmin} />
        <Input label="Start date" type="date" value={form.startDate || ""} onChange={set("startDate")} error={errors.startDate} />
        <Input label="Target completion date" type="date" value={form.targetDate || ""} onChange={set("targetDate")} error={errors.targetDate} />
        <Input label="Progress (%)" type="number" min="0" max="100" value={form.progress ?? 0} onChange={set("progress")} error={errors.progress} />
        <Select label="Status" value={form.status || ""} onChange={set("status")} options={PROJECT_STATUSES} />
      </div>
    </Modal>
  );
}

export default function ProjectDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const { data: p, loading, error, reload } = useApi(`/projects/${id}`);
  const [team, setTeam] = useState([]);
  const [editing, setEditing] = useState(false);
  const [addingBenefit, setAddingBenefit] = useState(false);
  const [task, setTask] = useState({ title: "", assigneeId: "", dueDate: "" });
  const [milestone, setMilestone] = useState({ title: "", dueDate: "" });
  const [update, setUpdate] = useState({ message: "", progress: "" });
  const [formErrors, setFormErrors] = useState({});

  useEffect(() => { api.get("/users/team").then(setTeam).catch(() => {}); }, []);
  if (loading && !p) return <Spinner />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const can = p.canEdit;
  const refresh = () => { reload(); window.dispatchEvent(new Event("notifications:changed")); };
  async function run(promise, message, key) {
    try { await promise; toast(message); setFormErrors({}); refresh(); return true; }
    catch (err) { setFormErrors({ [key]: err.fields ? Object.values(err.fields)[0] : err.message }); toast(err.message, "error"); return false; }
  }
  const milestonesDone = p.milestones.filter((m) => m.completed).length;

  return (
    <>
      <Link to="/projects" className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-navy-800"><ArrowLeft className="h-4 w-4" /> Project board</Link>
      <PageHeader
        title={p.name}
        subtitle={<span className="flex flex-wrap items-center gap-2"><Link to={`/opportunities/${p.opportunity.id}`} className="font-mono hover:underline">{p.opportunity.reference}</Link> · <StatusBadge status={p.status} /> · {p.opportunity.department.name}</span>}
        actions={can && <Button variant="secondary" onClick={() => setEditing(true)}><Pencil className="h-4 w-4" /> Edit project</Button>}
      />
      {!can && <p className="mb-4 rounded-md bg-slate-50 px-3 py-2 text-sm text-slate-600 ring-1 ring-slate-200">You can view this project. Only an admin or the assigned engineer can change it.</p>}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Overview">
            <p className="whitespace-pre-line text-sm text-slate-700">{p.description}</p>
            <div className="mt-5 flex items-center gap-3"><ProgressBar value={p.progress} /><span className="text-sm font-semibold tabular-nums text-navy-900">{p.progress}%</span></div>
            <dl className="mt-5 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
              <div><dt className="text-xs font-semibold uppercase text-slate-500">Project manager</dt><dd>{p.manager?.name || "—"}</dd></div>
              <div><dt className="text-xs font-semibold uppercase text-slate-500">Engineer</dt><dd>{p.engineer?.name || "—"}</dd></div>
              <div><dt className="text-xs font-semibold uppercase text-slate-500">Start date</dt><dd>{fmtDate(p.startDate)}</dd></div>
              <div><dt className="text-xs font-semibold uppercase text-slate-500">Target date</dt><dd>{fmtDate(p.targetDate)}</dd></div>
            </dl>
          </Card>

          <Card title={`Tasks (${p.tasks.filter((t) => t.status === "Done").length}/${p.tasks.length} done)`} padded={false}>
            {p.tasks.length === 0 ? <EmptyState title="No tasks yet" /> : (
              <ul className="divide-y divide-slate-100">
                {p.tasks.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                    <span className={`flex-1 text-sm ${t.status === "Done" ? "text-slate-400 line-through" : "text-slate-800"}`}>{t.title}</span>
                    <span className="text-xs text-slate-500">{t.assignee?.name || "Unassigned"} · due {fmtDate(t.dueDate)}</span>
                    {can ? (
                      <select aria-label={`Status of ${t.title}`} value={t.status} onChange={(e) => run(api.patch(`/projects/tasks/${t.id}`, { status: e.target.value }), "Task updated.")}
                        className="rounded border border-slate-300 px-2 py-1 text-xs">{TASK_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
                    ) : <StatusBadge status={t.status} />}
                    {can && <button onClick={() => run(api.del(`/projects/tasks/${t.id}`), "Task deleted.")} className="rounded p-1 text-slate-400 hover:bg-brand-50 hover:text-brand" aria-label={`Delete task ${t.title}`}><Trash2 className="h-4 w-4" /></button>}
                  </li>
                ))}
              </ul>
            )}
            {can && (
              <form className="grid gap-2 border-t border-slate-100 p-4 sm:grid-cols-[1fr_180px_150px_auto]" noValidate
                onSubmit={async (e) => { e.preventDefault(); if (await run(api.post(`/projects/${p.id}/tasks`, { ...task, assigneeId: task.assigneeId ? Number(task.assigneeId) : null }), "Task added.", "task")) setTask({ title: "", assigneeId: "", dueDate: "" }); }}>
                <Input aria-label="New task" placeholder="New task" value={task.title} onChange={(e) => setTask({ ...task, title: e.target.value })} error={formErrors.task} />
                <Select aria-label="Assign task to" value={task.assigneeId} onChange={(e) => setTask({ ...task, assigneeId: e.target.value })} placeholder="Unassigned" options={team.map((t) => ({ value: t.id, label: t.name }))} />
                <Input aria-label="Due date" type="date" value={task.dueDate} onChange={(e) => setTask({ ...task, dueDate: e.target.value })} />
                <Button type="submit" variant="navy"><Plus className="h-4 w-4" /> Add</Button>
              </form>
            )}
          </Card>

          <Card title="Project updates and comments">
            {can && (
              <form className="mb-5 space-y-3" noValidate
                onSubmit={async (e) => { e.preventDefault(); if (await run(api.post(`/projects/${p.id}/updates`, update), "Update posted.", "update")) setUpdate({ message: "", progress: "" }); }}>
                <Textarea label="Post an update" rows={3} value={update.message} onChange={(e) => setUpdate({ ...update, message: e.target.value })} error={formErrors.update} />
                <div className="flex items-end gap-3">
                  <Input className="w-40" label="New progress % (optional)" type="number" min="0" max="100" value={update.progress} onChange={(e) => setUpdate({ ...update, progress: e.target.value })} />
                  <Button type="submit">Post update</Button>
                </div>
              </form>
            )}
            {p.updates.length === 0 ? <p className="text-sm text-slate-500">No updates yet.</p> : (
              <ol className="space-y-4">
                {p.updates.map((u) => (
                  <li key={u.id} className="rounded-md bg-slate-50 p-3">
                    <p className="text-xs text-slate-500"><b className="text-navy-900">{u.author.name}</b> · {fmtDateTime(u.createdAt)}{u.progress != null && <> · progress set to <b>{u.progress}%</b></>}</p>
                    <p className="mt-1 whitespace-pre-line text-sm text-slate-800">{u.message}</p>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card title={`Milestones (${milestonesDone}/${p.milestones.length})`}>
            <ul className="space-y-2">
              {p.milestones.map((m) => (
                <li key={m.id} className="flex items-center gap-3">
                  <button disabled={!can} onClick={() => run(api.patch(`/projects/milestones/${m.id}`, { completed: !m.completed }), m.completed ? "Milestone reopened." : "Milestone completed.")}
                    className={`grid h-5 w-5 shrink-0 place-items-center rounded border ${m.completed ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300 bg-white"} disabled:cursor-default`}
                    aria-label={`${m.completed ? "Reopen" : "Complete"} milestone ${m.title}`} aria-pressed={m.completed}>
                    {m.completed && <Check className="h-3.5 w-3.5" />}
                  </button>
                  <span className={`flex-1 text-sm ${m.completed ? "text-slate-400 line-through" : "text-slate-800"}`}>{m.title}</span>
                  <span className="text-xs text-slate-500">{fmtDate(m.dueDate)}</span>
                  {can && <button onClick={() => run(api.del(`/projects/milestones/${m.id}`), "Milestone deleted.")} className="rounded p-1 text-slate-400 hover:text-brand" aria-label={`Delete milestone ${m.title}`}><Trash2 className="h-3.5 w-3.5" /></button>}
                </li>
              ))}
            </ul>
            {can && (
              <form className="mt-4 space-y-2 border-t border-slate-100 pt-4" noValidate
                onSubmit={async (e) => { e.preventDefault(); if (await run(api.post(`/projects/${p.id}/milestones`, milestone), "Milestone added.", "milestone")) setMilestone({ title: "", dueDate: "" }); }}>
                <Input aria-label="New milestone" placeholder="New milestone" value={milestone.title} onChange={(e) => setMilestone({ ...milestone, title: e.target.value })} error={formErrors.milestone} />
                <div className="flex gap-2"><Input aria-label="Milestone due date" className="flex-1" type="date" value={milestone.dueDate} onChange={(e) => setMilestone({ ...milestone, dueDate: e.target.value })} /><Button type="submit" variant="navy"><Plus className="h-4 w-4" /> Add</Button></div>
              </form>
            )}
          </Card>

          <Card title="Benefits" action={can && <Button size="sm" variant="secondary" onClick={() => setAddingBenefit(true)}><Plus className="h-4 w-4" /> Record</Button>}>
            {p.benefits.length === 0 ? <p className="text-sm text-slate-500">No benefits recorded yet.</p> : (
              <ul className="space-y-3">
                {p.benefits.map((b) => (
                  <li key={b.id} className="rounded-md border border-slate-200 p-3">
                    <p className="text-xs font-semibold uppercase text-slate-500">{b.category}</p>
                    <p className="text-sm text-slate-800">{b.description}</p>
                    <p className="mt-1 text-xs text-slate-600">Estimated <b>{fmtBenefit(b.estimatedValue, b.unit)}</b> · Realised <b className="text-emerald-700">{fmtBenefit(b.realisedValue, b.unit)}</b></p>
                  </li>
                ))}
              </ul>
            )}
            <Link to="/benefits" className="mt-3 block text-sm font-semibold text-navy-700 hover:underline">All benefits</Link>
          </Card>
        </div>
      </div>

      <EditProject project={p} open={editing} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); refresh(); }} team={team} isAdmin={user.role === "admin"} />
      <BenefitModal open={addingBenefit} onClose={() => setAddingBenefit(false)} onSaved={() => { setAddingBenefit(false); refresh(); }} projects={[{ id: p.id, name: p.name }]} fixedProjectId={p.id} team={team} />
    </>
  );
}
