import { I } from "../../components/icons";

export const publicPages = [
  ["product", "Product"],
  ["how-it-works", "How it works"],
  ["pricing", "Pricing"],
];

export default function PublicLayout({ page, go, goApp, goLogin, children }) {
  return (
    <div className="bg-white text-slate-900 min-h-screen flex flex-col">
      <header className="border-b border-slate-200 sticky top-0 bg-white/90 backdrop-blur z-10">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <a href="#/" onClick={(event) => { event.preventDefault(); go("home"); }} className="flex items-center gap-2 font-bold text-lg">
            {I.logo}LedgerAI
          </a>
          <nav className="hidden md:flex items-center gap-8 text-sm">
            {publicPages.map(([id, label]) => (
              <a
                key={id}
                href={`#/${id}`}
                onClick={(event) => { event.preventDefault(); go(id); }}
                aria-current={page === id ? "page" : undefined}
                className={page === id ? "text-slate-900 font-medium" : "text-slate-600 hover:text-slate-900"}
              >
                {label}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-3">
            <button onClick={goLogin} className="text-sm text-slate-600 hover:text-slate-900">
              Login
            </button>
            <button onClick={goApp} className="text-sm bg-slate-900 text-white px-4 py-2 rounded-lg hover:bg-slate-800">
              Get started
            </button>
          </div>
        </div>
        <nav className="md:hidden flex justify-center gap-6 pb-3 text-sm">
          {publicPages.map(([id, label]) => (
            <a
              key={id}
              href={`#/${id}`}
              onClick={(event) => { event.preventDefault(); go(id); }}
              className={page === id ? "text-slate-900 font-medium" : "text-slate-600"}
            >
              {label}
            </a>
          ))}
        </nav>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-slate-200 py-10">
        <div className="max-w-6xl mx-auto px-6 flex flex-col md:flex-row gap-6 justify-between text-sm">
          <div>
            <p className="flex items-center gap-2 font-semibold">{I.logo}LedgerAI</p>
            <p className="text-slate-500 mt-2 max-w-xs">
              AI invoice checking for Indian GST businesses: extract, verify, match, and pay on time.
            </p>
          </div>
          <div className="flex gap-12">
            <div className="space-y-2">
              <p className="font-medium">Product</p>
              {publicPages.map(([id, label]) => (
                <a key={id} href={`#/${id}`} onClick={(event) => { event.preventDefault(); go(id); }} className="block text-slate-500 hover:text-slate-900">
                  {label}
                </a>
              ))}
            </div>
            <div className="space-y-2">
              <p className="font-medium">Account</p>
              <button onClick={goApp} className="block text-slate-500 hover:text-slate-900">Create account</button>
              <button onClick={goLogin} className="block text-slate-500 hover:text-slate-900">Login</button>
            </div>
          </div>
        </div>
        <p className="max-w-6xl mx-auto px-6 mt-8 text-xs text-slate-400">
          © 2026 LedgerAI. Not affiliated with any accounting software provider or the GST Network.
        </p>
      </footer>
    </div>
  );
}

// ---------- Shared building blocks for the public pages ----------

export function PageHero({ eyebrow, title, children }) {
  return (
    <section className="max-w-4xl mx-auto text-center px-6 pt-16 pb-10">
      {eyebrow && (
        <p className="inline-flex text-xs font-medium text-indigo-700 bg-indigo-50 ring-1 ring-indigo-200 px-3 py-1 rounded-full mb-5">
          {eyebrow}
        </p>
      )}
      <h1 className="text-4xl md:text-5xl font-bold tracking-tight">{title}</h1>
      {children && <div className="text-slate-600 mt-5 text-lg max-w-2xl mx-auto">{children}</div>}
    </section>
  );
}

export function Section({ title, subtitle, children, className = "" }) {
  return (
    <section className={`max-w-6xl mx-auto px-6 py-14 ${className}`}>
      {title && <h2 className="text-2xl md:text-3xl font-semibold text-center">{title}</h2>}
      {subtitle && <p className="text-slate-600 text-center mt-3 max-w-2xl mx-auto">{subtitle}</p>}
      <div className={title ? "mt-10" : ""}>{children}</div>
    </section>
  );
}

const checkTone = {
  pass: ["✓", "text-emerald-700"],
  warn: ["!", "text-amber-700"],
  fail: ["✕", "text-rose-700"],
};

export function CheckRow({ status, label, detail }) {
  const [icon, color] = checkTone[status];
  return (
    <div className={`text-sm ${color}`}>
      <span className="inline-block w-4 font-semibold">{icon}</span>
      {label}
      {detail && <p className="ml-4 text-xs opacity-80">{detail}</p>}
    </div>
  );
}

export function SoonBadge() {
  return (
    <span className="ml-2 text-[10px] uppercase tracking-wide font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
      Coming soon
    </span>
  );
}

export function CtaBand({ title, goApp, label = "Create a free account" }) {
  return (
    <section className="bg-slate-900 text-white text-center py-16 px-6">
      <h2 className="text-2xl md:text-3xl font-semibold mb-5">{title}</h2>
      <button onClick={goApp} className="bg-white text-slate-900 px-5 py-2.5 rounded-lg text-sm font-medium hover:bg-slate-100">
        {label}
      </button>
    </section>
  );
}
