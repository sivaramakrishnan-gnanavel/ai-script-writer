// Stable across page reloads, retries and a lost HTTP response. The account is
// part of the server cache key; changed source text gets a new request ID.
export async function translationRequestId(
  project,
  version,
  format,
  language,
  text,
  sourceLanguage,
) {
  const input = JSON.stringify([
    project,
    version,
    format,
    language,
    text,
    sourceLanguage,
  ]);
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(input),
  );
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function planTranslations(reports, pagesOf, available) {
  const selected = [];
  let pages = 0;
  for (const report of reports) {
    const units = pagesOf(report);
    if (pages + units > available) continue;
    selected.push(report);
    pages += units;
  }
  return { selected, pages, deferred: reports.length - selected.length };
}

export async function resumeTranslations(reports, translate, retain) {
  for (const report of reports) {
    const result = await translate(report);
    // Each durable result is retained before another paid request starts.
    await retain(report, result);
  }
}
