import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Eye, EyeOff, LogIn } from "lucide-react";
import { useAuth } from "../lib/auth.jsx";
import { Button, Input, useToast } from "../components/ui.jsx";
import { BrandMark } from "../components/Layout.jsx";

// demo accounts so the coursework demo is quick to run (all fictional / test-only)
const DEMO = [
  ["Admin (DPM)", "muzahidur@aifoundry.test"],
  ["Engineer", "muhtasib@aifoundry.test"],
  ["Staff requester", "abir@aifoundry.test"],
];

export function AuthShell({ children, title, subtitle }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-navy-900 p-10 text-white lg:flex">
        <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brand/20" aria-hidden="true" />
        <div className="absolute -bottom-32 -left-20 h-80 w-80 rounded-full bg-navy-700/60" aria-hidden="true" />
        <div className="relative"><BrandMark light /></div>
        <div className="relative max-w-md">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-brand">Digital Front Door</p>
          <h1 className="text-4xl font-bold leading-tight">One place to propose, prioritise and deliver AI and automation at the university.</h1>
          <p className="mt-4 text-navy-100/80">Submit an idea, follow its progress, and see the hours and money it saves.</p>
          <ol className="mt-8 grid grid-cols-3 gap-3 text-sm">
            {["Discover", "Deliver", "Measure"].map((s, i) => (
              <li key={s} className="rounded-md border border-white/15 bg-white/5 px-3 py-2"><span className="block text-xs text-brand">0{i + 1}</span>{s}</li>
            ))}
          </ol>
        </div>
        <p className="relative text-xs text-navy-100/60">Coursework prototype for LSBU AI Foundry. Uses fictional data only.</p>
      </div>
      <div className="flex items-center justify-center bg-white p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:hidden"><BrandMark /></div>
          <h2 className="text-2xl font-bold text-navy-900">{title}</h2>
          {subtitle && <p className="mt-1 text-sm text-slate-600">{subtitle}</p>}
          <div className="mt-6">{children}</div>
        </div>
      </div>
    </div>
  );
}

export default function Login() {
  const toast = useToast();
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState({});
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  if (user) return <Navigate to="/" replace />;

  async function submit(e) {
    e.preventDefault();
    const errs = {};
    if (!/^\S+@\S+\.\S+$/.test(form.email)) errs.email = "Enter a valid email address.";
    if (!form.password) errs.password = "Enter your password.";
    setErrors(errs);
    setMessage("");
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await login(form.email, form.password);
      navigate("/", { replace: true }); // every role starts on its own dashboard
    } catch (err) {
      setMessage(err.message);
      setErrors(err.fields || {});
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title="Sign in" subtitle="Use your AI Foundry account. In the live service this would be university single sign-on.">
      <form onSubmit={submit} noValidate className="space-y-4">
        {message && <div role="alert" className="rounded-md border border-brand/30 bg-brand-50 px-3 py-2 text-sm font-medium text-brand-dark">{message}</div>}
        <Input label="Email address" type="email" autoComplete="username" required value={form.email} error={errors.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <div className="relative">
          <Input label="Password" type={show ? "text" : "password"} autoComplete="current-password" required value={form.password} error={errors.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <button type="button" onClick={() => setShow(!show)} className="absolute right-2 top-7 rounded p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}>
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        <Button type="submit" className="w-full" size="lg" loading={busy}><LogIn className="h-4 w-4" /> Sign in</Button>
      </form>
      <p className="mt-4 text-sm text-slate-600">New member of staff? <Link to="/register" className="font-semibold text-navy-700 hover:underline">Create an account</Link></p>

      <div className="mt-8 rounded-lg border border-slate-200 bg-slate-50 p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Demo accounts (password: Password1!)</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {DEMO.map(([label, email]) => (
            <button key={email} type="button" onClick={() => setForm({ email, password: "Password1!" })}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-navy-800 hover:border-navy-600">{label}</button>
          ))}
        </div>
        {import.meta.env.MODE === "prototype" && (
          <p className="mt-3 text-xs text-slate-500">
            Prototype: changes are saved in this browser only.{" "}
            <button type="button" className="font-semibold text-navy-700 underline" onClick={async () => {
              const { resetPrototypeData } = await import("../demo/demoServer.js");
              resetPrototypeData(); toast("Demo data has been reset.");
            }}>Reset demo data</button>
          </p>
        )}
      </div>
    </AuthShell>
  );
}
