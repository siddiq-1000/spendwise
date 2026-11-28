# Agent workflow

The core is an explicit Python state-machine agent. It uses a finite supported vocabulary rather than an external generative model. The model-independent design keeps analysis local and makes the agent's decisions visible during the demonstration.

## State transitions

```text
Request + selected month
           |
           v
     UNDERSTAND
  intent + period/category
           |
     ambiguous/unsupported ───> clarification/capability hint
           |
           v
         PLAN
  registry + tool arguments
           |
           v
        EXECUTE
  database-backed tool results
           |
           v
        VERIFY
  consistency + data sufficiency
           |
           v
        RESPOND
  grounded answer + trace + caveats
```

The request state carries the original query, resolved goal, period/category filters, selected tools, results, verification status, warnings, and trace. A run ends with a structured response; no bank action or chat-triggered record mutation is possible.

## How a compound request is handled

“Why has food spending increased?” is not answered by a canned claim that the user is overspending. The interpreter recognizes a comparison goal and the Food category. The planner selects database-backed comparison/category tools. The execution stage calculates Food totals for the periods. The responder reports their actual difference, and says if Food did not increase. If the current month is incomplete, the output warns that a partial-to-full comparison can be misleading.

## Verification is not a guarantee

The verification node checks that outputs exist and satisfy the implemented consistency/data checks. A `verified` badge means those checks passed; it does not establish that the user recorded every real expense, that an anomaly is fraud, or that a forecast will be correct. Data-quality warnings remain visible alongside verified calculations.

## Extending the project

New intents can be added by expanding the parser and registering an analysis tool with validated arguments and structured results. Keep the arithmetic in tool functions, not in a narrative language model. An optional future LLM could choose tools, but its outputs must still be validated and the displayed figures must continue to come from executed database-backed calculations.
