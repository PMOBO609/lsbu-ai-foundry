// Opportunity management: searchable, filterable, sortable table (staff)
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowUp, Search, UserPlus } from "lucide-react";
import { useAuth } from "../lib/auth.jsx";
import { api, qs } from "../lib/api.js";
import { useApi } from "../lib/useApi.js";
import { Button, Card, EmptyState, ErrorState, Modal, PageHeader, PriorityBadge, ScoreBadge, Select, Spinner, StatusBadge, useToast } from "../components/ui.jsx";
import { fmtDate } from "../lib/format.js";
import { CATEGORIES, OPPORTUNITY_STATUSES, PRIORITIES } from "../../../shared/constants.js";

export function AssignModal({ opp, onClose, onDone }) {
  const toast = useToast();
  const [team, setTeam] = useState([]);
  const [assigneeId, setAssigneeId] = useState(opp?.assignee?.id || "");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (opp) { setAssigneeId(opp.assignee?.id || ""); api.get("/users/team").then(setTeam).catch(() => {}); } }, [opp]);
  async function save() {
    setBusy(true);
    try {
      await api.patch(`/opportunities/${opp.id}/assign`, { assigneeId: assigneeId ? Number(assigneeId) : null });
      toast(assigneeId ? "Team member assigned." : "Assignment removed.");
      onDone();
    } catch (err) { toast(err.message, "error"); } finally { setBusy(false); }
  }
  return (
    <Modal open={!!opp} title={`Assign ${opp?.reference || ""}`} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={save} loading={busy}>Save</Button></>}>
      <p className="mb-4 text-sm text-slate-600">{opp?.title}</p>
      <Select label="Assigned team member" value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)} placeholder="Not assigned"
        options={team.map((t) => ({ value: t.id, label: `${t.name} – ${t.jobTitle || t.role}` }))} />
    </Modal>
  );
}

