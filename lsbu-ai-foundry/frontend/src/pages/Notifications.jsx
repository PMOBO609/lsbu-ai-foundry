import { useNavigate } from "react-router-dom";
import { Bell, CheckCheck } from "lucide-react";
import { api } from "../lib/api.js";
import { useApi } from "../lib/useApi.js";
import { Button, Card, EmptyState, ErrorState, PageHeader, Spinner, useToast } from "../components/ui.jsx";
import { fmtDateTime } from "../lib/format.js";

const TYPE_LABEL = {
  submitted: "Submitted", approved: "Approved", rejected: "Rejected", "info-requested": "Information requested",
  assigned: "Assigned", progress: "Progress", completed: "Completed", status: "Status change",
};

export default function Notifications() {
  const toast = useToast();
  const navigate = useNavigate();
  const { data, loading, error, reload } = useApi("/notifications?limit=100");

  const changed = () => { reload(); window.dispatchEvent(new Event("notifications:changed")); };
  async function readAll() { await api.post("/notifications/read-all"); toast("All notifications marked as read."); changed(); }
  async function open(n) {
    if (!n.isRead) await api.patch(`/notifications/${n.id}/read`).catch(() => {});
    changed();
    if (n.link) navigate(n.link);
  }

  if (loading && !data) return <Spinner />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  return (
    <>
      <PageHeader title="Notifications" subtitle={`${data.unread} unread`}
        actions={data.unread > 0 && <Button variant="secondary" onClick={readAll}><CheckCheck className="h-4 w-4" /> Mark all as read</Button>} />
      <Card padded={false}>
        {data.items.length === 0 ? <EmptyState title="No notifications" message="You'll be notified when something you're involved in changes." /> : (
          <ul className="divide-y divide-slate-100">
            {data.items.map((n) => (
              <li key={n.id}>
                <button onClick={() => open(n)} className={`flex w-full items-start gap-4 px-5 py-4 text-left hover:bg-slate-50 ${n.isRead ? "" : "bg-navy-50/60"}`}>
                  <span className={`mt-0.5 rounded-full p-2 ${n.isRead ? "bg-slate-100 text-slate-400" : "bg-brand text-white"}`}><Bell className="h-4 w-4" aria-hidden="true" /></span>
                  <span className="flex-1">
                    <span className="block text-xs font-semibold uppercase tracking-wide text-slate-500">{TYPE_LABEL[n.type] || n.type}{!n.isRead && <span className="ml-2 rounded bg-brand px-1.5 py-0.5 text-[10px] text-white">NEW</span>}</span>
                    <span className="mt-0.5 block text-sm text-slate-800">{n.message}</span>
                    <span className="mt-0.5 block text-xs text-slate-400">{fmtDateTime(n.createdAt)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
