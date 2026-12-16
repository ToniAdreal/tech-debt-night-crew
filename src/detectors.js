// Tech-debt detectors: pure functions over file text. No I/O here.
const SECURITY_PATTERNS = [
  { id: "sec-eval", re: /\beval\s*\(/, severity: "critical", title: "Use of eval() allows arbitrary code execution" },
  { id: "sec-innerhtml", re: /\.innerHTML\s*=/, severity: "major", title: "Assignment to innerHTML can lead to XSS" },
  { id: "sec-hardcoded-secret", re: /(password|secret|api[_-]?key)\s*[:=]\s*["'][^"']{4,}["']/i, severity: "critical", title: "Hardcoded credential in source" },
  { id: "sec-weak-random", re: /Math\.random\s*\(\s*\)/, severity: "minor", title: "Math.random is not suitable for security tokens" },
  { id: "sec-sql-concat", re: /(query|execute)\s*\(\s*["'`][^"'`]*["'`]\s*\+/, severity: "critical", title: "SQL built by string concatenation" },
];

export function detectTodos(text) {
  const hits = [];
  text.split("\n").forEach((line, i) => {
    const m = line.match(/\b(TODO|FIXME|XXX|HACK)\b:?\s*(.*)/);
    if (m) hits.push({ line: i + 1, kind: m[1], note: (m[2] || "").trim() });
  });
  return hits;
}

export function complexityProxy(text) {
  const branch = (text.match(/\b(if|else if|for|while|case|catch)\b/g) || []).length;
  const logical = (text.match(/&&|\|\|/g) || []).length;
  const ternary = (text.match(/\?[^:?]+:/g) || []).length;
  return 1 + branch + logical + ternary;
}

export function duplicateLines(text, minLen = 24) {
  const seen = new Map();
  const dupes = [];
  text.split("\n").forEach((line, i) => {
    const t = line.trim();
    if (t.length < minLen) return;
    if (seen.has(t)) dupes.push({ line: i + 1, firstLine: seen.get(t), text: t.slice(0, 80) });
    else seen.set(t, i + 1);
  });
  return dupes;
}

export function detectSecurity(text) {
  const hits = [];
  text.split("\n").forEach((line, i) => {
    for (const p of SECURITY_PATTERNS) {
      if (p.re.test(line)) hits.push({ line: i + 1, id: p.id, severity: p.severity, title: p.title });
    }
  });
  return hits;
}

export function scanFile(path, text) {
  const lines = text.split("\n").length;
  const todos = detectTodos(text);
  const security = detectSecurity(text);
  const dupes = duplicateLines(text);
  const complexity = complexityProxy(text);
  const findings = [];
  for (const s of security) findings.push({ type: "security", ...s, safeFix: false });
  for (const t of todos) findings.push({ type: "todo", severity: t.kind === "FIXME" ? "major" : "minor", line: t.line, id: "todo-" + t.kind.toLowerCase(), title: t.kind + ": " + t.note, safeFix: false });
  if (lines > 300) findings.push({ type: "size", severity: "major", line: 1, id: "size-long-file", title: `File has ${lines} lines (>300)`, safeFix: false });
  if (complexity > 25) findings.push({ type: "complexity", severity: "major", line: 1, id: "complexity-high", title: `Complexity proxy ${complexity} (>25)`, safeFix: false });
  for (const d of dupes) findings.push({ type: "duplicate", severity: "minor", line: d.line, id: "duplicate-line", title: `Duplicated line (first at ${d.firstLine})`, safeFix: false });
  const trailingWs = text.split("\n").filter((l) => /[ \t]+$/.test(l)).length;
  if (trailingWs > 0) findings.push({ type: "style", severity: "minor", line: 1, id: "style-trailing-whitespace", title: `${trailingWs} line(s) with trailing whitespace`, safeFix: true });
  if (text.length > 0 && !text.endsWith("\n")) findings.push({ type: "style", severity: "minor", line: lines, id: "style-final-newline", title: "Missing final newline", safeFix: true });
  return { path, lines, complexity, todos: todos.length, findings };
}
