import { test } from "node:test";
import assert from "node:assert/strict";
import { detectTodos, detectSecurity, complexityProxy, duplicateLines, scanFile } from "../src/detectors.js";
test("detectTodos finds TODO and FIXME with lines", () => {
  const h = detectTodos("a\n// TODO: x\n// FIXME: y");
  assert.equal(h.length, 2); assert.equal(h[0].line, 2); assert.equal(h[1].kind, "FIXME");
});
test("detectSecurity flags eval and hardcoded secret", () => {
  const h = detectSecurity('eval(x)\nconst password = "hunter2secret"');
  assert.ok(h.some((x) => x.id === "sec-eval")); assert.ok(h.some((x) => x.id === "sec-hardcoded-secret"));
});
test("complexityProxy grows with branches", () => {
  assert.ok(complexityProxy("if(a&&b){} for(;;){}") > complexityProxy("const a=1;"));
});
test("duplicateLines finds repeats", () => {
  const d = duplicateLines("const longLineHere = computeSomething();\nconst longLineHere = computeSomething();");
  assert.equal(d.length, 1);
});
test("scanFile marks trailing whitespace as safe fix", () => {
  const s = scanFile("a.js", "const a = 1;  \n");
  assert.ok(s.findings.some((f) => f.id === "style-trailing-whitespace" && f.safeFix));
});
