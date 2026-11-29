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
