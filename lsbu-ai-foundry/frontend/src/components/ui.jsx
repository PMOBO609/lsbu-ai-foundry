// Reusable UI pieces: buttons, cards, form fields, badges, states, modal, toasts.
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Inbox, Loader2, X } from "lucide-react";

const cx = (...c) => c.filter(Boolean).join(" ");

export function Button({ variant = "primary", size = "md", className, loading, children, ...props }) {
  const styles = {
    primary: "bg-brand text-white hover:bg-brand-dark shadow-sm",
    navy: "bg-navy-900 text-white hover:bg-navy-800 shadow-sm",
    secondary: "bg-white text-navy-900 border border-slate-300 hover:bg-slate-50",
    ghost: "text-navy-800 hover:bg-navy-50",
    danger: "bg-white text-brand border border-brand/40 hover:bg-brand-50",
  };
  const sizes = { sm: "h-8 px-3 text-sm", md: "h-10 px-4 text-sm", lg: "h-11 px-5 text-base" };
  return (
    <button
      className={cx("inline-flex items-center justify-center gap-2 rounded-md font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed", styles[variant], sizes[size], className)}
      disabled={loading || props.disabled}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

export function Card({ title, action, className, children, padded = true }) {
  return (
    <section className={cx("rounded-lg border border-slate-200 bg-white shadow-sm", className)}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3">
          {title && <h2 className="text-sm font-semibold text-navy-900">{title}</h2>}
          {action}
        </header>
      )}
      <div className={padded ? "p-5" : ""}>{children}</div>
    </section>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-navy-900">{title}</h1>
        {subtitle && <p className="mt-1 max-w-3xl text-sm text-slate-600">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

// ---------- form fields (label + input + error, all linked for screen readers) ----------
function useFieldIds(id) {
  const auto = useId();
  const fieldId = id || auto;
  return { fieldId, errorId: `${fieldId}-error`, hintId: `${fieldId}-hint` };
}
const inputClass = (error) =>
  cx("w-full rounded-md border bg-white px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2",
    error ? "border-brand focus:ring-brand/30" : "border-slate-300 focus:border-navy-600 focus:ring-navy-600/20");

function FieldShell({ label, required, hint, error, fieldId, errorId, hintId, children, className }) {
  return (
    <div className={className}>
      {label && (
        <label htmlFor={fieldId} className="mb-1 block text-sm font-medium text-slate-700">
          {label} {required && <span className="text-brand" aria-hidden="true">*</span>}
        </label>
      )}
      {children}
      {hint && !error && <p id={hintId} className="mt-1 text-xs text-slate-500">{hint}</p>}
      {error && <p id={errorId} className="mt-1 text-xs font-medium text-brand" role="alert">{error}</p>}
    </div>
  );
}

export function Input({ label, error, hint, required, className, id, ...props }) {
  const ids = useFieldIds(id);
  return (
    <FieldShell {...{ label, required, hint, error, className, ...ids }}>
      <input id={ids.fieldId} className={inputClass(error)} aria-invalid={!!error} aria-required={required}
        aria-describedby={error ? ids.errorId : hint ? ids.hintId : undefined} {...props} />
    </FieldShell>
  );
}

export function Textarea({ label, error, hint, required, className, id, rows = 4, ...props }) {
  const ids = useFieldIds(id);
  return (
    <FieldShell {...{ label, required, hint, error, className, ...ids }}>
      <textarea id={ids.fieldId} rows={rows} className={inputClass(error)} aria-invalid={!!error} aria-required={required}
        aria-describedby={error ? ids.errorId : hint ? ids.hintId : undefined} {...props} />
    </FieldShell>
  );
}

export function Select({ label, error, hint, required, className, id, options = [], placeholder, ...props }) {
  const ids = useFieldIds(id);
  return (
    <FieldShell {...{ label, required, hint, error, className, ...ids }}>
      <select id={ids.fieldId} className={inputClass(error)} aria-invalid={!!error} aria-required={required}
        aria-describedby={error ? ids.errorId : hint ? ids.hintId : undefined} {...props}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (typeof o === "string"
          ? <option key={o} value={o}>{o}</option>
          : <option key={o.value} value={o.value}>{o.label}</option>))}
      </select>
    </FieldShell>
  );
}

// ---------- badges ----------
const STATUS_STYLES = {
  Submitted: "bg-slate-100 text-slate-700 ring-slate-300",
  "Under Review": "bg-amber-50 text-amber-800 ring-amber-300",
  "Awaiting Information": "bg-orange-50 text-orange-800 ring-orange-300",
  Approved: "bg-sky-50 text-sky-800 ring-sky-300",
  Rejected: "bg-brand-50 text-brand-dark ring-brand/30",
  "In Progress": "bg-navy-100 text-navy-800 ring-navy-600/30",
  "On Hold": "bg-zinc-100 text-zinc-700 ring-zinc-300",
  Completed: "bg-emerald-50 text-emerald-800 ring-emerald-300",
  Planning: "bg-indigo-50 text-indigo-800 ring-indigo-300",
  Testing: "bg-violet-50 text-violet-800 ring-violet-300",
  "To do": "bg-slate-100 text-slate-700 ring-slate-300",
  "In progress": "bg-navy-100 text-navy-800 ring-navy-600/30",
  Done: "bg-emerald-50 text-emerald-800 ring-emerald-300",
};
export function StatusBadge({ status }) {
  return <span className={cx("inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset", STATUS_STYLES[status] || STATUS_STYLES.Submitted)}>{status}</span>;
}

const PRIORITY_STYLES = { Low: "text-slate-600", Medium: "text-amber-700", High: "text-brand", Critical: "text-white bg-brand px-2 rounded" };
export function PriorityBadge({ priority }) {
  return <span className={cx("whitespace-nowrap text-xs font-bold uppercase tracking-wide", PRIORITY_STYLES[priority])}>{priority}</span>;
}

export function ScoreBadge({ score }) {
  if (score == null) return <span className="text-xs text-slate-400">Not assessed</span>;
  const tone = score >= 70 ? "bg-navy-900 text-white" : score >= 45 ? "bg-navy-100 text-navy-800" : "bg-slate-100 text-slate-600";
  return <span className={cx("inline-flex min-w-10 justify-center rounded px-2 py-0.5 text-xs font-bold tabular-nums", tone)}>{score}</span>;
}

// ---------- states ----------
export function Spinner({ label = "Loading…" }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-slate-500" role="status">
      <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> <span className="text-sm">{label}</span>
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-brand/30 bg-brand-50 px-6 py-10 text-center" role="alert">
      <AlertTriangle className="h-6 w-6 text-brand" aria-hidden="true" />
      <p className="text-sm font-medium text-brand-dark">{error?.message || "Something went wrong."}</p>
      {onRetry && <Button variant="secondary" size="sm" onClick={onRetry}>Try again</Button>}
    </div>
  );
}

