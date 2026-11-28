import { useRef, useState, type FormEvent } from "react";
import { AlertCircle, Bot, CheckCircle2, CircleHelp, CornerDownLeft, LoaderCircle, ShieldCheck, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useWorkspace } from "@/lib/workspace-context";
import { monthLabel } from "@/lib/money";
import { randomId } from "@/lib/local-db";
import type { AssistantResponse } from "@/lib/types";

type Message = { id: string; role: "user"; text: string } | { id: string; role: "pending"; query: string } | { id: string; role: "assistant"; result: AssistantResponse } | { id: string; role: "error"; answer: string };
const prompts = ["How much did I spend this month?", "Compare my spending with last month", "Am I within my budget?", "Find unusual transactions", "Predict my expenses for next month", "Suggest ways to save money"];

function AssistantReply({ result }: { result: AssistantResponse }) {
  return <div className="assistant-reply">
    <p className="assistant-answer">{result.answer || "No answer was returned."}</p>
    <div className="assistant-verification"><span className={result.verified ? "verified" : "not-verified"}>{result.verified ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}{result.verified ? "Verified against available records" : "Not verified"}</span><Badge variant="outline">{result.intent || "Analysis"}</Badge></div>
    {result.tools?.length > 0 && <div className="assistant-tool-row"><small>TOOLS</small>{result.tools.map((tool) => <span key={tool}>{tool}</span>)}</div>}
    {result.trace?.length > 0 && <details className="assistant-trace"><summary>How this answer was reached</summary><ol>{result.trace.map((step, index) => <li key={`${index}-${step.step}`}><strong>{step.step}</strong><span>{step.detail}</span></li>)}</ol></details>}
    {result.warnings?.map((warning, index) => <p className="assistant-warning" key={`${index}-${warning}`}><AlertCircle size={13} />{warning}</p>)}
  </div>;
}

export function AssistantPage() {
  const workspace = useWorkspace();
  const [messages, setMessages] = useState<Message[]>([]);
  const [query, setQuery] = useState("");
  const [busyCount, setBusyCount] = useState(0);
  const [offlineNotice, setOfflineNotice] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const submitQuestion = async (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    const requestId = randomId();
    setQuery("");
    setOfflineNotice(null);
    setMessages((current) => [...current, { id: `${requestId}-user`, role: "user", text: clean }, { id: requestId, role: "pending", query: clean }]);
    setBusyCount((count) => count + 1);
    requestAnimationFrame(() => { if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight; });
    if (workspace.offlineOnly || !workspace.online) {
      setMessages((current) => current.map((message) => message.id === requestId ? { id: requestId, role: "error", answer: "This question needs a connection to the account’s analysis service. No agent answer was invented while offline." } : message));
      setOfflineNotice("Analysis requires a connection. Your local transaction and budget records are still available in other views.");
      setBusyCount((count) => Math.max(0, count - 1));
      return;
    }
    try {
      const result = await workspace.askAssistant(clean, workspace.period);
      setMessages((current) => current.map((message) => message.id === requestId ? { id: requestId, role: "assistant", result } : message));
    } catch (error) {
      setMessages((current) => current.map((message) => message.id === requestId ? { id: requestId, role: "error", answer: error instanceof Error ? error.message : "The analysis request failed." } : message));
    } finally {
      setBusyCount((count) => Math.max(0, count - 1));
      requestAnimationFrame(() => { if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight; });
    }
  };

  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); void submitQuestion(query); };
  return (
    <div className="page-stack assistant-page-layout">
      <section className="assistant-chat-panel">
        <div className="assistant-chat-heading"><span className="assistant-avatar"><Bot size={18} /></span><div><strong>Spendwise analysis agent</strong><small>Account-scoped · evidence-led · non-mutating</small></div><span className={`agent-status ${workspace.online && !workspace.offlineOnly ? "agent-status-online" : "agent-status-offline"}`}><i />{workspace.online && !workspace.offlineOnly ? "Connected" : "Offline"}</span></div>
        <div className="assistant-conversation" ref={scrollRef} aria-live="polite">
          {!messages.length && <div className="assistant-welcome"><span><Sparkles size={17} /></span><strong>Ask about the records in your workspace.</strong><p>I’ll show the selected tools and the steps behind the answer. If there isn’t enough evidence, I’ll say so.</p></div>}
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
        </div>
        <div className="assistant-composer-area">
          {offlineNotice && <p className="offline-hint"><span />{offlineNotice}</p>}
          <form className="assistant-composer" onSubmit={submit}><Input maxLength={500} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Ask about this month’s spending…" aria-label="Ask Spendwise a question" /><Button type="submit" disabled={!query.trim()}><CornerDownLeft size={15} />Ask</Button></form>
          <div className="composer-meta"><span><ShieldCheck size={13} />Answers use this account’s saved records only</span><span>{monthLabel(workspace.period)} · {busyCount ? `${busyCount} request${busyCount === 1 ? "" : "s"} in progress` : "Ready"}</span></div>
        </div>
      </section>
      <aside className="assistant-aside">
        <Card className="surface-card"><CardContent className="assistant-aside-content"><span className="aside-docket">START WITH A QUESTION</span><h2>What would you like to understand?</h2><p>Examples supported by the current deterministic analysis service.</p><div className="assistant-prompt-list">{prompts.map((prompt) => <button key={prompt} type="button" onClick={() => void submitQuestion(prompt)}><CircleHelp size={14} />{prompt}</button>)}</div></CardContent></Card>
        <div className="assistant-scope-note"><ShieldCheck size={15} /><p><strong>Grounded, not connected to a bank.</strong><br />This assistant cannot move money or edit your transactions.</p></div>
      </aside>
    </div>
  );
}
