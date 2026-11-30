import { useState, useRef, useEffect } from "react";
import {
  CircleAlert,
  MessageSquareText,
  X,
  Mic,
  MicOff,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  SquarePen,
  Copy,
  Volume2,
  Square,
  Check,
} from "lucide-react";
import { streamWritingChat } from "../studio/api";
import { toast } from "../studio/voice";

const prompts = [
  "Summarize this draft",
  "Show scene locations",
  "Read character dialogue",
  "List props",
];

export function WritingChat({ movie, context, clear, close, log, setLog }) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [partial, setPartial] = useState("");
  const [error, setError] = useState(null);
  const [draft, setDraft] = useState("");
  const [copied, setCopied] = useState(null);
  const [reading, setReading] = useState(null);
  const [listening, setListening] = useState(false);
  const [atBottom, setAtBottom] = useState(true);
  const msgs = useRef(null);
  const input = useRef(null);
  const request = useRef(null);
  const utterance = useRef(null);
  const dictation = useRef(null);

  function jumpToLatest() {
    msgs.current.scrollTop = msgs.current.scrollHeight;
    setAtBottom(true);
  }
  useEffect(() => {
    if (atBottom) jumpToLatest();
  }, [log, partial, progress, atBottom]);
  useEffect(() => {
    const field = input.current;
    field.style.height = "auto";
    field.style.height = Math.min(field.scrollHeight, 124) + "px";
  }, [draft]);
  useEffect(
    () => () => {
      const controller = request.current;
      request.current = null;
      controller?.abort();
      if (utterance.current) window.speechSynthesis.cancel();
      const active = dictation.current;
      dictation.current = null;
      active?.recognizer.abort();
    },
    [],
  );

  function toggleDictation() {
    const active = dictation.current;
    if (active?.keepListening) {
      active.keepListening = false;
      active.recognizer.stop();
      setListening(false);
      return;
    }
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Speech)
      return toast("Dictation needs a browser with speech recognition.");
    const recognizer = new Speech();
    const session = { recognizer, keepListening: true };
    dictation.current = session;
    active?.recognizer.abort();
    recognizer.continuous = true;
    recognizer.interimResults = false;
    recognizer.lang = document.documentElement.lang || "en-US";
    function finish() {
      if (dictation.current !== session) return;
      dictation.current = null;
      setListening(false);
    }
    function start() {
      try {
        recognizer.start();
        setListening(true);
      } catch {
        finish();
        toast("Could not start dictation.");
      }
    }
    recognizer.onresult = (event) => {
      if (dictation.current !== session) return;
      const words = Array.from(event.results)
        .slice(event.resultIndex)
        .filter((result) => result.isFinal)
        .map((result) => result[0].transcript.trim())
        .filter(Boolean);
      if (words.length)
        setDraft((value) => [value, ...words].filter(Boolean).join(" "));
    };
    recognizer.onend = () => {
      if (dictation.current !== session) return;
      if (session.keepListening) start();
      else {
        finish();
        input.current?.focus();
      }
    };
    recognizer.onerror = (event) => {
      if (dictation.current !== session || event.error === "no-speech") return;
      finish();
      if (event.error !== "aborted")
        toast("Dictation stopped. Check microphone access and try again.");
    };
    start();
  }

  function stopReading() {
    if (utterance.current) window.speechSynthesis.cancel();
    utterance.current = null;
    setReading(null);
  }

  function readAloud(text, index) {
    stopReading();
    if (reading === index) return;
    const voice = new SpeechSynthesisUtterance(text);
    voice.lang = document.documentElement.lang || "en";
    const finish = () => {
      if (utterance.current !== voice) return;
      utterance.current = null;
      setReading(null);
    };
    voice.onend = finish;
    voice.onerror = finish;
    utterance.current = voice;
    setReading(index);
    window.speechSynthesis.speak(voice);
  }

  async function copy(text, index) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(index);
      toast("Response copied");
    } catch {
      toast("Could not copy the response.");
    }
  }

  async function send(question, retry = null) {
    const q = question.trim();
    if (!q || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setProgress("Sending question");
    setPartial("");
    setError(null);
    setDraft("");
    setCopied(null);
    setAtBottom(true);
    const selection = retry ? retry.selection : context;
    const history = retry ? retry.history : log.slice(-20);
    if (!retry) setLog((old) => [...old, { r: "u", t: q }]);
    let reply = "";
    try {
      await streamWritingChat(
        q,
        {
          narration: movie.turns,
          drafts: movie.docs,
          selection,
          history,
        },
        {
          signal: controller.signal,
          onEvent(event) {
            if (request.current !== controller) return;
            if (event.type === "status") setProgress(event.message);
            if (event.type === "delta") {
              reply += event.text;
              setPartial(reply);
            }
          },
        },
      );
      if (request.current === controller && reply.trim()) {
        setLog((old) => [...old, { r: "a", t: reply }]);
      }
    } catch (e) {
      if (request.current !== controller) return;
      if (controller.signal.aborted) {
        if (reply.trim()) setLog((old) => [...old, { r: "a", t: reply }]);
      } else {
        setError({
          question: q,
          selection,
          history,
          message: e.message || "Try sending your message again.",
          allowanceReached:
            e.status === 403 &&
            e.message?.startsWith("Your studio plan allowance is exhausted."),
        });
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
        setProgress("");
        setPartial("");
      }
    }
  }

  return (
    <div className="panel chat writing-chat">
      <div className="hd">
        <span className="chat-avatar">
          <MessageSquareText size={18} />
        </span>
        Draft assistant
        <span className="sp" />
        <button
          type="button"
          className="ghost"
          aria-label="Clear chat"
          title="Start a new chat"
          disabled={busy || listening || (!log.length && !draft && !error)}
          onClick={() => {
            stopReading();
            setLog([]);
            setDraft("");
            setError(null);
            setCopied(null);
            clear();
          }}
        >
          <SquarePen size={16} />
        </button>
        <button
          type="button"
          className="ghost"
          aria-label="Close chat"
          onClick={close}
        >
          <X className="ic" />
        </button>
      </div>
      <div
        className="msgs"
        ref={msgs}
        aria-label="Conversation"
        onScroll={(e) => {
          const panel = e.currentTarget;
          setAtBottom(
            panel.scrollHeight - panel.scrollTop - panel.clientHeight < 56,
          );
        }}
      >
        {!log.length && (
          <div className="writing-chat-empty">
            <h3>Talk through your draft</h3>
            <p>Ask about a scene, a character, or a passage you’ve selected.</p>
          </div>
        )}
        {log.map((message, i) => (
          <div className={"m " + message.r} key={i}>
            <div>{message.t}</div>
            {message.r === "a" && (
              <div className="chat-response-actions">
                <button
                  type="button"
                  className="ghost"
                  title="Copy response"
                  aria-label="Copy response"
                  onClick={() => copy(message.t, i)}
                >
                  {copied === i ? <Check size={15} /> : <Copy size={15} />}
                </button>
                {"speechSynthesis" in window && (
                  <button
                    type="button"
                    className="ghost"
                    title={reading === i ? "Stop reading" : "Read aloud"}
                    aria-label={reading === i ? "Stop reading" : "Read aloud"}
                    onClick={() => readAloud(message.t, i)}
                  >
                    {reading === i ? (
                      <Square size={14} />
                    ) : (
                      <Volume2 size={16} />
                    )}
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
        {busy && (
          <div className="m a chat-streaming">
            {partial ? (
              <>
                {partial}
                <span className="chat-stream-cursor" aria-hidden="true" />
              </>
            ) : (
              <div className="chat-progress" role="status">
                <span className="chat-dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                {progress}…
              </div>
            )}
          </div>
        )}
      </div>
      {!atBottom && (
        <button
          type="button"
          className="chat-latest"
          onClick={jumpToLatest}
          title="Jump to latest"
          aria-label="Jump to latest"
        >
          <ArrowDown size={16} />
        </button>
      )}
      {error && (
        <div className="chat-error">
          <CircleAlert size={18} aria-hidden="true" />
          <div className="chat-error-copy">
            <div role="alert">
              <strong>
                {error.allowanceReached
                  ? "Plan limit reached"
                  : "Couldn’t get a response"}
              </strong>
              <p>
                {error.allowanceReached
                  ? "You’ve used your current plan allowance."
                  : error.message}
              </p>
            </div>
            {error.allowanceReached && <a href="#/pricing">View plans</a>}
          </div>
          <button
            type="button"
            className="ghost"
            title="Retry message"
            aria-label="Retry message"
            onClick={() => send(error.question, error)}
          >
            <RotateCcw size={16} />
          </button>
          <button
            type="button"
            className="ghost"
            aria-label="Dismiss error"
            onClick={() => setError(null)}
          >
            <X size={16} />
          </button>
        </div>
      )}
      {!log.length && !busy && (
        <div className="chips">
          {prompts.map((q) => (
            <button
              type="button"
              className="chip"
              key={q}
              onClick={() => send(q)}
            >
              {q}
            </button>
          ))}
        </div>
      )}
      <form
        className="chat-composer"
        onSubmit={(e) => {
          e.preventDefault();
          void send(draft);
        }}
      >
        {context && (
          <div className="ctx">
            ↳ <span>{context}</span>
            <button
              type="button"
              className="ghost"
              aria-label="Clear passage"
              onClick={clear}
            >
              <X size={14} />
            </button>
          </div>
        )}
        <textarea
          ref={input}
          rows={2}
          aria-label="Message Draft assistant"
          placeholder="Ask about your draft…"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              void send(draft);
            }
          }}
        />
        <div className="chat-composer-actions">
          <button
            type="button"
            className="ghost"
            title={listening ? "Stop dictation" : "Start dictation"}
            aria-label={listening ? "Stop dictation" : "Start dictation"}
            aria-pressed={listening}
            disabled={busy && !listening}
            onClick={toggleDictation}
          >
            {listening ? <MicOff size={17} /> : <Mic size={17} />}
          </button>
          {listening && (
            <span className="chat-dictation-status" role="status">
              Listening…
            </span>
          )}
          <span className="sp" />
          {busy ? (
            <button
              type="button"
              title="Stop response"
              aria-label="Stop response"
              onClick={() => request.current?.abort()}
            >
              <Square size={15} />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!draft.trim()}
              className="pri"
              title="Send message"
              aria-label="Send message"
            >
              <ArrowUp size={18} />
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
