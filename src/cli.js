import { runNight } from "./runner.js";
const cmd = process.argv[2] || "demo";
const target = process.env.NIGHT_TARGET || "fixtures/sample-target";
if (cmd === "demo") {
  const runId = "demo-" + new Date().toISOString().replace(/[:.]/g, "-");
  const first = await runNight({ target, runId, killAfter: 2 });
  console.log(JSON.stringify(first, null, 2));
  const second = await runNight({ target, runId, resume: true });
  console.log("RESUMED:", second.crashed === false, "report:", second.dir + "/MORNING_REPORT.md");
} else if (cmd === "scan" || cmd === "night-run") {
  const r = await runNight({ target });
  console.log(JSON.stringify({ runId: r.runId, dir: r.dir, receipts: r.receipts?.length }, null, 2));
} else if (cmd === "resume") {
  const runId = process.argv[3];
  const r = await runNight({ target, runId, resume: true });
  console.log(JSON.stringify({ runId: r.runId, crashed: r.crashed }, null, 2));
}
