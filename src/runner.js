import { mkdirSync, writeFileSync, appendFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { newCheckpoint, saveCheckpoint, loadCheckpoint } from "./checkpoint.js";
import { scannerAgent, fixerAgent, verifierAgent } from "./agents.js";
import { fetchSonarIssues, fetchQualityGate } from "./sonar.js";
import { morningReport } from "./report.js";

function runOwnTests() {
  const r = spawnSync("node", ["--test", "tests/detectors.test.js", "tests/engine.test.js", "tests/runner.test.js"], { encoding: "utf8", timeout: 120000 });
  return { ok: r.status === 0, detail: r.status === 0 ? "node --test passed" : `tests failed (exit ${r.status})` };
}

export async function runNight({ target, runsDir = "runs", runId = new Date().toISOString().replace(/[:.]/g, "-"), killAfter = Infinity, resume = false }) {
  const dir = join(runsDir, runId);
  mkdirSync(dir, { recursive: true });
  const cpPath = join(dir, "checkpoint.json");
  const logPath = join(dir, "run.jsonl");
  const log = (e) => appendFileSync(logPath, JSON.stringify({ at: new Date().toISOString(), ...e }) + "\n");
  let cp = resume ? loadCheckpoint(cpPath) : null;
  if (!cp) { cp = newCheckpoint(runId); log({ event: "run_started", target }); }
  else log({ event: "run_resumed", completedFiles: cp.completedFiles.length });
  const save = (c) => saveCheckpoint(cpPath, c);
  const scan = scannerAgent(target, cp, { killAfter, onCheckpoint: save });
  save(cp);
  if (scan.crashed) { log({ event: "pull_the_plug_simulated", completed: cp.completedFiles.length }); return { crashed: true, runId, dir, completed: cp.completedFiles.length }; }
  log({ event: "scan_complete", files: cp.scans.length });
  const sonar = await fetchSonarIssues();
  const gate = await fetchQualityGate();
  log({ event: "sonar_checked", source: sonar.source, gate: gate.status, issues: sonar.issues.length });
  const { plan, receipts } = fixerAgent(target, cp, join(dir, "work"));
  const verified = verifierAgent(receipts, runOwnTests);
  log({ event: "fixes_verified", receipts: verified.length, accepted: verified.filter((r) => r.verifier === "accepted").length });
  const report = morningReport({ runId, startedAt: cp.startedAt, finishedAt: new Date().toISOString(), scans: cp.scans, plan, receipts: verified, sonar, gate });
  writeFileSync(join(dir, "MORNING_REPORT.md"), report);
  writeFileSync(join(dir, "receipts.json"), JSON.stringify(verified, null, 2));
  log({ event: "run_complete", report: "MORNING_REPORT.md" });
  return { crashed: false, runId, dir, report, receipts: verified, plan };
}
