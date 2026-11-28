import assert from "node:assert/strict";
import test from "node:test";
import { isStandaloneDisplayMode } from "./pwa-display-mode";

test("PWA navigation selects installed mode for standalone display", () => {
  assert.equal(isStandaloneDisplayMode(true, false), true);
});

test("PWA navigation supports iOS home-screen standalone mode", () => {
  assert.equal(isStandaloneDisplayMode(false, true), true);
});

test("normal browser tabs use browser navigation", () => {
  assert.equal(isStandaloneDisplayMode(false, false), false);
});
