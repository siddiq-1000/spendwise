import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const sample = readFileSync(new URL("../components/SampleWorkspace.tsx", import.meta.url), "utf8");
const overview = readFileSync(new URL("../pages/OverviewPage.tsx", import.meta.url), "utf8");
const landing = readFileSync(new URL("../pages/LandingPage.tsx", import.meta.url), "utf8");

test("Overview offers confirmed sample loading, with pending edits and mixed total labels", () => {
  assert.match(overview, /<SampleWorkspace\s*\/>/);
  assert.match(sample, /workspace\.pendingOperations\.length > 0/);
  assert.match(sample, /workspace\.resetDemo\(false\)/);
  assert.match(sample, /<ConfirmDialog/);
  assert.match(sample, /onConfirm=\{loadSamples\}/);
  assert.match(sample, /Personal transactions and budgets remain unchanged/);
  assert.match(sample, /Samples will affect your totals and agent answers/);
  assert.match(sample, /SAMPLE WORKSPACE/);
});

test("sample confirmation releases navigation immediately and keeps progress/errors in workspace state", () => {
  const workspace = readFileSync(new URL("./workspace-context.tsx", import.meta.url), "utf8");
  assert.match(sample, /setConfirmOpen\(false\);[\s\S]*await workspace\.resetDemo\(false\)/);
  assert.match(sample, /workspace\.demoAction\?\.phase === "loading"/);
  assert.match(sample, /Loading samples…/);
  assert.match(sample, /role=\{workspace\.demoAction\.phase === "error" \? "alert" : "status"\}/);
  assert.match(workspace, /if \(demoActionPromise\.current\)/);
  assert.match(workspace, /if \(demoActionPromise\.current === task\) demoActionPromise\.current = null/);
});

test("Public fictional preview computes net and budget remaining without loading private records", () => {
  assert.match(landing, /sampleIncomePaise - sampleExpensesPaise/);
  assert.match(landing, /sampleBudgetPaise - sampleExpensesPaise/);
  assert.match(landing, /ILLUSTRATIVE UI PREVIEW/);
  assert.match(landing, /No account figures shown here/);
  assert.match(landing, /Not a bank balance/);
  assert.doesNotMatch(landing, /useWorkspace|resetDemo|\/api\/sync|\/api\/demo/);
});
