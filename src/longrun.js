// 6+ hour unattended run: cycles the full night pipeline, structured JSONL
// timestamps throughout. Stop with SIGTERM; state lives in runs/longrun/.
import { runNight } from "./runner.js";
import { appendFileSync, mkdirSync } from "node:fs";
const target = process.env.NIGHT_TARGET || "fixtures/sample-target";
const cycleMs = Number(process.env.NIGHT_CYCLE_MS || 600000);
mkdirSync("runs/longrun", { recursive: true });
const log = (e) => appendFileSync("runs/longrun/longrun.jsonl", JSON.stringify({ at: new Date().toISOString(), ...e }) + "\n");
log({ event: "longrun_started", target, cycleMs, pid: process.pid });
let cycle = 0;
for (;;) {
  cycle++;
  try {
    const r = await runNight({ target, runId: `longrun-cycle-${String(cycle).padStart(3, "0")}` });
    log({ event: "cycle_complete", cycle, receipts: r.receipts?.length ?? 0, findings: r.plan?.totalFindings ?? 0 });
  } catch (err) {
    log({ event: "cycle_error", cycle, error: String(err?.message || err) });
  }
  await new Promise((res) => setTimeout(res, cycleMs));
}
