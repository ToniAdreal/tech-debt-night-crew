import { test } from "node:test";
import assert from "node:assert/strict";
import { rankFindings } from "../src/score.js";
import { applySafeFixes } from "../src/fixes.js";
import { sealReceipt, verifyReceipt } from "../src/receipt.js";
import { buildPlan } from "../src/plan.js";
import { scanFile } from "../src/detectors.js";
test("security outranks style", () => {
  const ranked = rankFindings([scanFile("a.js", "eval(x)  \n")]);
  assert.equal(ranked[0].type, "security");
});
test("applySafeFixes trims and adds newline", () => {
  const r = applySafeFixes("const a=1;  ");
  assert.equal(r.text, "const a=1;\n"); assert.equal(r.applied.length, 2);
});
test("receipt seal verifies and detects tamper", () => {
  const r = sealReceipt({ kind: "safe-fix", path: "a.js" });
  assert.ok(verifyReceipt(r));
  assert.ok(!verifyReceipt({ ...r, path: "b.js" }));
});
test("plan separates security and safe fixes", () => {
  const p = buildPlan([scanFile("a.js", "eval(x)  \n")]);
  assert.equal(p.securityFirst.length, 1); assert.ok(p.safeFixes.length >= 1);
});
