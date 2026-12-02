import { useEffect, useState } from "react";
import StatusBadge from "../components/StatusBadge";
import { requestJson } from "../utils/api";
import { inr, shortDate } from "../utils/format";
import { csvToPurchaseOrders } from "../utils/csv";

const emptyForm = { poNumber: "", vendor: "", gstin: "", amount: "", description: "" };

export default function PurchaseOrdersPage({ onChanged }) {
  const [orders, setOrders] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [showForm, setShowForm] = useState(false);
  const [message, setMessage] = useState(null); // { tone, text }
  const [busy, setBusy] = useState(false);
  const inputClass =
    "w-full border border-slate-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";

  useEffect(() => {
    requestJson("/api/purchase-orders")
      .then(({ purchaseOrders }) => setOrders(purchaseOrders))
      .catch((error) => setMessage({ tone: "error", text: error.message }));
  }, []);

  const save = async (body) => {
    const result = await requestJson("/api/purchase-orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setOrders(result.purchaseOrders);
    onChanged();
    return result;
  };

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await save(form);
      setForm(emptyForm);
      setShowForm(false);
      setMessage({ tone: "ok", text: `${form.poNumber} added. Open invoices were re-checked against it.` });
    } catch (error) {
      setMessage({ tone: "error", text: error.message });
    } finally {
      setBusy(false);
    }
  };

  const importCsv = async (file) => {
    if (!file) return;
    setBusy(true);
    setMessage(null);
    try {
      const purchaseOrders = csvToPurchaseOrders(await file.text());
      if (purchaseOrders.length === 0) throw new Error("The CSV has no rows.");
      const { created, skipped } = await save({ purchaseOrders });
      const skippedText = skipped.length
        ? ` Skipped ${skipped.length}: ${skipped.slice(0, 5).map((row) => `${row.poNumber} (${row.reason})`).join(", ")}${skipped.length > 5 ? "…" : ""}`
        : "";
      setMessage({ tone: skipped.length ? "warn" : "ok", text: `Imported ${created} purchase order(s).${skippedText}` });
    } catch (error) {
      setMessage({ tone: "error", text: error.message });
    } finally {
      setBusy(false);
    }
  };

  const setStatus = async (po, status) => {
    setMessage(null);
    try {
      const result = await requestJson(`/api/purchase-orders/${po.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      setOrders(result.purchaseOrders);
      onChanged();
    } catch (error) {
      setMessage({ tone: "error", text: error.message });
    }
  };

  const toneClass = {
    ok: "bg-emerald-50 border-emerald-200 text-emerald-800",
    warn: "bg-amber-50 border-amber-200 text-amber-800",
    error: "bg-rose-50 border-rose-200 text-rose-700",
  };

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <p className="text-sm text-slate-500 max-w-xl">
          Invoices are matched to these POs automatically: the PO must exist, be open, belong to the same
          vendor, and have enough balance left.
        </p>
        <div className="flex gap-2">
          <label className={`border border-slate-300 bg-white px-4 py-1.5 rounded-lg text-sm font-medium cursor-pointer hover:bg-slate-50 ${busy ? "opacity-60 pointer-events-none" : ""}`}>
            Import CSV
            <input
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={(event) => {
                importCsv(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
          <button
            onClick={() => setShowForm((open) => !open)}
            className="bg-slate-900 text-white px-4 py-1.5 rounded-lg text-sm font-medium"
          >
            {showForm ? "Cancel" : "Add PO"}
          </button>
        </div>
      </div>

      {message && (
        <div role="status" className={`text-sm border rounded-lg px-3 py-2 ${toneClass[message.tone]}`}>
          {message.text}
        </div>
      )}

      {showForm && (
        <form onSubmit={submit} className="bg-white rounded-xl border border-slate-200 p-5 grid sm:grid-cols-3 gap-3">
          {[
            ["PO number", "poNumber", "text", true],
            ["Vendor", "vendor", "text", true],
            ["Vendor GSTIN (optional)", "gstin", "text", false],
            ["PO value incl. GST (INR)", "amount", "number", true],
            ["Description (optional)", "description", "text", false],
          ].map(([label, key, type, required]) => (
            <label key={key} className={`text-xs font-medium text-slate-600 ${key === "description" ? "sm:col-span-2" : ""}`}>
              {label}
              <input
                required={required}
                type={type}
                min={type === "number" ? "0.01" : undefined}
                step={type === "number" ? "0.01" : undefined}
                value={form[key]}
                onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))}
                className={`${inputClass} mt-1`}
              />
            </label>
          ))}
          <div className="sm:col-span-3 flex justify-end">
            <button type="submit" disabled={busy} className="bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-60">
              {busy ? "Saving…" : "Save purchase order"}
            </button>
          </div>
        </form>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        {orders === null ? (
          <p className="p-12 text-center text-sm text-slate-500">Loading purchase orders…</p>
        ) : orders.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500 space-y-2">
            <p>No purchase orders yet. Add one, or import a CSV with columns:</p>
            <code className="text-xs bg-slate-100 px-2 py-1 rounded">po_number,vendor,amount,gstin,description</code>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-500 border-b border-slate-200">
                <th className="px-5 py-3 font-medium">PO #</th>
                <th className="px-3 py-3 font-medium">Vendor</th>
                <th className="px-3 py-3 font-medium">PO value</th>
                <th className="px-3 py-3 font-medium w-56">Billed</th>
                <th className="px-3 py-3 font-medium">Invoices</th>
                <th className="px-3 py-3 font-medium">Created</th>
                <th className="px-3 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((po) => {
                const used = Math.min(100, (po.billed / po.amount) * 100);
                const over = po.remaining < -1;
                return (
                  <tr key={po.id} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="px-5 py-3 font-medium">
                      {po.poNumber}
                      {po.description && <p className="text-xs font-normal text-slate-500">{po.description}</p>}
                    </td>
                    <td className="px-3 py-3">
                      {po.vendor}
                      {po.gstin && <p className="text-xs text-slate-500">{po.gstin}</p>}
                    </td>
                    <td className="px-3 py-3">{inr(po.amount)}</td>
                    <td className="px-3 py-3">
                      <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${over ? "bg-rose-500" : used >= 90 ? "bg-amber-500" : "bg-emerald-500"}`}
                          style={{ width: `${used}%` }}
                        />
                      </div>
                      <p className={`text-xs mt-1 ${over ? "text-rose-700" : "text-slate-500"}`}>
                        {inr(po.billed)} billed · {over ? `${inr(-po.remaining)} over` : `${inr(po.remaining)} left`}
                      </p>
                    </td>
                    <td className="px-3 py-3">{po.invoiceCount}</td>
                    <td className="px-3 py-3 text-slate-500">{shortDate(po.createdAt)}</td>
                    <td className="px-3 py-3"><StatusBadge s={po.status} /></td>
                    <td className="px-5 py-3 text-right">
                      <button
                        onClick={() => setStatus(po, po.status === "Open" ? "Closed" : "Open")}
                        className="text-xs font-medium text-indigo-600 hover:text-indigo-800"
                      >
                        {po.status === "Open" ? "Close" : "Reopen"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
