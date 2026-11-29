import { facts, fmts, blocksOf, docHtml } from "./model";
export function answer(m, q, ctxSel) {
  if (m.type !== "film" && /summar|outline/i.test(q))
    return (
      blocksOf(docHtml(m, fmts(m)[0]))
        .filter(
          (b) => b.classList.contains("slug") || /^H[1-3]$/.test(b.tagName),
        )
        .map((b) => "• " + b.textContent)
        .join("\n") || "Start a turn with “Chapter …” to create headings."
    );
  const f = facts(m),
    ql = q.toLowerCase();
  if (ctxSel && !/^(summarize|show|read|list)/i.test(q)) {
    const sc = f.scenes.find((s) =>
      s.lines.some((l) => l.text.includes(ctxSel) || ctxSel.includes(l.text)),
    );
    return `“${ctxSel}”\n\nThis sits in the ${sc ? sc.loc.toLowerCase() : "story"}${sc ? ` scene with ${[...sc.chars].join(", ")}` : ""}. Select it in the document to improve, fix or shorten it.`;
  }
  if (ql.includes("summar"))
    return (
      f.scenes
        .map((s, i) => `${i + 1}. ${s.loc} — ${[...s.chars].join(", ")}`)
        .join("\n") || "No content yet."
    );
  if (ql.includes("location")) return f.locs.join("\n") || "None found.";
  if (ql.includes("prop")) return f.props.join(", ") || "None found.";
  const c = f.chars.find((c) => ql.includes(c.toLowerCase()));
  if (ql.includes("dialogue") || c) {
    const ls = f.scenes.flatMap((s) =>
      s.lines.filter((l) => l.k === "dlg" && (!c || l.who === c)),
    );
    return (
      ls.map((l) => `${l.who}: ${l.text}`).join("\n") || "No dialogue found."
    );
  }
  if (ql.includes("opening")) {
    const s = f.scenes[0];
    return s ? `Opens at ${s.loc}. ${s.lines[0].text}` : "No content yet.";
  }
  return "I can summarize, list locations/props, or read a character’s dialogue. Select text in the document for line-level help.";
}
