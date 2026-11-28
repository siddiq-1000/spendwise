from __future__ import annotations

from sqlalchemy.orm import Session

from app.agent.planner import plan
from app.agent.response import compose_response
from app.agent.state import AgentState
from app.agent.understand import understand
from app.agent.verifier import verify
from app.tools.financial import run_tool


def run_agent(session: Session, query: str, period: str) -> dict:
    state = AgentState(query=query, requested_period=period)
    state.trace.append({"step": "understand", "detail": "Normalized the request and resolved supported month/category entities."})
    understand(state)
    plan(state)
    state.trace.append({"step": "plan", "detail": f"Resolved intent: {state.intent}; selected {len(state.tool_calls)} read-only analysis tool(s)."})
    if state.clarification:
        state.answer = state.clarification
        state.warnings.append("No analysis tool ran because the request needs a supported calendar-month clarification.")
        state.trace.append({"step": "execute", "detail": "Skipped: request was ambiguous or outside supported calendar-month semantics."})
        state.trace.append({"step": "verify", "detail": "No financial result was asserted without a resolved tool call."})
        state.trace.append({"step": "respond", "detail": "Asked for clarification instead of inferring an unsupported date or intent."})
        return result_payload(state)

    state.trace.append({"step": "execute", "detail": "Executing registered read-only tools against the local database."})
    for call in state.tool_calls:
        state.tool_results[call.name] = run_tool(session, call.name, call.arguments)
    state.trace.append({"step": "verify", "detail": "Checked tool periods, expense-only aggregation, non-negative source records, and the result's stated data sufficiency."})
    state.verified = verify(state)
    state.answer = compose_response(state)
    if not state.verified:
        state.warnings.append("A consistency check failed; the answer is limited to the returned tool data.")
        state.answer = "I couldn't verify a consistent analysis result. Please try a named calendar month or check the saved records."
    state.trace.append({"step": "respond", "detail": "Composed a concise answer from verified tool output; forecasts and anomaly flags are explicitly qualified."})
    return result_payload(state)


def result_payload(state: AgentState) -> dict:
    return {
        "answer": state.answer,
        "intent": state.intent,
        "tools": [call.name for call in state.tool_calls] if not state.clarification else [],
        "trace": state.trace,
        "results": state.tool_results,
        "warnings": state.warnings,
        "verified": state.verified,
    }
