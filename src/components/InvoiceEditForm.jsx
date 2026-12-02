import { useState } from "react";
import { validateGstin } from "../utils/validation";

const fields = [
  ["vendor", "Vendor", "text", true],
  ["invoiceNumber", "Invoice number", "text", true],
  ["gstin", "Supplier GSTIN", "text"],
  ["poNumber", "PO number", "text"],
  ["invoiceDate", "Invoice date", "date"],
  ["dueDate", "Due date", "date"],
  ["subtotal", "Subtotal (₹)", "number"],
  ["gst", "GST (₹)", "number"],
  ["amount", "Total (₹)", "number", true],
];

const toForm = (invoice) => ({
  vendor: invoice.vendor || "",
  invoiceNumber: invoice.invoiceNumber || "",
  gstin: invoice.gstin || "",
  poNumber: invoice.po || "",
  invoiceDate: invoice.invoiceDate || "",
  dueDate: invoice.dueDate || "",
  subtotal: invoice.subtotal ?? "",
  gst: invoice.gst ?? "",
  amount: invoice.amount ?? "",
});

/** Correct an invoice's fields. Saving re-runs every check on the server. */
export default function InvoiceEditForm({ invoice, onSave, onCancel }) {
  const [form, setForm] = useState(() => toForm(invoice));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const gstinProblem = form.gstin.trim() && !validateGstin(form.gstin.trim().toUpperCase()).ok;
  const sum = Number(form.subtotal || 0) + Number(form.gst || 0);
  const sumOff = form.subtotal !== "" && form.amount !== "" && Math.abs(sum - Number(form.amount)) > 1;

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await onSave(form);
    } catch (saveError) {
      setError(saveError.message);
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      {invoice.status === "Approved" && (
        <p className="text-xs bg-amber-50 border border-amber-200 text-amber-800 rounded-lg px-3 py-2">
          This invoice is approved. Changing it withdraws the approval, so it will need to be approved again.
        </p>
      )}
      <div className="grid grid-cols-2 gap-3">
        {fields.map(([key, label, type, required]) => (
          <label key={key} className="text-xs text-slate-500">
            {label}{required && " *"}
            <input
              type={type}
              value={form[key]}
              onChange={set(key)}
              required={required}
              min={type === "number" ? 0 : undefined}
              step={type === "number" ? "0.01" : undefined}
              className="mt-1 w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </label>
        ))}
      </div>
      {gstinProblem && <p className="text-xs text-amber-700">This GSTIN doesn't pass the check-digit test. You can still save; the GSTIN check will fail.</p>}
      {sumOff && <p className="text-xs text-amber-700">Subtotal + GST is ₹{sum.toLocaleString("en-IN")}, not the total. You can still save; the arithmetic check will fail.</p>}
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={saving} className="flex-1 bg-slate-900 text-white py-2 rounded-lg text-sm font-medium hover:bg-slate-800 disabled:opacity-60">
          {saving ? "Saving…" : "Save and re-check"}
        </button>
        <button type="button" onClick={onCancel} disabled={saving} className="flex-1 border border-slate-300 py-2 rounded-lg text-sm font-medium hover:bg-slate-50">
          Cancel
        </button>
      </div>
    </form>
  );
}
