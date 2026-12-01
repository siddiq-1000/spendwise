import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "@/lib/auth-context";
import { ThemeProvider } from "@/lib/theme-context";

const PrivateAccessGate = lazy(() => import("@/components/PrivateAccessGate").then((module) => ({ default: module.PrivateAccessGate })));
const LandingPage = lazy(() => import("@/pages/LandingPage").then((module) => ({ default: module.LandingPage })));
const OverviewPage = lazy(() => import("@/pages/OverviewPage").then((module) => ({ default: module.OverviewPage })));
const TransactionsPage = lazy(() => import("@/pages/TransactionsPage").then((module) => ({ default: module.TransactionsPage })));
const BudgetsPage = lazy(() => import("@/pages/BudgetsPage").then((module) => ({ default: module.BudgetsPage })));
const InsightsPage = lazy(() => import("@/pages/InsightsPage").then((module) => ({ default: module.InsightsPage })));
const AssistantPage = lazy(() => import("@/pages/AssistantPage").then((module) => ({ default: module.AssistantPage })));
const AccountPage = lazy(() => import("@/pages/AccountPage").then((module) => ({ default: module.AccountPage })));

function RouteLoader() {
  return <div className="private-loader" role="status" aria-live="polite"><span className="loader-dots" /><span>Opening Spendwise…</span></div>;
}

function RouteTree() {
  return (
    <Suspense fallback={<RouteLoader />}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route element={<PrivateAccessGate />}>
          <Route path="/overview" element={<OverviewPage />} />
          <Route path="/transactions" element={<TransactionsPage />} />
          <Route path="/budgets" element={<BudgetsPage />} />
          <Route path="/insights" element={<InsightsPage />} />
          <Route path="/assistant" element={<AssistantPage />} />
          <Route path="/account" element={<AccountPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

export function App() {
  return <ThemeProvider><AuthProvider><RouteTree /></AuthProvider></ThemeProvider>;
}
