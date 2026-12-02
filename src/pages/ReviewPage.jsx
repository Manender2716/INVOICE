import { useState } from "react";
import StatusBadge from "../components/StatusBadge";
import ConfBar from "../components/ConfBar";
import DueBadge from "../components/DueBadge";
import InvoiceActivity from "../components/InvoiceActivity";
import InvoiceEditForm from "../components/InvoiceEditForm";
import { dueInfo } from "../utils/dueDates";
import { supplyType } from "../utils/validation";
import { inr, shortDate } from "../utils/format";

const checkStyles = {
  pass: ["✓", "text-emerald-700"],
  warn: ["!", "text-amber-700"],
  fail: ["✕", "text-rose-700"],
};

export default function ReviewPage({ invoice, back, onStatusChange, onEdit, onDelete, settings = {} }) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [editingId, setEditingId] = useState(invoice?.id);
  // Leave edit mode when a different invoice is opened.
  if (invoice?.id !== editingId) {
    setEditingId(invoice?.id);
    setEditing(false);
  }
  const inv = invoice;
  if (!inv)
    return (
      <div className="p-6">
        <button onClick={back} className="text-sm text-slate-500 hover:text-slate-800">
          ← Back to invoices
        </button>
        <p className="mt-6 text-sm text-slate-500">Select an invoice to review.</p>
      </div>
    );

  const checks = inv.checks || [];
  const failures = checks.filter((check) => check.status === "fail");
  // Mirrors the server rule; the server enforces it either way.
  const approvalBlocked = Boolean(settings.requireCleanApproval) && failures.length > 0;
  const supply = supplyType(inv.gstin, settings.companyGstin);
  const setStatus = async (status) => {
    if (status === "Approved" && failures.length &&
      !window.confirm(`This invoice has ${failures.length} failed check(s). Approve anyway?`)) return;
    setBusy(status);
    setError("");
    try {
      await onStatusChange(inv.id, status);
    } catch (statusError) {
      setError(statusError.message);
    } finally {
      setBusy("");
    }
  };

  const due = dueInfo(inv);
  const details = [
    ["Vendor", inv.vendor],
    [
      "Supplier GSTIN",
      <>
        {inv.gstin || "—"}
        {supply && (
          <span className="block text-xs font-normal text-slate-500">
            {supply === "intra" ? "Intra-state supply · CGST + SGST" : "Inter-state supply · IGST"}
          </span>
        )}
      </>,
    ],
    ["Invoice number", inv.invoiceNumber || inv.id],
    ["PO number", inv.po || "—"],
    ["Invoice date", shortDate(inv.invoiceDate)],
    [
      "Due date",
      <>
        {due.dueDate ? shortDate(due.dueDate) : "—"}
        {due.assumed && due.dueDate && (
          <span className="block text-xs font-normal text-slate-500">assumed {due.termsDays}-day terms (Settings)</span>
        )}
        <span className="block"><DueBadge invoice={inv} info={due} /></span>
      </>,
    ],
    ["Subtotal", inv.subtotal == null ? "—" : inr(inv.subtotal)],
    ["GST", inr(inv.gst)],
  ];
  const decided = ["Approved", "Rejected", "Paid"].includes(inv.status);
  const canEdit = !["Paid", "Rejected"].includes(inv.status);
  const canDelete = inv.status !== "Paid";
  const saveEdit = async (form) => {
    await onEdit(inv.id, form);
    setEditing(false);
  };
  const remove = async () => {
    const reason = window.prompt(`Delete invoice ${inv.invoiceNumber || inv.id} from ${inv.vendor}? This can't be undone, but the deletion stays in the activity log.\n\nReason (optional):`);
    if (reason === null) return;
    setBusy("delete");
    setError("");
    try {
      await onDelete(inv.id, reason);
    } catch (deleteError) {
      setError(deleteError.message);
      setBusy("");
    }
  };

  return (
    <div className="p-6 space-y-4">
      <button onClick={back} className="text-sm text-slate-500 hover:text-slate-800">
        ← Back to invoices
      </button>
      <div className="grid md:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-4 h-[600px] flex flex-col">
          <p className="text-sm font-semibold mb-3">Invoice document</p>
          <div className="flex-1 min-h-0 bg-slate-50 border border-slate-200 rounded-lg overflow-hidden flex items-center justify-center text-slate-400">
            {inv.fileUrl && /\.pdf$/i.test(inv.fileName || "") ? (
              <iframe title={`${inv.id} invoice PDF`} src={inv.fileUrl} className="w-full h-full" />
            ) : inv.fileUrl ? (
              <img src={inv.fileUrl} alt={`${inv.id} invoice`} className="max-h-full max-w-full object-contain" />
            ) : (
              <p className="text-xs">No uploaded document</p>
            )}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs text-slate-500">{inv.id}</p>
              <p className="text-2xl font-semibold">{inr(inv.amount)}</p>
            </div>
            <div className="text-right space-y-1">
              <div className="flex items-center justify-end gap-2">
                {!editing && canEdit && (
                  <button onClick={() => setEditing(true)} className="text-xs border border-slate-300 px-2.5 py-1 rounded-lg hover:bg-slate-50">
                    Edit
                  </button>
                )}
                {!editing && canDelete && (
                  <button onClick={remove} disabled={Boolean(busy)} className="text-xs border border-rose-200 text-rose-700 px-2.5 py-1 rounded-lg hover:bg-rose-50 disabled:opacity-50">
                    {busy === "delete" ? "Deleting…" : "Delete"}
                  </button>
                )}
                <StatusBadge s={inv.status} />
              </div>
              {inv.extractedByAi && (
                <div className="flex items-center justify-end gap-1 text-xs text-slate-500">
                  AI read <ConfBar v={inv.conf} />
                </div>
              )}
            </div>
          </div>
          {editing ? (
            <InvoiceEditForm invoice={inv} onSave={saveEdit} onCancel={() => setEditing(false)} />
          ) : (
            <div className="grid grid-cols-2 gap-3 text-sm">
              {details.map(([label, value]) => (
                <div key={label}>
                  <p className="text-xs text-slate-500">{label}</p>
                  <p className="font-medium break-all">{value}</p>
                </div>
              ))}
            </div>
          )}
          {inv.status === "Paid" && <p className="text-xs text-slate-500">Paid invoices are locked: they can't be edited or deleted.</p>}
          <div className="border-t border-slate-200 pt-4 space-y-2">
            <p className="text-sm font-semibold mb-1">
              Validation
              {failures.length > 0 && (
                <span className="ml-2 text-xs font-normal text-rose-700">{failures.length} failed</span>
              )}
            </p>
            {checks.length === 0 && (
              <p className="text-xs text-slate-500">No checks were recorded for this invoice.</p>
            )}
            {checks.map((check) => {
              const [icon, color] = checkStyles[check.status];
              return (
                <div key={check.id} className={`text-sm ${color}`}>
                  <span className="inline-block w-4 font-semibold">{icon}</span>
                  {check.label}
                  {check.detail && (check.status !== "pass" || check.id === "po") && (
                    <p className="ml-4 text-xs opacity-80">{check.detail}</p>
                  )}
                </div>
              );
            })}
          </div>
          {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
          <div className={`flex gap-2 pt-2 ${editing ? "hidden" : ""}`}>
            {inv.status === "Approved" ? (
              <button
                onClick={() => setStatus("Paid")}
                disabled={Boolean(busy)}
                className="flex-1 bg-slate-900 text-white py-2 rounded-lg text-sm font-medium disabled:opacity-60"
              >
                {busy === "Paid" ? "Saving…" : "Mark as paid"}
              </button>
            ) : (
              <button
                onClick={() => setStatus("Approved")}
                disabled={Boolean(busy) || decided || approvalBlocked}
                title={approvalBlocked ? "Your settings require every check to pass before approval" : undefined}
                className="flex-1 bg-emerald-600 text-white py-2 rounded-lg text-sm font-medium hover:bg-emerald-700 disabled:opacity-50"
              >
                {busy === "Approved" ? "Saving…" : "Approve"}
              </button>
            )}
            <button
              onClick={() => setStatus("Rejected")}
              disabled={Boolean(busy) || decided}
              className="flex-1 border border-rose-300 text-rose-700 py-2 rounded-lg text-sm font-medium hover:bg-rose-50 disabled:opacity-50"
            >
              {busy === "Rejected" ? "Saving…" : "Reject"}
            </button>
            {decided && inv.status !== "Paid" && (
              <button
                onClick={() => setStatus("Pending Review")}
                disabled={Boolean(busy)}
                className="flex-1 border border-slate-300 py-2 rounded-lg text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
              >
                Reopen
              </button>
            )}
          </div>
          {approvalBlocked && !decided && !editing && (
            <p className="text-xs text-slate-500 mt-2">
              Approval is turned off for invoices with failed checks (Settings → Invoice rules). Fix the issue or reject the invoice.
            </p>
          )}
        </div>
      </div>
      <InvoiceActivity invoiceId={inv.id} version={`${inv.status}|${inv.reviewedAt}|${JSON.stringify(inv.checks)}|${inv.amount}|${inv.vendor}|${inv.invoiceNumber}`} />
    </div>
  );
}
