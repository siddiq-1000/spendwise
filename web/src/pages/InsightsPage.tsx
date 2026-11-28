import { useEffect, useState } from "react";
import { AlertTriangle, ArrowDownRight, Clock3, Info, RefreshCw, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, PageError, SectionCard } from "@/components/Surface";
import { useWorkspace } from "@/lib/workspace-context";
import { formatDate, formatPaise, monthLabel, paiseFromAmount } from "@/lib/money";
import type { AnomalyResponse, ForecastResponse } from "@/lib/types";

function AnomalyPanel({ data }: { data: AnomalyResponse }) {
  return <SectionCard title="Review prompts" subtitle="Evidence from recorded transactions · candidates, not definitive fraud flags">
    {data.method && <div className="analysis-method"><Info size={13} />Method · {data.method}</div>}
    {data.note && <p className="analysis-note">{data.note}</p>}
    {data.items.length ? <div className="anomaly-list">{data.items.map((item) => <article className="anomaly-row" key={item.id}>
      <span className="anomaly-symbol"><AlertTriangle size={16} /></span><div className="anomaly-copy"><strong>{item.description || "Transaction"}{item.is_demo && <span className="sample-inline">SAMPLE</span>}</strong><small>{item.category || "Uncategorised"} · {formatDate(item.transaction_date)}</small><p>{item.reason || "Flagged for review."}</p></div><strong className="anomaly-value">{formatPaise(paiseFromAmount(item.amount))}</strong>
    </article>)}</div> : <EmptyState title="No review candidates found" description="No transactions met the current anomaly rules for this period. This does not guarantee that every unusual entry was detected." />}
  </SectionCard>;
}

function ForecastPanel({ data }: { data: ForecastResponse }) {
  return <SectionCard title="Next-month outlook" subtitle="Historical signal · not recorded spending">
    <div className="forecast-hero"><span className="forecast-label"><TrendingUp size={15} /> ESTIMATE · NOT ACTUAL</span><strong>{data.prediction === null ? "Not enough history" : formatPaise(paiseFromAmount(data.prediction), true)}</strong><span>{data.target_period ? `Potential expenses for ${monthLabel(data.target_period)}` : "Target month unavailable"}</span></div>
    <div className="forecast-facts">
      <div><small>COMPLETE MONTHS USED</small><strong>{data.history_months ?? data.history?.length ?? 0}</strong></div>
      {data.range && <div><small>HISTORICAL RESIDUAL RANGE</small><strong>{formatPaise(paiseFromAmount(data.range.low), true)} – {formatPaise(paiseFromAmount(data.range.high), true)}</strong></div>}
    </div>
    {data.history?.length ? <div className="history-list"><p>Complete-month history</p>{data.history.map((item) => <div key={item.period}><span>{monthLabel(item.period)}</span><strong>{formatPaise(paiseFromAmount(item.expenses), true)}</strong></div>)}</div> : <p className="field-note">No completed-month observations were available.</p>}
    {data.method && <p className="analysis-method"><Info size={13} />Method · {data.method}</p>}
    {data.note && <p className="analysis-note">{data.note}</p>}
    {data.range && <p className="range-caveat"><Clock3 size={14} />This range describes historical residuals. It is not a confidence interval or promise about next month.</p>}
  </SectionCard>;
}

export function InsightsPage() {
  const workspace = useWorkspace();
  const [anomalies, setAnomalies] = useState<AnomalyResponse | null>(null);
  const [forecast, setForecast] = useState<ForecastResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [calculatedAt, setCalculatedAt] = useState<string | null>(null);

  useEffect(() => {
    if (!workspace.online || workspace.offlineOnly) { setLoading(false); return; }
    let current = true;
    setLoading(true); setError(null); setAnomalies(null); setForecast(null);
    void workspace.refreshAnalysis(workspace.period).then((result) => {
      if (!current) return;
      setAnomalies(result.anomalies); setForecast(result.forecast); setCalculatedAt(new Date().toISOString());
    }).catch((caught) => {
      if (current) setError(caught instanceof Error ? caught.message : "Analysis could not be loaded.");
    }).finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [workspace.online, workspace.offlineOnly, workspace.period, workspace.refreshAnalysis]);

  if (workspace.offlineOnly || !workspace.online) return <div className="page-stack"><div className="offline-analysis"><span><Clock3 size={18} /></span><div><strong>Online analysis is unavailable offline</strong><p>Your locally saved records remain available in Overview and Transactions. Insights requires the account-scoped server analysis endpoints.</p></div></div></div>;
  if (loading) return <div className="page-stack"><div className="analysis-grid"><Card className="surface-card"><CardHeader><CardTitle>Review prompts</CardTitle></CardHeader><CardContent><Skeleton className="analysis-skeleton" /><Skeleton className="analysis-skeleton" /><Skeleton className="analysis-skeleton" /></CardContent></Card><Card className="surface-card"><CardHeader><CardTitle>Next-month outlook</CardTitle></CardHeader><CardContent><Skeleton className="forecast-skeleton" /></CardContent></Card></div></div>;
  if (error) return <div className="page-stack"><PageError title="Insights could not be refreshed" description={`${error} No older result is shown as current.`} retry={() => { setCalculatedAt(null); void workspace.refreshAnalysis(workspace.period).then((result) => { setAnomalies(result.anomalies); setForecast(result.forecast); setCalculatedAt(new Date().toISOString()); setError(null); }).catch((caught) => setError(caught instanceof Error ? caught.message : "Analysis could not be loaded.")); }} /></div>;
  if (!anomalies || !forecast) return null;
  return (
    <div className="page-stack">
      <div className="analysis-stamp"><span><Clock3 size={14} />Calculated {calculatedAt ? new Date(calculatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "just now"}</span><span>{monthLabel(workspace.period)} · online server result</span><Button variant="outline" size="sm" onClick={() => { setError(null); setLoading(true); void workspace.refreshAnalysis(workspace.period).then((result) => { setAnomalies(result.anomalies); setForecast(result.forecast); setCalculatedAt(new Date().toISOString()); }).catch((caught) => setError(caught instanceof Error ? caught.message : "Analysis could not be loaded.")).finally(() => setLoading(false)); }}><RefreshCw size={13} />Refresh</Button></div>
      <div className="analysis-grid"><AnomalyPanel data={anomalies} /><ForecastPanel data={forecast} /></div>
      <p className="page-disclaimer">Review prompts and forecasts are calculated from the account’s stored transaction history. Forecasts are not transactions and do not imply a guaranteed result.</p>
    </div>
  );
}
