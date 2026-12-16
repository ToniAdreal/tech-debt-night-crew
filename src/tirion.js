import { spawnSync } from "node:child_process";
// Hand a security finding to Tirion headlessly. If no model provider is
// configured, Tirion exits with a clear error and we record that honestly.
export function tirionFixPrompt(finding, fileText) {
  return `Fix this SonarQube ${finding.severity} security issue in ${finding.path} line ${finding.line}: ${finding.title}. Minimal change, keep behavior, run tests. Context:\n${fileText.slice(0, 2000)}`;
}
export function callTirion(finding, fileText, { bin = process.env.TIRION_BIN || "tirion", timeoutMs = 120000 } = {}) {
  const r = spawnSync(bin, ["--prompt", tirionFixPrompt(finding, fileText)], { encoding: "utf8", timeout: timeoutMs });
  if (r.error) return { ok: false, reason: `tirion spawn failed: ${r.error.message}` };
  const out = (r.stdout || "") + (r.stderr || "");
  if (/no provider is configured/i.test(out)) return { ok: false, reason: "tirion: no model provider configured (run `tirion auth login --setup` or `tirion auth set <provider>`)" };
  if (r.status !== 0) return { ok: false, reason: `tirion exit ${r.status}: ${out.slice(0, 300)}` };
  return { ok: true, output: out.slice(0, 2000) };
}
