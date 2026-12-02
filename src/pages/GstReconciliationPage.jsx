import { useEffect, useMemo, useRef, useState } from "react";
import { requestJson } from "../utils/api";
import { inr, shortDate } from "../utils/format";
import { entryTax, periodLabel, reconcile, reconcileSummary, statusInfo } from "../utils/gstr2b";
import { toCsv } from "../utils/reports";

const ORDER = ["not-in-2b", "mismatch", "itc-blocked", "not-in-books", "matched"];
const TILE_TEXT = {
  matched: "ITC confirmed",
  mismatch: "GST in question",
  "itc-blocked": "GST you can't claim",
  "not-in-2b": "GST at risk",
  "not-in-books": "GST not yet recorded",
};

function download(filename, csv) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

const previousMonth = () => {
  const now = new Date();
  const date = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
};

function Badge({ status }) {
  const { label, tone } = statusInfo[status];
  return <span className={`inline-block text-xs font-medium px-2 py-0.5 rounded-full ring-1 whitespace-nowrap ${tone}`}>{label}</span>;
}

export default function GstReconciliationPage({ invoices, openReview }) {
  const [data, setData] = useState({ imports: [], entries: [] });
  const [loading, setLoading] = useState(true);
  const [file, setFile] = useState(null);
  const [period, setPeriod] = useState(previousMonth);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [periodFilter, setPeriodFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("issues");
  const [query, setQuery] = useState("");
  const fileInput = useRef(null);

  useEffect(() => {
    requestJson("/api/gstr2b")
      .then(setData)
      .catch((error) => setMessage({ tone: "error", text: error.message }))
      .finally(() => setLoading(false));
  }, []);

  const periods = data.imports.map((entry) => entry.period);
  const allRows = useMemo(() => reconcile(invoices, data.entries, periods), [invoices, data]); // eslint-disable-line react-hooks/exhaustive-deps
  const periodRows = periodFilter === "all" ? allRows : allRows.filter((row) => row.period === periodFilter);
  const summary = reconcileSummary(periodRows);
  const needle = query.trim().toLowerCase();
  const rows = periodRows
    .filter((row) => statusFilter === "all" || (statusFilter === "issues" ? row.status !== "matched" : row.status === statusFilter))
    .filter((row) => !needle || [row.entry?.supplierName, row.entry?.supplierGstin, row.entry?.invoiceNumber, row.invoice?.vendor, row.invoice?.invoiceNumber, row.invoice?.gstin]
      .some((value) => String(value || "").toLowerCase().includes(needle)))
    .sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));
  const isCsv = /\.csv$/i.test(file?.name || "");

  const importFile = async (event) => {
    event.preventDefault();
    if (!file) return;
    setBusy(true);
    setMessage(null);
    try {
      const body = new FormData();
      body.append("period", period);
      body.append("file", file);
      const result = await requestJson("/api/gstr2b", { method: "POST", body });
      setData({ imports: result.imports, entries: result.entries });
      setPeriodFilter(result.period);
      setStatusFilter("issues");
      setFile(null);
      if (fileInput.current) fileInput.current.value = "";
      setMessage({
        tone: "ok",
        text: `Imported ${result.imported} invoice${result.imported === 1 ? "" : "s"} from GSTR-2B for ${periodLabel(result.period)}${result.replaced ? ", replacing the earlier import for that month" : ""}.`,
      });
    } catch (error) {
      setMessage({ tone: "error", text: error.message });
    } finally {
      setBusy(false);
    }
  };

  const removeImport = async (entry) => {
    if (!window.confirm(`Remove the GSTR-2B import for ${periodLabel(entry.period)}?`)) return;
    try {
      const result = await requestJson(`/api/gstr2b/${entry.id}`, { method: "DELETE" });
      setData(result);
      if (periodFilter === entry.period) setPeriodFilter("all");
    } catch (error) {
      setMessage({ tone: "error", text: error.message });
    }
  };

  const exportRows = () => download(
    `gstr2b-reconciliation-${periodFilter}.csv`,
    toCsv(
      ["Status", "Supplier", "Supplier GSTIN", "Invoice number (books)", "Invoice number (GSTR-2B)", "Invoice date",
        "GST in books", "GST in GSTR-2B", "Invoice value (books)", "Invoice value (GSTR-2B)", "GSTR-2B month", "Notes"],
      rows.map((row) => [
        statusInfo[row.status].label,
        row.entry?.supplierName || row.invoice?.vendor,
        row.entry?.supplierGstin || row.invoice?.gstin,
        row.invoice ? row.invoice.invoiceNumber || row.invoice.id : "",
        row.entry?.invoiceNumber || "",
        row.invoice?.invoiceDate || row.entry?.invoiceDate,
        row.invoice ? (row.invoice.gst || 0).toFixed(2) : "",
        row.entry ? entryTax(row.entry).toFixed(2) : "",
        row.invoice ? row.invoice.amount.toFixed(2) : "",
        row.entry ? row.entry.invoiceValue.toFixed(2) : "",
        row.entry ? row.entry.period : "",
        row.notes.join("; "),
      ]),
    ),
  );

  return (
    <div className="p-6 space-y-6">
      <section className="bg-white rounded-xl border border-slate-200 p-5">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-xl">
            <h2 className="font-semibold">Import GSTR-2B</h2>
            <p className="text-sm text-slate-500 mt-1">
              GSTR-2B lists the invoices your suppliers have reported to the GST portal. You can only claim input tax
              credit on invoices that appear in it. Download it from the GST portal: <strong>Returns → GSTR-2B → Download JSON</strong>.
              A CSV also works, including the portal's Excel B2B sheet saved as CSV.
            </p>
          </div>
          <form onSubmit={importFile} className="flex flex-wrap items-end gap-3">
            <label className="text-sm">
              <span className="block text-xs font-medium text-slate-600 mb-1">File (.json or .csv)</span>
              <input
                ref={fileInput}
                type="file"
                accept=".json,.csv,application/json,text/csv"
                onChange={(event) => setFile(event.target.files?.[0] || null)}
                className="text-sm file:mr-3 file:border file:border-slate-300 file:bg-white file:rounded-lg file:px-3 file:py-1.5 file:text-sm"
              />
            </label>
            <label className="text-sm">
              <span className="block text-xs font-medium text-slate-600 mb-1">Return month {isCsv ? "" : "(CSV only)"}</span>
              <input
                type="month"
                value={period}
                onChange={(event) => setPeriod(event.target.value)}
                disabled={Boolean(file) && !isCsv}
                className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm disabled:bg-slate-50 disabled:text-slate-400"
              />
            </label>
            <button
              type="submit"
              disabled={!file || busy}
              className="bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-slate-800 disabled:opacity-50"
            >
              {busy ? "Importing…" : "Import"}
            </button>
          </form>
        </div>
        {message && (
          <p role={message.tone === "error" ? "alert" : "status"} className={`text-sm mt-4 ${message.tone === "error" ? "text-rose-700" : "text-emerald-700"}`}>
            {message.text}
          </p>
        )}
        {data.imports.length > 0 && (
          <ul className="mt-4 border-t border-slate-100 pt-3 flex flex-wrap gap-2">
            {data.imports.map((entry) => (
              <li key={entry.id} className="flex items-center gap-2 text-xs bg-slate-50 border border-slate-200 rounded-lg pl-3 pr-1 py-1">
                <span className="font-medium text-slate-800">{periodLabel(entry.period)}</span>
                <span className="text-slate-500">{entry.entryCount} invoices · {entry.fileName}</span>
                <button onClick={() => removeImport(entry)} className="px-2 py-0.5 rounded text-slate-500 hover:text-rose-700 hover:bg-rose-50" aria-label={`Remove ${periodLabel(entry.period)} import`}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {loading ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : data.imports.length === 0 ? (
        <section className="bg-white rounded-xl border border-dashed border-slate-300 p-10 text-center">
          <p className="font-medium">No GSTR-2B imported yet</p>
          <p className="text-sm text-slate-500 mt-1 max-w-lg mx-auto">
            After you import a month, every invoice is matched by supplier GSTIN and invoice number, and you'll see which
            ones the supplier hasn't reported (your credit is at risk), which have different amounts, and which are in
            GSTR-2B but missing from your books.
          </p>
        </section>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="GSTR-2B month">
            {["all", ...periods].map((value) => (
              <button
                key={value}
                onClick={() => setPeriodFilter(value)}
                aria-pressed={periodFilter === value}
                className={`px-3 py-1.5 rounded-lg text-sm ${periodFilter === value ? "bg-slate-900 text-white" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"}`}
              >
                {value === "all" ? "All imported months" : periodLabel(value)}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            {ORDER.map((status) => (
              <button
                key={status}
                onClick={() => setStatusFilter(status)}
                aria-pressed={statusFilter === status}
                className={`text-left bg-white rounded-xl border p-4 hover:border-slate-400 ${statusFilter === status ? "border-slate-900 ring-1 ring-slate-900" : "border-slate-200"}`}
              >
                <Badge status={status} />
                <p className="text-2xl font-semibold mt-2">{summary[status].count}</p>
                <p className="text-xs text-slate-500 mt-0.5">{inr(summary[status].gst)} {TILE_TEXT[status]}</p>
              </button>
            ))}
          </div>

          <section className="bg-white rounded-xl border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center gap-3 justify-between">
              <div className="flex flex-wrap gap-2" role="group" aria-label="Show">
                {[["issues", "Needs attention"], ["all", "All"], ...ORDER.map((status) => [status, statusInfo[status].label])].map(([value, label]) => (
                  <button
                    key={value}
                    onClick={() => setStatusFilter(value)}
                    aria-pressed={statusFilter === value}
                    className={`px-2.5 py-1 rounded-md text-xs ${statusFilter === value ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search supplier, GSTIN or invoice #"
                  className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm w-64"
                />
                <button onClick={exportRows} disabled={rows.length === 0} className="text-xs border border-slate-300 px-3 py-2 rounded-lg hover:bg-slate-50 disabled:opacity-50">
                  Export CSV
                </button>
              </div>
            </div>

            {rows.length === 0 ? (
              <p className="text-sm text-slate-500 text-center py-10">
                {statusFilter === "issues" ? "Nothing needs attention. Every invoice matches GSTR-2B." : "No invoices in this view."}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-slate-500 border-b border-slate-200 whitespace-nowrap">
                      <th className="px-5 py-3 font-medium">Status</th>
                      <th className="px-3 py-3 font-medium">Supplier</th>
                      <th className="px-3 py-3 font-medium">Invoice</th>
                      <th className="px-3 py-3 font-medium text-right">GST in books</th>
                      <th className="px-3 py-3 font-medium text-right">GST in 2B</th>
                      <th className="px-3 py-3 font-medium">What to do</th>
                      <th className="px-5 py-3" />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.key} className="border-b border-slate-100 align-top">
                        <td className="px-5 py-3"><Badge status={row.status} /></td>
                        <td className="px-3 py-3">
                          <p className="font-medium">{row.entry?.supplierName || row.invoice?.vendor || "—"}</p>
                          <p className="text-xs text-slate-500">{row.entry?.supplierGstin || row.invoice?.gstin || "No GSTIN"}</p>
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <p>{row.entry?.invoiceNumber || row.invoice?.invoiceNumber || row.invoice?.id}</p>
                          <p className="text-xs text-slate-500">
                            {shortDate(row.entry?.invoiceDate || row.invoice?.invoiceDate)}
                            {row.entry && ` · in ${periodLabel(row.entry.period)} 2B`}
                            {row.entry?.amended && " · amended"}
                          </p>
                        </td>
                        <td className="px-3 py-3 text-right whitespace-nowrap">{row.invoice ? inr(row.invoice.gst || 0) : "—"}</td>
                        <td className="px-3 py-3 text-right whitespace-nowrap">{row.entry ? inr(entryTax(row.entry)) : "—"}</td>
                        <td className="px-3 py-3 text-xs text-slate-600 max-w-md">
                          {row.status === "matched" && "Nothing. Credit can be claimed."}
                          {row.status === "mismatch" && <p className="mb-1 text-slate-800">Ask the supplier to amend their GSTR-1, or correct your record if yours is wrong.</p>}
                          {row.status === "not-in-books" && "The supplier reported this invoice but it isn't in LedgerAI. Get the invoice from the supplier and upload it, or dispute it if you never received the goods or services."}
                          {row.notes.length > 0 && (
                            <ul className="space-y-0.5">
                              {row.notes.map((note) => <li key={note}>{note}</li>)}
                            </ul>
                          )}
                        </td>
                        <td className="px-5 py-3 text-right">
                          {row.invoice && (
                            <button onClick={() => openReview(row.invoice)} className="text-indigo-700 hover:text-indigo-900 text-xs font-medium whitespace-nowrap">
                              Open invoice →
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
