import { saveWorkspace, requestAI, currentAccount } from "./api";
import { sampleProjects } from "./sampleProjects";
export const KEY = "scriptwriter.v2";
const LEGACY_SEED = [
  {
    id: "m1",
    title: "The Last Platform",
    kind: "Short film",
    step: 1,
    done: {},
    poster: 0,
    turns: [
      [0, "quiet", "Meera folds her ticket into quarters. “One minute.”"],
      [
        17,
        "pause",
        "Father lifts the lunch bag through the window. “You forgot something.”",
      ],
      [
        34,
        "close-up",
        "Ravi sets a second cup beside the first. “He ordered two today.”",
      ],
      [
        51,
        "ambient",
        "Meera turns the photograph over. A platform number is pencilled on the back. “That was our first trip.”",
      ],
      [
        68,
        "quiet",
        "The guard checks his watch before lifting the flag. “Doors in thirty seconds.”",
      ],
      [85, "pause", "He loosens his grip on the handle. “Take it this time.”"],
      [
        102,
        "close-up",
        "Meera boards with the bag under her arm. “Call me when you get home.”",
      ],
      [
        119,
        "ambient",
        "She opens the bag. Two spoons knock together. “You packed for two.”",
      ],
    ].map((t) => ({ t: t[0], tag: t[1], text: t[2] })),
    locations: {
      0: "Coimbatore Station",
      1: "Train Carriage",
      2: "Tea Stall",
      3: "Footbridge",
    },
    drafts: {},
    notes: {},
    versions: [],
    reports: [],
  },
  {
    id: "m2",
    title: "Morning Filter",
    kind: "Creator video",
    step: 2,
    done: { n: 1 },
    poster: 1,
    turns: [],
    drafts: {},
    notes: {},
    versions: [],
    reports: [],
  },
  {
    id: "m3",
    title: "After the Rain",
    kind: "Feature film",
    step: 4,
    done: { n: 1, i: 1, r: 1 },
    poster: 2,
    turns: [],
    drafts: {},
    notes: {},
    versions: [],
    reports: [],
  },
];

export function studioPreviewProject() {
  const { sample: _sample, ...preview } = sampleProjects(toHTML)[0];
  return preview;
}

export function withCompletedSamples(movies) {
  const retained = movies.filter((movie) => {
    const legacy = LEGACY_SEED.find((seed) => seed.id === movie.id);
    if (!legacy || movie.title !== legacy.title || movie.kind !== legacy.kind ||
        movie.archived || movie.step !== legacy.step ||
        JSON.stringify(movie.done) !== JSON.stringify(legacy.done) ||
        JSON.stringify(movie.locations ?? {}) !== JSON.stringify(legacy.locations ?? {}) ||
        JSON.stringify(movie.turns) !== JSON.stringify(legacy.turns)) return true;
    return ["docs", "drafts", "notes", "versions", "reports", "comments", "chat", "sources", "bucket"]
      .some((field) => Object.keys(movie[field] ?? {}).length > 0);
  });
  const missing = sampleProjects(toHTML).filter(
    (sample) => !retained.some((movie) => movie.id === sample.id),
  );
  return missing.length || retained.length !== movies.length ? [...missing, ...retained] : movies;
}

export function loadProjects() {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY));
    if (Array.isArray(stored?.movies)) return stored.movies;
  } catch {}
  return [];
}
export function persist(movies) {
  try {
    localStorage.setItem(
      currentAccount === "local" ? KEY : KEY + "." + currentAccount,
      JSON.stringify({ movies }),
    );
  } catch {}
  const saved = saveWorkspace(movies);
  // Autosave handlers rely on the status banner. Awaiting workflows also need the error.
  saved.catch(() => {});
  return saved;
}
const esc = (s) =>
  String(s).replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );
const mm = (s) =>
  String(Math.floor(s / 60)).padStart(2, "0") +
  ":" +
  String(Math.floor(s % 60)).padStart(2, "0");
