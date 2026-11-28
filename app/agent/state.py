from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass(frozen=True)
class ToolCall:
    name: str
    arguments: dict[str, Any]


@dataclass
class AgentState:
    query: str
    requested_period: str
    intent: str = "unsupported"
    resolved_period: str | None = None
    category: str | None = None
    clarification: str | None = None
    tool_calls: list[ToolCall] = field(default_factory=list)
    tool_results: dict[str, Any] = field(default_factory=dict)
    trace: list[dict[str, str]] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    answer: str = ""
    verified: bool = False
