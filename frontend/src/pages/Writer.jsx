import { Dropdown } from "../components/Dropdown";
import { useState, useRef, useLayoutEffect, useMemo } from "react";
import { User, MapPin, Box, Film, ChevronDown, Filter } from "lucide-react";
import { Navigation, Formats, navigate } from "../components/Navigation";
import { EditorToolbar } from "../components/EditorToolbar";
import { WritingChat } from "../components/WritingChat";
import { draftFacts, fmts, docHtml } from "../studio/model";
import { bindEditor } from "../studio/editor";

export function Writer({ movie: m, save, fmt, setFmt, preview = false }) {
  const [chat, showChat] = useState(true),
    [expanded, expand] = useState(true),
    [filter, setFilter] = useState(""),
    [bucket, setBucketState] = useState(m.bucket || []),
    [context, setContext] = useState(""),
    [log, setLogState] = useState(m.chat || []);
  const setLog = (update) =>
    setLogState((old) => {
      const next = typeof update === "function" ? update(old) : update;
      m.chat = next;
      save();
      return next;
    });
  const setBucket = (update) =>
    setBucketState((old) => {
      const next = typeof update === "function" ? update(old) : update;
      m.bucket = next;
      save();
      return next;
    });
  const [, refreshDraft] = useState(0);
  const html = docHtml(m, fmt);
  const f = useMemo(() => draftFacts(html, fmt, m.type), [html, fmt, m.type]);
  const paper = useRef(null),
    groups = [
      ["Characters", User, f.chars],
      ["Locations", MapPin, f.locs],
      ["Props", Box, f.props],
    ];
  useLayoutEffect(() => {
    paper.current.innerHTML = docHtml(m, fmt);
  }, [m, fmt]);
  useLayoutEffect(
    () =>
      preview || m.sample ? undefined : bindEditor({
        m,
        fmt,
        save,
        onEdit: () => refreshDraft((n) => n + 1),
        filter,
        bucket,
        onContext: (text) => {
          setContext(text);
          showChat(true);
        },
        onBucket: (item) => setBucket((items) => [...items, item]),
      }),
    [m, fmt, filter, bucket, expanded, save, preview],
  );
  useLayoutEffect(() => {
    if (filter && ![...f.chars, ...f.locs, ...f.props].includes(filter))
      setFilter("");
  }, [f, filter]);
  return (
    <>
      <Navigation
        movie={m}
        index={1}
        nextLabel={m.sample ? "View review" : "Send to review"}
        onNext={() => {
          if (m.sample) return navigate(m.id, "review");
          m.done.i = 1;
          m.step = Math.max(3, m.step);
          save();
          navigate(m.id, "review");
        }}
      />
      <div className="wrap fit">
        <div className="ptitle">
          <div>
            <div className="eyebrow">STAGE 02 · CO-CREATION STUDIO</div>
            <h2>
              Ideation <span>&amp; Writer</span>
            </h2>
            <p>
              Shape scenes, dialogue and details without losing the director’s
              original intent.
            </p>
          </div>
          <Formats
            items={fmts(m)}
            selected={fmt}
            onChange={(v) => {
              setFmt(v);
              setFilter("");
            }}
          />
        </div>
        <div
          className={
            "wgrid writer-grid " + (chat && !m.sample ? "chat-visible" : "chat-hidden")
          }
        >
          <div className="panel wdoc">
            <div className="fbar">
              <button className="ghost" onClick={() => expand(!expanded)}>
                <Filter className="ic" /> Filters &amp; bucket{" "}
                <span className={"chev " + (expanded ? "open" : "")}>
                  <ChevronDown className="ic" />
                </span>
                {filter && " · " + filter}
                {bucket.length > 0 && " · " + bucket.length + " saved"}
              </button>
              {expanded && (
                <div className="fbody">
                  {groups.flatMap(([name, Icon, items]) =>
                    items.map((v) => (
                      <button
                        className={"pill " + (filter === v ? "on" : "")}
                        key={name + v}
                        onClick={() => setFilter(v)}
                      >
                        <Icon className="ic" /> {v.toLowerCase()}
                      </button>
                    )),
                  )}
                  {!groups.some((g) => g[2].length > 0) && (
                    <span className="muted small">
                      Filters appear for film projects.
                    </span>
                  )}
                  {filter && (
                    <button className="pill" onClick={() => setFilter("")}>
                      clear ✕
                    </button>
                  )}
                  {!m.sample && bucket.map((v, i) => (
                    <span key={i}>
                      <button className="pill" data-use={i}>
                        ＋ {v.t.slice(0, 32)}
                      </button>
                      <button
                        className="ghost small"
                        onClick={() =>
                          setBucket(bucket.filter((_, j) => i !== j))
                        }
                      >
                        ✕
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
            {!m.sample && <EditorToolbar onChat={() => showChat(!chat)} />}
            <div className="canvas" id="canvas">
              <div
                className={"paper " + (m.type === "film" ? "mono" : "")}
                id="paper"
                contentEditable={!m.sample}
                suppressContentEditableWarning
                spellCheck={false}
                ref={paper}
              />
            </div>
            {!m.sample && <div className="status">
              <span id="wc" />
              <span className="sp" />
              Zoom{" "}
              <Dropdown aria-label="Document zoom" id="zm" defaultValue="100">
                {[80, 100, 125, 150].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </Dropdown>
              %
            </div>}
          </div>
          {chat && !m.sample && (
            <WritingChat
              movie={m}
              context={context}
              clear={() => setContext("")}
              close={() => showChat(false)}
              log={log}
              setLog={setLog}
            />
          )}
          <aside className="panel insight-panel">
            <div className="insight-header">
              <span className="eyebrow">STORY INTELLIGENCE</span>
              <h3>Script insights</h3>
              <p>Explore what’s present in this draft.</p>
            </div>
            <div className="insight-group">
              <div className="insight-title">
                <Film className="ic" />
                <b>Scene structure</b>
                <span>{f.scenes.length}</span>
              </div>
              <div className="scene-bar">
                <span />
                <span />
                <span />
              </div>
              <div className="muted small">
                {f.scenes.length} detected scene
                {f.scenes.length === 1 ? "" : "s"} · screenplay draft
              </div>
            </div>
            {groups.map(([name, Icon, items]) => (
              <div className="insight-group" key={name}>
                <div className="insight-title">
                  <Icon className="ic" />
                  <b>{name}</b>
                  <span>{items.length}</span>
                </div>
                <div className="insight-chips">
                  {items.length ? (
                    items.map((v) => (
                      <button
                        key={v}
                        className="insight-chip"
                        onClick={() => {
                          setFilter(v);
                          expand(true);
                        }}
                      >
                        {v}
                      </button>
                    ))
                  ) : (
                    <span className="muted small">Not identified yet</span>
                  )}
                </div>
              </div>
            ))}
            <div className="insight-help">
              <b>✦ Smart selection</b>
              <p>
                Select any passage in the editor to improve it, ask a question,
                or save an alternative.
              </p>
            </div>
          </aside>
        </div>
      </div>
    </>
  );
}
