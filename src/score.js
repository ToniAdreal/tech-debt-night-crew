const SEVERITY_WEIGHT = { critical: 40, major: 20, minor: 5 };
export function scoreFinding(f) {
  let s = SEVERITY_WEIGHT[f.severity] ?? 5;
  if (f.type === "security") s += 25;
  if (f.safeFix) s += 10;
  return s;
}
export function scoreFile(scan) {
  return scan.findings.reduce((a, f) => a + scoreFinding(f), 0);
}
export function rankFindings(scans) {
  const all = [];
  for (const s of scans) for (const f of s.findings) all.push({ path: s.path, ...f, score: scoreFinding(f) });
  return all.sort((a, b) => b.score - a.score);
}