const TYPES = {
  film: ["Screenplay", "Character dialogue", "Scene breakdown"],
  book: ["Manuscript", "Chapter outline", "Names mentioned"],
  mom: ["Minutes", "Action items", "Decisions"],
};
const fmts = (m) => TYPES[m.type] || TYPES.film;
const HINT = {
  film: "Talk through the story the way you’d tell it to an actor — characters, dialogue, places, everything. Just keep talking.",
  book: "Explain your book out loud — start a turn with “Chapter …” to begin a new chapter. We’ll write it up.",
  mom: "Speak the meeting as it happens: discussion, decisions, who will do what. We’ll format the minutes.",
};
const typeOf = (k) =>
  k === "Book" ? "book" : k === "Meeting minutes" ? "mom" : "film";
const STOP = new Set([
  "The",
  "A",
  "An",
  "She",
  "He",
  "They",
  "It",
  "His",
  "Her",
  "Two",
  "One",
  "Doors",
]);
const LOCS = [
  "station",
  "carriage",
  "stall",
  "footbridge",
  "platform",
  "kitchen",
  "room",
  "street",
  "office",
  "house",
  "home",
  "car",
  "market",
  "school",
];
const PROPS = [
  "ticket",
  "bag",
  "lunch bag",
  "cup",
  "photograph",
  "watch",
  "flag",
  "spoons",
  "handle",
  "phone",
  "letter",
  "umbrella",
  "suitcase",
  "book",
  "keys",
];
function parse(m) {
  let last = null,
    loc = "UNSPECIFIED",
    scenes = [],
    cur = null,
    n = 0;
  m.turns.forEach((t, i) => {
    const dq = [...t.text.matchAll(/[“"]([^”"]+)[”"]/g)].map((x) => x[1]);
    const act = t.text
      .replace(/[“"][^”"]+[”"]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    let w = act.split(" ");
    let who = null;
    if (w[0] === "The" && w[1]) who = w[1][0].toUpperCase() + w[1].slice(1);
    else if (w[0] && /^[A-Z]/.test(w[0]) && !STOP.has(w[0]))
      who = w[0].replace(/[^A-Za-z]/g, "");
    if (who) last = who;
    const speaker = who || last || "UNKNOWN";
    const manual = m.locations && m.locations[i];
    const found = LOCS.find((l) => act.toLowerCase().includes(l));
    const nl =
      manual ||
      (found
        ? found[0].toUpperCase() +
          found.slice(1).toUpperCase().slice(0, 0) +
          found.slice(1)
        : null);
    if (!cur || (manual && manual !== cur.loc)) {
      loc = manual || loc;
      cur = {
        loc: (manual || loc).toUpperCase(),
        lines: [],
        chars: new Set(),
        props: new Set(),
      };
      scenes.push(cur);
    }
    if (act) cur.lines.push({ k: "act", text: act, i });
    dq.forEach((q) =>
      cur.lines.push({ k: "dlg", who: speaker.toUpperCase(), text: q, i }),
    );
    if (who || dq.length) cur.chars.add(speaker.toUpperCase());
    PROPS.forEach((p) => {
      if (t.text.toLowerCase().includes(p)) cur.props.add(p);
    });
  });
  return scenes;
}
function renderGeneric(m, f) {
  const out = [],
    T = m.turns.map((t) => t.text.replace(/\s+/g, " ").trim()).filter(Boolean);
  const sents = T.flatMap((t) => t.match(/[^.!?]+[.!?]*/g) || [])
    .map((x) => x.trim())
    .filter(Boolean);
  const head = (t) => /^(chapter|part|section|agenda)\b/i.test(t);
  if (["Manuscript", "Minutes", "Chapter outline"].includes(f)) {
    for (const t of T) {
      const first = (t.match(/^[^.!?]+[.!?]*/) || [t])[0];
      if (head(t)) {
        out.push({ k: "slug", text: first.toUpperCase() });
        const body = t.slice(first.length).trim();
        if (body && f !== "Chapter outline") out.push({ k: "act", text: body });
      } else {
        out.push({
          k: "act",
          text: f === "Chapter outline" ? "• " + first : t,
        });
      }
    }
  } else if (f === "Names mentioned") {
    const n = {};
    T.forEach((t) => {
      for (const x of t.matchAll(/(?<=[a-z,;] )[A-Z][a-z]+/g))
        n[x[0]] = (n[x[0]] || 0) + 1;
    });
    out.push({ k: "slug", text: "NAMES & PLACES" });
    Object.entries(n).forEach(([k, v]) =>
      out.push({ k: "act", text: `${k} (${v}×)` }),
    );
  } else {
    const re =
      f === "Action items"
        ? /\b(will|should|need to|needs to|must|action|follow up|to do)\b/i
        : /\b(decid|agree|approved|finali[sz]|confirmed)/i;
    out.push({ k: "slug", text: f.toUpperCase() });
    sents
      .filter((x) => re.test(x))
      .forEach((x) =>
        out.push({ k: "act", text: (f === "Action items" ? "☐ " : "✔ ") + x }),
      );
  }
  if (!out.length)
    out.push({ k: "act", text: "Nothing found in your narration yet." });
  return out;
}
function render(m, fmt) {
  if (m.type && m.type !== "film") return renderGeneric(m, fmt);
  const sc = parse(m),
    out = [];
  if (fmt === "Screenplay")
    sc.forEach((s) => {
      out.push({ k: "slug", text: s.loc });
      s.lines.forEach((l) => {
        if (l.k === "act") out.push({ k: "act", text: l.text });
        else {
          out.push({ k: "char", text: l.who });
          out.push({ k: "dlg", text: l.text });
        }
      });
    });
  if (fmt === "Character dialogue") {
    const by = {};
    sc.forEach((s) =>
      s.lines
        .filter((l) => l.k === "dlg")
        .forEach((l) => (by[l.who] = by[l.who] || []).push(l.text)),
    );
    Object.entries(by).forEach(([c, a]) => {
      out.push({ k: "slug", text: c });
      a.forEach((t) => out.push({ k: "dlg", text: t }));
    });
  }
  if (fmt === "Scene breakdown")
    sc.forEach((s, i) => {
      out.push({ k: "slug", text: `SCENE ${i + 1} — ${s.loc}` });
      out.push({
        k: "act",
        text: "Characters: " + ([...s.chars].join(", ") || "—"),
      });
      out.push({
        k: "act",
        text: "Props: " + ([...s.props].join(", ") || "—"),
      });
      out.push({
        k: "act",
        text: s.lines
          .filter((l) => l.k === "act")
          .map((l) => l.text)
          .join(" "),
      });
    });
  return out;
}
function facts(m) {
  const sc = parse(m);
  return {
    scenes: sc,
    chars: [...new Set(sc.flatMap((s) => [...s.chars]))],
    locs: [...new Set(sc.map((s) => s.loc))],
    props: [...new Set(sc.flatMap((s) => [...s.props]))],
  };
}

async function callAI(action, text, ctx) {
  return (await requestAI(action, text, ctx)).suggestions;
}

const toHTML = (lines) =>
  lines
    .map((l) => `<div class="ln ${l.k}">${esc(l.text) || "<br>"}</div>`)
    .join("");
function docHtml(m, f) {
  m.docs = m.docs || {};
  if (m.docs[f] == null) m.docs[f] = toHTML(render(m, f));
  return m.docs[f];
}
function blocksOf(html) {
  const d = document.createElement("div");
  d.innerHTML = html;
  const out = [];
  d.childNodes.forEach((n) => {
    if (n.nodeType === 1) out.push(n);
    else if (n.nodeType === 3 && n.data.trim()) {
      const x = document.createElement("div");
      x.textContent = n.data;
      out.push(x);
    }
  });
  return out;
}
const setBlocks = (m, f, bl) => {
  m.docs[f] = bl.map((b) => b.outerHTML).join("");
};
const plain = (html) =>
  blocksOf(html)
    .map((b) => b.textContent)
    .join("\n");
function replaceInBlock(el, q, sg) {
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) {
    const k = n.data.indexOf(q);
    if (k >= 0) {
      n.data = n.data.slice(0, k) + sg + n.data.slice(k + q.length);
      return;
    }
  }
  el.textContent = el.textContent.replace(q, () => sg);
}
function markText(root, q) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) {
    const k = n.data.indexOf(q);
    if (k >= 0) {
      const r = document.createRange();
      r.setStart(n, k);
      r.setEnd(n, k + q.length);
      r.surroundContents(document.createElement("mark"));
      return;
    }
  }
}

export {
  esc,
  fmts,
  HINT,
  typeOf,
  facts,
  callAI,
  docHtml,
  blocksOf,
  setBlocks,
  plain,
  replaceInBlock,
  markText,
  toHTML,
};

// Read the editable draft, including bare text nodes created by select-all and replace.
export function draftFacts(html, format, type) {
  const chars = new Set(),
    locs = new Set(),
    props = new Set(),
    scenes = [];
  function readLine(raw, kind) {
    const text = raw.trim();
    if (!text || type !== "film") return;
    const heading = text.match(
      /^(?:INT\.?\/EXT\.?|INT\.|EXT\.|SCENE\s+\d+\s*[—:-])\s*(.+)$/i,
    );
    const list = text.match(/^(Characters|Props):\s*(.*)$/i);
    if (list) {
      for (const item of list[2]
        .split(",")
        .map((v) => v.trim())
        .filter((v) => v && v !== "—")) {
        if (list[1].toLowerCase() === "props") props.add(item.toLowerCase());
        else chars.add(item.toUpperCase());
      }
      return;
    }
    if (heading || (kind === "slug" && format !== "Character dialogue")) {
      const location = (heading?.[1] || text)
        .replace(/\s+[-–—]\s+(DAY|NIGHT|DAWN|DUSK)$/i, "")
        .toUpperCase();
      locs.add(location);
      scenes.push(location);
      return;
    }
    if (
      kind === "char" ||
      (kind === "slug" && format === "Character dialogue")
    ) {
      chars.add(text.toUpperCase());
      return;
    }
    if (kind !== "dlg") {
      const first = text.match(/^([A-Z][a-z]+)\s+\p{Ll}/u)?.[1];
      if (first && !STOP.has(first)) chars.add(first.toUpperCase());
      else if (/^[A-Z][A-Z '-]*$/.test(text)) chars.add(text);
      for (const location of LOCS)
        if (new RegExp("\\b" + location + "\\b", "i").test(text))
          locs.add(location.toUpperCase());
    }
    for (const prop of PROPS)
      if (new RegExp("\\b" + prop + "\\b", "i").test(text)) props.add(prop);
  }
  for (const block of blocksOf(html)) {
    const kind = [...block.classList].find((c) =>
      ["slug", "char", "act", "dlg"].includes(c),
    );
    for (const br of block.querySelectorAll("br")) br.replaceWith("\n");
    for (const nested of block.querySelectorAll("div,p,li"))
      nested.prepend("\n");
    block.textContent.split("\n").forEach((line) => readLine(line, kind));
  }
  return { chars: [...chars], locs: [...locs], props: [...props], scenes };
}

export { render };

export function activeProjectCount(movies, account) {
  return movies.filter(
    (project) =>
      !project.archived &&
      (account !== "local" || !["m1", "m2", "m3", "sample-last-platform", "sample-morning-filter"].includes(project.id)),
  ).length;
}