export function EmptyState({ title = "Nothing here yet", message, action }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <Inbox className="h-8 w-8 text-slate-300" aria-hidden="true" />
      <p className="font-semibold text-slate-700">{title}</p>
      {message && <p className="max-w-md text-sm text-slate-500">{message}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function StatCard({ label, value, sub, icon: Icon, tone = "navy" }) {
  const tones = { navy: "bg-navy-100 text-navy-800", red: "bg-brand-50 text-brand", green: "bg-emerald-50 text-emerald-700", amber: "bg-amber-50 text-amber-700", slate: "bg-slate-100 text-slate-600" };
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
        {Icon && <span className={cx("rounded-md p-1.5", tones[tone])}><Icon className="h-4 w-4" aria-hidden="true" /></span>}
      </div>
      <p className="mt-2 text-2xl font-bold tabular-nums text-navy-900">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

// ---------- modal ----------
export function Modal({ open, title, onClose, children, footer, wide }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    ref.current?.querySelector("input, select, textarea, button")?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-navy-950/50 p-4 pt-[8vh]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} className={cx("w-full rounded-lg bg-white shadow-xl", wide ? "max-w-2xl" : "max-w-lg")}>
        <header className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
          <h2 className="font-semibold text-navy-900">{title}</h2>
          <button onClick={onClose} className="rounded p-1 text-slate-500 hover:bg-slate-100" aria-label="Close"><X className="h-5 w-5" /></button>
        </header>
        <div className="p-5">{children}</div>
        {footer && <footer className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3">{footer}</footer>}
      </div>
    </div>
  );
}

// ---------- toasts ----------
const ToastContext = createContext(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const toast = useCallback((message, type = "success") => {
    const id = Math.random();
    setToasts((t) => [...t, { id, message, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);
  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="fixed bottom-4 right-4 z-[60] flex w-80 flex-col gap-2" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} role="status" className={cx("flex items-start gap-2 rounded-md border-l-4 bg-white px-4 py-3 text-sm shadow-lg", t.type === "error" ? "border-brand" : "border-emerald-600")}>
            {t.type === "error" ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-brand" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />}
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function Tabs({ tabs, active, onChange }) {
  return (
    <div role="tablist" className="mb-5 flex gap-1 overflow-x-auto border-b border-slate-200">
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={active === t.id} onClick={() => onChange(t.id)}
          className={cx("-mb-px whitespace-nowrap border-b-2 px-4 py-2 text-sm font-semibold", active === t.id ? "border-brand text-navy-900" : "border-transparent text-slate-500 hover:text-navy-800")}>
          {t.label}
        </button>
      ))}
    </div>
  );
}
