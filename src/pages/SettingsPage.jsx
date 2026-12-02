import { useEffect, useState } from "react";
import { requestJson } from "../utils/api";
import { shortDate } from "../utils/format";
import { validateGstin } from "../utils/validation";
import { EventList } from "../components/InvoiceActivity";

const tabs = ["Company", "Invoice rules", "Account", "Activity log", "AI extraction"];

// GST state codes, for showing which state a GSTIN belongs to.
const GST_STATES = {
  "01": "Jammu & Kashmir", "02": "Himachal Pradesh", "03": "Punjab", "04": "Chandigarh", "05": "Uttarakhand",
  "06": "Haryana", "07": "Delhi", "08": "Rajasthan", "09": "Uttar Pradesh", "10": "Bihar", "11": "Sikkim",
  "12": "Arunachal Pradesh", "13": "Nagaland", "14": "Manipur", "15": "Mizoram", "16": "Tripura", "17": "Meghalaya",
  "18": "Assam", "19": "West Bengal", "20": "Jharkhand", "21": "Odisha", "22": "Chhattisgarh", "23": "Madhya Pradesh",
  "24": "Gujarat", "26": "Dadra & Nagar Haveli and Daman & Diu", "27": "Maharashtra", "29": "Karnataka", "30": "Goa",
  "31": "Lakshadweep", "32": "Kerala", "33": "Tamil Nadu", "34": "Puducherry", "35": "Andaman & Nicobar Islands",
  "36": "Telangana", "37": "Andhra Pradesh", "38": "Ladakh", "97": "Other Territory",
};

const inputClass =
  "w-full border border-slate-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";

function Field({ label, hint, error, children }) {
  return (
    <label className="block text-sm">
      <span className="text-xs font-medium text-slate-600">{label}</span>
      <div className="mt-1">{children}</div>
      {error ? <p className="text-xs text-rose-700 mt-1">{error}</p> : hint && <p className="text-xs text-slate-500 mt-1">{hint}</p>}
    </label>
  );
}

function Notice({ message }) {
  if (!message) return null;
  const tone = message.tone === "ok" ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-rose-50 border-rose-200 text-rose-700";
  return <p role="status" className={`text-sm border rounded-lg px-3 py-2 ${tone}`}>{message.text}</p>;
}

function SaveBar({ saving, dirty, message }) {
  return (
    <div className="flex items-center gap-3 pt-2">
      <button type="submit" disabled={saving || !dirty} className="bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-50">
        {saving ? "Saving…" : "Save changes"}
      </button>
      {message && <Notice message={message} />}
    </div>
  );
}

