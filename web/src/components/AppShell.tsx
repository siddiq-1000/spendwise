import { useState, type ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import {
  Activity, ArrowLeftRight, Bot, CalendarDays, ChevronDown, CircleUserRound,
  CreditCard, Gauge, MoreHorizontal, ShieldCheck, Sparkles, WalletCards,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { BrandMark } from "@/components/BrandMark";
import { ConflictCenter } from "@/components/ConflictCenter";
import { useAuthSession } from "@/lib/auth-context";
import { useWorkspace } from "@/lib/workspace-context";
import { monthLabel } from "@/lib/money";
import type { LucideIcon } from "lucide-react";

interface NavItem { label: string; path: string; icon: LucideIcon; description: string }
const navigation: NavItem[] = [
  { label: "Overview", path: "/overview", icon: Gauge, description: "Monthly command center" },
  { label: "Transactions", path: "/transactions", icon: ArrowLeftRight, description: "Personal ledger" },
  { label: "Budgets", path: "/budgets", icon: WalletCards, description: "Planned limits" },
  { label: "Insights", path: "/insights", icon: Activity, description: "Patterns and outlook" },
  { label: "Assistant", path: "/assistant", icon: Bot, description: "Grounded analysis" },
  { label: "Account & Data", path: "/account", icon: CircleUserRound, description: "Backup and device" },
];
const pageMeta: Record<string, { title: string; note: string; eyebrow: string }> = {
  "/overview": { title: "Overview", note: "Your month, measured without the noise.", eyebrow: "FINANCIAL WORKSPACE" },
  "/transactions": { title: "Transactions", note: "Every entry, one clear line at a time.", eyebrow: "ACTIVITY REGISTER" },
  "/budgets": { title: "Budgets", note: "Planned limits alongside recorded spending.", eyebrow: "MONTHLY CONTROL" },
  "/insights": { title: "Insights", note: "Review signals, evidence, and what remains uncertain.", eyebrow: "PATTERNS & OUTLOOK" },
  "/assistant": { title: "Assistant", note: "Ask a specific question about your own records.", eyebrow: "ANALYSIS DESK" },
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

function NavigationLink({ item, mobile = false }: { item: NavItem; mobile?: boolean }) {
  const Icon = item.icon;
  return (
    <NavLink className={({ isActive }) => `nav-link${isActive ? " nav-link-active" : ""}${mobile ? " nav-link-mobile" : ""}`} to={item.path} aria-label={item.label} title={item.description}>
      <Icon size={18} strokeWidth={1.7} /><span>{mobile ? item.label.replace("Transactions", "Ledger").replace("Budgets", "Plan") : item.label}</span>
      {!mobile && <span className="nav-active-mark" />}
    </NavLink>
  );
}

function MobileMore({ open, setOpen }: { open: boolean; setOpen: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="mobile-more-sheet">
        <DialogHeader><DialogTitle>More in Spendwise</DialogTitle></DialogHeader>
        <nav className="mobile-more-links">
          {navigation.slice(4).map((item) => <NavigationLink key={item.path} item={item} />)}
        </nav>
      </DialogContent>
    </Dialog>
  );
}

export function AppShell({ children }: { children?: ReactNode }) {
  const workspace = useWorkspace();
  const auth = useAuthSession();
  const location = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const reducedMotion = useReducedMotion();
  const meta = pageMeta[location.pathname] ?? pageMeta["/overview"];
  const active = navigation.find((item) => item.path === location.pathname);
  const mobilePrimary = navigation.slice(0, 4);
  const currentUser = auth.user ?? auth.offlineUser;
  const initials = (currentUser?.name || "S").trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "S";

  return (
    <div className="workspace-layout">
      <aside className="sidebar">
        <Link to="/overview" className="sidebar-brand"><BrandMark /></Link>
        <div className="sidebar-section-label">WORKSPACE</div>
        <nav className="sidebar-nav" aria-label="Main navigation">
          {navigation.map((item) => <NavigationLink key={item.path} item={item} />)}
        </nav>
        <div className="sidebar-spacer" />
        <div className="sidebar-assurance"><ShieldCheck size={15} /><span>Account-scoped<br />personal records</span></div>
        <Link className="sidebar-profile" to="/account">
          <span className="avatar-mark">{initials}</span>
          <span className="sidebar-profile-copy"><strong>{currentUser?.name || "Your account"}</strong><small>{workspace.offlineOnly ? "Offline on this device" : "Private workspace"}</small></span>
          <ChevronDown size={14} />
        </Link>
      </aside>

      <div className="workspace-main">
        <header className="topbar">
          <div className="topbar-left">
            <span className="mobile-brand"><BrandMark compact /></span>
            <div className="topbar-crumb"><span>Spendwise</span><span className="crumb-slash">/</span><strong>{active?.label ?? "Overview"}</strong></div>
          </div>
          <div className="topbar-actions">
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

      <nav className="mobile-nav" aria-label="Mobile navigation">
        {mobilePrimary.map((item) => <NavigationLink key={item.path} item={item} mobile />)}
        <button className={`nav-link nav-link-mobile${location.pathname === "/assistant" || location.pathname === "/account" ? " nav-link-active" : ""}`} type="button" onClick={() => setMoreOpen(true)}>
          <MoreHorizontal size={19} strokeWidth={1.8} /><span>More</span>
        </button>
      </nav>
      <MobileMore open={moreOpen} setOpen={setMoreOpen} />
    </div>
  );
}
