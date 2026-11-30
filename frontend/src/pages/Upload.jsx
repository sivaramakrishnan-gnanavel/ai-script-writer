import { newId } from "../studio/id";
import { API_BASE } from "../studio/api";
import { useEffect, useRef, useState } from "react";
import { CloudUpload, FileAudio, Image as Photo, Trash2 } from "lucide-react";
import { render, toHTML } from "../studio/model";
import { handwritingExample } from "../studio/handwritingExample";
import { sourceFile } from "../studio/sourceFiles";
import { Navigation, navigate } from "../components/Navigation";

function SourceReview({ row, onEdit, onRemove, busy }) {
  const [url, setUrl] = useState(""),
    [missing, setMissing] = useState(false);
  useEffect(() => {
    let active = true,
      objectUrl;
    sourceFile("get", row.id)
      .then((file) => {
        if (!active) return;
        if (!file) {
          setMissing(true);
          return;
        }
        objectUrl = URL.createObjectURL(file);
        setUrl(objectUrl);
      })
      .catch(() => {
        if (active) setMissing(true);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [row.id]);
  const audio = row.type.startsWith("audio/");
  return (
    <article className="source-review">
      <header>
        <div className="source-name">
          <strong>{row.name}</strong>
          <small role="status">{row.status}</small>
        </div>
        <button
          className="ghost"
          aria-label={"Remove " + row.name}
          disabled={busy}
          onClick={onRemove}
        >
          <Trash2 size={16} />
        </button>
      </header>
      <div className="source-columns">
        <section>
          <h3>Original</h3>
          <div className="source-preview">
            {missing ? (
              "Original file unavailable on the server."
            ) : !url ? (
              "Loading original…"
            ) : audio ? (
              <audio src={url} controls />
            ) : (
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                title="Open full-size image"
              >
                <img src={url} alt={row.name} />
              </a>
            )}
          </div>
        </section>
        <section>
          <h3>Extracted text</h3>
          <textarea
            aria-label={"Extracted text from " + row.name}
            placeholder="Enter or correct the narration here"
            disabled={row.status === "Converting…" || row.status === "Waiting"}
            value={row.text}
            onChange={(e) => onEdit(e.target.value)}
          />
          {row.example && (
            <a
              href="/examples/handwritten-journal-ocr.txt"
              target="_blank"
              rel="noreferrer"
            >
              View raw OCR output
            </a>
          )}
        </section>
      </div>
    </article>
  );
}

export function Upload({ movie, save }) {
  const [items, setItems] = useState(() => movie.sources || []),
    [busy, setBusy] = useState(false),
    [removing, setRemoving] = useState(false),
    [drag, setDrag] = useState(false),
    [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const selected = items.find((row) => row.id === selectedId) || items[0];
  const input = useRef(null),
    controller = useRef(null);
  useEffect(() => {
    if (movie.sources?.some((row) => row.status === "Converting…")) {
      update((rows) =>
        rows.map((row) =>
          row.status === "Converting…"
            ? { ...row, status: "Conversion interrupted. Enter text manually." }
            : row,
        ),
      );
    }
    return () => controller.current?.abort();
  }, [movie]);
  function update(fn) {
    movie.sources = fn(movie.sources || []);
    setItems(movie.sources);
    save().catch(() => {});
  }
  function patch(id, change) {
    update((rows) =>
      rows.map((row) => (row.id === id ? { ...row, ...change } : row)),
    );
  }
  async function read(files) {
    if (!files.length || removing || controller.current) return;
    setError("");
    setBusy(true);
    const abort = new AbortController();
    controller.current = abort;
    const errors = [];
    try {
      for (const file of files) {
        if (abort.signal.aborted) break;
        if (
          !/^(image|audio)\//.test(file.type) ||
          file.size > 25 * 1024 * 1024
        ) {
          errors.push(
            file.name + " — choose an image or audio file up to 25 MB.",
          );
          continue;
        }
        const id = newId();
        try {
          await sourceFile("put", id, file);
        } catch {
          errors.push(
            file.name + " — the original could not be saved to the server.",
          );
          continue;
        }
        if (abort.signal.aborted) {
          await sourceFile("delete", id);
          break;
        }
        update((rows) => [
          ...rows,
          {
            id,
            name: file.name,
            type: file.type,
            text: "",
            status: "Converting…",
          },
        ]);
        try {
          const response = await fetch(
            API_BASE +
              "/narration/import?project=" +
              encodeURIComponent(movie.id) +
              "&language=" +
              encodeURIComponent(movie.language || "English"),
            {
              method: "POST",
              headers: { "Content-Type": file.type },
              body: file,
              signal: abort.signal,
            },
          );
          if (
            !response.headers.get("content-type")?.includes("application/json")
          )
            throw Error("Conversion server unavailable. Enter text manually.");
          const data = await response.json();
          if (!response.ok) throw Error(data.detail || data.error);
          patch(id, { text: data.text, status: "Ready to review" });
        } catch (err) {
          patch(id, {
            status: abort.signal.aborted
              ? "Conversion interrupted. Enter text manually."
              : err.message,
          });
        }
      }
    } finally {
      controller.current = null;
      if (!abort.signal.aborted) {
        setBusy(false);
        setError(errors.join(" "));
      }
    }
  }
  async function addExample() {
    if (busy || items.some((row) => row.example)) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(handwritingExample.url);
      if (!response.ok) throw Error("Example image unavailable.");
      const blob = await response.blob(),
        id = newId();
      await sourceFile("put", id, blob);
      update((rows) => [
        ...rows,
        {
          id,
          example: true,
          name: handwritingExample.name,
          type: "image/png",
          text: handwritingExample.text,
          status: "Reviewed example transcription",
        },
      ]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  function proceed(stage) {
    if (removing) return;
    const generated = Object.entries(movie.docs || {}).filter(
      ([fmt, html]) => html === toHTML(render(movie, fmt)),
    );
    const changed = items.filter((row) => row.text !== (row.appliedText || ""));
    for (const row of changed) {
      const turns = row.text
        .split(/\n+/)
        .map((t) => t.trim())
        .filter(Boolean)
        .map((text) => ({ text, t: 0, source: row.name, sourceId: row.id }));
      const index = movie.turns.findIndex((turn) => turn.sourceId === row.id);
      movie.turns = movie.turns.filter((turn) => turn.sourceId !== row.id);
      movie.turns.splice(index < 0 ? movie.turns.length : index, 0, ...turns);
      row.appliedText = row.text;
    }
    if (changed.length) for (const [fmt] of generated) delete movie.docs[fmt];
    if (stage === "writer") {
      movie.done.n = 1;
      movie.step = Math.max(movie.step, 2);
    }
    save();
    navigate(movie.id, stage);
  }
  const ready =
    items.some((r) => r.text.trim()) ||
    movie.turns.some(
      (t) => t.text.trim() && !items.some((r) => r.id === t.sourceId),
    );
  const controls = (
    <>
      <div
        className={"source-drop " + (drag ? "dragging" : "")}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(!busy);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          read(Array.from(e.dataTransfer.files));
        }}
      >
        <CloudUpload size={36} />
        <strong>Choose files or drag &amp; drop them here</strong>
        <small>Photos and audio recordings · Up to 25 MB each</small>
        <button disabled={busy} onClick={() => input.current.click()}>
          {busy ? "Converting files…" : "Browse files"}
        </button>
        <input
          ref={input}
          type="file"
          multiple
          hidden
          accept="image/*,audio/*"
          onChange={(e) => {
            read(Array.from(e.target.files));
            e.target.value = "";
          }}
        />
      </div>
      {error && <p role="alert">{error}</p>}
      {!items.some((row) => row.example) && (
        <button
          className="text-button"
          style={{ marginTop: 16 }}
          disabled={busy}
          onClick={addExample}
        >
          Try handwritten journal example
        </button>
      )}
    </>
  );
  const actions = (
    <footer>
      <button disabled={busy} onClick={() => proceed("narration")}>
        {items.length ? "Review narration" : "Skip upload"}
      </button>
      <button
        className="pri"
        disabled={busy || !ready}
        onClick={() => proceed("writer")}
      >
        Use narration in Writer
      </button>
    </footer>
  );
  async function removeSource(id) {
    if (removing || busy) return;
    if (
      movie.turns.some((turn) => turn.sourceId === id) &&
      !window.confirm(
        "Remove this source and its imported narration? Manually rewritten lines and approved versions will be kept.",
      )
    )
      return;
    setRemoving(true);
    const previous = movie.sources || [];
    const oldTurns = movie.turns;
    const oldDocs = movie.docs;
    const untouched = Object.entries(oldDocs || {}).filter(
      ([fmt, html]) => html === toHTML(render(movie, fmt)),
    );
    movie.turns = oldTurns.filter((turn) => turn.sourceId !== id);
    if (oldTurns.length !== movie.turns.length && oldDocs) {
      movie.docs = { ...oldDocs };
      for (const [fmt] of untouched) delete movie.docs[fmt];
    }
    movie.sources = previous.filter((row) => row.id !== id);
    setItems(movie.sources);
    try {
      // Commit the unlink before asking the server to remove the original.
      await save();
    } catch {
      movie.turns = oldTurns;
      movie.docs = oldDocs;
      movie.sources = previous;
      setItems(previous);
      save().catch(() => {});
      setError("Could not save the source removal. The original was kept.");
      setRemoving(false);
      return;
    }
    try {
      const result = await sourceFile("delete", id);
      if (result?.deleted === false)
        setError(
          "Source removed here. The original is kept because another project still uses it.",
        );
      else setError("");
    } catch {
      setError("Source removed here, but the original could not be deleted.");
    }
    setRemoving(false);
  }
  return (
    <>
      <Navigation
        movie={movie}
        index={-1}
        onStage={proceed}
        hasNarration={ready}
        nextLabel="Continue to narration"
        disabled={busy}
        onNext={() => proceed("narration")}
      />

      {selected ? (
        <main className="upload-page populated-upload">
          <aside className="upload-sidebar">
            <h2>Upload files</h2>
            {controls}
            <nav aria-label="Source files">
              <h3>Source files ({items.length})</h3>
              {items.map((row) => (
                <button
                  type="button"
                  key={row.id}
                  aria-pressed={row.id === selected.id}
                  onClick={() => setSelectedId(row.id)}
                >
                  {row.type.startsWith("audio/") ? (
                    <FileAudio size={16} />
                  ) : (
                    <Photo size={16} />
                  )}
                  <span>{row.name}</span>
                </button>
              ))}
            </nav>
          </aside>
          <div className="source-workspace">
            <SourceReview
              key={selected.id}
              row={selected}
              busy={busy || removing}
              onEdit={(text) => patch(selected.id, { text, status: "Edited" })}
              onRemove={() => removeSource(selected.id)}
            />
            {actions}
          </div>
        </main>
      ) : (
        <main className="upload-page">
          <section className="upload-card">
            <header>
              <h1>Upload source material</h1>
              <p>
                Add your pages or recordings. Review the text before using it in
                your draft.
              </p>
            </header>
            {controls}
            {actions}
          </section>
        </main>
      )}
    </>
  );
}
