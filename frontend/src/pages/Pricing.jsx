import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, LockKeyhole } from "lucide-react";
import { api, post } from "../studio/api";
import { activeProjectCount } from "../studio/model";


const planNames = { trial: "Trial", creator: "Creator", pro: "Pro" };
const planDescriptions = {
  trial: "Try the workflow on your first project.",
  creator: "Develop scripts and drafts across several projects.",
  pro: "Work across a larger slate with more AI usage.",
};
const labels = {
  projects: "Active projects",
  minutes: "Audio minutes",
  photos: "Handwritten pages",
  edits: "AI writing actions",
  pages: "Translated pages",
};
const price = (plan) =>
  plan.price ? `₹${plan.price.toLocaleString("en-IN")}` : "Free";

function Allowances({ plan, used }) {
  return (
    <dl className="site-allowances">
      {Object.entries(labels).map(([key, label]) => (
        <div key={key}>
          <dt>{label}</dt>
          <dd>
            {used ? `${used[key] ?? 0} / ` : ""}
            {plan[key]}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function useBillingPage(includeUsage = false) {
  const [plans, setPlans] = useState(null);
  const [billing, setBilling] = useState(null);
  const [accountStatus, setAccountStatus] = useState("loading");
  const [projectCount, setProjectCount] = useState(null);
  const [catalogError, setCatalogError] = useState("");
  const [accountError, setAccountError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    api("/billing/plans", options)
      .then((data) => setPlans(data.plans))
      .catch((err) => {
        if (!controller.signal.aborted) setCatalogError(err.message);
      });
    api("/billing", options)
      .then((data) => {
        setBilling(data);
        setAccountStatus("ready");
        if (includeUsage) {
          api("/workspace", options)
            .then(({ movies }) =>
              setProjectCount(activeProjectCount(movies ?? [], data.account)),
            )
            .catch(() => {});
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setAccountStatus(err.status === 401 ? "guest" : "error");
        if (err.status !== 401) setAccountError(err.message);
      });
    return () => controller.abort();
  }, [includeUsage]);
  return {
    plans,
    billing,
    accountStatus,
    projectCount,
    catalogError,
    accountError,
  };
}

export function Pricing({ embedded = false }) {
  const Heading = embedded ? "h2" : "h1";
  const { plans, billing, projectCount, catalogError, accountError } =
    useBillingPage(true);
  const [logoutError, setLogoutError] = useState("");
  const [signingOut, setSigningOut] = useState(false);

  async function signOut() {
    setSigningOut(true);
    setLogoutError("");
    try {
      await post("/billing/logout", {});
      location.hash = "/home";
      location.reload();
    } catch (err) {
      setLogoutError(err.message);
      setSigningOut(false);
    }
  }

  return (
    <>
      <div className="site-pricing">
        <div className="site-page-heading">
          <Heading>Plans &amp; pricing</Heading>
          <p>
            Pick a plan based on how many projects you write and how much audio,
            handwriting, and AI assistance you use.
          </p>
          {billing?.renews > 0 && (
            <p>
              Your {planNames[billing.plan]} allowance runs through{" "}
              {new Date(billing.renews * 1000).toLocaleDateString("en-IN")}.
            </p>
          )}
        </div>
        {(catalogError || accountError) && (
          <p className="site-error" role="alert">
            {catalogError || accountError}
          </p>
        )}
        {!plans && !catalogError && <p role="status">Loading plans…</p>}
        {plans && (
          <>
            <div className="site-plan-grid">
              {Object.entries(plans).map(([name, plan]) => (
                <section
                  className={`site-card site-plan ${name === "creator" ? "site-plan-featured" : ""}`}
                  data-plan={name}
                  key={name}
                >
                  <h2>{planNames[name]}</h2>
                  <p>{planDescriptions[name]}</p>
                  <div className="site-price">
                    {price(plan)} {plan.price > 0 && <small>/ month</small>}
                  </div>
                  <Allowances
                    plan={plan}
                    used={
                      billing?.plan === name
                        ? { ...billing.usage, projects: projectCount ?? "–" }
                        : null
                    }
                  />
                  {billing?.plan === name && (
                    <p className="site-current">Current plan</p>
                  )}
                  {name === "trial" ? (
                    <a
                      className="site-button site-button-outline"
                      href="#/studio"
                    >
                      Open studio <ArrowRight size={16} />
                    </a>
                  ) : (
                    <a
                      className={`site-button ${name === "creator" ? "" : "site-button-outline"}`}
                      href={`#/checkout/${name}`}
                    >
                      Choose {planNames[name]} <ArrowRight size={16} />
                    </a>
                  )}
                </section>
              ))}
            </div>
            <p className="site-footnote">
              The one-time trial includes either 5 audio minutes or 3
              handwritten pages. Audio rounds up per recording. A translated
              page is 250 words. Manual editing and DOCX export are included
              with every plan.
            </p>
          </>
        )}
        {billing && billing.account !== "local" && (
          <button disabled={signingOut} onClick={signOut}>
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
        )}
        {logoutError && (
          <p className="site-error" role="alert">
            {logoutError}
          </p>
        )}
      </div>
    </>
  );
}

export function Checkout({ plan }) {
  const { plans, billing, accountStatus, catalogError, accountError } =
    useBillingPage();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const selected = plan === "creator" || plan === "pro" ? plans?.[plan] : null;
  const validPlan = plan === "creator" || plan === "pro";
  const hasSubscription = billing && billing.plan !== "trial";
  const available = billing?.checkout[plan];

  async function checkout() {
    setBusy(true);
    setError("");
    try {
      const result = await post(`/billing/checkout/${plan}`, {});
      location.assign(result.url);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <>
      <div>
        <a className="site-back" href="#/pricing">
          <ArrowLeft size={16} /> Back to pricing
        </a>
        <section className="site-card site-form">
          <div className="site-form-icon">
            <LockKeyhole size={22} />
          </div>
          <h1>Subscription checkout</h1>
          {!validPlan && <p>Choose Creator or Pro from the pricing page.</p>}
          {validPlan && !selected && !catalogError && (
            <p role="status">Loading your plan…</p>
          )}
          {validPlan && catalogError && (
            <p className="site-error" role="alert">
              {catalogError}
            </p>
          )}
          {selected && (
            <>
              <div className="site-order">
                <strong>{planNames[plan]}</strong>
                <span>{price(selected)} / month</span>
              </div>
              <Allowances plan={selected} />
              <p>
                Razorpay collects payment. Your plan activates after payment is
                confirmed.
              </p>
              {accountStatus === "loading" && (
                <p role="status">Checking your account…</p>
              )}
              {accountStatus === "guest" && (
                <a className="site-button" href={`#/login/${plan}`}>
                  Sign in to continue <ArrowRight size={17} />
                </a>
              )}
              {accountError && (
                <p className="site-error" role="alert">
                  {accountError}
                </p>
              )}
              {hasSubscription && (
                <p>
                  You already have an active {planNames[billing.plan]}{" "}
                  subscription.
                </p>
              )}
              {billing &&
                !hasSubscription &&
                (available ? (
                  <button
                    className="site-button"
                    disabled={busy}
                    onClick={checkout}
                  >
                    {busy ? "Opening Razorpay…" : "Continue to Razorpay"}{" "}
                    <ArrowRight size={17} />
                  </button>
                ) : (
                  <p role="status">
                    Checkout is awaiting merchant configuration.
                  </p>
                ))}
              {error && (
                <p className="site-error" role="alert">
                  {error}
                </p>
              )}
            </>
          )}
        </section>
      </div>
    </>
  );
}
