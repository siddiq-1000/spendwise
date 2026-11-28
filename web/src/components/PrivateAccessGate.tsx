import { Link, Outlet } from "react-router-dom";
import { ArrowRight, LockKeyhole, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuthSession } from "@/lib/auth-context";
import { WorkspaceProvider } from "@/lib/workspace-context";
import { BrandMark } from "@/components/BrandMark";
import { AppShell } from "@/components/AppShell";

function FullPageLoader() {
  return <div className="private-loader" role="status" aria-live="polite"><span className="loader-dots" /><span>Checking your workspace…</span></div>;
}

function PrivateAccessContent() {
  const auth = useAuthSession();
  if (auth.status === "checking") return <FullPageLoader />;
  if (auth.user || auth.offlineUser) {
    return <WorkspaceProvider><AppShell><Outlet /></AppShell></WorkspaceProvider>;
  }
  return (
    <main className="access-screen">
      <Link to="/" className="access-brand"><BrandMark /></Link>
      <section className="access-card">
        <span className="access-icon"><LockKeyhole size={22} /></span>
        <p className="eyebrow">PRIVATE WORKSPACE</p>
        <h1>Sign in to see your numbers.</h1>
        <p className="body-muted">Spendwise only shows your account’s records after the server verifies your identity.</p>
        <Button className="primary-cta access-cta" disabled={auth.loginBusy} onClick={() => void auth.signIn()}>
          {auth.loginBusy ? "Connecting…" : "Sign in securely"}<ArrowRight size={17} />
        </Button>
        {auth.loginError && <p className="inline-error" role="alert">{auth.loginError}</p>}
        {auth.offlineAvailable && (
          <div className="offline-unlock">
            <div className="offline-unlock-copy"><WifiOff size={16} /><span><strong>Previously saved on this device</strong><small>Local browser data is not encrypted. Anyone with access to this device may be able to view it.</small></span></div>
            <Button variant="outline" onClick={auth.continueOffline}>Continue offline on this device</Button>
          </div>
        )}
        <p className="access-footnote">No bank connection. No money movement. Just records you choose to enter.</p>
      </section>
    </main>
  );
}

export function PrivateAccessGate() {
  return <TooltipProvider><PrivateAccessContent /></TooltipProvider>;
}
