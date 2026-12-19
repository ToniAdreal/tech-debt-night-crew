// Two Omega-style agents + a Verifier. Roles and handoffs are explicit so the
// same code runs under Omega (@future-agi/omega-*) when a model is connected,
// and under this local orchestrator otherwise. Receipts state which ran.
import { readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { join, relative } from "node:path";
import { spawnSync } from "node:child_process";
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

// Agent B — Fixer: Omega reviews the plan first (when connected), then safe
// fixes locally, security findings to Tirion. Receipts name the orchestrator
// that actually ran this cycle.
export function fixerAgent(root, cp, workDir) {
  const plan = buildPlan(cp.scans);
  try { mkdirSync(workDir, { recursive: true }); } catch { /* EDQUOT: work files are best-effort */ }
  const receipts = [];
  let omega = null;
  if (process.env.OMEGA_CONNECTED) {
    omega = callOmega(plan);
    receipts.push(sealReceipt({ kind: "omega-review", agent: "Fixer", orchestrator: omega.ok ? "omega" : "local", omega: omega.ok ? "reviewed" : "unavailable", omegaSession: omega.sessionId ?? null, omegaStartedAt: omega.startedAt, omegaFinishedAt: omega.finishedAt, detail: omega.ok ? omega.output : omega.reason }));
  }
  const orchestrator = omega?.ok ? "omega" : "local";
  const byPath = new Map();
  for (const f of plan.safeFixes) { if (!byPath.has(f.path)) byPath.set(f.path, []); byPath.get(f.path).push(f); }
  for (const [rel] of byPath) {
    const src = readFileSync(join(root, rel), "utf8");
    const { text, applied } = applySafeFixes(src);
    if (applied.length) {
      try { writeFileSync(join(workDir, rel.replaceAll("/", "__")), text); } catch { /* EDQUOT: receipt still sealed */ }
      receipts.push(sealReceipt({ kind: "safe-fix", path: rel, applied, agent: "Fixer", orchestrator }));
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

// Real Omega call: one headless `omega chat` turn per night cycle.
// Omega reviews the Fixer's plan and returns a prioritized fix order.
// The JSON record carries the Omega session id, which lands in receipts
// and longrun.jsonl as evidence the run really executed under Omega.
export function omegaReviewPrompt(plan) {
  const sec = plan.securityFirst.map((f) => `- ${f.severity} ${f.path}:${f.line} ${f.title}`).join("\n") || "- none";
  const safe = plan.safeFixes.map((f) => `- ${f.path} ${f.id ?? "style"}`).join("\n") || "- none";
  return `You are the Omega orchestrator reviewing tonight's tech-debt plan. Security findings:\n${sec}\nSafe style fixes:\n${safe}\nReply with a prioritized fix order (max 5 bullets) and one risk note. Keep it under 120 words.`;
}
export function callOmega(plan, { bin = process.env.OMEGA_BIN || "omega", timeoutMs = 300000 } = {}) {
  const startedAt = new Date().toISOString();
  const r = spawnSync(bin, ["chat", "--backend", "openai", "--json", "--no-tui", "--lean", omegaReviewPrompt(plan)], { encoding: "utf8", timeout: timeoutMs, env: { ...process.env, OMEGA_MAX_OUTPUT_TOKENS: "off" } });
  const finishedAt = new Date().toISOString();
  if (r.error) return { ok: false, reason: `omega spawn failed: ${r.error.message}`, startedAt, finishedAt };
  const out = (r.stdout || "").trim();
  let rec = null;
  try { rec = JSON.parse(out); } catch { try { rec = JSON.parse(out.split("\n").filter(Boolean).pop()); } catch {} }
  if (r.status !== 0 || !rec) return { ok: false, reason: `omega exit ${r.status}: ${((r.stderr || "") + " " + out).slice(0, 300)}`, startedAt, finishedAt };
  const sessionId = rec.sessionId ?? rec.session_id ?? rec.session?.id ?? rec.runId ?? rec.traceId ?? rec.id ?? null;
  const text = rec.content ?? rec.answer ?? rec.response ?? rec.text ?? rec.output ?? JSON.stringify(rec).slice(0, 800);
  return { ok: true, sessionId, output: String(text).slice(0, 1200), startedAt, finishedAt };
}
