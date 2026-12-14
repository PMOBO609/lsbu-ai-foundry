// Benefits management: estimated vs realised benefits per project, with charts
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Legend, Tooltip, XAxis, YAxis } from "recharts";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useAuth } from "../lib/auth.jsx";
import { api, qs } from "../lib/api.js";
import { useApi } from "../lib/useApi.js";
import { Button, Card, EmptyState, ErrorState, Input, Modal, PageHeader, Select, Spinner, StatCard, Textarea, useToast } from "../components/ui.jsx";
import { fmtBenefit, fmtDate, fmtNum, toInputDate } from "../lib/format.js";
import { BENEFIT_CATEGORIES, BENEFIT_UNITS } from "../../../shared/constants.js";
import { ChartBox } from "./Dashboard.jsx";

const EMPTY = { projectId: "", category: "", description: "", estimatedValue: "", realisedValue: "", unit: "Hours per year", measurementDate: "", evidence: "", responsibleId: "" };

export function BenefitModal({ open, onClose, onSaved, projects, team, benefit, fixedProjectId }) {
  const toast = useToast();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setErrors({});
    setForm(benefit ? {
      projectId: benefit.projectId, category: benefit.category, description: benefit.description, estimatedValue: benefit.estimatedValue,
      realisedValue: benefit.realisedValue ?? "", unit: benefit.unit, measurementDate: toInputDate(benefit.measurementDate),
      evidence: benefit.evidence || "", responsibleId: benefit.responsible?.id || "",
    } : { ...EMPTY, projectId: fixedProjectId || "" });
  }, [open, benefit, fixedProjectId]);
  const set = (k) => (e) => { setForm({ ...form, [k]: e.target.value }); setErrors({ ...errors, [k]: undefined }); };

  async function save() {
    const errs = {};
    if (!form.projectId) errs.projectId = "Choose a project.";
    if (!form.category) errs.category = "Choose a category.";
    if (form.description.trim().length < 5) errs.description = "Describe the benefit.";
    if (form.estimatedValue === "" || Number(form.estimatedValue) < 0) errs.estimatedValue = "Enter an estimate of 0 or more.";
    if (form.realisedValue !== "" && Number(form.realisedValue) < 0) errs.realisedValue = "Can't be negative.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    const body = { ...form, projectId: Number(form.projectId), responsibleId: form.responsibleId ? Number(form.responsibleId) : null };
    try {
      if (benefit) await api.put(`/benefits/${benefit.id}`, body); else await api.post("/benefits", body);
      toast(benefit ? "Benefit updated." : "Benefit recorded.");
      onSaved();
    } catch (err) { setErrors(err.fields || {}); toast(err.message, "error"); } finally { setBusy(false); }
  }

  return (
    <Modal open={open} title={benefit ? "Edit benefit" : "Record a benefit"} onClose={onClose} wide
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={save} loading={busy}>Save</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Select className="sm:col-span-2" label="Associated project" required value={form.projectId} onChange={set("projectId")} error={errors.projectId} disabled={!!fixedProjectId}
          placeholder="Choose…" options={projects.map((p) => ({ value: p.id, label: p.name }))} />
        <Select label="Benefit category" required value={form.category} onChange={set("category")} error={errors.category} placeholder="Choose…" options={BENEFIT_CATEGORIES} />
        <Select label="Measurement unit" required value={form.unit} onChange={set("unit")} options={BENEFIT_UNITS} />
        <Textarea className="sm:col-span-2" label="Description" required rows={2} value={form.description} onChange={set("description")} error={errors.description} />
        <Input label="Estimated benefit" type="number" min="0" required value={form.estimatedValue} onChange={set("estimatedValue")} error={errors.estimatedValue} />
        <Input label="Realised benefit" type="number" min="0" value={form.realisedValue} onChange={set("realisedValue")} error={errors.realisedValue} hint="Leave blank until it has been measured." />
        <Input label="Measurement date" type="date" value={form.measurementDate} onChange={set("measurementDate")} error={errors.measurementDate} />
        <Select label="Responsible person" value={form.responsibleId} onChange={set("responsibleId")} placeholder="Choose…" options={team.map((t) => ({ value: t.id, label: t.name }))} />
        <Textarea className="sm:col-span-2" label="Evidence or explanation" rows={2} value={form.evidence} onChange={set("evidence")} />
      </div>
    </Modal>
  );
}

