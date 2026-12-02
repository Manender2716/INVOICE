import { I } from "./icons";

export default function Sidebar({
  view,
  setView,
  currentUser,
  companyName,
  onSignOut,
}) {
  const items = [
    ["Overview", "grid"],
    ["Invoices", "file"],
    ["Supplier portal", "upload"],
    ["Review", "check"],
    ["Vendors", "building"],
    ["Purchase Orders", "po"],
    ["Reports", "reports"],
    ["GST Reconciliation", "gst"],
    ["Settings", "settings"],
  ];

  const getView = (label) =>
    label.toLowerCase().includes("overview")
      ? "dashboard"
      : label.toLowerCase();

  return (
    <aside className="w-56 bg-white border-r border-slate-200 h-full flex-col hidden md:flex">
      <div className="h-16 flex items-center gap-2 px-5 font-bold border-b border-slate-200">
        {I.logo}
        LedgerAI
      </div>

      <nav className="flex-1 py-3 px-2 space-y-1">
        {items.map(([label, icon]) => {
          const targetView = getView(label);

          return (
            <button
              key={label}
              onClick={() => setView(targetView)}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-left ${
                view === targetView
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {I[icon]}
              {label}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-200">
        {companyName && (
          <p className="text-xs font-semibold text-slate-800 truncate mb-2" title={companyName}>
            {companyName}
          </p>
        )}
        <p className="text-[11px] text-slate-400">
          Signed in as
        </p>

        <p
          className="text-xs font-medium text-slate-600 truncate"
          title={currentUser?.email}
        >
          {currentUser?.email}
        </p>

        <button
          onClick={onSignOut}
          className="mt-3 w-full flex items-center justify-center gap-2 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg py-1.5 hover:bg-slate-50 hover:text-slate-900"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5" aria-hidden="true">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <path d="m16 17 5-5-5-5" />
            <path d="M21 12H9" />
          </svg>
          Sign out
        </button>
      </div>
    </aside>
  );
}
