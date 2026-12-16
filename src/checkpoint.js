import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname } from "node:path";
export function newCheckpoint(runId) {
  return { runId, startedAt: new Date().toISOString(), completedFiles: [], scans: [], events: [] };
}
export function saveCheckpoint(path, cp) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(cp, null, 2));
}
export function loadCheckpoint(path) {
  if (!existsSync(path)) return null;
  return JSON.parse(readFileSync(path, "utf8"));
}
export function logEvent(cp, event, detail = {}) {
  cp.events.push({ at: new Date().toISOString(), event, ...detail });
}
