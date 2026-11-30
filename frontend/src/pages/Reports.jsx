import { api, requestAI, flushWorkspace, API_BASE } from "../studio/api";
import {
  planTranslations,
  resumeTranslations,
  translationRequestId,
} from "../studio/translation";
import { Dropdown } from "../components/Dropdown";
import { useState } from "react";
import { Share2, ArrowRight } from "lucide-react";
import { Navigation } from "../components/Navigation";
import { fmts, plain, toHTML, esc, blocksOf } from "../studio/model";
import { toast } from "../studio/voice";
const languages = [
  "English",
  "தமிழ்",
  "हिन्दी",
  "తెలుగు",
  "മലയാളം",
  "Français",
  "Español",
];
const content = (r) => r.html || toHTML(r.draft || []);
export function Reports({ movie: m, save }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const source = m.language || "English",
    targets = languages.filter((l) => l !== source);
  const [lang, setLang] = useState(targets[0]),
    [opened, open] = useState(null),
    [, refresh] = useState(0);
  const original = (r) => r.original ?? (!r.pending && r.lang === source);
  const latest = Math.max(
    0,
    ...m.reports.filter(original).map((report) => report.ver),
  );
  const current = m.reports.filter((r) => original(r) && r.ver === latest);
  const rows = [
    [
      "Original documents",
      current.length ? source + " · Version " + latest : source,
      current,
    ],
  ];
  for (const l of new Set(
    m.reports.filter((r) => !original(r)).map((r) => r.lang),
  ))
    rows.push([
      l + " documents",
      "Translation",
      m.reports.filter((r) => !original(r) && r.lang === l),
    ]);
  const old = m.reports.filter((r) => original(r) && r.ver < latest);
  if (old.length) rows.push(["Earlier versions", source, old]);
  async function share(r) {
    if (!r) return toast("Nothing to share yet");
    try {
      await navigator.clipboard.writeText(
        m.title + " — " + r.fmt + "\n" + plain(content(r)),
      );
      toast("Copied to clipboard — paste to share");
    } catch {
      toast("Copy failed");
    }
  }
  async function download(r) {
    try {
      if (!m.sample) await save();
      await flushWorkspace();
      const response = await fetch(
        API_BASE +
          "/projects/" +
          encodeURIComponent(m.id) +
          "/reports/" +
          m.reports.indexOf(r) +
          "/export",
      );
      if (!response.ok) throw Error((await response.json()).detail);
      const u = URL.createObjectURL(await response.blob()),
        a = document.createElement("a");
      a.href = u;
      a.download = m.title + " - " + r.fmt + " (" + r.lang + ").docx";
      a.click();
      setTimeout(() => URL.revokeObjectURL(u), 1000);
    } catch (e) {
      setError(e.message);
    }
  }

  async function add() {
    const remaining = current.filter(
      (report) =>
        !m.reports.some(
          (r) =>
            !r.pending &&
            r.lang === lang &&
            r.fmt === report.fmt &&
            r.ver === latest,
        ),
    );
    if (!remaining.length) return;
    setBusy(true);
    setError("");
    const blocksFor = (report) =>
      blocksOf(content(report)).map((b) => ({
        k:
          ["slug", "char", "dlg"].find((k) => b.classList.contains(k)) || "act",
        text: b.textContent,
      }));
    async function retain(report, result) {
      m.reports = m.reports.filter(
        (r) =>
          !(
            r.pending &&
            r.lang === lang &&
            r.ver === latest &&
            r.fmt === report.fmt
          ),
      );
      m.reports.push({
        fmt: report.fmt,
        lang,
        ver: latest,
        original: false,
        html: toHTML(result.blocks),
      });
      refresh((n) => n + 1);
      await save();
      await flushWorkspace();
    }
    try {
      const requests = [];
      // Recover completed responses before checking the remaining allowance.
      // A lost HTTP response may have consumed the last available page.
      for (const report of remaining) {
        const text = JSON.stringify(blocksFor(report));
        const request_id = await translationRequestId(
          m.id,
          latest,
          report.fmt,
          lang,
          text,
          source,
        );
        const cached = await api("/ai/translations/" + request_id);
        if (cached.result) await retain(report, cached.result);
        else requests.push({ report, text, request_id });
      }
      if (!requests.length) return;
      const allowance = await api("/billing");
      const available = Math.max(
        0,
        allowance.plans[allowance.plan].pages - (allowance.usage.pages || 0),
      );
      const { selected, pages, deferred } = planTranslations(
        requests,
        (request) =>
          Math.max(1, Math.ceil(request.text.trim().split(/\s+/).length / 250)),
        available,
      );
      if (!selected.length) {
        setError(
          "No remaining document fits your translation allowance. Open Plans & usage to review your options.",
        );
        return;
      }
      if (
        !confirm(
          "Translate " +
            selected.length +
            " of " +
            requests.length +
            " documents into " +
            lang +
            " using " +
            pages +
            " translation page(s)?" +
            (deferred
              ? " " + deferred + " document(s) will remain for later."
              : ""),
        )
      )
        return;
      await resumeTranslations(
        selected,
        ({ report, text, request_id }) =>
          requestAI(
            "translate",
            text,
            { sourceLanguage: source },
            { language: lang, format: report.fmt, request_id },
          ),
        ({ report }, result) => retain(report, result),
      );
      if (deferred)
        setError(
          selected.length +
            " translated document(s) saved. " +
            deferred +
            " remain; your current translation allowance is insufficient.",
        );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Navigation
        movie={m}
        index={3}
        nextIcon={<Share2 className="ic" />}
        nextLabel="Share"
        onNext={() => share(current[0])}
      />
      <div className="wrap fit">
        <div className="ptitle">
          <div>
            <div className="eyebrow">STAGE 04 · FINAL DELIVERABLES</div>
            <h2>
              Generated <span>reports</span>
            </h2>
            <p>
              Finalized screenplay, dialogue and scene breakdown versions ready
              to share.
            </p>
          </div>
          {!m.sample && <div className="row">
            <Dropdown
              aria-label="Translation language"
              value={lang}
              onChange={(e) => setLang(e.target.value)}
            >
              {targets.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </Dropdown>
            <button disabled={busy || !current.length} onClick={add}>
              {busy ? "Translating…" : "+ Add language"}
            </button>
          </div>}
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="scroll">
          {rows.map(([title, sub, items]) => (
            <section className="rowsec" key={title}>
              <div className="rh">
                <h3>{title}</h3>
                <span className="muted small">
                  {sub}
                  {items.length > 0 &&
                    " · " +
                      items.length +
                      " document" +
                      (items.length === 1 ? "" : "s")}
                </span>
              </div>
              <div className="rail">
                {items.map((r) => (
                  <div key={[r.lang, r.fmt, r.ver].join("-")}>
                    <div
                      className={
                        "poster p" + Math.max(0, fmts(m).indexOf(r.fmt))
                      }
                      style={{ cursor: "pointer" }}
                      onClick={() => open(r)}
                    >
                      {r.fmt}
                    </div>
                    <div className="kind small muted" style={{ marginTop: 8 }}>
                      {r.lang} · Version {r.ver}{" "}
                      {r.pending && (
                        <span className="badge warn">translation pending</span>
                      )}
                    </div>
                    <div
                      className="name"
                      style={{ font: "500 19px var(--serif)" }}
                    >
                      {r.fmt}
                    </div>
                    <div className="links">
                      {[
                        ["Open", open],
                        ["Share", share],
                        ["Export", download],
                      ].map(([label, fn]) => (
                        <a
                          href="#"
                          key={label}
                          onClick={(e) => {
                            e.preventDefault();
                            fn(r);
                          }}
                        >
                          {label} <ArrowRight className="ic" />
                        </a>
                      ))}
                    </div>
                  </div>
                ))}
                {!items.length && (
                  <p className="muted small">
                    Generate a version in Review to see the original documents
                    here.
                  </p>
                )}
              </div>
            </section>
          ))}
        </div>
      </div>
      {opened && (
        <div className="modal">
          <div className="box" style={{ width: "min(900px,94vw)" }}>
            <div className="row">
              <h3 style={{ fontSize: 26 }}>
                {opened.fmt} · {opened.lang}
              </h3>
              <span className="sp" />
              <button onClick={() => open(null)}>Close</button>
            </div>
            <div
              className="canvas"
              style={{ maxHeight: "68vh", borderRadius: 12 }}
            >
              <div
                className={"paper " + (m.type === "film" ? "mono" : "")}
                style={{
                  margin: "14px auto",
                  padding: "40px 48px",
                  minHeight: 0,
                }}
                dangerouslySetInnerHTML={{
                  __html: opened.pending
                    ? "Translation unavailable. Use Add language to retry."
                    : content(opened),
                }}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
