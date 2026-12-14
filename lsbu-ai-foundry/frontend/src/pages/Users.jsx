// User and role management (admin only)
import { useEffect, useState } from "react";
import { Pencil, Plus, Search } from "lucide-react";
import { useAuth } from "../lib/auth.jsx";
import { api, qs } from "../lib/api.js";
import { useApi } from "../lib/useApi.js";
import { Button, Card, EmptyState, ErrorState, Input, Modal, PageHeader, Select, Spinner, useToast } from "../components/ui.jsx";
import { fmtDate, initials } from "../lib/format.js";
import { ROLES } from "../../../shared/constants.js";

const roleOptions = Object.entries(ROLES).map(([value, label]) => ({ value, label }));

function UserModal({ open, user, departments, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState({});
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setErrors({});
    setForm(user ? { name: user.name, email: user.email, role: user.role, departmentId: user.departmentId || "", jobTitle: user.jobTitle || "", password: "" }
      : { name: "", email: "", role: "requester", departmentId: "", jobTitle: "", password: "" });
  }, [open, user]);
  const set = (k) => (e) => { setForm({ ...form, [k]: e.target.value }); setErrors({ ...errors, [k]: undefined }); };

  async function save() {
    setBusy(true);
    const body = { ...form, departmentId: form.departmentId ? Number(form.departmentId) : null };
    try {
      if (user) await api.put(`/users/${user.id}`, body); else await api.post("/users", body);
      toast(user ? "User updated." : "User created.");
      onSaved();
    } catch (err) { setErrors(err.fields || {}); toast(err.message, "error"); } finally { setBusy(false); }
  }

  return (
    <Modal open={open} title={user ? `Edit ${user.name}` : "Create user"} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={save} loading={busy}>Save</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input className="sm:col-span-2" label="Full name" required value={form.name || ""} onChange={set("name")} error={errors.name} />
        <Input className="sm:col-span-2" label="Email" type="email" required value={form.email || ""} onChange={set("email")} error={errors.email} />
        <Select label="Role" required value={form.role || ""} onChange={set("role")} error={errors.role} options={roleOptions} />
        <Select label="Department" value={form.departmentId} onChange={set("departmentId")} placeholder="None" options={departments.map((d) => ({ value: d.id, label: d.name }))} />
        <Input className="sm:col-span-2" label="Job title" value={form.jobTitle || ""} onChange={set("jobTitle")} />
        <Input className="sm:col-span-2" label={user ? "New password (leave blank to keep)" : "Password"} type="password" required={!user} value={form.password || ""} onChange={set("password")} error={errors.password}
          hint="At least 8 characters, with a letter and a number." autoComplete="new-password" />
      </div>
    </Modal>
  );
}

export default function Users() {
  const { user: me } = useAuth();
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [query, setQuery] = useState("");
  const [modal, setModal] = useState({ open: false, user: null });
  const [departments, setDepartments] = useState([]);
  const { data, loading, error, reload } = useApi(`/users${qs({ search: query, role })}`);

  useEffect(() => { api.get("/departments").then(setDepartments).catch(() => {}); }, []);
  useEffect(() => { const t = setTimeout(() => setQuery(search), 300); return () => clearTimeout(t); }, [search]);

  async function toggle(u) {
    try {
      await api.patch(`/users/${u.id}/status`, { isActive: !u.isActive });
      toast(`${u.name} ${u.isActive ? "deactivated" : "activated"}.`);
      reload();
    } catch (err) { toast(err.message, "error"); }
  }

  return (
    <>
      <PageHeader title="Users and roles" subtitle="Create accounts, assign roles, and activate or deactivate access. Deactivated users can't sign in."
        actions={<Button onClick={() => setModal({ open: true, user: null })}><Plus className="h-4 w-4" /> Create user</Button>} />
      <Card padded={false}>
        <div className="grid gap-3 border-b border-slate-100 p-4 sm:grid-cols-3">
          <div className="relative sm:col-span-2">
            <label htmlFor="user-search" className="sr-only">Search users</label>
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
            <input id="user-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or email"
              className="h-10 w-full rounded-md border border-slate-300 pl-9 pr-3 text-sm focus:border-navy-600 focus:outline-none focus:ring-2 focus:ring-navy-600/20" />
          </div>
          <Select aria-label="Filter by role" value={role} onChange={(e) => setRole(e.target.value)} placeholder="All roles" options={roleOptions} />
        </div>
        {error ? <div className="p-4"><ErrorState error={error} onRetry={reload} /></div> : loading && !data ? <Spinner /> : data.length === 0 ? <EmptyState title="No users found" /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr><th className="px-5 py-2.5">User</th><th className="px-3 py-2.5">Role</th><th className="px-3 py-2.5">Department</th><th className="px-3 py-2.5">Status</th><th className="px-3 py-2.5">Created</th><th className="px-5 py-2.5 text-right">Actions</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.map((u) => (
                  <tr key={u.id} className={u.isActive ? "" : "bg-slate-50 text-slate-400"}>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <span className="grid h-8 w-8 place-items-center rounded-full bg-navy-800 text-xs font-bold text-white">{initials(u.name)}</span>
                        <div><p className="font-semibold text-navy-900">{u.name}{u.id === me.id && <span className="ml-1 text-xs font-normal text-slate-400">(you)</span>}</p><p className="text-xs text-slate-500">{u.email}{u.jobTitle && ` · ${u.jobTitle}`}</p></div>
                      </div>
                    </td>
                    <td className="px-3 py-3">{ROLES[u.role]}</td>
                    <td className="px-3 py-3">{u.department?.name || "—"}</td>
                    <td className="px-3 py-3">{u.isActive ? <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">Active</span> : <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-500 ring-1 ring-slate-200">Deactivated</span>}</td>
                    <td className="px-3 py-3">{fmtDate(u.createdAt)}</td>
                    <td className="whitespace-nowrap px-5 py-3 text-right">
                      <Button size="sm" variant="ghost" onClick={() => setModal({ open: true, user: u })} aria-label={`Edit ${u.name}`}><Pencil className="h-4 w-4" /></Button>
                      {u.id !== me.id && <Button size="sm" variant={u.isActive ? "danger" : "secondary"} onClick={() => toggle(u)}>{u.isActive ? "Deactivate" : "Activate"}</Button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <UserModal open={modal.open} user={modal.user} departments={departments} onClose={() => setModal({ open: false, user: null })} onSaved={() => { setModal({ open: false, user: null }); reload(); }} />
    </>
  );
}
