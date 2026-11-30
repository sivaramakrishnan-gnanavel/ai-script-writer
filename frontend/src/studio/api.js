import { newId } from "./id";
export const API_BASE = import.meta.env?.VITE_API_URL || "/api";
// All model credentials and durable storage live behind the same-origin API.
export async function api(path, options = {}) {
  const response = await fetch(API_BASE + path, options);
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = Error(
      data?.detail ||
        data?.error ||
        "Backend request failed (" + response.status + ")",
    );
    error.status = response.status;
    throw error;
  }
  if (!data || typeof data !== "object" || Array.isArray(data))
    throw Error(
      "The backend returned an invalid response. Check the API connection.",
    );
  return data;
}
export const post = (path, body) =>
  api(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
export let currentAccount = "local";
let revision = 0,
  pending = null,
  running = null,
  ready = false,
  conflict = false,
  recoveryAvailable = true;
const status = (state, error = "") =>
  window.dispatchEvent(
    new CustomEvent("workspace-status", { detail: { state, error } }),
  );
const recoveryKey = () => "movie-labs.unsaved." + currentAccount;

// Keep a durable journal per tab and account. A newly opened tab can recover
// a closed tab's snapshot without deleting or silently applying another edit.
let journalId;
let recoveredJournal;
function journalPrefix() {
  return recoveryKey() + ".draft.";
}
function ownJournal() {
  journalId ||=
    sessionStorage.getItem("movie-labs.tab-id") || newId();
  sessionStorage.setItem("movie-labs.tab-id", journalId);
  return journalPrefix() + journalId;
}
function clearRecoveredJournal() {
  if (!recoveredJournal) return;
  const { key, value } = recoveredJournal;
  if (localStorage.getItem(key) === value) localStorage.removeItem(key);
  recoveredJournal = null;
}
function checkpoint() {
  const value =
    pending === null ? null : JSON.stringify({ revision, snapshot: pending });
  try {
    if (value === null) sessionStorage.removeItem(recoveryKey());
    else sessionStorage.setItem(recoveryKey(), value);
    recoveryAvailable = true;
  } catch {
    recoveryAvailable = false;
  }
  try {
    if (value === null) {
      localStorage.removeItem(ownJournal());
      clearRecoveredJournal();
    } else localStorage.setItem(ownJournal(), value);
    recoveryAvailable = true;
  } catch {
    /* The tab-local journal still works if durable storage is full. */
  }
}

function normalizeMovies(movies) {
  if (!Array.isArray(movies)) throw Error("Invalid workspace project list.");
  return movies.map((movie) => {
    if (
      !movie ||
      typeof movie.id !== "string" ||
      typeof movie.title !== "string" ||
      !Array.isArray(movie.turns) ||
      !movie.turns.every((turn) => typeof turn?.text === "string")
    )
      throw Error("Invalid project or narration in workspace.");
    for (const field of [
      "versions",
      "reports",
      "comments",
      "chat",
      "sources",
      "bucket",
    ]) {
      if (
        movie[field] !== undefined &&
        (!Array.isArray(movie[field]) ||
          !movie[field].every(
            (entry) =>
              entry && typeof entry === "object" && !Array.isArray(entry),
          ))
      )
        throw Error("Invalid project " + field + ".");
    }
    for (const field of ["done", "docs", "drafts", "notes", "locations"]) {
      if (
        movie[field] !== undefined &&
        (!movie[field] ||
          typeof movie[field] !== "object" ||
          Array.isArray(movie[field]))
      )
        throw Error("Invalid project " + field + ".");
    }
    const strings = (entries, keys) =>
      entries.every((entry) =>
        keys.every((key) => typeof entry[key] === "string"),
      );
    if (
      !strings(movie.sources || [], ["id", "name", "type", "text"]) ||
      !strings(movie.bucket || [], ["t"]) ||
      !strings(movie.chat || [], ["t"]) ||
      !Object.values(movie.locations || {}).every(
        (value) => typeof value === "string",
      ) ||
      !["kind", "language", "type"].every(
        (key) => movie[key] === undefined || typeof movie[key] === "string",
      ) ||
      !(movie.reports || []).every(
        (report) =>
          typeof (report.html ?? "") === "string" &&
          (report.draft === undefined ||
            (Array.isArray(report.draft) &&
              report.draft.every((block) => typeof block?.text === "string"))),
      ) ||
      !Object.values(movie.docs || {}).every(
        (html) => typeof html === "string",
      ) ||
      (movie.step !== undefined &&
        (!Number.isInteger(movie.step) || movie.step < 1 || movie.step > 4))
    )
      throw Error("Invalid workspace project content.");
    return {
      step: 1,
      poster: 0,
      done: {},
      reports: [],
      versions: [],
      comments: [],
      ...movie,
    };
  });
}

async function readWorkspace() {
  const data = await api("/workspace");
  if (
    !Number.isSafeInteger(data.revision) ||
    data.revision < 0 ||
    typeof data.account !== "string"
  )
    throw Error("Invalid workspace response. Check the API connection.");
  if (data.movies !== null) data.movies = normalizeMovies(data.movies);
  return data;
}
export async function initializeWorkspace(
  localMovies,
  prepareLocalMovies = (movies) => movies,
) {
  const data = await readWorkspace();
  currentAccount = data.account;
  revision = data.revision;
  let recovery;
  try {
    recovery = JSON.parse(sessionStorage.getItem(recoveryKey()));
  } catch {
    // Storage may be unavailable in private browsing.
  }
  if (!recovery) {
    try {
      const key = Object.keys(localStorage).find((key) =>
        key.startsWith(journalPrefix()),
      );
      if (key) {
        const value = localStorage.getItem(key);
        recovery = JSON.parse(value);
        recoveredJournal = { key, value };
      }
    } catch {
      /* The server snapshot can still be opened without browser storage. */
    }
  }
  ready = true;
  if (
    recovery &&
    Number.isSafeInteger(recovery.revision) &&
    typeof recovery.snapshot === "string"
  ) {
    const movies = normalizeMovies(JSON.parse(recovery.snapshot));
    pending = recovery.snapshot;
    conflict = Boolean(recoveredJournal) || recovery.revision !== revision;
    revision = recovery.revision;
    status(
      conflict ? "conflict" : "error",
      "Recovered unsaved edits from this tab.",
    );
    return movies;
  }
  const movies =
    data.movies === null ? normalizeMovies(localMovies) : data.movies;
  const prepared =
    data.account === "local" ? prepareLocalMovies(movies) : movies;
  if (data.movies === null || prepared !== movies)
    await saveWorkspace(prepared);
  return prepared;
}
export function saveWorkspace(movies) {
  pending = JSON.stringify(movies);
  checkpoint();
  if (!ready) return Promise.reject(Error("The workspace is still opening."));
  if (conflict)
    return Promise.reject(
      Error("Review the workspace conflict before saving."),
    );
  if (running) return running;
  running = (async () => {
    status("saving");
    try {
      while (pending !== null) {
        const snapshot = pending;
        const result = await api("/workspace", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ revision, movies: JSON.parse(snapshot) }),
        });
        if (
          !Number.isSafeInteger(result.revision) ||
          result.revision !== revision + 1
        )
          throw Error(
            "Invalid save acknowledgement. Review the workspace before retrying.",
          );
        revision = result.revision;
        if (pending === snapshot) pending = null;
        checkpoint();
      }
      status("saved");
    } catch (error) {
      conflict = error.status === 409;
      const message = recoveryAvailable
        ? error.message
        : error.message +
          " Browser recovery storage is unavailable. Keep this tab open and copy your changes.";
      status(conflict ? "conflict" : "error", message);
      throw error;
    } finally {
      running = null;
    }
  })();
  return running;
}
export async function compareWorkspace() {
  const server = await readWorkspace();
  if (server.account !== currentAccount)
    throw Error("Account changed. Reload to open its workspace.");
  return { server, local: JSON.parse(pending) };
}
export async function resolveWorkspace(server, keepLocal) {
  if (!conflict || pending === null)
    throw Error("There is no pending workspace conflict.");
  revision = server.revision;
  conflict = false;
  if (keepLocal) {
    const local = normalizeMovies(JSON.parse(pending));
    await saveWorkspace(local);
    return local;
  }
  pending = null;
  checkpoint();
  status("saved");
  return server.movies || [];
}
export async function retryWorkspace() {
  if (pending === null) return null;
  const movies = normalizeMovies(JSON.parse(pending));
  await saveWorkspace(movies);
  return movies;
}
export async function flushWorkspace() {
  if (running) await running;
  if (pending !== null) await saveWorkspace(JSON.parse(pending));
}
export const requestAI = (action, text, context, extra = {}) =>
  post("/ai", {
    action,
    text,
    context,
    project: location.hash.split("/")[1],
    ...extra,
  });

export async function streamWritingChat(text, context, { signal, onEvent }) {
  const response = await fetch(API_BASE + "/ai/chat/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "chat",
      text,
      context,
      project: location.hash.split("/")[1],
    }),
    signal,
  });
  if (!response.ok || !response.body) {
    const data = await response.json().catch(() => null);
    throw Object.assign(
      Error(data?.detail || "Writing chat could not connect."),
      { status: response.status },
    );
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = "";
  let completed = false;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      pending += value;
      const lines = pending.split("\n");
      pending = lines.pop();
      for (const line of lines) {
        if (!line.trim()) continue;
        const event = JSON.parse(line);
        if (event.type === "error") {
          throw Object.assign(Error(event.message), { status: event.status });
        }
        if (event.type === "done") completed = true;
        else onEvent(event);
      }
    }
    if (!completed) throw Error("The reply was interrupted. Please retry.");
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
window.addEventListener("beforeunload", (event) => {
  if (pending !== null || running) {
    event.preventDefault();
    event.returnValue = "";
  }
});
