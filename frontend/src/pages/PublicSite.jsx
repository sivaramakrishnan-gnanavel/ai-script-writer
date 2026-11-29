import { lazy, Suspense, useId, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ChevronUp,
} from "lucide-react";
import { Narration } from "./Narration";
import { Review } from "./Review";
import { Writer } from "./Writer";
import { fmts, studioPreviewProject } from "../studio/model";
import { Pricing } from "./Pricing";
import { post } from "../studio/api";

const HeroTypewriter = lazy(async () => ({
  default: (await import("../typewriter/TypewriterPage")).TypewriterExperience,
}));

const cards = [
  ["home", "Writing studio"],
  ["pricing", "Pricing"],
  ["login", "Sign in"],
];

const studioCards = [
  ["narration", "Narration"],
  ["review", "Scene review"],
  ["writer", "Script editor"],
];

function showHomePricing() {
  document.getElementById("home-pricing")?.scrollIntoView();
}

const previewScreens = { narration: Narration, review: Review, writer: Writer };
const ignorePreviewChange = () => {};

function StudioScreen({ active }) {
  const frame = useRef(null);
  const [movie] = useState(studioPreviewProject);
  const Screen = previewScreens[active];

  useLayoutEffect(() => {
    const element = frame.current;
    const resize = () => element.style.setProperty("--preview-scale", element.clientWidth / 1100);
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="studio-preview-frame" ref={frame}>
      <div className="studio-preview-screen" inert>
        <Screen preview movie={movie} fmt={fmts(movie)[0]} save={ignorePreviewChange} setFmt={ignorePreviewChange} />
      </div>
    </div>
  );
}

function HomePage() {
  const [active, setActive] = useState("narration");
  const heroHeading = useRef(null);

  function goToTop() {
    const heading = heroHeading.current;
    heading.focus({ preventScroll: true });
    heading.closest("main").scrollTo({
      top: 0,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }

  return (
    <main className="public-site script-home">
      <div className="script-intro">
        <section className="script-banner">
          <div className="hero-typewriter"><Suspense fallback={null}><HeroTypewriter embedded frontView /></Suspense></div>
          <h1 ref={heroHeading} tabIndex={-1}>Speak a scene. Shape it into a screenplay.</h1>
          <p>Narrate the story while it’s fresh. AI Script Director turns your words into an editable screenplay with scene headings, action, and dialogue.</p>
          <div className="script-hero-actions">
            <a className="site-button" href="#/studio">Open writing studio <ArrowRight size={16} /></a>
            <button type="button" className="site-button site-button-outline" onClick={showHomePricing}>Pricing</button>
            <a className="site-button site-button-outline" href="#/login">Sign in</a>
          </div>
        </section>
      </div>
      <section className="script-studio-deck">
        <h2>From narration to screenplay</h2>
        <CardDeck active={active} onSelect={setActive} items={studioCards} label="Studio screen previews">
          <StudioScreen key={active} active={active} />
        </CardDeck>
      </section>
      <section className="script-pricing" id="home-pricing">
        <Pricing embedded />
      </section>
      <footer className="script-closing">
        <div>
          <h2>Have a movie in mind?</h2>
          <p>Tell the first scene in your own words.</p>
        </div>
        <button type="button" className="script-back-top" onClick={goToTop}>
          <span className="script-back-top-arrows" aria-hidden="true"><ChevronUp /><ChevronUp /><ChevronUp /></span>
          Back to top
        </button>
      </footer>
    </main>
  );
}

export function Landing({ page = "home", children }) {
  if (page === "home") return <HomePage />;
  if (page === "login") {
    return (
      <main className="public-site script-login">
        <aside className="script-login-intro">
          <a href="#/home">← Back</a>
          <div>
            <h2>Pick up where your story left off.</h2>
            <p>Take your story from a spoken idea to a draft you can share.</p>
            <ol className="script-login-steps" aria-label="Screenwriting workflow">
              <li><strong>Narration</strong><span>Capture the scene in your own words.</span></li>
              <li><strong>Ideation</strong><span>Shape the action and dialogue.</span></li>
              <li><strong>Review</strong><span>Read through the draft and refine it.</span></li>
              <li><strong>Share</strong><span>Export your screenplay to Word.</span></li>
            </ol>
          </div>
        </aside>
        <section className="script-login-form">{children}</section>
      </main>
    );
  }
  const active = ["plans", "checkout"].includes(page) ? "pricing" : page;
  return (
    <main className="public-site cinema">
      <section className="cinema-title">
        <span className="product-name">AI Script Director</span>
        <h1>Speak a scene. Shape it into a screenplay.</h1>
        <p>Tell the story in your own words. Turn narration, recordings, and handwritten notes into a first draft you can edit without retyping every line.</p>
        <a className="site-button" href="#/studio">Open writing studio <ArrowRight size={16} /></a>
        <div className="hero-typewriter"><Suspense fallback={null}><HeroTypewriter embedded frontView /></Suspense></div>
      </section>
      <CardDeck active={active}>{children}</CardDeck>
    </main>
  );
}

function CardDeck({ active, onSelect, children, items = cards, label = "Studio, pricing and sign in" }) {
  return (
      <section className="cinema-deck" aria-label={label}>
        {items.map(([key, title], index) => {
          const depth = (index - items.findIndex(([id]) => id === active) + items.length) % items.length;
          return <article className="cinema-card" data-card={key} key={key} style={{"--depth": depth, zIndex: 3 - depth}}>
            {onSelect ? (
              <button type="button" className="cinema-tab" aria-pressed={depth === 0} onClick={() => onSelect(key)}>{title}</button>
            ) : <a className="cinema-tab" href={`#/${key}`} aria-current={depth === 0 ? "page" : undefined}>{title}</a>}
            {depth === 0 && <div className="cinema-content">{children}</div>}
          </article>;
        })}
      </section>
  );
}

export function SignIn({ next = "#/studio" }) {
  const inputId = useId();
  const [code, setCode] = useState("");
  const [showCode, setShowCode] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function signIn(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await post("/billing/login", { code: code.trim() });
      location.hash = next;
      location.reload();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <>
        <form className="site-card site-form" onSubmit={signIn}>
          <h1>Sign in to your studio</h1>
          <p>Enter the access code provided by your pilot administrator.</p>
          <label htmlFor={inputId}>Pilot access code</label>
          <div className="script-code-field">
          <input
            id={inputId}
            type={showCode ? "text" : "password"}
            autoComplete="current-password"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${inputId}-error` : undefined}
            required
            value={code}
            onChange={(event) => {
              setCode(event.target.value);
              setError("");
            }}
          />
            <button type="button" onClick={() => setShowCode(!showCode)} aria-controls={inputId}>
              {showCode ? "Hide" : "Show"} code
            </button>
          </div>
          {error && (
            <p className="site-error" role="alert" id={`${inputId}-error`}>
              {error}
            </p>
          )}
          <button className="site-button" disabled={busy || !code.trim()}>
            {busy ? "Signing in…" : "Sign in"} <ArrowRight size={17} />
          </button>
        </form>
    </>
  );
}
