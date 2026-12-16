// Two Omega-style agents + a Verifier. Roles and handoffs are explicit so the
// same code runs under Omega (@future-agi/omega-*) when a model is connected,
// and under this local orchestrator otherwise. Receipts state which ran.
import { readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { join, relative } from "node:path";
import { scanFile } from "./detectors.js";
import { buildPlan } from "./plan.js";
import { applySafeFixes } from "./fixes.js";
import { callTirion } from "./tirion.js";
import { sealReceipt } from "./receipt.js";

export function listFiles(root, exts = [".js", ".ts", ".tsx", ".mjs", ".txt"]) {
  const out = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      if (name === "node_modules" || name.startsWith(".")) continue;
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (exts.some((e) => name.endsWith(e))) out.push(p);
    }
  };
  walk(root);
  return out.sort();
}

// Agent A — Scanner: walks files, checkpoints after every file.
export function scannerAgent(root, cp, { killAfter = Infinity, onCheckpoint = () => {} } = {}) {
  const files = listFiles(root);
  let doneThisRun = 0;
  for (const f of files) {
    const rel = relative(root, f);
    if (cp.completedFiles.includes(rel)) continue;
    const text = readFileSync(f, "utf8");
    cp.scans.push(scanFile(rel, text));
    cp.completedFiles.push(rel);
    cp.events.push({ at: new Date().toISOString(), event: "file_scanned", path: rel });
    onCheckpoint(cp);
    doneThisRun++;
    if (doneThisRun >= killAfter) return { crashed: true, reason: "simulated pull-the-plug" };
  }
  return { crashed: false, files: files.length };
}

// Agent B — Fixer: safe fixes locally, security findings to Tirion.
export function fixerAgent(root, cp, workDir) {
  const plan = buildPlan(cp.scans);
  mkdirSync(workDir, { recursive: true });
  const receipts = [];
  const byPath = new Map();
  for (const f of plan.safeFixes) { if (!byPath.has(f.path)) byPath.set(f.path, []); byPath.get(f.path).push(f); }
  for (const [rel] of byPath) {
    const src = readFileSync(join(root, rel), "utf8");
    const { text, applied } = applySafeFixes(src);
    if (applied.length) {
      writeFileSync(join(workDir, rel.replaceAll("/", "__")), text);
      receipts.push(sealReceipt({ kind: "safe-fix", path: rel, applied, agent: "Fixer", orchestrator: process.env.OMEGA_CONNECTED ? "omega" : "local" }));
    }
  }
  for (const f of plan.securityFirst) {
    const src = readFileSync(join(root, f.path), "utf8");
    const t = callTirion(f, src);
    receipts.push(sealReceipt({ kind: "security-handoff", path: f.path, finding: f.id, severity: f.severity, tirion: t.ok ? "fix-proposed" : "unavailable", detail: t.ok ? t.output : t.reason, agent: "Fixer" }));
  }
  return { plan, receipts };
}

// Verifier: a fix is accepted only when tests pass. Caller supplies test runner.
export function verifierAgent(receipts, runTests) {
  const test = runTests();
  return receipts.map((r) => ({ ...r, verifier: test.ok ? "accepted" : "rejected", testDetail: test.detail }));
}
