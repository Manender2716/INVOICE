export const publicPages = [
  ["product", "Product"],
  ["how-it-works", "How it works"],
  ["pricing", "Pricing"],
];

// The logo: a folded ledger page with a tick.
export function Logo() {
  return (
    <svg viewBox="0 0 24 24" className="w-6 h-6" aria-hidden="true">
      <path d="M5 3h10l4 4v14H5z" fill="#fff" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M15 3v4h4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M8.5 13.5l2.2 2.3 4.6-5.3" fill="none" stroke="var(--color-rule)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const linkClass = (active) =>
  `py-1 border-b-2 ${active ? "border-stamp text-ink font-medium" : "border-transparent text-ink-soft hover:text-ink"}`;

export const buttonPrimary =
  "inline-flex items-center justify-center bg-stamp text-white px-5 py-2.5 rounded-md text-[15px] font-semibold hover:bg-stamp-deep transition-colors";
export const buttonSecondary =
  "inline-flex items-center justify-center border border-ink/25 text-ink px-5 py-2.5 rounded-md text-[15px] font-medium hover:border-ink/60 hover:bg-white transition-colors";

export default function PublicLayout({ page, go, goApp, goLogin, children }) {
  const nav = (className) =>
    publicPages.map(([id, label]) => (
      <a
        key={id}
        href={`#/${id}`}
        onClick={(event) => { event.preventDefault(); go(id); }}
        aria-current={page === id ? "page" : undefined}
        className={`${linkClass(page === id)} ${className}`}
      >
        {label}
      </a>
    ));

  return (
    <div className="ledger min-h-screen flex flex-col">
      {/* Rough edge for stamp ink, used by .stamp */}
      <svg width="0" height="0" className="absolute" aria-hidden="true">
        <filter id="ink-rough">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="2.2" />
        </filter>
      </svg>

      <header className="sticky top-0 z-10 bg-paper/90 backdrop-blur border-b border-ruling">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <a href="#/" onClick={(event) => { event.preventDefault(); go("home"); }} className="flex items-center gap-2 font-bold text-lg tracking-tight">
            <Logo />LedgerAI
          </a>
          <nav className="hidden md:flex items-center gap-8 text-[15px]">{nav("")}</nav>
          <div className="flex items-center gap-4">
            <button onClick={goLogin} className="text-[15px] text-ink-soft hover:text-ink">Sign in</button>
            <button onClick={goApp} className={`${buttonPrimary} !px-4 !py-2 !text-sm whitespace-nowrap`}><span className="sm:hidden">Sign up</span><span className="hidden sm:inline">Create free account</span></button>
          </div>
        </div>
        <nav className="md:hidden flex justify-center gap-6 pb-2 text-sm">{nav("")}</nav>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-ruling bg-white/60">
        <div className="max-w-6xl mx-auto px-6 py-10 flex flex-col md:flex-row gap-8 justify-between text-[15px]">
          <div>
            <p className="flex items-center gap-2 font-bold"><Logo />LedgerAI</p>
            <p className="text-ink-soft mt-2 max-w-xs">
              Checks GST invoices before they're paid: reads them, verifies them, matches them to purchase orders and tracks due dates.
            </p>
          </div>
          <div className="flex gap-14">
            <div className="space-y-2">
              <p className="font-semibold">Product</p>
              {publicPages.map(([id, label]) => (
                <a key={id} href={`#/${id}`} onClick={(event) => { event.preventDefault(); go(id); }} className="block text-ink-soft hover:text-ink">
                  {label}
                </a>
              ))}
            </div>
            <div className="space-y-2">
              <p className="font-semibold">Account</p>
              <button onClick={goApp} className="block text-ink-soft hover:text-ink">Create account</button>
              <button onClick={goLogin} className="block text-ink-soft hover:text-ink">Sign in</button>
            </div>
          </div>
        </div>
        <p className="max-w-6xl mx-auto px-6 pb-8 text-sm text-ink-soft">
          © 2026 LedgerAI. Not affiliated with any accounting software provider or the GST Network.
        </p>
      </footer>
    </div>
  );
}

// ---------- Shared building blocks for the public pages ----------

export function PageHero({ title, children }) {
  return (
    <section className="max-w-6xl mx-auto px-6 pt-16 pb-8">
      <h1 className="text-4xl md:text-[3.25rem] leading-[1.05] font-extrabold tracking-[-0.025em] max-w-3xl">{title}</h1>
      {children && <div className="text-ink-soft mt-5 text-lg leading-relaxed max-w-2xl">{children}</div>}
    </section>
  );
}

export function Section({ title, subtitle, children, className = "" }) {
  return (
    <section className={`max-w-6xl mx-auto px-6 py-16 ${className}`}>
      {title && <h2 className="text-2xl md:text-[2rem] leading-tight font-bold tracking-[-0.015em] max-w-2xl">{title}</h2>}
      {subtitle && <p className="text-ink-soft mt-3 max-w-2xl leading-relaxed">{subtitle}</p>}
      <div className={title ? "mt-10" : ""}>{children}</div>
    </section>
  );
}

/** An auditor's hand tick or cross, as made in the margin of a ledger. */
export function Tick({ status = "pass", className = "", style }) {
  if (status === "fail")
    return (
      <svg viewBox="0 0 24 24" className={`w-5 h-5 shrink-0 ${className}`} style={style} role="img" aria-label="Failed">
        <path d="M6 6.5c4 3.6 8 7.8 12 11.5M17.5 5.5C13 9.6 9.4 13.6 6.2 18.4" fill="none" stroke="var(--color-margin)" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    );
  if (status === "warn")
    return (
      <svg viewBox="0 0 24 24" className={`w-5 h-5 shrink-0 ${className}`} style={style} role="img" aria-label="Warning">
        <path d="M12 4.5v10" fill="none" stroke="var(--color-caution)" strokeWidth="2.6" strokeLinecap="round" />
        <circle cx="12" cy="19" r="1.6" fill="var(--color-caution)" />
      </svg>
    );
  return (
    <svg viewBox="0 0 24 24" className={`w-5 h-5 shrink-0 ${className}`} style={style} role="img" aria-label="Passed">
      <path d="M4.5 12.8c1.6 1.4 3 3 4.2 5 2.6-5.4 6-9.6 10.8-13" fill="none" stroke="var(--color-rule)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const checkTone = { pass: "text-ink", warn: "text-caution", fail: "text-margin" };

export function CheckRow({ status, label, detail }) {
  return (
    <div className={`flex gap-2 text-sm ${checkTone[status]}`}>
      <Tick status={status} />
      <div>
        {label}
        {detail && <p className="text-[13px] text-ink-soft mt-0.5">{detail}</p>}
      </div>
    </div>
  );
}

export function SoonBadge() {
  return (
    <span className="ml-2 text-xs font-medium text-ink-soft border border-dashed border-ink/30 px-1.5 py-0.5 rounded">
      Coming soon
    </span>
  );
}

export function CtaBand({ title, goApp, label = "Create a free account" }) {
  return (
    <section className="border-t border-ruling">
      <div className="max-w-6xl mx-auto px-6 py-16 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <h2 className="text-2xl md:text-[2rem] leading-tight font-bold tracking-[-0.015em] max-w-xl">{title}</h2>
        <button onClick={goApp} className={buttonPrimary}>{label}</button>
      </div>
    </section>
  );
}
