import { useEffect, useRef, useState, type FormEvent } from "react";
import { AlertCircle, Bot, CheckCircle2, CircleHelp, CornerDownLeft, History, LoaderCircle, Plus, RotateCcw, ShieldCheck, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { useWorkspace } from "@/lib/workspace-context";
import { monthLabel } from "@/lib/money";
import { randomId } from "@/lib/local-db";
import type { AssistantHistoryItem, AssistantResponse } from "@/lib/types";

type Message = { id: string; role: "user"; text: string } | { id: string; role: "pending"; query: string } | { id: string; role: "assistant"; result: AssistantResponse } | { id: string; role: "error"; answer: string };
const prompts = [
  "How much did I spend this month?",
  "Predict how much I can save next month",
  "What do I need to save for my trip?",
  "How much can I save for myself and for my friends?",
  "Track my shopping and food savings",
  "Am I within my budget?",
  "Compare my spending with last month",
  "Show me a tutorial on how to use Spendwise",
];

function AssistantReply({ result }: { result: AssistantResponse }) {
  return <div className="assistant-reply">
    <p className="assistant-answer">{result.answer || "No answer was returned."}</p>
    <div className="assistant-verification"><span className={result.verified ? "verified" : "not-verified"}>{result.verified ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}{result.verified ? "Verified against available records" : "Not verified"}</span><Badge variant="outline">{result.intent || "Analysis"}</Badge></div>
    {result.tools?.length > 0 && <div className="assistant-tool-row"><small>TOOLS</small>{result.tools.map((tool) => <span key={tool}>{tool}</span>)}</div>}
    {result.trace?.length > 0 && <details className="assistant-trace"><summary>How this answer was reached</summary><ol>{result.trace.map((step, index) => <li key={`${index}-${step.step}`}><strong>{step.step}</strong><span>{step.detail}</span></li>)}</ol></details>}
    {result.warnings?.map((warning, index) => <p className="assistant-warning" key={`${index}-${warning}`}><AlertCircle size={13} />{warning}</p>)}
  </div>;
}

function historyDate(value: string) {
  const date = new Date(/(?:Z|[+-]\d\d:\d\d)$/.test(value) ? value : `${value}Z`);
  return date.toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function AssistantPage() {
  const workspace = useWorkspace();
  const [messages, setMessages] = useState<Message[]>([]);
  const [query, setQuery] = useState("");
  const [busyCount, setBusyCount] = useState(0);
  const [offlineNotice, setOfflineNotice] = useState<string | null>(null);
  const [history, setHistory] = useState<AssistantHistoryItem[]>([]);
  const [historyState, setHistoryState] = useState<"loading" | "ready" | "error" | "offline">("loading");
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyRefresh, setHistoryRefresh] = useState(0);
  const [selected, setSelected] = useState<AssistantHistoryItem | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const chatRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    if (workspace.offlineOnly || !workspace.online) {
      setHistory([]);
      setSelected(null);
      setHistoryState("offline");
      return () => controller.abort();
    }
    setHistoryState("loading");
    setHistoryError(null);
    void api<{ items: AssistantHistoryItem[] }>("/api/agent/history?limit=12", { headers: { "X-Spendwise-Owner": workspace.ownerId }, signal: controller.signal })
      .then((result) => { if (!controller.signal.aborted) { setHistory(result.items); setHistoryState("ready"); } })
      .catch((error: unknown) => { if (!controller.signal.aborted) { setHistoryState("error"); setHistoryError(error instanceof Error ? error.message : "Recent questions could not be loaded."); } });
    return () => controller.abort();
  }, [workspace.ownerId, workspace.offlineOnly, workspace.online, historyRefresh]);

  const submitQuestion = async (text: string) => {
    const clean = text.trim();
    if (!clean || busyCount) return;
    const requestId = randomId();
    setSelected(null);
    setQuery("");
    setOfflineNotice(null);
    setMessages((current) => [...current, { id: `${requestId}-user`, role: "user", text: clean }, { id: requestId, role: "pending", query: clean }]);
    setBusyCount((count) => count + 1);
    requestAnimationFrame(() => { if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight; });
    if (workspace.offlineOnly || !workspace.online) {
      setMessages((current) => current.map((message) => message.id === requestId ? { id: requestId, role: "error", answer: "This question needs a connection to the account’s analysis service. No agent answer was invented while offline." } : message));
      setOfflineNotice("Analysis requires a connection. Your local transaction and budget records are still available in other views.");
      setBusyCount(0);
      return;
    }
    try {
      const result = await workspace.askAssistant(clean, workspace.period);
      if (!alive.current) return;
      setMessages((current) => current.map((message) => message.id === requestId ? { id: requestId, role: "assistant", result } : message));
      setHistoryRefresh((value) => value + 1);
    } catch (error) {
      if (alive.current) setMessages((current) => current.map((message) => message.id === requestId ? { id: requestId, role: "error", answer: error instanceof Error ? error.message : "The analysis request failed." } : message));
    } finally {
      if (alive.current) {
        setBusyCount((count) => Math.max(0, count - 1));
        requestAnimationFrame(() => { if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight; });
      }
    }
  };

  const newQuestion = () => {
    setSelected(null);
    setMessages([]);
    setQuery("");
    setOfflineNotice(null);
    inputRef.current?.focus();
  };
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); void submitQuestion(query); };
  return (
    <div className="page-stack assistant-page-layout">
      <section ref={chatRef} className="assistant-chat-panel" aria-label="Ask Spendwise chat">
        <div className="assistant-chat-heading"><span className="assistant-avatar"><Bot size={18} /></span><div><strong>Ask Spendwise</strong><small>Single-question ledger analysis · read-only · no LLM</small></div><Button variant="ghost" size="sm" disabled={busyCount > 0} onClick={newQuestion} aria-label="Start a new question"><Plus size={15} />New</Button><span className={`agent-status ${workspace.online && !workspace.offlineOnly ? "agent-status-online" : "agent-status-offline"}`}><i />{workspace.online && !workspace.offlineOnly ? "Connected" : "Offline"}</span></div>
        <div className="assistant-conversation" ref={scrollRef} aria-live="polite">
          {selected ? <article className="saved-answer-panel">
            <div className="saved-answer-heading"><History size={16} /><span>Saved answer summary · {historyDate(selected.created_at)}</span></div>
            <h3>{selected.query}</h3>
            <p>{selected.response_summary || "No summary was saved for this question."}</p>
            <div className="saved-answer-tools">{selected.tools.map((tool) => <Badge variant="outline" key={tool}>{tool}</Badge>)}</div>
            <p className="assistant-history-note">This is a historical snapshot, limited to 1,000 characters. It is not recalculated or treated as multi-turn memory. Re-ask to use current saved records and {monthLabel(workspace.period)} (unless the question names a month).</p>
            <Button variant="outline" disabled={busyCount > 0} onClick={() => void submitQuestion(selected.query)}><RotateCcw size={14} />Re-ask with current records</Button>
          </article> : <>
            {!messages.length && <div className="assistant-welcome"><span><Sparkles size={17} /></span><strong>Your questions. Your records. Clear answers.</strong><p>Type below or choose an example. I can total spending, compare months, review budgets and show the tools behind each answer. Each question is independent—not a general-purpose AI chat.</p></div>}
            {messages.map((message) => message.role === "user" ? (
              <article className="assistant-message assistant-user-message" key={message.id}><p>{message.text}</p></article>
            ) : (
              <article className={`assistant-message assistant-bot-message${message.role === "error" ? " assistant-error-message" : ""}`} key={message.id}>
                <span className="assistant-message-mark"><Bot size={15} /></span>
                {message.role === "pending" ? <div className="assistant-pending"><LoaderCircle size={15} className="spin-slow" />Checking the relevant account records…</div>
                  : message.role === "error" ? <div className="assistant-error-copy"><AlertCircle size={15} />{message.answer}</div>
                    : <AssistantReply result={message.result} />}
              </article>
            ))}
          </>}
        </div>
        <div className="assistant-composer-area">
          {offlineNotice && <p className="offline-hint"><span />{offlineNotice}</p>}
          <form className="assistant-composer" onSubmit={submit}><Input ref={inputRef} maxLength={500} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="How much did I spend this month?" aria-label="Ask Spendwise a question" /><Button type="submit" disabled={!query.trim() || busyCount > 0}><CornerDownLeft size={15} />Ask</Button></form>
          <div className="composer-meta"><span><ShieldCheck size={13} />Only this account’s server-saved records · sync pending edits first</span><span>{monthLabel(workspace.period)} · {busyCount ? "Checking records…" : "Ready"}</span></div>
        </div>
      </section>
      <aside className="assistant-aside">
        <Card className="surface-card"><CardContent className="assistant-aside-content">
          <div className="assistant-history-heading"><strong><History size={15} />Recent questions</strong><Button size="sm" variant="ghost" disabled={historyState === "loading" || workspace.offlineOnly || !workspace.online} onClick={() => setHistoryRefresh((value) => value + 1)} aria-label="Refresh recent questions"><RotateCcw size={14} /></Button></div>
          <p className="assistant-history-note">Open a saved answer, or start a new question above.</p>
          {historyState === "loading" && <p className="assistant-history-note" role="status">Loading your questions…</p>}
          {historyState === "offline" && <p className="assistant-history-note" role="status">Recent questions are stored on the server. Reconnect to open your history; no history is invented offline.</p>}
          {historyState === "error" && <p className="inline-error" role="alert">{historyError} Use Refresh to retry.</p>}
          {historyState === "ready" && !history.length && <p className="assistant-history-note">No saved questions yet. Your first answer will appear here.</p>}
          <div className="assistant-history-list">{history.map((item) => <button type="button" key={item.id} aria-pressed={selected?.id === item.id} disabled={busyCount > 0} onClick={() => { setSelected(item); scrollRef.current?.scrollTo({ top: 0 }); chatRef.current?.scrollIntoView({ block: "start", behavior: "instant" }); }}><strong>{item.query}</strong><small>{historyDate(item.created_at)} · {item.tools.length} tool{item.tools.length === 1 ? "" : "s"}</small></button>)}</div>
        </CardContent></Card>
        <Card className="surface-card"><CardContent className="assistant-aside-content"><span className="aside-docket">TRY ASKING</span><h2>Start with your month.</h2><p>Examples supported by the current deterministic analysis service.</p><div className="assistant-prompt-list">{prompts.map((prompt) => <button key={prompt} type="button" disabled={busyCount > 0} onClick={() => void submitQuestion(prompt)}><CircleHelp size={14} />{prompt}</button>)}</div></CardContent></Card>
        <div className="assistant-scope-note"><ShieldCheck size={15} /><p><strong>Grounded, not connected to a bank.</strong><br />No transfers, transaction edits, device-GPU LLM or cloud receipt analysis. Questions and summaries are stored in this PWA’s account database.</p></div>
      </aside>
    </div>
  );
}
