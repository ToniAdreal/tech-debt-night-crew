// SonarQube Cloud client. Without SONAR_TOKEN the crew falls back to local
// detectors and says so in every receipt (never fakes a Sonar result).
export async function fetchSonarIssues({ token = process.env.SONAR_TOKEN, projectKey = process.env.SONAR_PROJECT_KEY, host = process.env.SONAR_HOST_URL || "https://sonarcloud.io" } = {}) {
  if (!token || !projectKey) return { source: "local-fallback", issues: [], note: "SONAR_TOKEN/SONAR_PROJECT_KEY not set; local detectors used" };
  const url = `${host}/api/issues/search?componentKeys=${encodeURIComponent(projectKey)}&resolved=false&ps=100`;
  const res = await fetch(url, { headers: { Authorization: "Basic " + Buffer.from(token + ":").toString("base64") } });
  if (!res.ok) return { source: "sonar-error", issues: [], note: `Sonar API HTTP ${res.status}` };
  const data = await res.json();
  return { source: "sonarcloud", issues: (data.issues || []).map((i) => ({ key: i.key, rule: i.rule, severity: i.severity, message: i.message, component: i.component, line: i.line })), note: "live SonarQube Cloud issues" };
}
export async function fetchQualityGate({ token = process.env.SONAR_TOKEN, projectKey = process.env.SONAR_PROJECT_KEY, host = process.env.SONAR_HOST_URL || "https://sonarcloud.io" } = {}) {
  if (!token || !projectKey) return { status: "UNKNOWN", note: "no Sonar token configured" };
  const url = `${host}/api/qualitygates/project_status?projectKey=${encodeURIComponent(projectKey)}`;
  const res = await fetch(url, { headers: { Authorization: "Basic " + Buffer.from(token + ":").toString("base64") } });
  if (!res.ok) return { status: "UNKNOWN", note: `Sonar API HTTP ${res.status}` };
  const data = await res.json();
  return { status: data.projectStatus?.status || "UNKNOWN", note: "live quality gate" };
}
