// One opportunity: details, assessment & prioritisation, approval decisions, assignment and history
import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip } from "recharts";
import { ArrowLeft, Ban, CheckCircle2, HelpCircle, PauseCircle, Pencil, PlayCircle, UserPlus } from "lucide-react";
import { useAuth } from "../lib/auth.jsx";
import { api } from "../lib/api.js";
import { useApi } from "../lib/useApi.js";
import {
  Button, Card, ErrorState, Modal, PageHeader, PriorityBadge, ScoreBadge, Select, Spinner, StatusBadge, Tabs, Textarea, useToast,
} from "../components/ui.jsx";
import { fmtDate, fmtDateTime, fmtNum } from "../lib/format.js";
import { CRITERIA, RECOMMENDATIONS, calculateScore, scoreBand } from "../../../shared/constants.js";
import { AssignModal } from "./Opportunities.jsx";

function Detail({ label, children }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-1 whitespace-pre-line text-sm text-slate-800">{children || "—"}</dd>
    </div>
  );
}

const asRadar = (a) => CRITERIA.map((c) => ({ criterion: c.label.replace(" requirements", "").replace("Technical ", ""), score: a ? a[c.key] : 0 }));

function AssessmentForm({ oppId, onSaved }) {
  const toast = useToast();
  const [scores, setScores] = useState(Object.fromEntries(CRITERIA.map((c) => [c.key, 3])));
  const [form, setForm] = useState({ recommendation: "", technicalNotes: "", comments: "" });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const live = calculateScore(scores);

  async function save(e) {
    e.preventDefault();
    if (!form.recommendation) { setErrors({ recommendation: "Choose a recommendation." }); return; }
    setBusy(true);
    try {
      await api.post(`/opportunities/${oppId}/assessments`, { ...scores, ...form });
      toast("Assessment saved.");
      setForm({ recommendation: "", technicalNotes: "", comments: "" });
      onSaved();
    } catch (err) { setErrors(err.fields || {}); toast(err.message, "error"); } finally { setBusy(false); }
  }

  return (
    <Card title="New assessment">
      <form onSubmit={save} noValidate className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          {CRITERIA.map((c) => (
            <fieldset key={c.key}>
              <legend className="flex w-full items-center justify-between text-sm font-medium text-slate-700">
                <span>{c.label} <span className="text-xs font-normal text-slate-400">({c.weight}%{c.reversed ? ", reversed" : ""})</span></span>
              </legend>
              <p className="mb-1.5 text-xs text-slate-500">{c.help}</p>
              <div className="flex gap-1.5" role="radiogroup" aria-label={c.label}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <label key={n} className={`grid h-9 w-11 cursor-pointer place-items-center rounded-md border text-sm font-semibold transition-colors focus-within:ring-2 focus-within:ring-brand ${scores[c.key] === n ? "border-navy-900 bg-navy-900 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-navy-600"}`}>
                    <input type="radio" className="sr-only" name={c.key} value={n} checked={scores[c.key] === n} onChange={() => setScores({ ...scores, [c.key]: n })} />
                    {n}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
        <div className="space-y-4">
          <div className="flex items-center gap-4 rounded-lg bg-navy-50 p-4">
            <div className="grid h-20 w-20 place-items-center rounded-full border-4 border-navy-900 bg-white">
              <span className="text-2xl font-bold tabular-nums text-navy-900">{live}</span>
            </div>
            <div>
              <p className="text-sm font-semibold text-navy-900">Overall score: {scoreBand(live)} priority</p>
              <p className="text-xs text-slate-600">Calculated live from the weighted criteria. A score is advice only; an administrator makes the final decision.</p>
            </div>
          </div>
          <Select label="Recommendation" required value={form.recommendation} onChange={(e) => { setForm({ ...form, recommendation: e.target.value }); setErrors({}); }} error={errors.recommendation} placeholder="Choose…" options={RECOMMENDATIONS} />
          <Textarea label="Technical review notes" rows={3} value={form.technicalNotes} onChange={(e) => setForm({ ...form, technicalNotes: e.target.value })} hint="Feasibility, systems involved, data and security considerations." />
          <Textarea label="Comments" rows={3} value={form.comments} onChange={(e) => setForm({ ...form, comments: e.target.value })} />
          <Button type="submit" loading={busy}>Save assessment</Button>
        </div>
      </form>
    </Card>
  );
}

function ScoringMethod() {
  return (
    <details className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-600">
      <summary className="cursor-pointer font-semibold text-navy-900">How the score is calculated</summary>
      <p className="mt-2">Each criterion is scored 1–5. Technical complexity and resource requirements are reversed (6 − score), because a high value makes an opportunity harder. Each adjusted score becomes 0–1 with (score − 1) ÷ 4, is multiplied by its weight, and the results are added to give 0–100.</p>
      <ul className="mt-2 grid gap-1 sm:grid-cols-2">{CRITERIA.map((c) => <li key={c.key}>• {c.label}: <b>{c.weight}%</b>{c.reversed && " (reversed)"}</li>)}</ul>
      <p className="mt-2">Bands: 70–100 High, 45–69 Medium, 0–44 Low. High scores are never approved automatically.</p>
    </details>
  );
}

const DECISION_BUTTONS = [
  { action: "review", label: "Start review", icon: PlayCircle, variant: "secondary", from: ["Submitted", "Awaiting Information", "On Hold"] },
  { action: "request-info", label: "Request information", icon: HelpCircle, variant: "secondary", from: ["Submitted", "Under Review"], needsNote: true },
  { action: "hold", label: "Put on hold", icon: PauseCircle, variant: "secondary", from: ["Submitted", "Under Review", "Awaiting Information"] },
  { action: "reject", label: "Reject", icon: Ban, variant: "danger", from: ["Submitted", "Under Review", "Awaiting Information", "On Hold"], needsNote: true },
  { action: "approve", label: "Approve", icon: CheckCircle2, variant: "primary", from: ["Submitted", "Under Review", "Awaiting Information", "On Hold"] },
];

function DecisionPanel({ opp, onDone }) {
  const toast = useToast();
  const [pending, setPending] = useState(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (opp.project) {
    return <Card title="Decision"><p className="text-sm text-slate-600">Approved – this opportunity is now a project. <Link className="font-semibold text-navy-700 hover:underline" to={`/projects/${opp.project.id}`}>Open the project</Link></p></Card>;
  }
  const buttons = DECISION_BUTTONS.filter((b) => b.from.includes(opp.status));
  if (buttons.length === 0) return <Card title="Decision"><p className="text-sm text-slate-600">No further decisions: this opportunity is {opp.status.toLowerCase()}.</p></Card>;

  async function confirm() {
    if (pending.needsNote && !note.trim()) { setError("Please add a note for the requester."); return; }
    setBusy(true);
    try {
      await api.post(`/opportunities/${opp.id}/decision`, { action: pending.action, note });
      toast({ review: "Moved to Under Review.", "request-info": "Information requested. The requester has been notified.", hold: "Put on hold.", reject: "Rejected. The requester has been notified.", approve: "Approved. A project has been created on the project board." }[pending.action]);
      setPending(null); setNote(""); setError("");
      onDone();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  return (
    <Card title="Decision (administrator)">
      <p className="mb-3 text-sm text-slate-600">Review the assessment, then decide. {opp.assessments.length === 0 && <b>An assessment is needed before you can approve.</b>}</p>
      <div className="flex flex-wrap gap-2">
        {buttons.map((b) => (
          <Button key={b.action} variant={b.variant} size="sm" onClick={() => { setPending(b); setError(""); }} disabled={b.action === "approve" && opp.assessments.length === 0}>
            <b.icon className="h-4 w-4" /> {b.label}
          </Button>
        ))}
      </div>
      <Modal open={!!pending} title={pending?.label} onClose={() => setPending(null)}
        footer={<><Button variant="secondary" onClick={() => setPending(null)}>Cancel</Button><Button variant={pending?.action === "reject" ? "danger" : "primary"} onClick={confirm} loading={busy}>Confirm</Button></>}>
        <p className="mb-3 text-sm text-slate-600">{pending?.action === "approve" ? "Approving creates a project on the Project Tracking board and notifies the requester." : `This changes the status of ${opp.reference} and notifies the requester.`}</p>
        <Textarea label={pending?.needsNote ? "Note for the requester" : "Note (optional)"} required={pending?.needsNote} value={note} onChange={(e) => { setNote(e.target.value); setError(""); }} error={error} rows={3} />
      </Modal>
    </Card>
  );
}

function RespondBox({ opp, onDone }) {
  const toast = useToast();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function send(e) {
    e.preventDefault();
    if (message.trim().length < 5) { setError("Please write a reply."); return; }
    setBusy(true);
    try { await api.post(`/opportunities/${opp.id}/respond`, { message }); toast("Reply sent to the AI Foundry team."); setMessage(""); onDone(); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return (
    <Card title="More information requested" className="border-orange-300">
      <p className="mb-3 rounded-md bg-orange-50 p-3 text-sm text-orange-900">{opp.decisionNote}</p>
      <form onSubmit={send} noValidate className="space-y-3">
        <Textarea label="Your reply" required rows={4} value={message} onChange={(e) => { setMessage(e.target.value); setError(""); }} error={error} />
        <Button type="submit" loading={busy}>Send reply</Button>
      </form>
    </Card>
  );
}

export default function OpportunityDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const { data: opp, loading, error, reload } = useApi(`/opportunities/${id}`);
  const [tab, setTab] = useState("overview");
  const [assigning, setAssigning] = useState(false);
  const staff = user.role !== "requester";
  const isAdmin = user.role === "admin";
  const latest = opp?.assessments?.[0];
  const radarData = useMemo(() => asRadar(latest), [latest]);

  if (loading && !opp) return <Spinner />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const canEdit = isAdmin || (opp.requester.id === user.id && ["Submitted", "Awaiting Information"].includes(opp.status));
  const refresh = () => { reload(); window.dispatchEvent(new Event("notifications:changed")); };

  return (
    <>
      <Link to={staff ? "/opportunities" : "/my-requests"} className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-navy-800"><ArrowLeft className="h-4 w-4" /> Back</Link>
      <PageHeader
        title={opp.title}
        subtitle={<span className="flex flex-wrap items-center gap-2"><span className="font-mono">{opp.reference}</span> · <StatusBadge status={opp.status} /> · <PriorityBadge priority={opp.priority} /> {staff && <>· Score <ScoreBadge score={opp.latestScore} /></>}</span>}
        actions={<>
          {canEdit && <Link to={`/opportunities/${opp.id}/edit`}><Button variant="secondary"><Pencil className="h-4 w-4" /> Edit</Button></Link>}
          {isAdmin && <Button variant="secondary" onClick={() => setAssigning(true)}><UserPlus className="h-4 w-4" /> Assign</Button>}
        </>}
      />

      <Tabs active={tab} onChange={setTab} tabs={[
        { id: "overview", label: "Overview" },
        ...(staff ? [{ id: "assessment", label: `Assessment & prioritisation (${opp.assessments.length})` }] : []),
        { id: "history", label: "History & feedback" },
      ]} />

      {tab === "overview" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            {opp.status === "Awaiting Information" && opp.requester.id === user.id && <RespondBox opp={opp} onDone={refresh} />}
            {opp.decisionNote && opp.status !== "Awaiting Information" && (
              <div className={`rounded-lg border p-4 text-sm ${opp.status === "Rejected" ? "border-brand/30 bg-brand-50 text-brand-dark" : "border-slate-200 bg-white"}`}>
                <p className="font-semibold">Feedback from the AI Foundry</p><p className="mt-1">{opp.decisionNote}</p>
              </div>
            )}
            <Card title="Opportunity details">
              <dl className="grid gap-5">
                <Detail label="Description of the current problem">{opp.problem}</Detail>
                <Detail label="Current process">{opp.currentProcess}</Detail>
                <Detail label="Proposed improvement">{opp.proposedImprovement}</Detail>
                <Detail label="Expected benefits">{opp.expectedBenefits}</Detail>
                <Detail label="Supporting information">{opp.supportingInfo}</Detail>
              </dl>
            </Card>
          </div>
          <div className="space-y-6">
            {isAdmin && <DecisionPanel opp={opp} onDone={refresh} />}
            <Card title="Summary">
              <dl className="grid gap-4">
                <Detail label="Category">{opp.category}</Detail>
                <Detail label="Department">{opp.department.name}</Detail>
                <Detail label="Requester">{opp.requesterName} ({opp.requesterEmail})</Detail>
                <Detail label="Submitted">{fmtDate(opp.submittedAt)}</Detail>
                <Detail label="Estimated time saved">{opp.estimatedTimeSaved != null ? `${fmtNum(opp.estimatedTimeSaved)} hours per month` : "—"}</Detail>
                {staff && <Detail label="Assigned team member">{opp.assignee?.name || "Unassigned"}</Detail>}
                {opp.project && <Detail label="Project">{staff ? <Link className="font-semibold text-navy-700 hover:underline" to={`/projects/${opp.project.id}`}>{opp.project.status} · {opp.project.progress}% complete</Link> : `${opp.project.status} · ${opp.project.progress}% complete`}</Detail>}
              </dl>
            </Card>
          </div>
        </div>
      )}

      {tab === "assessment" && staff && (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-3">
            <Card title="Latest assessment" className="lg:col-span-1">
              {latest ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-3"><ScoreBadge score={latest.overallScore} /><span className="text-sm font-semibold text-navy-900">{scoreBand(latest.overallScore)} priority</span></div>
                  <p className="text-sm text-slate-600">By {latest.assessor.name}, {fmtDate(latest.createdAt)}</p>
                  <p className="text-sm"><b>Recommendation:</b> {latest.recommendation}</p>
                  <div style={{ height: 240 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <RadarChart data={radarData} outerRadius="70%">
                        <PolarGrid />
                        <PolarAngleAxis dataKey="criterion" tick={{ fontSize: 11 }} />
                        <PolarRadiusAxis domain={[0, 5]} tickCount={6} tick={{ fontSize: 10 }} />
                        <Radar dataKey="score" stroke="#c8102e" fill="#c8102e" fillOpacity={0.25} />
                        <Tooltip />
                      </RadarChart>
                    </ResponsiveContainer>
                  </div>
                  <p className="text-xs text-slate-500">For complexity and resources, a lower score is better.</p>
                </div>
              ) : <p className="text-sm text-slate-500">Not assessed yet.</p>}
            </Card>
            <div className="lg:col-span-2">
              {!["Rejected", "Completed"].includes(opp.status) && <AssessmentForm oppId={opp.id} onSaved={refresh} />}
              <div className="mt-6"><ScoringMethod /></div>
            </div>
          </div>
          <Card title="All assessments" padded={false}>
            {opp.assessments.length === 0 ? <p className="p-5 text-sm text-slate-500">None yet.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[800px] text-sm">
                  <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                    <tr><th className="px-4 py-2">Date</th><th className="px-3 py-2">Assessor</th>{CRITERIA.map((c) => <th key={c.key} className="px-2 py-2 text-center">{c.label.split(" ")[0]}</th>)}<th className="px-3 py-2">Score</th><th className="px-3 py-2">Recommendation</th><th className="px-4 py-2">Notes</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {opp.assessments.map((a) => (
                      <tr key={a.id} className="align-top">
                        <td className="whitespace-nowrap px-4 py-3 text-slate-500">{fmtDate(a.createdAt)}</td>
                        <td className="px-3 py-3">{a.assessor.name}</td>
                        {CRITERIA.map((c) => <td key={c.key} className="px-2 py-3 text-center tabular-nums">{a[c.key]}</td>)}
                        <td className="px-3 py-3"><ScoreBadge score={a.overallScore} /></td>
                        <td className="px-3 py-3">{a.recommendation}</td>
                        <td className="px-4 py-3 text-slate-600">{[a.technicalNotes, a.comments].filter(Boolean).join(" — ")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === "history" && (
        <Card title="History and feedback">
          <ol className="space-y-4">
            {opp.history.map((h) => (
              <li key={h.id} className="relative border-l-2 border-slate-200 pl-4">
                <span className="absolute -left-[5px] top-1.5 h-2 w-2 rounded-full bg-navy-800" aria-hidden="true" />
                <p className="text-sm text-slate-800"><b className="text-navy-900">{h.user?.name || "System"}</b> · {h.action}</p>
                <p className="text-xs text-slate-400">{fmtDateTime(h.createdAt)}</p>
              </li>
            ))}
          </ol>
        </Card>
      )}

      {isAdmin && <AssignModal opp={assigning ? opp : null} onClose={() => setAssigning(false)} onDone={() => { setAssigning(false); refresh(); }} />}
    </>
  );
}
