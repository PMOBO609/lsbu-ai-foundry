// Staff / requester view of their own submissions
import { Link } from "react-router-dom";
import { useApi } from "../lib/useApi.js";
import { Button, Card, EmptyState, ErrorState, PageHeader, PriorityBadge, Spinner, StatusBadge } from "../components/ui.jsx";
import { fmtDate } from "../lib/format.js";

const STEPS = ["Submitted", "Under Review", "Approved", "In Progress", "Completed"];

function MiniProgress({ status }) {
  if (["Rejected", "On Hold", "Awaiting Information"].includes(status)) return <StatusBadge status={status} />;
  const at = STEPS.indexOf(status);
  return (
    <div className="flex items-center gap-1" aria-label={`Progress: ${status}`}>
      {STEPS.map((s, i) => <span key={s} title={s} className={`h-1.5 w-8 rounded-full ${i <= at ? "bg-navy-800" : "bg-slate-200"}`} />)}
    </div>
  );
}

export default function MyRequests() {
  const { data, loading, error, reload } = useApi("/opportunities?mine=true");
  if (loading && !data) return <Spinner />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  return (
    <>
      <PageHeader title="My requests" subtitle="Everything you've submitted to the AI Foundry, and where it's up to."
        actions={<Link to="/submit"><Button>Submit an opportunity</Button></Link>} />
      {data.length === 0 ? (
        <Card><EmptyState title="You haven't submitted anything yet" message="Got a manual, spreadsheet-heavy or repetitive process? Tell us about it." action={<Link to="/submit"><Button>Submit your first opportunity</Button></Link>} /></Card>
      ) : (
        <div className="space-y-3">
          {data.map((o) => (
            <Link key={o.id} to={`/opportunities/${o.id}`} className="block rounded-lg border border-slate-200 bg-white p-4 shadow-sm transition hover:border-navy-600/40 hover:shadow">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-xs text-slate-500">{o.reference} · submitted {fmtDate(o.submittedAt)}</p>
                  <p className="mt-0.5 font-semibold text-navy-900">{o.title}</p>
                  <p className="mt-0.5 text-sm text-slate-500">{o.category} · {o.department.name} · <PriorityBadge priority={o.priority} /></p>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <StatusBadge status={o.status} />
                  <MiniProgress status={o.status} />
                </div>
              </div>
              {o.status === "Awaiting Information" && <p className="mt-3 rounded-md bg-orange-50 px-3 py-2 text-sm text-orange-800">The AI Foundry team needs more information. Open the request to reply.</p>}
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
