import { useEffect, useRef, useState } from "react";
import { I } from "./icons";
import { inr } from "../utils/format";
import { summarizeDues } from "../utils/dueDates";

const MAX_RESULTS = 8;

// Close a dropdown when the user clicks outside it or presses Escape.
function useDismiss(open, close) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => { if (ref.current && !ref.current.contains(event.target)) close(); };
    const onKey = (event) => { if (event.key === "Escape") close(); };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return ref;
}

const searchable = (invoice) =>
  [invoice.invoiceNumber, invoice.id, invoice.vendor, invoice.gstin, invoice.po].filter(Boolean).join(" ").toLowerCase();

function Search({ invoices, onOpenInvoice, onShowInvoices }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const close = () => setOpen(false);
  const ref = useDismiss(open, close);
  const needle = query.trim().toLowerCase();
  const matches = needle ? invoices.filter((invoice) => searchable(invoice).includes(needle)) : [];
  const results = matches.slice(0, MAX_RESULTS);
  // The last option shows every match on the Invoices page.
  const optionCount = results.length + (matches.length ? 1 : 0);

  const choose = (index) => {
    if (index < results.length) onOpenInvoice(results[index]);
    else onShowInvoices("All", query.trim());
    setQuery("");
    setOpen(false);
  };
  const onKeyDown = (event) => {
    if (!open || optionCount === 0) return;
    if (event.key === "ArrowDown") { event.preventDefault(); setActive((index) => (index + 1) % optionCount); }
    if (event.key === "ArrowUp") { event.preventDefault(); setActive((index) => (index - 1 + optionCount) % optionCount); }
    if (event.key === "Enter") { event.preventDefault(); choose(active); }
  };

  return (
    <div ref={ref} className="relative hidden sm:block">
      <div className="flex items-center gap-2 bg-slate-100 rounded-lg px-3 py-1.5 text-sm text-slate-500 focus-within:ring-2 focus-within:ring-indigo-100">
        {I.search}
        <input
          value={query}
          onChange={(event) => { setQuery(event.target.value); setOpen(true); setActive(0); }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder="Search invoices, GSTIN, PO"
          aria-label="Search invoices"
          role="combobox"
          aria-expanded={open && Boolean(needle)}
          aria-controls="topbar-search-results"
          className="bg-transparent outline-none w-56 text-slate-900 placeholder:text-slate-500"
        />
      </div>
      {open && needle && (
        <div id="topbar-search-results" role="listbox" className="absolute right-0 mt-2 w-96 bg-white border border-slate-200 rounded-xl shadow-lg z-30 py-1">
          {results.length === 0 && <p className="px-4 py-3 text-sm text-slate-500">No invoices match “{query.trim()}”.</p>}
          {results.map((invoice, index) => (
            <button
              key={invoice.id}
              role="option"
              aria-selected={active === index}
              onPointerEnter={() => setActive(index)}
              onClick={() => choose(index)}
              className={`w-full text-left px-4 py-2 flex justify-between gap-3 text-sm ${active === index ? "bg-slate-100" : ""}`}
            >
              <span className="min-w-0">
                <span className="block font-medium truncate">{invoice.vendor}</span>
                <span className="block text-xs text-slate-500 truncate">
                  {invoice.invoiceNumber || invoice.id}{invoice.po ? ` · ${invoice.po}` : ""} · {invoice.status}
                </span>
              </span>
              <span className="text-slate-700 whitespace-nowrap">{inr(invoice.amount)}</span>
            </button>
          ))}
          {matches.length > 0 && (
            <button
              role="option"
              aria-selected={active === results.length}
              onPointerEnter={() => setActive(results.length)}
              onClick={() => choose(results.length)}
              className={`w-full text-left px-4 py-2 text-xs text-indigo-700 border-t border-slate-100 ${active === results.length ? "bg-slate-100" : ""}`}
            >
              Show all {matches.length} result{matches.length === 1 ? "" : "s"} in Invoices →
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function Alerts({ invoices, onShowInvoices }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const ref = useDismiss(open, close);
  const dues = summarizeDues(invoices);
  const exceptions = invoices.filter((invoice) => invoice.status === "Exception");
  const pending = invoices.filter((invoice) => invoice.status === "Pending Review");
  const sum = (list) => list.reduce((total, invoice) => total + invoice.amount, 0);
  const items = [
    ["Overdue", dues.overdue.count, dues.overdue.amount, "Overdue", "text-rose-700"],
    ["Due in the next 7 days", dues.week.count, dues.week.amount, "Due this week", "text-amber-700"],
    ["Exceptions to resolve", exceptions.length, sum(exceptions), "Exception", "text-rose-700"],
    ["Waiting for approval", pending.length, sum(pending), "Pending Review", "text-slate-700"],
  ].filter(([, count]) => count > 0);
  const urgent = dues.overdue.count + exceptions.length;

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((value) => !value)}
        aria-label={urgent ? `Alerts: ${urgent} need attention` : "Alerts"}
        aria-expanded={open}
        className="relative text-slate-500 hover:text-slate-800 p-1"
      >
        {I.bell}
        {urgent > 0 && (
          <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-semibold leading-4 text-center">
            {urgent > 99 ? "99+" : urgent}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-80 bg-white border border-slate-200 rounded-xl shadow-lg z-30 py-1">
          <p className="px-4 py-2 text-xs font-semibold text-slate-500 uppercase tracking-wide">Needs your attention</p>
          {items.length === 0 && <p className="px-4 pb-3 text-sm text-slate-500">You're all caught up.</p>}
          {items.map(([label, count, amount, filter, tone]) => (
            <button
              key={label}
              onClick={() => { onShowInvoices(filter, ""); close(); }}
              className="w-full text-left px-4 py-2.5 hover:bg-slate-50 flex justify-between gap-3 text-sm"
            >
              <span>
                <span className={`font-medium ${tone}`}>{count}</span> {label}
              </span>
              <span className="text-slate-500 whitespace-nowrap">{inr(amount)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const when = (iso) =>
  iso ? new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "";

function AccountMenu({ currentUser, onSignOut, onSignOutAll, onOpenAccount }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const ref = useDismiss(open, close);
  const initials = (currentUser?.email || "?").replace(/[^a-z0-9]/gi, "").slice(0, 2).toUpperCase();
  const item = "w-full text-left px-4 py-2 text-sm hover:bg-slate-50";
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((value) => !value)}
        aria-label="Account menu"
        aria-haspopup="menu"
        aria-expanded={open}
        className="w-8 h-8 rounded-full bg-slate-900 text-white text-xs flex items-center justify-center font-semibold hover:ring-2 hover:ring-slate-300"
      >
        {initials}
      </button>
      {open && (
        <div role="menu" className="absolute right-0 mt-2 w-72 bg-white border border-slate-200 rounded-xl shadow-lg z-30 py-1">
          <div className="px-4 py-3 border-b border-slate-100">
            <p className="text-sm font-medium truncate">{currentUser?.email}</p>
            {currentUser?.previousLoginAt && (
              <p className="text-xs text-slate-500 mt-0.5">Previous sign-in: {when(currentUser.previousLoginAt)}</p>
            )}
          </div>
          <button role="menuitem" onClick={() => { close(); onOpenAccount(); }} className={item}>
            Account &amp; security
          </button>
          <div className="border-t border-slate-100 my-1" />
          <button role="menuitem" onClick={() => { close(); onSignOut(); }} className={`${item} font-medium`}>
            Sign out
          </button>
          <button
            role="menuitem"
            onClick={() => {
              close();
              if (window.confirm("Sign out on every device, including this one?")) onSignOutAll();
            }}
            className={`${item} text-rose-700`}
          >
            Sign out of all devices
          </button>
        </div>
      )}
    </div>
  );
}

export default function Topbar({ title, onSignOut, onSignOutAll, onOpenAccount, currentUser, invoices = [], onOpenInvoice, onShowInvoices }) {
  return (
    <div className="h-16 border-b border-slate-200 bg-white flex items-center justify-between px-6">
      <div className="min-w-0">
        <h1 className="font-semibold text-lg leading-6">{title}</h1>
        {currentUser && (
          <p className="text-[11px] leading-4 text-slate-500 truncate">
            {currentUser.email} · Sign-ins: {currentUser.signInCount}
          </p>
        )}
      </div>

      <div className="flex items-center gap-4">
        <Search invoices={invoices} onOpenInvoice={onOpenInvoice} onShowInvoices={onShowInvoices} />
        <Alerts invoices={invoices} onShowInvoices={onShowInvoices} />
        <AccountMenu currentUser={currentUser} onSignOut={onSignOut} onSignOutAll={onSignOutAll} onOpenAccount={onOpenAccount} />
      </div>
    </div>
  );
}
