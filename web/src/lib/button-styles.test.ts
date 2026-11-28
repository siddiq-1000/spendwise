import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const appStyles = readFileSync(new URL("../app.css", import.meta.url), "utf8");
const themeStyles = readFileSync(new URL("../index.css", import.meta.url), "utf8");
const buttonSource = readFileSync(new URL("../components/ui/button.tsx", import.meta.url), "utf8");

test("the inherited button color reset stays in the base cascade layer", () => {
  const baseLayer = /@layer base\s*\{\s*button\s*\{\s*color:\s*inherit;\s*\}\s*\}/;
  assert.match(appStyles, baseLayer);
  assert.doesNotMatch(appStyles.replace(baseLayer, ""), /(?:^|\n)\s*button\s*\{\s*color:\s*inherit;/);
});

test("default primary actions use the pure-white foreground theme token", () => {
  assert.match(themeStyles, /--primary-foreground:\s*#ffffff;/);
  assert.match(themeStyles, /--color-primary-foreground:\s*var\(--primary-foreground\);/);
  assert.match(buttonSource, /default:\s*"bg-primary text-primary-foreground hover:bg-primary\/90"/);
});
