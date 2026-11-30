import { newId } from "../studio/id";
import { Dropdown } from "../components/Dropdown";
import { useState } from "react";
import { ArrowRight, Plus } from "lucide-react";
import { navigate, stages } from "../components/Navigation";
import { typeOf } from "../studio/model";

export function Library({ movies, onCreate, onRestore }) {
  const [query, setQuery] = useState(""),
    [creating, setCreating] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [busy, setBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [createError, setCreateError] = useState(null);
  const [error, setError] = useState("");
  const visible = movies.filter(
    (m) =>
      Boolean(m.archived) === showArchived &&
      m.title.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <div className="wrap">
      <div className="hero">
        <h1>
          Script <span>Writer</span>
        </h1>
        <p className="muted">
          Speak the story. Shape it into scenes. Share it.
        </p>
      </div>
      <div className="sechead">
        <h2>{showArchived ? "Archived movies" : "My movies"}</h2>
        {(showArchived || movies.some((m) => m.archived)) && (
          <button onClick={() => setShowArchived(!showArchived)}>
            {showArchived ? "View active movies" : "View archived movies"}
          </button>
        )}
        <button className="pri" onClick={() => {
          setCreateError(null);
          setCreating(true);
        }}>
          <Plus className="ic" /> New movie
        </button>
      </div>
      <input
        className="search"
        placeholder="Search movies…"
        aria-label="Search movies"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {error && <p role="alert">{error}</p>}
      <div className="grid">
        {visible.map((m) => {
          const index = Math.max(0, Math.min(stages.length - 1, m.step - 1));
          const hasNarration = m.turns.some((turn) => turn.text.trim());
          const destination = m.sample ? "narration" : hasNarration ? stages[index][0] : "upload";
          const open = () => navigate(m.id, destination);
          return (
            <div
              className="card"
              key={m.id}
              onClick={m.archived ? undefined : open}
              style={{ cursor: m.archived ? undefined : "pointer" }}
            >
              <div className={"poster p" + (m.poster % 3)}>{m.title}</div>
              <div className="meta">
                <div className="kind">
                  {m.kind}{" "}
                  <span className="language">{m.language || "English"}</span>
                </div>
                <div className="name">{m.title}</div>
                <div className="project-status">
                  <span className="badge">
                    {
                      m.sample ? "Completed sample" : hasNarration
                        ? ["Narration", "Ideation & Writer", "Review", "Share"][index]
                        : "Upload"
                    }
                  </span>
                  <span className="small muted">
                    {m.turns.length} narration parts
                  </span>
                </div>
                <div className="movie-progress">
                  {["Narration", "Ideation & Writer", "Review", "Reports"].map(
                    (name, i) => (
                      <span
                        key={name}
                        className={
                          "progress-item " +
                          (m.sample || (hasNarration && i < index) ? "complete " : "") +
                          (!m.sample && hasNarration && i === index ? "current" : "")
                        }
                      >
                        <em>{m.sample || (hasNarration && i < index) ? "✓" : i + 1}</em>
                        <small>{name}</small>
                      </span>
                    ),
                  )}
                </div>
                {!m.archived && (
                  <button className="project-action">
                    {
                      m.sample ? "Explore workflow" : !hasNarration ? "Open upload" : [
                        "Continue narration",
                        "Open writing workspace",
                        "Review draft",
                        "View reports",
                      ][index]
                    }{" "}
                    <ArrowRight className="ic" />
                  </button>
                )}
                {m.archived && (
                  <button
                    disabled={busy}
                    onClick={async (e) => {
                      e.stopPropagation();
                      setBusy(true);
                      setError("");
                      try {
                        await onRestore(m);
                      } catch (err) {
                        setError(err.message);
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    Restore movie
                  </button>
                )}
              </div>
            </div>
          );
        })}
        {!visible.length && <p className="muted">No projects found.</p>}
      </div>
      {creating && (
        <div className="modal">
          <form
            className="box"
            onSubmit={async (e) => {
              e.preventDefault();
              if (submitting) return;
              const fields = new FormData(e.currentTarget);
              const title = fields.get("title").trim();
              const kind = fields.get("kind");
              setCreateError(null);
              if (!title) {
                setCreateError({ message: "Enter a movie title." });
                return;
              }
              setSubmitting(true);
              try {
                await onCreate({
                  id: newId(),
                  title,
                  kind,
                  language: fields.get("language"),
                  type: typeOf(kind),
                  poster: movies.length,
                  step: 1,
                  done: {},
                  turns: [],
                  locations: {},
                  drafts: {},
                  notes: {},
                  comments: [],
                  versions: [],
                  reports: [],
                });
                setCreating(false);
              } catch (err) {
                setCreateError(err);
              } finally {
                setSubmitting(false);
              }
            }}
          >
            <h3 style={{ fontSize: 28 }}>New movie</h3>
            <input name="title" placeholder="Title" autoFocus required />
            <Dropdown aria-label="Project type" name="kind">
              {[
                "Short film",
                "Feature film",
                "Play",
                "Creator video",
                "Book",
                "Meeting minutes",
              ].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </Dropdown>
            <label>
              Original language
              <Dropdown name="language">
                {[
                  "English",
                  "தமிழ்",
                  "हिन्दी",
                  "తెలుగు",
                  "മലയാളം",
                  "Français",
                  "Español",
                ].map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </Dropdown>
            </label>
            {createError && (
              <p role="alert">
                {createError.message}
                {createError.code === "project-limit" && (
                  <> <a href="#/plans">View plans</a></>
                )}
              </p>
            )}
            <div className="row">
              <span className="sp" />
              <button
                type="button"
                disabled={submitting}
                onClick={() => setCreating(false)}
              >
                Cancel
              </button>
              <button className="pri" disabled={submitting}>
                {submitting ? "Creating…" : "Create"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
