// Digital Front Door: submit a new opportunity (also used to edit one)
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import { useAuth } from "../lib/auth.jsx";
import { api } from "../lib/api.js";
import { Button, Card, ErrorState, Input, PageHeader, Select, Spinner, Textarea, useToast } from "../components/ui.jsx";
import { CATEGORIES, PRIORITIES } from "../../../shared/constants.js";

const FIELDS = ["title", "problem", "departmentId", "requesterName", "requesterEmail", "category", "currentProcess", "proposedImprovement", "expectedBenefits", "estimatedTimeSaved", "priority", "supportingInfo"];

// same rules as the server, so people see problems before they submit
function check(f) {
  const e = {};
  const min = (k, n, label) => { if ((f[k] || "").trim().length < n) e[k] = `${label} must be at least ${n} characters.`; };
  min("title", 5, "Title");
  min("problem", 20, "The problem description");
  if (!f.departmentId) e.departmentId = "Choose a department.";
  min("requesterName", 2, "Requester name");
  if (!/^\S+@\S+\.\S+$/.test(f.requesterEmail || "")) e.requesterEmail = "Enter a valid email address.";
  if (!f.category) e.category = "Choose a category.";
  min("currentProcess", 10, "Current process");
  min("proposedImprovement", 10, "Proposed improvement");
  min("expectedBenefits", 10, "Expected benefits");
  if (f.estimatedTimeSaved !== "" && (isNaN(f.estimatedTimeSaved) || Number(f.estimatedTimeSaved) < 0)) e.estimatedTimeSaved = "Enter hours as a number, 0 or more.";
  if (!f.priority) e.priority = "Choose a priority.";
  return e;
}

export default function SubmitOpportunity({ editMode }) {
  const { user } = useAuth();
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [departments, setDepartments] = useState([]);
  const [form, setForm] = useState({
    title: "", problem: "", departmentId: user.departmentId || "", requesterName: user.name, requesterEmail: user.email,
    category: "", currentProcess: "", proposedImprovement: "", expectedBenefits: "", estimatedTimeSaved: "", priority: "Medium", supportingInfo: "",
  });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [loading, setLoading] = useState(!!editMode);

  useEffect(() => { api.get("/departments").then(setDepartments).catch(() => {}); }, []);
  useEffect(() => {
    if (!editMode) return;
    api.get(`/opportunities/${id}`)
      .then((o) => setForm(Object.fromEntries(FIELDS.map((k) => [k, o[k] ?? ""]))))
      .catch(setLoadError)
      .finally(() => setLoading(false));
  }, [editMode, id]);

  const set = (k) => (e) => { setForm({ ...form, [k]: e.target.value }); if (errors[k]) setErrors({ ...errors, [k]: undefined }); };

  async function submit(e) {
    e.preventDefault();
    const errs = check(form);
    setErrors(errs);
    if (Object.keys(errs).length) {
      toast("Please fix the highlighted fields.", "error");
      document.querySelector(`[aria-invalid="true"]`)?.focus();
      return;
    }
    setBusy(true);
    try {
      if (editMode) {
        await api.put(`/opportunities/${id}`, form);
        toast("Changes saved.");
        navigate(`/opportunities/${id}`);
      } else {
        const created = await api.post("/opportunities", form);
        setDone(created);
        window.dispatchEvent(new Event("notifications:changed"));
      }
    } catch (err) {
      setErrors(err.fields || {});
      toast(err.message, "error");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Spinner />;
  if (loadError) return <ErrorState error={loadError} />;

  if (done) {
    return (
      <div className="mx-auto max-w-xl">
        <Card>
          <div className="flex flex-col items-center py-6 text-center">
            <CheckCircle2 className="h-14 w-14 text-emerald-600" aria-hidden="true" />
            <h1 className="mt-4 text-2xl font-bold text-navy-900">Opportunity submitted</h1>
            <p className="mt-2 text-slate-600">Your reference number is</p>
            <p className="mt-1 rounded-md bg-navy-50 px-4 py-2 font-mono text-xl font-bold text-navy-900">{done.reference}</p>
            <p className="mt-4 max-w-sm text-sm text-slate-600">The AI Foundry team has been notified and will review it. You'll get a notification when the status changes.</p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <Link to={`/opportunities/${done.id}`}><Button>View my opportunity</Button></Link>
              <Button variant="secondary" onClick={() => { setDone(null); setForm({ ...form, title: "", problem: "", currentProcess: "", proposedImprovement: "", expectedBenefits: "", estimatedTimeSaved: "", supportingInfo: "", category: "" }); }}>Submit another</Button>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <>
      <PageHeader
        title={editMode ? "Edit opportunity" : "Digital Front Door – submit an opportunity"}
        subtitle="Tell the AI Foundry about a process that could be improved with AI, automation or better digital tools. Fields marked * are required."
      />
      <form onSubmit={submit} noValidate className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="The opportunity">
            <div className="space-y-4">
              <Input label="Opportunity title" required value={form.title} onChange={set("title")} error={errors.title} maxLength={150} placeholder="e.g. Replace the room bookings spreadsheet" />
              <Textarea label="Description of the current problem" required value={form.problem} onChange={set("problem")} error={errors.problem} placeholder="What goes wrong today, who is affected and how often?" />
              <Textarea label="Current process" required rows={3} value={form.currentProcess} onChange={set("currentProcess")} error={errors.currentProcess} placeholder="How is it done now? Which spreadsheets, forms or systems are used?" />
              <Textarea label="Proposed improvement" required rows={3} value={form.proposedImprovement} onChange={set("proposedImprovement")} error={errors.proposedImprovement} placeholder="What would better look like?" />
              <Textarea label="Expected benefits" required rows={3} value={form.expectedBenefits} onChange={set("expectedBenefits")} error={errors.expectedBenefits} placeholder="Time saved, money saved, better service, less risk…" />
              <Textarea label="Supporting information" rows={3} value={form.supportingInfo} onChange={set("supportingInfo")} error={errors.supportingInfo} hint="Optional. Links, volumes, deadlines. Please don't include personal or sensitive data." />
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Classification">
            <div className="space-y-4">
              <Select label="Opportunity category" required value={form.category} onChange={set("category")} error={errors.category} placeholder="Choose…" options={CATEGORIES} />
              <Select label="Priority" required value={form.priority} onChange={set("priority")} error={errors.priority} options={PRIORITIES} />
              <Input label="Estimated time saved (hours per month)" type="number" min="0" step="0.5" value={form.estimatedTimeSaved} onChange={set("estimatedTimeSaved")} error={errors.estimatedTimeSaved} hint="A rough guess is fine." />
            </div>
          </Card>
          <Card title="Requester">
            <div className="space-y-4">
              <Select label="Department" required value={form.departmentId} onChange={set("departmentId")} error={errors.departmentId} placeholder="Choose…" options={departments.map((d) => ({ value: d.id, label: d.name }))} />
              <Input label="Requester name" required value={form.requesterName} onChange={set("requesterName")} error={errors.requesterName} />
              <Input label="Requester email" type="email" required value={form.requesterEmail} onChange={set("requesterEmail")} error={errors.requesterEmail} />
            </div>
          </Card>
          <div className="flex gap-2">
            <Button type="submit" className="flex-1" size="lg" loading={busy}>{editMode ? "Save changes" : "Submit opportunity"}</Button>
            <Button type="button" variant="secondary" size="lg" onClick={() => navigate(-1)}>Cancel</Button>
          </div>
        </div>
      </form>
    </>
  );
}
