// The editor emits the whole transcript on each keystroke. Keep links on the
// unchanged prefix and suffix. Rewritten lines become the writer's own text.
export function editTranscript(previous, transcript) {
  const lines = transcript
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
  let first = 0;
  while (
    first < Math.min(lines.length, previous.length) &&
    lines[first] === previous[first].text
  )
    first++;
  let suffix = 0;
  while (
    suffix < Math.min(lines.length, previous.length) - first &&
    lines[lines.length - 1 - suffix] ===
      previous[previous.length - 1 - suffix].text
  )
    suffix++;
  return [
    ...previous.slice(0, first),
    ...lines
      .slice(first, lines.length - suffix)
      .map((text) => ({ t: 0, text })),
    ...previous.slice(previous.length - suffix),
  ];
}

export function narrationSummary(transcript, locale = "en") {
  const sentences = Array.from(
    new Intl.Segmenter(locale, { granularity: "sentence" }).segment(transcript),
    ({ segment }) => segment.replace(/\s+/g, " ").trim(),
  ).filter(Boolean);
  const compact = (sentence = "") => {
    if (sentence.length <= 110) return sentence;
    const excerpt = sentence.slice(0, 110);
    const boundary = excerpt.lastIndexOf(" ");
    return (boundary > 60 ? excerpt.slice(0, boundary) : excerpt) + "…";
  };
  return {
    resume: compact(sentences.at(-1)),
    recap: [sentences[0], sentences[Math.floor(sentences.length / 2)]]
      .filter((sentence, index, selected) => sentence && selected.indexOf(sentence) === index)
      .map(compact)
      .join(" "),
  };
}