export default function SettingsPage({ settings, onSaved, currentUser, aiStatus, onOpenInvoice, invoiceIds, initialTab = "Company", onSignOutAll }) {
  const [tab, setTab] = useState(tabs.includes(initialTab) ? initialTab : "Company");
  const [form, setForm] = useState(settings);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  useEffect(() => setForm(settings), [settings]);
  useEffect(() => setMessage(null), [tab]);

  const update = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
    setMessage(null);
  };
  const dirty = JSON.stringify(form) !== JSON.stringify(settings);
  const gstinCheck = form.companyGstin ? validateGstin(form.companyGstin) : null;
  const gstinError = gstinCheck && !gstinCheck.ok ? gstinCheck.reason : "";
  const gstinState = gstinCheck?.ok ? GST_STATES[gstinCheck.gstin.slice(0, 2)] : "";

  const save = async (event) => {
    event.preventDefault();
    if (gstinError) return setMessage({ tone: "error", text: "Fix the GSTIN before saving." });
    setSaving(true);
    try {
      const { settings: saved } = await requestJson("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          paymentTermsDays: Number(form.paymentTermsDays),
          highValueThreshold: Number(form.highValueThreshold || 0),
        }),
      });
      await onSaved(saved);
      setMessage({ tone: "ok", text: "Saved. Invoices awaiting a decision were re-checked." });
    } catch (error) {
      setMessage({ tone: "error", text: error.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-6 grid md:grid-cols-[180px_1fr] gap-6 items-start">
      <nav className="flex md:flex-col gap-1 overflow-x-auto" aria-label="Settings sections">
        {tabs.map((name) => (
          <button
            key={name}
            onClick={() => setTab(name)}
            aria-current={tab === name ? "page" : undefined}
            className={`text-left px-3 py-2 rounded-lg text-sm whitespace-nowrap ${tab === name ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}
          >
            {name}
          </button>
        ))}
      </nav>

      <div className="bg-white rounded-xl border border-slate-200 p-6 max-w-2xl">
        {tab === "Company" && (
          <form onSubmit={save} className="space-y-4">
            <div>
              <h2 className="font-semibold">Company</h2>
              <p className="text-sm text-slate-500 mt-1">Your business details as the buyer on incoming invoices.</p>
            </div>
            <Field label="Company name">
              <input className={inputClass} maxLength={160} value={form.companyName} onChange={(event) => update("companyName", event.target.value)} />
            </Field>
            <Field
              label="Your GSTIN"
              error={gstinError}
              hint={gstinState
                ? `Registered in ${gstinState}. Invoices that show this GSTIN as the supplier's are flagged, and each invoice shows whether it's intra-state (CGST + SGST) or inter-state (IGST).`
                : "Used to catch invoices where your own GSTIN was read as the supplier's, and to tell intra-state from inter-state supplies."}
            >
              <input
                className={`${inputClass} uppercase`}
                maxLength={15}
                value={form.companyGstin}
                onChange={(event) => update("companyGstin", event.target.value.toUpperCase().replace(/\s/g, ""))}
              />
            </Field>
            <SaveBar saving={saving} dirty={dirty} message={message} />
          </form>
        )}

        {tab === "Invoice rules" && (
          <form onSubmit={save} className="space-y-5">
            <div>
              <h2 className="font-semibold">Invoice rules</h2>
              <p className="text-sm text-slate-500 mt-1">These apply to every invoice in your account.</p>
            </div>
            <Field label="Default payment terms (days)" hint="Used when an invoice has no due date printed on it. Due dates, the dashboard and reports update immediately.">
              <input
                type="number" min="0" max="365" step="1" required
                className={`${inputClass} max-w-32`}
                value={form.paymentTermsDays}
                onChange={(event) => update("paymentTermsDays", event.target.value)}
              />
            </Field>
            <Field
              label="High-value limit (₹)"
              hint={Number(form.highValueThreshold) > 0
                ? `Invoices above ₹${Number(form.highValueThreshold).toLocaleString("en-IN")} get a warning asking for a senior approver's sign-off.`
                : "Set to 0 to turn off. Invoices above the limit get a warning check."}
            >
              <input
                type="number" min="0" step="1"
                className={`${inputClass} max-w-48`}
                value={form.highValueThreshold}
                onChange={(event) => update("highValueThreshold", event.target.value)}
              />
            </Field>
            <label className="flex items-start gap-3 text-sm border border-slate-200 rounded-lg p-3">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={form.requireCleanApproval}
                onChange={(event) => update("requireCleanApproval", event.target.checked)}
              />
              <span>
                <span className="font-medium">Block approval when a check fails</span>
                <span className="block text-slate-500 mt-0.5">
                  Invoices marked Exception can't be approved until the problem is fixed or they're rejected. When off, approvers
                  are asked to confirm instead.
                </span>
              </span>
            </label>
            <SaveBar saving={saving} dirty={dirty} message={message} />
          </form>
        )}

        {tab === "Account" && <AccountSettings currentUser={currentUser} onSignOutAll={onSignOutAll} />}

        {tab === "Activity log" && <ActivityLog onOpenInvoice={onOpenInvoice} invoiceIds={invoiceIds} />}

        {tab === "AI extraction" && (
          <div className="space-y-4 text-sm">
            <div>
              <h2 className="font-semibold">AI extraction</h2>
              <p className="text-slate-500 mt-1">Reads invoice PDFs and photos and fills in the upload form.</p>
            </div>
            <div className={`rounded-lg border px-4 py-3 ${aiStatus.aiExtraction ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-slate-200 bg-slate-50 text-slate-700"}`}>
              {aiStatus.aiExtraction
                ? `On — using ${aiStatus.aiProvider === "gemini" ? "Google Gemini" : "Anthropic Claude"}.`
                : "Off — invoice fields are entered by hand. Every check still runs."}
            </div>
            <p className="text-slate-600">
              The AI provider is set by whoever runs the server, with an environment variable: <code className="bg-slate-100 px-1 rounded">GEMINI_API_KEY</code> (free
              tier) or <code className="bg-slate-100 px-1 rounded">ANTHROPIC_API_KEY</code>. API keys are never stored in the app or shown in the browser.
            </p>
            {aiStatus.aiProvider === "gemini" && (
              <p className="text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                On Gemini's free tier, Google may use uploaded content to improve its products. Use a paid tier for confidential invoices.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

const deviceTime = (iso) =>
  iso ? new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";

function AccountSettings({ currentUser, onSignOutAll }) {
  const [passwords, setPasswords] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [sessions, setSessions] = useState(null); // devices signed in to this account
  const loadSessions = () =>
    requestJson("/api/auth/sessions").then((result) => setSessions(result.sessions)).catch(() => {});
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState("");

  useEffect(() => {
    loadSessions();
  }, []);

  const changePassword = async (event) => {
    event.preventDefault();
    if (passwords.newPassword !== passwords.confirm) return setMessage({ tone: "error", text: "The new passwords don't match." });
    setBusy("password");
    setMessage(null);
    try {
      await requestJson("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: passwords.currentPassword, newPassword: passwords.newPassword }),
      });
      setPasswords({ currentPassword: "", newPassword: "", confirm: "" });
      loadSessions();
      setMessage({ tone: "ok", text: "Password changed. Other devices have been signed out." });
    } catch (error) {
      setMessage({ tone: "error", text: error.message });
    } finally {
      setBusy("");
    }
  };

  const signOutDevice = async (session) => {
    setBusy(session.id);
    setMessage(null);
    try {
      await requestJson(`/api/auth/sessions/${session.id}`, { method: "DELETE" });
      await loadSessions();
      setMessage({ tone: "ok", text: `Signed out ${session.device}.` });
    } catch (error) {
      setMessage({ tone: "error", text: error.message });
    } finally {
      setBusy("");
    }
  };

  const signOutOthers = async () => {
    setBusy("sessions");
    setMessage(null);
    try {
      const { signedOut } = await requestJson("/api/auth/sessions/revoke-others", { method: "POST" });
      loadSessions();
      setMessage({ tone: "ok", text: signedOut ? `Signed out ${signedOut} other session${signedOut === 1 ? "" : "s"}.` : "No other sessions were active." });
    } catch (error) {
      setMessage({ tone: "error", text: error.message });
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-semibold">Account</h2>
        <dl className="mt-3 grid sm:grid-cols-[2fr_1fr_1fr] gap-3 text-sm">
          <div><dt className="text-xs text-slate-500">Email</dt><dd className="font-medium truncate" title={currentUser?.email}>{currentUser?.email}</dd></div>
          <div><dt className="text-xs text-slate-500">Member since</dt><dd className="font-medium">{shortDate(currentUser?.createdAt)}</dd></div>
          <div><dt className="text-xs text-slate-500">Sign-ins</dt><dd className="font-medium">{currentUser?.signInCount}</dd></div>
        </dl>
      </div>

      <Notice message={message} />

      <form onSubmit={changePassword} className="space-y-3 border-t border-slate-200 pt-5">
        <h3 className="font-medium text-sm">Change password</h3>
        <Field label="Current password">
          <input type="password" autoComplete="current-password" required className={inputClass}
            value={passwords.currentPassword} onChange={(event) => setPasswords({ ...passwords, currentPassword: event.target.value })} />
        </Field>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="New password" hint="At least 10 characters.">
            <input type="password" autoComplete="new-password" required minLength={10} maxLength={256} className={inputClass}
              value={passwords.newPassword} onChange={(event) => setPasswords({ ...passwords, newPassword: event.target.value })} />
          </Field>
          <Field label="Confirm new password">
            <input type="password" autoComplete="new-password" required minLength={10} maxLength={256} className={inputClass}
              value={passwords.confirm} onChange={(event) => setPasswords({ ...passwords, confirm: event.target.value })} />
          </Field>
        </div>
        <button type="submit" disabled={busy === "password"} className="bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-60">
          {busy === "password" ? "Changing…" : "Change password"}
        </button>
      </form>

      <div className="border-t border-slate-200 pt-5">
        <h3 className="font-medium text-sm">Where you're signed in</h3>
        <p className="text-sm text-slate-500 mt-0.5">
          Sign out any device you don't recognise, then change your password.
        </p>
        {sessions === null ? (
          <p className="text-sm text-slate-500 mt-3">Checking…</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100 border border-slate-200 rounded-lg">
            {sessions.map((session) => (
              <li key={session.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className="font-medium">
                    {session.device}
                    {session.current && <span className="ml-2 text-xs font-medium text-emerald-700 bg-emerald-50 ring-1 ring-emerald-200 rounded-full px-2 py-0.5">This device</span>}
                  </p>
                  <p className="text-xs text-slate-500">
                    Signed in {deviceTime(session.createdAt)} · last active {deviceTime(session.lastSeenAt)}
                    {session.persistent ? "" : " · ends when the browser closes"}
                  </p>
                </div>
                {!session.current && (
                  <button onClick={() => signOutDevice(session)} disabled={Boolean(busy)}
                    className="text-xs border border-slate-300 px-3 py-1.5 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap">
                    {busy === session.id ? "Signing out…" : "Sign out"}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <button onClick={signOutOthers} disabled={Boolean(busy) || !sessions || sessions.length <= 1}
            className="border border-slate-300 px-4 py-2 rounded-lg text-sm font-medium hover:bg-slate-50 disabled:opacity-50">
            {busy === "sessions" ? "Signing out…" : "Sign out other devices"}
          </button>
          <button
            onClick={() => { if (window.confirm("Sign out on every device, including this one?")) onSignOutAll?.(); }}
            disabled={Boolean(busy)}
            className="border border-rose-200 text-rose-700 px-4 py-2 rounded-lg text-sm font-medium hover:bg-rose-50 disabled:opacity-50"
          >
            Sign out everywhere
          </button>
        </div>
      </div>

      <div className="border-t border-slate-200 pt-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-medium text-sm">Your data</h3>
          <p className="text-sm text-slate-500 mt-0.5">
            One JSON file with your settings, invoices and their checks, purchase orders, GSTR-2B imports and the activity log.
            Invoice documents aren't included.
          </p>
        </div>
        <a href="/api/export" download className="border border-slate-300 px-4 py-2 rounded-lg text-sm font-medium hover:bg-slate-50">
          Download my data
        </a>
      </div>
    </div>
  );
}

function ActivityLog({ onOpenInvoice, invoiceIds }) {
  const [events, setEvents] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    requestJson("/api/activity?limit=300")
      .then((result) => setEvents(result.events))
      .catch((loadError) => setError(loadError.message));
  }, []);
  return (
    <div>
      <h2 className="font-semibold">Activity log</h2>
      <p className="text-sm text-slate-500 mt-1">
        Everything done in this account, newest first: uploads, edits, approvals, deletions, settings and imports.
        Entries can't be changed or removed. Showing the latest 300; the full log is in “Download my data”.
      </p>
      <div className="mt-5">
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
        {events === null && !error && <p className="text-sm text-slate-500">Loading…</p>}
        {events && <EventList events={events} showInvoice onOpenInvoice={onOpenInvoice} canOpen={(invoiceId) => invoiceIds?.has(invoiceId)} />}
      </div>
    </div>
  );
}
