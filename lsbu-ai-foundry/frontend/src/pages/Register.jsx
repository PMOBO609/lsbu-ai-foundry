import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth.jsx";
import { api } from "../lib/api.js";
import { Button, Input, Select } from "../components/ui.jsx";
import { AuthShell } from "./Login.jsx";

export default function Register() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [departments, setDepartments] = useState([]);
  const [form, setForm] = useState({ name: "", email: "", jobTitle: "", departmentId: "", password: "", confirm: "" });
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { api.get("/departments").then(setDepartments).catch(() => {}); }, []);
  if (user) return <Navigate to="/" replace />;

  const set = (k) => (e) => { setForm({ ...form, [k]: e.target.value }); setErrors({ ...errors, [k]: undefined }); };

  async function submit(e) {
    e.preventDefault();
    const errs = {};
    if (form.name.trim().length < 2) errs.name = "Enter your full name.";
    if (!/^\S+@\S+\.\S+$/.test(form.email)) errs.email = "Enter a valid email address.";
    if (!form.departmentId) errs.departmentId = "Choose your department.";
    if (form.password.length < 8 || !/[A-Za-z]/.test(form.password) || !/[0-9]/.test(form.password)) errs.password = "At least 8 characters, with a letter and a number.";
    if (form.confirm !== form.password) errs.confirm = "Passwords don't match.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    setMessage("");
    try {
      const { confirm, ...data } = form;
      void confirm;
      await register(data);
      navigate("/", { replace: true });
    } catch (err) {
      setMessage(err.message);
      setErrors(err.fields || {});
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title="Create a staff account" subtitle="Staff accounts can submit and track opportunities. AI Foundry team accounts are set up by an administrator.">
      <form onSubmit={submit} noValidate className="space-y-4">
        {message && <div role="alert" className="rounded-md border border-brand/30 bg-brand-50 px-3 py-2 text-sm font-medium text-brand-dark">{message}</div>}
        <Input label="Full name" required value={form.name} onChange={set("name")} error={errors.name} autoComplete="name" />
        <Input label="Work email" type="email" required value={form.email} onChange={set("email")} error={errors.email} autoComplete="email" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Department" required value={form.departmentId} onChange={set("departmentId")} error={errors.departmentId}
            placeholder="Choose…" options={departments.map((d) => ({ value: d.id, label: d.name }))} />
          <Input label="Job title" value={form.jobTitle} onChange={set("jobTitle")} error={errors.jobTitle} />
        </div>
        <Input label="Password" type="password" required value={form.password} onChange={set("password")} error={errors.password} hint="At least 8 characters, with a letter and a number." autoComplete="new-password" />
        <Input label="Confirm password" type="password" required value={form.confirm} onChange={set("confirm")} error={errors.confirm} autoComplete="new-password" />
        <Button type="submit" className="w-full" size="lg" loading={busy}>Create account</Button>
      </form>
      <p className="mt-4 text-sm text-slate-600">Already have an account? <Link to="/login" className="font-semibold text-navy-700 hover:underline">Sign in</Link></p>
    </AuthShell>
  );
}
