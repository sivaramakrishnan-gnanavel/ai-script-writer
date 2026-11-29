import { useState, useRef, useEffect } from "react";
import { MessageCircle, X, Mic, ArrowUp } from "lucide-react";
import { requestAI } from "../studio/api";
import { listenOnce } from "../studio/voice";
export function WritingChat({ movie, context, clear, close, log, setLog }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [draft, setDraft] = useState(""),
    msgs = useRef(null);
  useEffect(() => {
    msgs.current.scrollTop = msgs.current.scrollHeight;
  }, [log]);
  async function send(q) {
    if (!q.trim() || busy) return;
    setBusy(true);
    setError("");
    setDraft("");
    setLog((old) => [...old, { r: "u", t: q }]);
    try {
      const result = await requestAI("chat", q, {
        narration: movie.turns,
        drafts: movie.docs,
        selection: context,
        history: log.slice(-20),
      });
      setLog((old) => [...old, { r: "a", t: result.text }]);
    } catch (e) {
      setError(e.message);
      setDraft(q);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="panel chat">
      <div className="hd">
        <MessageCircle size={18} color="#4450e8" />
        Writing chat
        <span className="sp" />
        <button className="ghost" aria-label="Close chat" onClick={close}>
          <X className="ic" />
        </button>
      </div>
      <div className="msgs" ref={msgs}>
        {(log.length
          ? log
          : [
              {
                r: "a",
                t: "Ask me about any scene, character or line. Answers are grounded in the narration and current draft.",
              },
            ]
        ).map((m, i) => (
          <div className={"m " + m.r} key={i}>
            {m.t}
          </div>
        ))}
      </div>
      {busy && <p role="status">Thinking…</p>}
      {error && <p role="alert">{error}</p>}
      <div className="chips">
        {[
          "Summarize this draft",
          "Show scene locations",
          "Read character dialogue",
          "List props",
        ].map((q) => (
          <button
            disabled={busy}
            className="chip"
            key={q}
            onClick={() => send(q)}
          >
            {q}
          </button>
        ))}
      </div>
      {context && (
        <div className="ctx">
          ↳ <span>{context}</span>
          <button className="ghost" aria-label="Clear passage" onClick={clear}>
            <X size={14} />
          </button>
        </div>
      )}
      <form
        className="askrow"
        onSubmit={(e) => {
          e.preventDefault();
          send(draft);
        }}
      >
        <input
          placeholder="Ask AI anything…"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button
          type="button"
          title="Speak"
          onClick={(e) => listenOnce(e.currentTarget, send)}
        >
          <Mic className="ic" />
        </button>
        <button disabled={busy} className="pri" title="Send">
          <ArrowUp className="ic" />
        </button>
      </form>
    </div>
  );
}
