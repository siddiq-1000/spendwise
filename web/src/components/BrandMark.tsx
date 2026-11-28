export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <span className={`brand-lockup${compact ? " brand-lockup-compact" : ""}`} aria-label="Spendwise">
      <svg className="brand-mark" viewBox="0 0 40 40" role="img" aria-hidden="true">
        <circle cx="10" cy="10" r="3.2" /><circle cx="20" cy="10" r="3.2" /><circle cx="30" cy="10" r="3.2" />
        <circle cx="10" cy="20" r="3.2" /><circle cx="20" cy="20" r="3.2" /><circle cx="30" cy="20" r="3.2" />
        <circle cx="10" cy="30" r="3.2" /><circle cx="20" cy="30" r="3.2" /><circle cx="30" cy="30" r="3.2" />
      </svg>
      {!compact && <span className="brand-word">spendwise<span className="brand-period">.</span></span>}
    </span>
  );
}