function SortHeader({ field, label, sort, setSort }) {
  const active = sort.field === field;
  return (
    <th className="px-3 py-2.5" aria-sort={active ? (sort.order === "asc" ? "ascending" : "descending") : "none"}>
      <button onClick={() => setSort({ field, order: active && sort.order === "desc" ? "asc" : "desc" })} className="inline-flex items-center gap-1 font-semibold uppercase hover:text-navy-800">
        {label} {active && (sort.order === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
      </button>
    </th>
  );
}

export default function Opportunities() {
  const { user } = useAuth();
  const [filters, setFilters] = useState({ search: "", departmentId: "", category: "", status: "", priority: "" });
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState({ field: "submittedAt", order: "desc" });
  const [assigning, setAssigning] = useState(null);
  const [departments, setDepartments] = useState([]);
  const { data, loading, error, reload } = useApi(`/opportunities${qs({ ...filters, sort: sort.field, order: sort.order })}`);

  useEffect(() => { api.get("/departments").then(setDepartments).catch(() => {}); }, []);
  // wait until typing stops before searching
  useEffect(() => { const t = setTimeout(() => setFilters((f) => ({ ...f, search })), 300); return () => clearTimeout(t); }, [search]);

  const setF = (k) => (e) => setFilters({ ...filters, [k]: e.target.value });
  const clear = () => { setSearch(""); setFilters({ search: "", departmentId: "", category: "", status: "", priority: "" }); };
  const isAdmin = user.role === "admin";

  return (
    <>
      <PageHeader title="Opportunity management" subtitle="Every opportunity submitted through the Digital Front Door. Search, filter, sort and open any record." />
      <Card padded={false}>
        <div className="grid gap-3 border-b border-slate-100 p-4 md:grid-cols-6">
          <div className="relative md:col-span-2">
            <label htmlFor="opp-search" className="sr-only">Search opportunities</label>
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
            <input id="opp-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search reference, title or requester"
              className="h-10 w-full rounded-md border border-slate-300 pl-9 pr-3 text-sm focus:border-navy-600 focus:outline-none focus:ring-2 focus:ring-navy-600/20" />
          </div>
          <Select aria-label="Filter by department" value={filters.departmentId} onChange={setF("departmentId")} placeholder="All departments" options={departments.map((d) => ({ value: d.id, label: d.name }))} />
          <Select aria-label="Filter by category" value={filters.category} onChange={setF("category")} placeholder="All categories" options={CATEGORIES} />
          <Select aria-label="Filter by status" value={filters.status} onChange={setF("status")} placeholder="All statuses" options={OPPORTUNITY_STATUSES} />
          <div className="flex gap-2">
            <Select aria-label="Filter by priority" className="flex-1" value={filters.priority} onChange={setF("priority")} placeholder="Any priority" options={PRIORITIES} />
            <Button variant="ghost" onClick={clear} title="Clear filters">Clear</Button>
          </div>
        </div>

        {error ? <div className="p-4"><ErrorState error={error} onRetry={reload} /></div>
          : loading && !data ? <Spinner />
          : data.length === 0 ? <EmptyState title="No opportunities match" message="Try clearing some filters." action={<Button variant="secondary" onClick={clear}>Clear filters</Button>} />
          : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1100px] text-sm">
                <thead className="bg-slate-50 text-left text-xs tracking-wide text-slate-500">
                  <tr>
                    <SortHeader field="reference" label="Reference" sort={sort} setSort={setSort} />
                    <SortHeader field="title" label="Opportunity" sort={sort} setSort={setSort} />
                    <th className="px-3 py-2.5 font-semibold uppercase">Department</th>
                    <th className="px-3 py-2.5 font-semibold uppercase">Category</th>
                    <SortHeader field="submittedAt" label="Submitted" sort={sort} setSort={setSort} />
                    <SortHeader field="requesterName" label="Requester" sort={sort} setSort={setSort} />
                    <SortHeader field="priority" label="Priority" sort={sort} setSort={setSort} />
                    <th className="px-3 py-2.5 font-semibold uppercase">Score</th>
                    <th className="px-3 py-2.5 font-semibold uppercase">Assigned</th>
                    <SortHeader field="status" label="Status" sort={sort} setSort={setSort} />
                    <th className="px-3 py-2.5 text-right font-semibold uppercase">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.map((o) => (
                    <tr key={o.id} className="hover:bg-slate-50">
                      <td className="whitespace-nowrap px-3 py-3 font-mono text-xs text-slate-500">{o.reference}</td>
                      <td className="max-w-xs px-3 py-3"><Link to={`/opportunities/${o.id}`} className="font-medium text-navy-800 hover:underline">{o.title}</Link></td>
                      <td className="px-3 py-3 text-slate-600">{o.department.name}</td>
                      <td className="px-3 py-3 text-slate-600">{o.category}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-slate-500">{fmtDate(o.submittedAt)}</td>
                      <td className="px-3 py-3 text-slate-600">{o.requesterName}</td>
                      <td className="px-3 py-3"><PriorityBadge priority={o.priority} /></td>
                      <td className="px-3 py-3"><ScoreBadge score={o.latestScore} /></td>
                      <td className="px-3 py-3 text-slate-600">{o.assignee?.name || <span className="text-slate-400">Unassigned</span>}</td>
                      <td className="px-3 py-3"><StatusBadge status={o.status} /></td>
                      <td className="whitespace-nowrap px-3 py-3 text-right">
                        <Link to={`/opportunities/${o.id}`} className="mr-1 inline-flex h-8 items-center rounded-md px-2 text-sm font-semibold text-navy-700 hover:bg-navy-50">Open</Link>
                        {isAdmin && <Link to={`/opportunities/${o.id}/edit`} className="mr-1 inline-flex h-8 items-center rounded-md px-2 text-sm font-semibold text-navy-700 hover:bg-navy-50">Edit</Link>}
                        {isAdmin && <Button size="sm" variant="ghost" onClick={() => setAssigning(o)} aria-label={`Assign ${o.reference}`}><UserPlus className="h-4 w-4" /></Button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500">{data.length} opportunit{data.length === 1 ? "y" : "ies"}</p>
            </div>
          )}
      </Card>
      <AssignModal opp={assigning} onClose={() => setAssigning(null)} onDone={() => { setAssigning(null); reload(); }} />
    </>
  );
}
