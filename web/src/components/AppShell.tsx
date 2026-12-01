import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import {
  Activity, ArrowLeftRight, BookOpen, Bot, CalendarDays, CircleUserRound,
  Gauge, Menu, WalletCards, X,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { Button } from "@/components/ui/button";
import { BrandMark } from "@/components/BrandMark";
import { ConflictCenter } from "@/components/ConflictCenter";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";
import { TutorialModal } from "@/components/TutorialModal";
import { useAuthSession } from "@/lib/auth-context";
import { useWorkspace } from "@/lib/workspace-context";
import { monthLabel } from "@/lib/money";
import { readStandaloneDisplayMode, subscribeToStandaloneDisplayMode } from "@/lib/pwa-display-mode";
import type { LucideIcon } from "lucide-react";

interface NavItem { label: string; path: string; icon: LucideIcon; description: string }
const navigation: NavItem[] = [
  { label: "Overview", path: "/overview", icon: Gauge, description: "Your month at a glance" },
  { label: "Transactions", path: "/transactions", icon: ArrowLeftRight, description: "Add and review records" },
  { label: "Budgets", path: "/budgets", icon: WalletCards, description: "Plan monthly limits" },
  { label: "Insights", path: "/insights", icon: Activity, description: "Patterns and estimates" },
  { label: "Ask Spendwise", path: "/assistant", icon: Bot, description: "Chat with your financial analysis assistant" },
  { label: "Account & Data", path: "/account", icon: CircleUserRound, description: "Device, sync, and backup" },
];
const pageMeta: Record<string, { title: string; note: string; eyebrow: string }> = {
  "/overview": { title: "Overview", note: "Your month, measured without the noise.", eyebrow: "FINANCIAL WORKSPACE" },
  "/transactions": { title: "Transactions", note: "Every entry, one clear line at a time.", eyebrow: "ACTIVITY REGISTER" },
  "/budgets": { title: "Budgets", note: "Planned limits alongside recorded spending.", eyebrow: "MONTHLY CONTROL" },
  "/insights": { title: "Insights", note: "Review signals, evidence, and what remains uncertain.", eyebrow: "PATTERNS & OUTLOOK" },
  "/assistant": { title: "Ask Spendwise", note: "Ask a question about your own saved records.", eyebrow: "YOUR FINANCIAL ASSISTANT" },
  "/account": { title: "Account & Data", note: "Your account, local device, and recovery options.", eyebrow: "PRIVACY & BACKUP" },
};

function SyncPill() {
  const workspace = useWorkspace();
  const count = workspace.pendingOperations.length;
  const state = workspace.offlineOnly || !workspace.online ? "offline"
    : workspace.syncStatus === "syncing" ? "syncing"
      : workspace.syncStatus === "error" ? "attention"
        : count ? "pending" : "current";
  const label = state === "offline" ? "Offline copy"
    : state === "syncing" ? "Syncing"
      : state === "attention" ? "Needs attention"
        : state === "pending" ? `${count} waiting`
          : "Up to date";
  return (
    <button className={`sync-pill sync-${state}`} type="button" onClick={() => void workspace.syncNow()} title={workspace.syncError ?? (workspace.lastSyncedAt ? `Last sync ${new Date(workspace.lastSyncedAt).toLocaleString()}` : "Sync status")}>
      <span className="sync-pulse" />{label}
    </button>
  );
}

function NavigationLink({ item, mode, featured = false, onNavigate }: {
  item: NavItem;
  mode: "top" | "bubble";
  featured?: boolean;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;
  const label = item.label;
  return (
    <NavLink
      className={({ isActive }) => `${mode === "top" ? "top-nav-link" : "bubble-nav-link"}${isActive ? " nav-link-active" : ""}${featured ? " bubble-nav-featured" : ""}`}
      to={item.path}
      aria-label={item.label}
      title={item.description}
      onClick={onNavigate}
    >
      <Icon size={mode === "top" ? 15 : 18} strokeWidth={1.8} />
      <span>{label}</span>
    </NavLink>
  );
}

function BubbleNavigation({ open, setOpen }: { open: boolean; setOpen: (open: boolean) => void }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const assistant = navigation.find((item) => item.path === "/assistant");
  const otherItems = navigation.filter((item) => item.path !== "/assistant");

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => containerRef.current?.querySelector<HTMLAnchorElement>(".bubble-nav-link")?.focus());
    const onPointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        toggleRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, setOpen]);

  return (
    <div className="bubble-navigation" ref={containerRef}>
      {open && (
        <section className="bubble-nav-panel" id="standalone-nav-panel" aria-label="Spendwise destinations">
          <div className="bubble-nav-heading"><span className="bubble-nav-mark"><i /><i /><i /></span><div><strong>Go to</strong><small>Choose a place in Spendwise</small></div></div>
          <nav className="bubble-nav-grid" aria-label="App destinations">
            {assistant && <NavigationLink item={assistant} mode="bubble" featured onNavigate={() => setOpen(false)} />}
            {otherItems.map((item) => <NavigationLink key={item.path} item={item} mode="bubble" onNavigate={() => setOpen(false)} />)}
          </nav>
        </section>
      )}
      <button
        ref={toggleRef}
        className={`bubble-nav-toggle${open ? " bubble-nav-toggle-open" : ""}`}
        type="button"
        aria-label={open ? "Close app navigation" : "Open app navigation"}
        aria-expanded={open}
        aria-controls="standalone-nav-panel"
        onClick={() => setOpen(!open)}
      >
        {open ? <X size={22} /> : <Menu size={22} />}
        <span className="sr-only">{open ? "Close navigation" : "Open navigation"}</span>
      </button>
    </div>
  );
}

