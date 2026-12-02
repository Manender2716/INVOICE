import { useEffect, useState } from "react";
import { requestJson } from "../utils/api";

const kindStyles = {
  uploaded: ["Uploaded", "bg-slate-400"],
  edited: ["Edited", "bg-indigo-500"],
  status: ["Decision", "bg-emerald-500"],
  recheck: ["Re-check", "bg-amber-500"],
  note: ["Note", "bg-sky-500"],
  deleted: ["Deleted", "bg-rose-500"],
};

export const timestamp = (iso) =>
  new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

export function EventList({ events, showInvoice = false, onOpenInvoice, canOpen = () => true }) {
  if (events.length === 0) return <p className="text-sm text-slate-500">Nothing recorded yet.</p>;
  return (
    <ol className="space-y-4">
      {events.map((event) => {
        const [label, dot] = kindStyles[event.kind] || [event.kind.replace(/-/g, " "), "bg-slate-300"];
        return (
          <li key={event.id} className="flex gap-3 text-sm">
            <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${dot}`} aria-hidden="true" />
            <div className="min-w-0">
              <p className={event.kind === "note" ? "whitespace-pre-wrap text-slate-900" : "text-slate-900"}>
                {event.kind === "note" ? <><span className="sr-only">Note: </span>“{event.message}”</> : event.message}
              </p>
              {event.details.length > 0 && (
                <ul className="text-xs text-slate-600 mt-0.5 space-y-0.5">
                  {event.details.map((detail) => <li key={detail}>{detail}</li>)}
                </ul>
              )}
              <p className="text-xs text-slate-500 mt-0.5">
                <span className="capitalize">{label}</span> · {event.actor || "—"} · {timestamp(event.createdAt)}
                {showInvoice && event.invoiceId && (
                  <>
                    {" · "}
                    {onOpenInvoice && canOpen(event.invoiceId) ? (
                      <button onClick={() => onOpenInvoice(event.invoiceId)} className="text-indigo-700 hover:text-indigo-900">{event.invoiceId}</button>
                    ) : event.invoiceId}
                  </>
                )}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Notes and the audit trail for one invoice. `version` changes whenever the invoice does, to reload. */
export default function InvoiceActivity({ invoiceId, version }) {
  const [events, setEvents] = useState([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    requestJson(`/api/invoices/${invoiceId}/events`)
      .then((result) => active && setEvents(result.events))
      .catch((loadError) => active && setError(loadError.message));
    return () => { active = false; };
  }, [invoiceId, version]);

  const addNote = async (event) => {
    event.preventDefault();
    if (!note.trim()) return;
    setBusy(true);
    setError("");
    try {
      const result = await requestJson(`/api/invoices/${invoiceId}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: note }),
      });
      setEvents(result.events);
      setNote("");
    } catch (noteError) {
      setError(noteError.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="bg-white rounded-xl border border-slate-200 p-5">
      <h2 className="text-sm font-semibold">Notes &amp; history</h2>
      <p className="text-xs text-slate-500 mt-0.5">Every change to this invoice is recorded here and can't be edited.</p>
      <form onSubmit={addNote} className="mt-4 flex gap-2 items-start">
        <label className="flex-1">
          <span className="sr-only">Add a note</span>
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={1000}
            rows={2}
            placeholder="Add a note, e.g. why it was approved or what the supplier said"
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />
        </label>
        <button type="submit" disabled={busy || !note.trim()} className="bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-slate-800 disabled:opacity-50">
          {busy ? "Saving…" : "Add note"}
        </button>
      </form>
      {error && <p role="alert" className="text-sm text-rose-700 mt-2">{error}</p>}
      <div className="mt-5">
        <EventList events={[...events].reverse()} />
      </div>
    </section>
  );
}
