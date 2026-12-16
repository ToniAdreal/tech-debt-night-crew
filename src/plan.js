import { rankFindings } from "./score.js";
export function buildPlan(scans) {
  const ranked = rankFindings(scans);
  return {
    generatedAt: new Date().toISOString(),
    totalFindings: ranked.length,
    securityFirst: ranked.filter((f) => f.type === "security"),
    safeFixes: ranked.filter((f) => f.safeFix),
    needsHumanOrTirion: ranked.filter((f) => !f.safeFix),
    ranked,
  };
}