export default function Benefits() {
  const { user } = useAuth();
  const toast = useToast();
  const [filters, setFilters] = useState({ projectId: "", category: "", unit: "" });
  const [chartUnit, setChartUnit] = useState("Hours per year");
  const [modal, setModal] = useState({ open: false, benefit: null });
  const [projects, setProjects] = useState([]);
  const [team, setTeam] = useState([]);
  const { data, loading, error, reload } = useApi(`/benefits${qs(filters)}`);

  useEffect(() => {
    api.get("/projects").then(setProjects).catch(() => {});
    api.get("/users/team").then(setTeam).catch(() => {});
  }, []);

  const editableProjects = projects.filter((p) => p.canEdit);
  const totals = useMemo(() => {
    const t = Object.fromEntries(BENEFIT_UNITS.map((u) => [u, { estimated: 0, realised: 0 }]));
    for (const b of data || []) { t[b.unit].estimated += b.estimatedValue; t[b.unit].realised += b.realisedValue || 0; }
    return t;
  }, [data]);
  const byCategory = useMemo(() => BENEFIT_CATEGORIES.map((c) => {
    const rows = (data || []).filter((b) => b.category === c && b.unit === chartUnit);
    return { name: c, estimated: rows.reduce((s, b) => s + b.estimatedValue, 0), realised: rows.reduce((s, b) => s + (b.realisedValue || 0), 0) };
  }), [data, chartUnit]);
  const byProject = useMemo(() => {
    const map = {};
    for (const b of (data || []).filter((x) => x.unit === chartUnit)) {
      const k = b.project.name;
      map[k] = map[k] || { name: k.length > 28 ? k.slice(0, 27) + "…" : k, estimated: 0, realised: 0 };
      map[k].estimated += b.estimatedValue; map[k].realised += b.realisedValue || 0;
    }
    return Object.values(map).sort((a, b) => b.estimated - a.estimated);
  }, [data, chartUnit]);

  async function remove(b) {
    if (!window.confirm(`Delete this ${b.category} benefit?`)) return;
    try { await api.del(`/benefits/${b.id}`); toast("Benefit deleted."); reload(); } catch (err) { toast(err.message, "error"); }
  }

  const fmt = (v) => fmtBenefit(v, chartUnit);

  return (
    <>
      <PageHeader title="Benefits management" subtitle="Benefits recorded against delivered projects. Estimated values are recorded first and realised values once they've been measured."
        actions={editableProjects.length > 0 && <Button onClick={() => setModal({ open: true, benefit: null })}><Plus className="h-4 w-4" /> Record a benefit</Button>} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Hours per year – estimated" value={fmtNum(totals["Hours per year"].estimated)} />
        <StatCard label="Hours per year – realised" value={fmtNum(totals["Hours per year"].realised)} tone="green" />
        <StatCard label="£ per year – estimated" value={fmtBenefit(totals["GBP per year"].estimated, "GBP per year")} />
        <StatCard label="£ per year – realised" value={fmtBenefit(totals["GBP per year"].realised, "GBP per year")} tone="green" />
      </div>

      <div className="mt-6 flex items-center gap-3">
        <Select aria-label="Unit shown in charts" className="w-56" value={chartUnit} onChange={(e) => setChartUnit(e.target.value)} options={BENEFIT_UNITS.map((u) => ({ value: u, label: `Charts in: ${u}` }))} />
        <p className="text-xs text-slate-500">Benefits are only added up when they share a unit.</p>
      </div>
      <div className="mt-4 grid gap-6 lg:grid-cols-2">
        <Card title="Benefits by category">
          <ChartBox>
            <BarChart data={byCategory} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip formatter={fmt} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="estimated" name="Estimated" fill="#94a3b8" radius={[4, 4, 0, 0]} />
              <Bar dataKey="realised" name="Realised" fill="#c8102e" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ChartBox>
        </Card>
        <Card title="Benefits by project">
          {byProject.length === 0 ? <EmptyState title={`No benefits in ${chartUnit.toLowerCase()}`} /> : (
            <ChartBox height={Math.max(240, byProject.length * 40)}>
              <BarChart data={byProject} layout="vertical" margin={{ top: 0, right: 16, left: 8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 12 }} />
                <YAxis type="category" dataKey="name" width={190} tick={{ fontSize: 11 }} />
                <Tooltip formatter={fmt} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="estimated" name="Estimated" fill="#94a3b8" />
                <Bar dataKey="realised" name="Realised" fill="#c8102e" />
              </BarChart>
            </ChartBox>
          )}
        </Card>
      </div>

      <Card title="Benefit records" className="mt-6" padded={false}>
        <div className="grid gap-3 border-b border-slate-100 p-4 sm:grid-cols-3">
          <Select aria-label="Filter by project" value={filters.projectId} onChange={(e) => setFilters({ ...filters, projectId: e.target.value })} placeholder="All projects" options={projects.map((p) => ({ value: p.id, label: p.name }))} />
          <Select aria-label="Filter by category" value={filters.category} onChange={(e) => setFilters({ ...filters, category: e.target.value })} placeholder="All categories" options={BENEFIT_CATEGORIES} />
          <Select aria-label="Filter by unit" value={filters.unit} onChange={(e) => setFilters({ ...filters, unit: e.target.value })} placeholder="All units" options={BENEFIT_UNITS} />
        </div>
        {error ? <div className="p-4"><ErrorState error={error} onRetry={reload} /></div> : loading && !data ? <Spinner /> : data.length === 0 ? <EmptyState title="No benefits found" /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr><th className="px-4 py-2.5">Project</th><th className="px-3 py-2.5">Category</th><th className="px-3 py-2.5">Description</th><th className="px-3 py-2.5 text-right">Estimated</th><th className="px-3 py-2.5 text-right">Realised</th><th className="px-3 py-2.5">Measured</th><th className="px-3 py-2.5">Responsible</th><th className="px-4 py-2.5"></th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.map((b) => {
                  const canEdit = user.role === "admin" || projects.find((p) => p.id === b.projectId)?.canEdit;
                  return (
                    <tr key={b.id} className="align-top hover:bg-slate-50">
                      <td className="px-4 py-3"><Link to={`/projects/${b.project.id}`} className="font-medium text-navy-800 hover:underline">{b.project.name}</Link><p className="font-mono text-xs text-slate-400">{b.project.opportunity.reference}</p></td>
                      <td className="px-3 py-3">{b.category}</td>
                      <td className="max-w-xs px-3 py-3 text-slate-700">{b.description}{b.evidence && <p className="mt-1 text-xs text-slate-500">Evidence: {b.evidence}</p>}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">{fmtBenefit(b.estimatedValue, b.unit)}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums text-emerald-700">{fmtBenefit(b.realisedValue, b.unit)}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-slate-500">{fmtDate(b.measurementDate)}</td>
                      <td className="px-3 py-3 text-slate-600">{b.responsible?.name || "—"}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        {canEdit && <Button size="sm" variant="ghost" onClick={() => setModal({ open: true, benefit: b })} aria-label="Edit benefit"><Pencil className="h-4 w-4" /></Button>}
                        {user.role === "admin" && <Button size="sm" variant="ghost" onClick={() => remove(b)} aria-label="Delete benefit"><Trash2 className="h-4 w-4 text-brand" /></Button>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <BenefitModal open={modal.open} benefit={modal.benefit} onClose={() => setModal({ open: false, benefit: null })} onSaved={() => { setModal({ open: false, benefit: null }); reload(); }}
        projects={modal.benefit ? projects : editableProjects} team={team} />
    </>
  );
}
