import { editTranscript, narrationSummary } from "../studio/narrationTurns";
import { useState, useEffect, useRef } from "react";
import { ArrowRight, Mic, Pause } from "lucide-react";
import { Navigation, navigate } from "../components/Navigation";
import { HINT, facts } from "../studio/model";
import { toast } from "../studio/voice";

const SPEECH_LOCALES = {
  English: "en-US",
  தமிழ்: "ta-IN",
  हिन्दी: "hi-IN",
  తెలుగు: "te-IN",
  മലയാളം: "ml-IN",
  Français: "fr-FR",
  Español: "es-ES",
};
const RECAP_IDLE_MS = 30_000;

export function Narration({ movie: m, save, preview = false }) {
  const raw = useRef(null),
    recognizer = useRef(null);
  const [recording, setRecording] = useState(false),
    [live, setLive] = useState(""),
    [speaking, setSpeaking] = useState(false),
    [activity, refresh] = useState(0),
    [summary, setSummary] = useState(null);
  const texts = m.turns.map((t) => t.text),
    transcript = texts.join("\n"),
    locale = SPEECH_LOCALES[m.language] || "en-US",
    f = facts(m);
  function update() {
    save();
    refresh((n) => n + 1);
  }
  useEffect(() => {
    if (!transcript.trim()) {
      setSummary(null);
      return;
    }
    if (speaking) return;
    const timer = setTimeout(() => {
      setSummary(narrationSummary(transcript, locale));
    }, RECAP_IDLE_MS);
    return () => clearTimeout(timer);
  }, [transcript, locale, speaking, activity]);
  useEffect(() => {
    raw.current.textContent = texts.join("\n");
    return () => {
      if (recognizer.current) {
        recognizer.current.onend = null;
        recognizer.current.onresult = null;
        recognizer.current.onspeechstart = null;
        recognizer.current.onspeechend = null;
        recognizer.current.onerror = null;
        recognizer.current.stop();
      }
    };
  }, [m.id]);
  function toggle() {
    if (recognizer.current) {
      recognizer.current.onend = null;
      recognizer.current.stop();
      recognizer.current = null;
      setRecording(false);
      setSpeaking(false);
      setLive("");
      return;
    }
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Speech)
      return toast(
        "Speech input needs Chrome or Safari — you can type in the transcript instead",
      );
    const r = new Speech();
    r.lang = locale;
    r.continuous = true;
    r.interimResults = true;
    r.onspeechstart = () => {
      if (recognizer.current === r) setSpeaking(true);
    };
    r.onspeechend = () => {
      if (recognizer.current === r) {
        setSpeaking(false);
        refresh((n) => n + 1);
      }
    };
    r.onresult = (e) => {
      if (recognizer.current !== r) return;
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const result = e.results[i];
        if (result.isFinal)
          m.turns.push({ t: 0, text: result[0].transcript.trim() });
        else interim += result[0].transcript;
      }
      raw.current.textContent = m.turns.map((t) => t.text).join("\n");
      raw.current.scrollTop = raw.current.scrollHeight;
      setLive(interim || "Listening…");
      update();
    };
    r.onend = () => {
      if (recognizer.current === r) {
        setSpeaking(false);
        try {
          r.start();
        } catch {
          setRecording(false);
          recognizer.current = null;
        }
      }
    };
    r.onerror = () => {
      if (recognizer.current !== r) return;
      r.onend = null;
      recognizer.current = null;
      setRecording(false);
      setSpeaking(false);
      setLive("");
    };
    try {
      r.start();
      recognizer.current = r;
      setRecording(true);
      setLive("Listening…");
    } catch {
      toast("Microphone unavailable");
    }
  }
  useEffect(() => {
    if (preview || m.sample) return;
    const key = (e) => {
      if (
        e.code === "Space" &&
        !e.repeat &&
        !e.target.isContentEditable &&
        !e.target.closest("button,input,select,textarea")
      ) {
        e.preventDefault();
        toggle();
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [recording, preview, m.sample]);
  function advance() {
    if (m.sample) return navigate(m.id, "writer");
    if (!texts.some((t) => t.trim())) return;
    m.done.n = 1;
    m.step = Math.max(m.step, 2);
    save();
    navigate(m.id, "writer");
  }
  return (
    <>
      <Navigation
        movie={m}
        index={0}
        disabled={!texts.some((t) => t.trim())}
        nextLabel={m.done.n ? "Continue to writer" : "Mark narration completed"}
        onNext={advance}
      />
      <div className="wrap fit">
        <div className="ptitle">
          <div>
            <h2>
              Director’s <span>narration</span>
            </h2>
            <p>{HINT[m.type]}</p>
          </div>
          {!m.sample && <div className="row">
            <span className="muted small">
              {recording
                ? "Listening… tap to pause"
                : texts.length
                  ? "Tap to continue"
                  : "Tap to start"}
            </span>
            <button
              className={"mic " + (recording ? "rec" : "")}
              aria-label={recording ? "Pause narration" : "Start narration"}
              onClick={toggle}
            >
              {recording ? <Pause /> : <Mic />}
            </button>
          </div>}
        </div>
        <div className="stage">
          <div className="panel col transcript-panel">
            <div className="thead">
              <div className="row">
                <div>
                  <span className="eyebrow">VOICE-FIRST STORYTELLING</span>
                  <h3>Live transcript</h3>
                </div>
                <span className="sp" />
                <span className="muted small">
                  {texts.join(" ").split(/\s+/).filter(Boolean).length} words
                </span>
              </div>
            </div>
            <div
              ref={raw}
              className="rawbox"
              contentEditable={m.sample ? false : "plaintext-only"}
              aria-readonly={m.sample || undefined}
              role="textbox"
              aria-label="Live transcript"
              spellCheck={false}
              data-ph="Start talking naturally. Your story, scenes, dialogue and characters will appear here exactly as narrated."
              onInput={(e) => {
                m.turns = editTranscript(m.turns, e.currentTarget.innerText);
                update();
              }}
            />
            <div className="live">{live}</div>
            <div className="foot">
              <div className="recording-label">
                <span
                  className={"recording-dot " + (recording ? "active" : "")}
                />
                {recording ? "Recording in progress" : "Narration saved"}
                <small>Pause and resume anytime</small>
              </div>
              <span className="sp" />
              <button
                className="pri"
                disabled={!texts.length}
                onClick={advance}
              >
                {m.sample ? "View screenplay" : "Mark narration complete"} <ArrowRight className="ic" />
              </button>
            </div>
          </div>
          <aside className="narration-rail">
            <div className="rail-card resume-card">
              <div className="eyebrow">✧ RESUME POINT</div>
              <h3>Where you left off</h3>
              <p>
                {summary?.resume || "A short resume point appears after 30 seconds of inactivity."}
              </p>
            </div>
            <div className="rail-card">
              <div className="eyebrow">✦ STORY CONTEXT</div>
              <h3>Quick recap</h3>
              <p>
                {summary?.recap || "A short recap appears after 30 seconds of inactivity."}
              </p>
            </div>
            <div className="rail-card">
              <div className="eyebrow">◈ NARRATION DETAILS</div>
              <h3>Captured elements</h3>
              {[
                ["Characters", f.chars],
                ["Locations", f.locs],
                ["Props", f.props],
              ].map(([s, items]) => (
                <div className="fact-row" key={s}>
                  <span>{s}</span>
                  <strong>{items.length}</strong>
                </div>
              ))}
              <p className="muted small">
                Extracted automatically. Confirm details in the writing stage.
              </p>
            </div>
          </aside>
        </div>
      </div>
    </>
  );
}
