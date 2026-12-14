// App shell: sidebar navigation (by role) and the top bar with notifications and the user menu.
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Bell, BarChart3, ClipboardList, FilePlus2, FolderKanban, Inbox, LayoutDashboard, LogOut, Menu,
  PiggyBank, Users, X, CheckCheck,
} from "lucide-react";
import { useAuth } from "../lib/auth.jsx";
import { api } from "../lib/api.js";
import { initials, timeAgo } from "../lib/format.js";
import { ROLES } from "../../../shared/constants.js";

const NAV = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, roles: ["requester", "engineer", "admin"], end: true },
  { to: "/submit", label: "Submit opportunity", icon: FilePlus2, roles: ["requester", "engineer", "admin"] },
  { to: "/my-requests", label: "My requests", icon: Inbox, roles: ["requester"] },
  { to: "/opportunities", label: "Opportunities", icon: ClipboardList, roles: ["engineer", "admin"] },
  { to: "/projects", label: "Project tracking", icon: FolderKanban, roles: ["engineer", "admin"] },
  { to: "/benefits", label: "Benefits", icon: PiggyBank, roles: ["engineer", "admin"] },
  { to: "/reports", label: "Reports & analytics", icon: BarChart3, roles: ["engineer", "admin"] },
  { to: "/notifications", label: "Notifications", icon: Bell, roles: ["requester", "engineer", "admin"] },
  { to: "/admin/users", label: "Users & roles", icon: Users, roles: ["admin"] },
];

export function BrandMark({ light }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid h-9 w-9 place-items-center rounded-md bg-brand text-sm font-black text-white" aria-hidden="true">AF</span>
      <span className="leading-tight">
        <span className={`block text-sm font-bold ${light ? "text-white" : "text-navy-900"}`}>LSBU AI Foundry</span>
        <span className={`block text-[11px] ${light ? "text-navy-100/70" : "text-slate-500"}`}>Project Management System</span>
      </span>
    </div>
  );
}

function Sidebar({ open, onClose }) {
  const { user } = useAuth();
  const items = NAV.filter((n) => n.roles.includes(user.role));
  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-navy-950/50 lg:hidden" onClick={onClose} aria-hidden="true" />}
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-navy-900 text-navy-100 transition-transform lg:static lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
          <BrandMark light />
          <button className="rounded p-1 text-navy-100 hover:bg-white/10 lg:hidden" onClick={onClose} aria-label="Close menu"><X className="h-5 w-5" /></button>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto p-3" aria-label="Main navigation">
          {items.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} onClick={onClose}
              className={({ isActive }) => `flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors ${isActive ? "bg-white/10 text-white shadow-[inset_3px_0_0_var(--color-brand)]" : "text-navy-100/80 hover:bg-white/5 hover:text-white"}`}>
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" /> {label}
            </NavLink>
          ))}
        </nav>
        <p className="border-t border-white/10 p-4 text-[11px] leading-snug text-navy-100/60">Coursework prototype. Fictional test data only.</p>
      </aside>
    </>
  );
}

function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState({ items: [], unread: 0 });
  const box = useRef(null);
  const navigate = useNavigate();

  const load = useCallback(() => api.get("/notifications?limit=8").then(setData).catch(() => {}), []);
  useEffect(() => {
    load();
    const timer = setInterval(load, 30000); // check for new notifications every 30 seconds
    window.addEventListener("notifications:changed", load);
    return () => { clearInterval(timer); window.removeEventListener("notifications:changed", load); };
  }, [load]);
  useEffect(() => {
    const close = (e) => box.current && !box.current.contains(e.target) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  async function openItem(n) {
    if (!n.isRead) await api.patch(`/notifications/${n.id}/read`).catch(() => {});
    setOpen(false);
    load();
    if (n.link) navigate(n.link);
  }
  async function readAll() { await api.post("/notifications/read-all"); load(); }

  return (
    <div className="relative" ref={box}>
      <button onClick={() => { setOpen(!open); if (!open) load(); }} className="relative rounded-full p-2 text-navy-800 hover:bg-navy-50"
        aria-label={`Notifications, ${data.unread} unread`} aria-expanded={open}>
        <Bell className="h-5 w-5" />
        {data.unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-[11px] font-bold text-white">{data.unread > 99 ? "99+" : data.unread}</span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl sm:w-96">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
            <p className="text-sm font-semibold text-navy-900">Notifications</p>
            {data.unread > 0 && <button onClick={readAll} className="flex items-center gap-1 text-xs font-semibold text-navy-600 hover:underline"><CheckCheck className="h-3.5 w-3.5" /> Mark all read</button>}
          </div>
          <ul className="max-h-96 overflow-y-auto">
            {data.items.length === 0 && <li className="px-4 py-8 text-center text-sm text-slate-500">You're all caught up.</li>}
            {data.items.map((n) => (
              <li key={n.id}>
                <button onClick={() => openItem(n)} className={`flex w-full gap-3 px-4 py-3 text-left hover:bg-slate-50 ${n.isRead ? "" : "bg-navy-50"}`}>
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.isRead ? "bg-transparent" : "bg-brand"}`} aria-hidden="true" />
                  <span>
                    <span className="block text-sm text-slate-700">{n.message}</span>
                    <span className="text-xs text-slate-400">{timeAgo(n.createdAt)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <Link to="/notifications" onClick={() => setOpen(false)} className="block border-t border-slate-100 px-4 py-2.5 text-center text-sm font-semibold text-navy-700 hover:bg-slate-50">View all notifications</Link>
        </div>
      )}
    </div>
  );
}

function UserMenu() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  return (
    <div className="flex items-center gap-3">
      <div className="hidden text-right sm:block">
        <p className="text-sm font-semibold leading-tight text-navy-900">{user.name}</p>
        <p className="text-xs text-slate-500">{ROLES[user.role]}</p>
      </div>
      <span className="grid h-9 w-9 place-items-center rounded-full bg-navy-800 text-xs font-bold text-white" aria-hidden="true">{initials(user.name)}</span>
      <button onClick={() => { logout(); navigate("/login"); }} className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100" aria-label="Sign out">
        <LogOut className="h-4 w-4" /> <span className="hidden md:inline">Sign out</span>
      </button>
    </div>
  );
}

export default function Layout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [location.pathname]);

  return (
    <div className="flex min-h-screen">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2">Skip to content</a>
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 sm:px-6">
          <button className="rounded p-2 text-navy-800 hover:bg-navy-50 lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></button>
          <div className="hidden text-sm text-slate-500 lg:block">Digital Front Door &middot; AI, automation and digital improvement</div>
          <div className="flex items-center gap-2 sm:gap-4">
            <NotificationBell />
            <UserMenu />
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
