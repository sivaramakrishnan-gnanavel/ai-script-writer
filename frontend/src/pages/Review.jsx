import { Fragment, useRef, useState } from "react";
import { Mic } from "lucide-react";
import {
  fmts,
  docHtml,
  blocksOf,
  setBlocks,
  markText,
  replaceInBlock,
} from "../studio/model";
import { toast, listenOnce } from "../studio/voice";
import { Navigation, Formats, navigate } from "../components/Navigation";

export function generateVersion(m) {
  const docs = Object.fromEntries(fmts(m).map((f) => [f, docHtml(m, f)]));
  m.versions.push({ at: Date.now(), docs });
  m.done.r = 1;
  m.step = Math.max(m.step, 4);
  for (const [fmt, html] of Object.entries(docs))
    m.reports.push({
      fmt,
      html,
      original: true,
      lang: m.language || "English",
      ver: m.versions.length,
    });
}
const time = (t) =>
  new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
export function Review({ movie: m, fmt, setFmt, save, saving = false }) {
  const draft = useRef(null);
  const commentsPanel = useRef(null);
  const [, refresh] = useState(0),
    [selection, select] = useState(null),
    [editing, edit] = useState(false),
    [comment, setComment] = useState(""),
    [replacement, replace] = useState(null);
  const blocks = blocksOf(docHtml(m, fmt)),
    base = blocksOf(m.versions.at(-1)?.docs?.[fmt] || ""),
    all = m.comments,
    open = all.filter((c) => c.status === "open").length;
  function update() {
    save();
    refresh((n) => n + 1);
  }
  function selectPassage(e) {
    if (e.target.closest("button,.cm")) return;
    const s = getSelection(),
      quote = s.toString().trim();
    select(null);
    edit(false);
    if (!quote) return;
    const host = (n) => (n.nodeType === 3 ? n.parentElement : n).closest(".rb");
    const a = host(s.anchorNode);
    if (!a || a !== host(s.focusNode))
      return toast("Select words within a single line");
    select({
      quote,
      i: Number(a.dataset.i),
      rect: s.getRangeAt(0).getBoundingClientRect(),
    });
    setComment("");
    replace(null);
  }
  function add() {
    if (!comment.trim() && replacement === null) return;
    all.push({
      id: crypto.randomUUID(),
      fmt,
      i: selection.i,
      quote: selection.quote,
      text: comment.trim(),
      sugg: replacement,
      status: "open",
      at: Date.now(),
    });
    select(null);
    update();
    commentsPanel.current?.scrollIntoView({ block: "nearest" });
  }
  function apply(c) {
    const bl = blocksOf(docHtml(m, fmt));
    if (!bl[c.i]) return;
    replaceInBlock(bl[c.i], c.quote, c.sugg);
    setBlocks(m, fmt, bl);
    c.status = "resolved";
    update();
  }
  return (
    <>
      <Navigation
        movie={m}
        index={2}
        nextLabel={m.sample ? "View finished reports" : "Generate version"}
        onNext={() => {
          if (m.sample) return navigate(m.id, "reports");
          if (
            open &&
            !confirm(open + " comment(s) still open. Generate anyway?")
          )
            return;
          generateVersion(m);
          save();
          navigate(m.id, "reports");
        }}
      />
      <div className="wrap fit">
        <div className="ptitle">
          <div>
            <div className="eyebrow">STAGE 03 · QUALITY &amp; APPROVAL</div>
            <h2>
              Review <span>draft</span>
            </h2>
            <p>
              Comment on passages, revert individual edits, then generate an
              approved version.
            </p>
          </div>
          <Formats
            items={fmts(m)}
            selected={fmt}
            onChange={(v) => {
              select(null);
              setFmt(v);
            }}
          />
        </div>
        <div className="wgrid review-layout">
          <div className="panel wdoc" ref={draft}>
            <div className="canvas">
              <div
                className={"paper review " + (m.type === "film" ? "mono" : "")}
                id="doc"
                onMouseUp={m.sample ? undefined : selectPassage}
              >
                {blocks.map((b, i) => {
                  const comments = all.filter(
                      (c) => c.fmt === fmt && c.i === i,
                    ),
                    changed = base[i] && base[i].textContent !== b.textContent;
                  for (const c of comments)
                    if (c.status === "open") markText(b, c.quote);
                  return (
                    <Fragment key={i}>
                      <div
                        className={"rb " + (changed ? "changed" : "")}
                        data-i={i}
                      >
                        <div
                          dangerouslySetInnerHTML={{ __html: b.outerHTML }}
                        />
                        {changed && !m.sample && (
                          <button
                            className="revbtn"
                            onClick={() => {
                              const bl = blocksOf(docHtml(m, fmt));
                              bl[i] = base[i];
                              setBlocks(m, fmt, bl);
                              update();
                            }}
                          >
                            revert line
                          </button>
                        )}
                      </div>
                      {comments.map((c) => (
                        <div
                          key={c.id}
                          className={"cm " + (c.status === "open" ? "" : "res")}
                        >
                          <div className="row small">
                            <b>{m.sample ? "Sample reviewer" : "You"}</b>
                            <span className="muted">{time(c.at)}</span>
                            <span className="sp" />
                            <span className="badge">{c.status}</span>
                          </div>
                          <div className="muted small">on “{c.quote}”</div>
                          {c.text}
                          <div className="sg">
                            {c.sugg != null && (
                              <>
                                <del>− {c.quote}</del>
                                <ins>+ {c.sugg}</ins>
                              </>
                            )}
                          </div>
                          {!m.sample && <div className="row">
                            {c.sugg != null && c.status === "open" && (
                              <button onClick={() => apply(c)}>
                                Apply suggestion
                              </button>
                            )}
                            <button
                              onClick={() => {
                                c.status =
                                  c.status === "open" ? "resolved" : "open";
                                update();
                              }}
                            >
                              {c.status === "open" ? "Resolve" : "Reopen"}
                            </button>
                            <button
                              className="ghost"
                              onClick={() => {
                                m.comments = all.filter((x) => x !== c);
                                update();
                              }}
                            >
                              Delete
                            </button>
                          </div>}
                        </div>
                      ))}
                    </Fragment>
                  );
                })}
              </div>
            </div>
          </div>
          <div className="col2">
            <section className="panel side review-comments" ref={commentsPanel}>
              <div className="row">
                <h4>All comments ({all.length})</h4>
                <span className="small muted" role="status">{saving ? "Saving…" : ""}</span>
              </div>
              {all.length === 0 ? (
                <p className="muted small">
                  Select a passage in the draft to add the first comment.
                </p>
              ) : (
                <ul className="clist">
                  {[...all].reverse().map((c) => (
                    <li key={c.id}>
                    <button
                      type="button"
                      className="comment-link"
                      onClick={() => {
                        select(null);
                        setFmt(c.fmt);
                        requestAnimationFrame(() =>
                          draft.current
                            ?.querySelector('.rb[data-i="' + c.i + '"]')
                            ?.scrollIntoView({ block: "center" }),
                        );
                      }}
                    >
                      <small>
                        {c.fmt} · {c.status}
                      </small>
                      <q>{c.quote}</q>
                      {c.text && <span>{c.text}</span>}
                      {c.sugg != null && (
                        <span>Suggested replacement: {c.sugg}</span>
                      )}
                    </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <div className="panel side">
              <h4>Review summary</h4>
              <div className="row">
                <span className={"badge " + (open ? "warn" : "ok")}>
                  {open} open
                </span>
                <span className="badge">{all.length - open} resolved</span>
              </div>
            </div>
            <div className="panel side">
              <h4>Versions</h4>
              {m.versions.map((v, i) => (
                <div className="ver" key={i}>
                  <b>v{i + 1}</b>
                  <span className="muted small sp">{time(v.at)}</span>
                  {!m.sample && <button
                    className="small"
                    onClick={() => {
                      m.docs = { ...v.docs };
                      update();
                    }}
                  >
                    Revert all
                  </button>}
                </div>
              ))}
              {!m.versions.length && (
                <p className="muted small">No versions yet.</p>
              )}
            </div>
          </div>
        </div>
      </div>
      {selection &&
        (editing ? (
          <div
            className="sugg"
            style={{
              left: Math.max(
                8,
                Math.min(innerWidth - 360, selection.rect.left),
              ),
              top: Math.max(
                8,
                Math.min(innerHeight - 340, selection.rect.bottom + 10),
              ),
            }}
          >
            <div className="muted small">On “{selection.quote}”</div>
            <textarea
              placeholder="Comment… or tap Speak and say it"
              autoFocus
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
            <label className="small">
              <input
                type="checkbox"
                checked={replacement !== null}
                onChange={(e) =>
                  replace(e.target.checked ? selection.quote : null)
                }
              />{" "}
              Suggest replacement text
            </label>
            {replacement !== null && (
              <textarea
                value={replacement}
                onChange={(e) => replace(e.target.value)}
              />
            )}
            <div className="row">
              <button
                onClick={(e) =>
                  listenOnce(e.currentTarget, (t) =>
                    setComment((v) => [v, t].filter(Boolean).join(" ")),
                  )
                }
              >
                <Mic className="ic" /> Speak
              </button>
              <span className="sp" />
              <button onClick={() => select(null)}>Cancel</button>
              <button className="pri" onClick={add}>
                Comment
              </button>
            </div>
          </div>
        ) : (
          <div
            className="float"
            style={{
              left: Math.max(8, selection.rect.left),
              top: Math.max(8, selection.rect.top - 46),
            }}
          >
            <button onClick={() => edit(true)}>Comment / suggest</button>
          </div>
        ))}
    </>
  );
}
