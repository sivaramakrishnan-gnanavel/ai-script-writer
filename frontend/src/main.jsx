import { lazy, Suspense, useState, useEffect, useCallback } from "react";
import { createRoot } from "react-dom/client";
import { Upload } from "./pages/Upload";
import { Library } from "./pages/Library";
import { Narration } from "./pages/Narration";
import { Writer } from "./pages/Writer";
import { Review, generateVersion } from "./pages/Review";
import { Reports } from "./pages/Reports";
import { Navigation, navigate } from "./components/Navigation";
import {
  fmts,
  loadProjects,
  withCompletedSamples,
  persist,
  activeProjectCount,
} from "./studio/model";
import "./studio.css";
import {
  api,
  compareWorkspace,
  initializeWorkspace,
  resolveWorkspace,
  retryWorkspace,
  saveWorkspace,
} from "./studio/api";

import { Pricing, Checkout } from "./pages/Pricing";
import { Landing, SignIn } from "./pages/PublicSite";
import "./site.css";
function WorkspaceConflict({ onResolve, message }) {
  const [copies, setCopies] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function review() {
    setBusy(true);
    setError("");
    try {
      setCopies(await compareWorkspace());
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function resolve(keepLocal) {
    setBusy(true);
    try {
      onResolve(await resolveWorkspace(copies.server, keepLocal));
    } catch (e) {
      setError(e.message);
      setCopies(null);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="wrap">
      <h2>Review conflicting edits</h2>
      <p role="alert">
        The server workspace changed while you were editing. Your edits are
        available in this tab.
      </p>
      {message && <p>{message}</p>}
      {error && <p role="alert">{error}</p>}
      {!copies ? (
        <button disabled={busy} onClick={review}>
          Compare copies
        </button>
      ) : (
        <>
          <p>
            Inspect or copy either workspace before choosing which one to keep.
          </p>
          <details>
            <summary>Your unsaved workspace</summary>
            <pre>{JSON.stringify(copies.local, null, 2)}</pre>
          </details>
          <details>
            <summary>
              Server workspace · revision {copies.server.revision}
            </summary>
            <pre>{JSON.stringify(copies.server.movies, null, 2)}</pre>
          </details>
          <button disabled={busy} onClick={() => resolve(false)}>
            Discard my edits and open server copy
          </button>
          <button disabled={busy} onClick={() => resolve(true)}>
            Replace server copy with my edits
          </button>
        </>
      )}
    </main>
  );
}
function Studio({ hash }) {
  const [login, requireLogin] = useState(false);
  const [aiSetupMessage, setAISetupMessage] = useState("");
  const [loaded, setLoaded] = useState(false),
    [loadError, setLoadError] = useState(""),
    [sync, setSync] = useState({ state: "saved" });
  const [movies, setMovies] = useState([]),
    [format, setFmt] = useState("Screenplay");
  useEffect(() => {
    const update = (e) => setSync(e.detail);
    window.addEventListener("workspace-status", update);
    const health = new AbortController();
    api("/health", { signal: health.signal })
      .then((result) => setAISetupMessage(result.aiSetupMessage ?? ""))
      .catch(() => {});
    initializeWorkspace(loadProjects(), withCompletedSamples)
      .then((data) => {
        setMovies(data);
        setLoaded(true);
      })
      .catch((e) =>
        e.status === 401 ? requireLogin(true) : setLoadError(e.message),
      );
    return () => {
      health.abort();
      window.removeEventListener("workspace-status", update);
    };
  }, []);
  const [, id, stage] = hash.split("/"),
    movie = movies.find((m) => m.id === id && !m.archived);
  const needsNarration =
    movie &&
    ["writer", "review", "reports"].includes(stage) &&
    !movie.turns.some((t) => t.text.trim());
  useEffect(() => {
    if (loaded && needsNarration && location.hash === hash)
      navigate(movie.id, "narration");
  }, [movie, needsNarration, loaded, hash]);
  const save = useCallback(() => persist(movies), [movies]);
  useEffect(() => {
    if (
      loaded &&
      sync.state !== "conflict" &&
      movie?.turns.some((t) => t.text.trim()) &&
      movie.step >= 4 &&
      !movie.reports.length
    ) {
      generateVersion(movie);
      save();
      setMovies([...movies]);
    }
  }, [loaded, movie, movies, save, sync.state]);
  if (login) return <Landing page="login"><SignIn next={hash} /></Landing>;
  if (!loaded)
    return (
      <main className="wrap">
        <h2>Movie Labs</h2>
        {loadError ? <p role="alert">{loadError}</p> : (
          <p className="workspace-loading" role="status">
            <span className="workspace-spinner" aria-hidden="true" />
            Opening your workspace…
          </p>
        )}
        {loadError && (
          <button onClick={() => location.reload()}>Retry connection</button>
        )}
      </main>
    );
  if (sync.state === "conflict")
    return <WorkspaceConflict onResolve={setMovies} message={sync.error} />;
  const notice =
    sync.state === "error" ? (
      <div className="sync-error" role="alert">
        Not saved to server: {sync.error}{" "}
        <button
          onClick={() =>
            retryWorkspace()
              .then((saved) => saved && setMovies(saved))
              .catch(() => {})
          }
        >
          Retry save
        </button>
      </div>
    ) : null;
  const aiNotice = aiSetupMessage && (
    <p className="ai-setup-notice" role="status">{aiSetupMessage}</p>
  );
  if (!movie)
    return (
      <>
        {notice}
        {aiNotice}
        <Library
          movies={movies}
          onRestore={async (project) => {
            const billing = await api("/billing");
            const restored = movies.map((m) =>
              m.id === project.id ? { ...m, archived: false } : m,
            );
            if (
              activeProjectCount(restored, billing.account) >
              billing.plans[billing.plan].projects
            ) {
              throw Error("Your plan has no room for another active movie.");
            }
            await saveWorkspace(restored);
            setMovies(restored);
          }}
          onCreate={async (m) => {
            try {
              const account = await api("/billing");
              const count = activeProjectCount(movies, account.account);
              if (count >= account.plans[account.plan].projects) {
                location.hash = "/plans";
                return;
              }
              const all = [...movies, m];
              await saveWorkspace(all);
              setMovies(all);
              navigate(m.id);
            } catch (e) {
              if (e.status !== 409)
                setSync({ state: "error", error: e.message });
            }
          }}
        />
      </>
    );
  movie.type ??= "film";
  movie.comments ??= [];
  const fmt = fmts(movie).includes(format) ? format : fmts(movie)[0];
  if (movie.sample && stage === "upload") {
    return (
      <>
        <Navigation movie={movie} index={-1} nextLabel="View narration" onNext={() => navigate(movie.id, "narration")} />
        <main className="upload-page">
          <section className="upload-card">
            <h1>Source material</h1>
            <p>This completed example starts with spoken narration. No photos or recordings were uploaded.</p>
          </section>
        </main>
      </>
    );
  }
  const Page = needsNarration
    ? Narration
    : { upload: Upload, writer: Writer, review: Review, reports: Reports }[
        stage
      ] || Narration;
  return (
    <>
      {notice}
      {movie.sample ? <p className="ai-setup-notice">Completed sample · Read-only. Browse the stages or export the finished draft.</p> : aiNotice}
      <Page
        key={movie.id}
        movie={movie}
        save={save}
        fmt={fmt}
        setFmt={setFmt}
        saving={sync.state === "saving"}
      />
    </>
  );
}
function publicPage(hash) {
  if (!hash) return "home";
  const [, page] = hash.split("/");
  return ["home", "pricing", "plans", "checkout", "login"].includes(page)
    ? page
    : null;
}

function App() {
  const [route, setRoute] = useState(() => ({
    hash: location.hash,
    studioHash: publicPage(location.hash) ? null : location.hash,
  }));
  useEffect(() => {
    const update = () => {
      const hash = location.hash;
      setRoute((previous) => ({
        hash,
        studioHash: publicPage(hash) ? previous.studioHash : hash,
      }));
    };
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);

  const page = publicPage(route.hash);
  const [, , plan] = route.hash.split("/");
  return (
    <>
      {page && <Landing page={page}>
      {(page === "pricing" || page === "plans") && <Pricing />}
      {page === "checkout" && <Checkout key={plan} plan={plan} />}
      {page === "login" && (
        <SignIn
          next={
            plan === "creator" || plan === "pro"
              ? `#/checkout/${plan}`
              : "#/studio"
          }
        />
      )}
      </Landing>}
      {route.studioHash !== null && (
        <div className="studio-shell" hidden={Boolean(page)}>
          <Studio hash={route.studioHash} />
        </div>
      )}
    </>
  );
}

const TypewriterPage = lazy(() => import("./typewriter/TypewriterPage"));
function Root() {
  const [hash,setHash]=useState(location.hash);
  useEffect(()=>{const update=()=>setHash(location.hash);window.addEventListener("hashchange",update);return ()=>window.removeEventListener("hashchange",update)},[]);
  return location.pathname.replace(/\/$/,"") === "/typewriter" || hash === "#/typewriter"
    ? <Suspense fallback={<p>Opening typewriter…</p>}><TypewriterPage /></Suspense> : <App />;
}
createRoot(document.getElementById("app")).render(<Root />);
