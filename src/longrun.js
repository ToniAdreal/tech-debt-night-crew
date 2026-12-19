// 6+ hour unattended run: cycles the full night pipeline, structured JSONL
// timestamps throughout. Stop with SIGTERM; state lives in runs/longrun/.
import { runNight } from "./runner.js";
import { appendFileSync, mkdirSync } from "node:fs";
const target = process.env.NIGHT_TARGET || "fixtures/sample-target";
const cycleMs = Number(process.env.NIGHT_CYCLE_MS || 600000);
try { mkdirSync("runs/longrun", { recursive: true }); } catch {}
const logBuffer = [];
const log = (e) => {
  logBuffer.push(JSON.stringify({ at: new Date().toISOString(), ...e }) + "\n");
  try { appendFileSync("runs/longrun/longrun.jsonl", logBuffer.join("")); logBuffer.length = 0; }
  catch { /* write window closed (EDQUOT); buffer and retry on next log call */ }
};
log({ event: "longrun_started", target, cycleMs, pid: process.pid, omegaConnected: Boolean(process.env.OMEGA_CONNECTED) });
// Resume: continue cycle numbering after the last completed cycle in the
// existing JSONL (VM restart interrupted cycle 9 -> resume at cycle 10).
import { readFileSync, existsSync } from "node:fs";
let cycle = 0;
if (existsSync("runs/longrun/longrun.jsonl")) {
  for (const line of readFileSync("runs/longrun/longrun.jsonl", "utf8").split("\n")) {
    try { const e = JSON.parse(line); if (e.event === "cycle_complete" && e.cycle > cycle) cycle = e.cycle; } catch {}
  }
}
log({ event: "longrun_resumed", resume_from_cycle: cycle, next_cycle: cycle + 1, pid: process.pid });
for (;;) {
  cycle++;
  try {
    const r = await runNight({ target, runId: `longrun-cycle-${String(cycle).padStart(3, "0")}` });
    log({ event: "cycle_complete", cycle, receipts: r.receipts?.length ?? 0, findings: r.plan?.totalFindings ?? 0, omega: r.omega ? (r.omega.ok ? "reviewed" : "unavailable") : "not-connected", omegaSession: r.omega?.sessionId ?? null });
  } catch (err) {
    log({ event: "cycle_error", cycle, error: String(err?.message || err) });
  }
  await new Promise((res) => setTimeout(res, cycleMs));
}
