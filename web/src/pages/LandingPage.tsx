import { Link } from "react-router-dom";
import { ArrowDownRight, ArrowRight, ArrowUpRight, Cloud, ShieldCheck, Smartphone } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { Button } from "@/components/ui/button";
import { BrandMark } from "@/components/BrandMark";
import { InstallPwaButton } from "@/components/InstallPwaButton";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";
import { useAuthSession } from "@/lib/auth-context";
import { formatPaise } from "@/lib/money";

// Fixed fictional November illustration; never fetched from a private account.
const sampleIncomePaise = 6_500_000;
const sampleExpensesPaise = 2_846_900;
const sampleBudgetPaise = 3_600_000;

export function LandingPage() {
  const auth = useAuthSession();
  const reducedMotion = useReducedMotion();
  const hasWorkspace = Boolean(auth.user || auth.offlineUser);
  return (
    <main className="landing-page">
      <header className="landing-header wrap-wide">
        <Link to="/" aria-label="Spendwise home"><BrandMark /></Link>
        <div className="landing-header-actions">
          <span className="landing-header-note"><span className="status-dot" /> YOUR MONEY, IN FOCUS</span>
          <ThemeSwitcher />
          {hasWorkspace
            ? <Link to="/overview"><Button variant="outline">Open your workspace<ArrowRight size={15} /></Button></Link>
            : <Button variant="ghost" onClick={() => void auth.signIn()} disabled={auth.loginBusy}>{auth.loginBusy ? "Connecting…" : "Sign in"}</Button>}
        </div>
      </header>

      <section className="landing-hero wrap-wide">
        <motion.div
          className="hero-copy"
          initial={reducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: "easeOut" }}
        >
          <p className="eyebrow"><span className="eyebrow-rule" /> A calmer kind of money workspace</p>
          <h1 className="hero-title">Make room for<br /><span>what matters.</span></h1>
          <p className="hero-description">A thoughtful place for the everyday decisions behind your money. See what came in, what went out, and what you want to do next.</p>
          <div className="hero-actions">
            {hasWorkspace
              ? <Link to="/overview"><Button className="primary-cta">Open your overview<ArrowRight size={17} /></Button></Link>
              : <Button className="primary-cta" disabled={auth.loginBusy} onClick={() => void auth.signIn()}>{auth.loginBusy ? "Connecting…" : "Sign in to your workspace"}<ArrowRight size={17} /></Button>}
            <a className="text-link" href="#how-it-works">A little more about it <ArrowDownRight size={15} /></a>
          </div>
          {auth.loginError && <p className="inline-error" role="alert">{auth.loginError}</p>}
          {auth.offlineAvailable && !hasWorkspace && (
            <button className="offline-landing-link" type="button" onClick={auth.continueOffline}><span className="status-dot status-dot-muted" /> Continue offline on this device</button>
          )}
          <div className="hero-assurance"><ShieldCheck size={15} /><span>Your records stay in your account. No bank connection or money transfers.</span></div>
        </motion.div>

        <motion.div
          className="hero-preview-wrap"
          initial={reducedMotion ? false : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.08, ease: "easeOut" }}
        >
          <div className="preview-card">
            <div className="preview-topline"><span className="preview-indicator"><i /> ILLUSTRATIVE UI PREVIEW</span><span className="preview-period">SAMPLE · NOV 2026</span></div>
            <div className="preview-mainrow"><div><span className="preview-label">SAMPLE EXPENSES · SPENT</span><strong className="preview-total">{formatPaise(sampleExpensesPaise, true)}</strong><span className="preview-trend"><ArrowDownRight size={14} /><small>Fictional November records, not your account</small></span></div><span className="preview-mark">S<span>·</span></span></div>
            <div className="preview-kpis" aria-label="Fictional earned, net flow and budget remaining">
              <div><small>EARNED · INCOME</small><strong>{formatPaise(sampleIncomePaise, true)}</strong></div>
              <div><small>NET FLOW</small><strong>{formatPaise(sampleIncomePaise - sampleExpensesPaise, true)}</strong></div>
              <div><small>BUDGET LEFT</small><strong>{formatPaise(sampleBudgetPaise - sampleExpensesPaise, true)}</strong></div>
            </div>
            <p className="preview-balance-note">Net flow = income − expenses. Not a bank balance.</p>
            <div className="preview-chart" role="img" aria-label="Illustrative, fictional chart showing sample expense and income trends">
              <div className="preview-chart-grid"><span /><span /><span /><span /></div>
              <svg viewBox="0 0 500 162" preserveAspectRatio="none" aria-hidden="true">
                <defs><linearGradient id="previewArea" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#347ca4" stopOpacity=".2" /><stop offset="1" stopColor="#347ca4" stopOpacity="0" /></linearGradient></defs>
                <path d="M0 116 C35 112 44 97 77 105 S120 80 155 91 S205 47 240 67 S286 94 317 72 S366 45 397 61 S448 25 500 33 L500 162 L0 162Z" fill="url(#previewArea)" />
                <path d="M0 116 C35 112 44 97 77 105 S120 80 155 91 S205 47 240 67 S286 94 317 72 S366 45 397 61 S448 25 500 33" fill="none" stroke="#347ca4" strokeWidth="2.5" />
                <path d="M0 138 C40 128 56 145 94 129 S147 120 185 133 S231 112 271 120 S318 137 357 113 S411 103 448 116 S474 95 500 100" fill="none" stroke="#e7924c" strokeWidth="2" strokeDasharray="4 5" />
              </svg>
              <div className="preview-chart-labels"><span>JUN</span><span>JUL</span><span>AUG</span><span>SEP</span><span>OCT</span><span>NOV</span></div>
            </div>
            <div className="preview-chart-legend"><span><i className="blue-dot" /> Expenses</span><span><i className="orange-dot" /> Income</span><span className="preview-watermark">FICTIONAL EXAMPLE</span></div>
            <div className="preview-divider" />
            <div className="preview-foot"><div className="preview-mini-label">A MONTH WITH MORE CLARITY</div><div className="preview-activity"><span className="activity-glyph"><ArrowUpRight size={14} /></span><span>Food &amp; groceries<small>Sample entry · 03 Nov</small></span><strong>₹4,160</strong></div><div className="preview-activity"><span className="activity-glyph activity-glyph-orange"><ArrowDownRight size={14} /></span><span>Monthly pay<small>Sample entry · 01 Nov</small></span><strong>{formatPaise(sampleIncomePaise, true)}</strong></div></div>
            <div className="preview-privacy"><ShieldCheck size={14} /> No account figures shown here</div>
          </div>
          <span className="preview-orbit preview-orbit-one" /><span className="preview-orbit preview-orbit-two" />
        </motion.div>
      </section>

      <section className="landing-bottom wrap-wide" id="how-it-works">
        <div className="landing-bottom-copy"><p className="eyebrow">ROOM TO THINK</p><h2>Money in context.<br /><span>Decisions in your hands.</span></h2></div>
        <div className="trust-points">
          <article><span className="trust-icon"><ShieldCheck size={18} /></span><div><strong>Your account, your records</strong><p>Only your verified account can open its private workspace.</p></div></article>
          <article><span className="trust-icon"><Cloud size={18} /></span><div><strong>Works through a quiet spell offline</strong><p>Changes wait on this device and sync when you’re back online.</p></div></article>
          <article><span className="trust-icon"><Smartphone size={18} /></span><div><strong>At home on your phone</strong><p>Install the web app from a supported browser. No APK claims.</p></div></article>
        </div>
      </section>

      <footer className="landing-footer wrap-wide"><span>spendwise<span className="brand-period">.</span></span><span>Personal records, kept in perspective.</span><div className="landing-footer-actions"><InstallPwaButton variant="outline" />{hasWorkspace && <button type="button" onClick={() => void auth.signOut()}>Sign out</button>}</div></footer>
    </main>
  );
}