export function AppShell({ children }: { children?: ReactNode }) {
  const workspace = useWorkspace();
  const auth = useAuthSession();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [installed, setInstalled] = useState(() => readStandaloneDisplayMode());
  const reducedMotion = useReducedMotion();
  const meta = pageMeta[location.pathname] ?? pageMeta["/overview"];
  const active = navigation.find((item) => item.path === location.pathname);
  const currentUser = auth.user ?? auth.offlineUser;
  const initials = (currentUser?.name || "S").trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "S";

  useEffect(() => subscribeToStandaloneDisplayMode(setInstalled), []);
  useEffect(() => setMenuOpen(false), [location.pathname]);
  useEffect(() => setMenuOpen(false), [installed]);

  return (
    <div className="workspace-layout" data-display-mode={installed ? "installed" : "browser"}>
      <div className="workspace-main">
        <header className="topbar">
          <div className="topbar-left">
            <Link to="/overview" className="topbar-brand" aria-label="Spendwise overview"><BrandMark compact /></Link>
            <div className="topbar-crumb"><span>Spendwise</span><span className="crumb-slash">/</span><strong>{active?.label ?? "Overview"}</strong></div>
          </div>
          {!installed && <nav className="browser-navigation" aria-label="Main navigation">{navigation.map((item) => <NavigationLink key={item.path} item={item} mode="top" />)}</nav>}
          <div className="topbar-actions">
            <Button type="button" variant="ghost" size="sm" onClick={() => setTutorialOpen(true)} title="Open quick tutorial" aria-label="Open quick tutorial"><BookOpen size={15} /></Button>
            <ThemeSwitcher compact />
            <label className="month-picker-wrap" title={`Selected month · ${monthLabel(workspace.period)}`}>
              <CalendarDays size={15} aria-hidden="true" />
              <input type="month" aria-label="Select reporting month" value={workspace.period} onChange={(event) => event.target.value && workspace.setPeriod(event.target.value)} />
            </label>
            <SyncPill />
            <Link to="/account" className="topbar-avatar" aria-label="Open account and data settings">{initials}</Link>
          </div>
        </header>

        {workspace.syncError && (
          <div className="sync-error-strip" role="status"><span>{workspace.syncError}</span><Button size="sm" variant="outline" onClick={() => void workspace.syncNow()}>Try sync again</Button></div>
        )}
        <ConflictCenter />

        {!workspace.ready ? (
          <div className="workspace-loading" role="status"><span className="loader-dots" /><span>Opening your private workspace…</span></div>
        ) : (
          <motion.main
            key={location.pathname}
            className="workspace-content"
            initial={reducedMotion ? false : { opacity: 0, y: 7 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
          >
            <div className="page-heading">
              <div><p className="eyebrow page-eyebrow">{meta.eyebrow}</p><h1>{meta.title}</h1><p className="page-heading-note">{meta.note}</p></div>
              <span className="page-heading-period">{monthLabel(workspace.period)}</span>
            </div>
            {children ?? <Outlet />}
          </motion.main>
        )}
      </div>
      <BubbleNavigation open={menuOpen} setOpen={setMenuOpen} />
      <TutorialModal open={tutorialOpen} onOpenChange={setTutorialOpen} />
    </div>
  );
}
