// Whitelisted mechanical fixes only. Anything semantic goes to Tirion/human.
export function applySafeFixes(text) {
  const applied = [];
  let out = text.split("\n").map((l) => l.replace(/[ \t]+$/, "")).join("\n");
  if (out !== text) applied.push("style-trailing-whitespace");
  if (out.length > 0 && !out.endsWith("\n")) { out += "\n"; applied.push("style-final-newline"); }
  return { text: out, applied };
}
