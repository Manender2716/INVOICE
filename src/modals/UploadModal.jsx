import { useState } from "react";
import { I } from "../components/icons";
import { requestJson } from "../utils/api";
import { validateInvoice } from "../utils/validation";

const emptyForm = {
  vendor: "",
  gstin: "",
  invoiceNumber: "",
  invoiceDate: "",
  dueDate: "",
  poNumber: "",
  subtotal: "",
  gst: "",
  amount: "",
};

const fields = [
  ["Vendor", "vendor", "text", true],
  ["Supplier GSTIN", "gstin", "text", false],
  ["Invoice number", "invoiceNumber", "text", true],
  ["PO number", "poNumber", "text", false],
  ["Invoice date", "invoiceDate", "date", false],
  ["Due date", "dueDate", "date", false],
  ["Subtotal (INR)", "subtotal", "number", false],
  ["GST (INR)", "gst", "number", false],
  ["Invoice total (INR)", "amount", "number", true],
];

export default function UploadModal({ onClose, onUpload, aiEnabled }) {
  const [file, setFile] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [ai, setAi] = useState(null); // { confidence, uncertainFields }
  const [extracting, setExtracting] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const inputClass =
    "w-full border rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";
  const update = (field, value) =>
    setForm((current) => ({ ...current, [field]: value }));

  const chooseFile = async (chosen) => {
    setFile(chosen);
    setAi(null);
    setNotice("");
    setError("");
    if (!chosen || !aiEnabled) return;
    setExtracting(true);
    try {
      const body = new FormData();
      body.append("invoice", chosen);
      const { fields: extracted } = await requestJson("/api/invoices/extract", { method: "POST", body });
      const { confidence, uncertainFields, ...values } = extracted;
      setForm({ ...emptyForm, ...Object.fromEntries(Object.entries(values).map(([key, value]) => [key, String(value ?? "")])) });
      setAi({ confidence, uncertainFields });
    } catch (extractError) {
      setNotice(extractError.message);
    } finally {
      setExtracting(false);
    }
  };

  const preview = validateInvoice(form);
  const problems = preview.filter((check) => check.status !== "pass" && check.id !== "duplicate");

  const submit = async (event) => {
    event.preventDefault();
    if (!file) return setError("Choose a PDF, PNG, or JPG invoice file.");
    setSaving(true);
    setError("");
    try {
      await onUpload(
        { ...form, confidence: ai?.confidence ?? 0, extractedByAi: Boolean(ai) },
        file,
      );
    } catch (uploadError) {
      setError(uploadError.message);
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/40 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-xl w-full max-w-2xl shadow-xl max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <p className="font-semibold">Upload Invoice</p>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700">
            ✕
          </button>
        </div>
        <form className="p-6 space-y-4 overflow-y-auto" onSubmit={submit}>
          <label className="block border-2 border-dashed border-slate-300 rounded-xl p-5 text-center cursor-pointer hover:border-indigo-400 hover:bg-indigo-50/40">
            <span className="flex justify-center mb-2">{I.upload}</span>
            <span className="block text-sm font-medium">
              {file ? file.name : "Choose an invoice file"}
            </span>
            <span className="block text-xs text-slate-500 mt-1">
              PDF, PNG, or JPG · up to 10 MB
              {aiEnabled ? " · fields are read automatically by AI" : ""}
            </span>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
              className="sr-only"
              disabled={extracting}
              onChange={(event) => chooseFile(event.target.files?.[0] || null)}
            />
          </label>

          {extracting && (
            <div className="flex items-center gap-2 text-sm text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg px-3 py-2">
              <span className="w-3 h-3 rounded-full border-2 border-indigo-600 border-t-transparent animate-spin" />
              Reading the invoice — this usually takes a few seconds…
            </div>
          )}
          {ai && (
            <div className="text-sm bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg px-3 py-2">
              Fields filled by AI ({ai.confidence}% confidence). Check them against the document before saving
              {ai.uncertainFields.length ? " — highlighted fields were hard to read." : "."}
            </div>
          )}
          {notice && (
            <div className="text-sm bg-amber-50 border border-amber-200 text-amber-800 rounded-lg px-3 py-2">
              {notice}
            </div>
          )}
          {!aiEnabled && (
            <p className="text-xs text-slate-500">
              AI extraction is off (no GEMINI_API_KEY or ANTHROPIC_API_KEY on the server). Enter the fields manually.
            </p>
          )}

          <fieldset disabled={extracting} className="grid sm:grid-cols-3 gap-3">
            {fields.map(([label, key, type, required]) => {
              const uncertain = ai?.uncertainFields.includes(key);
              return (
                <label key={key} className="text-xs font-medium text-slate-600">
                  {label}
                  {uncertain && <span className="ml-1 text-amber-600">· verify</span>}
                  <input
                    required={required}
                    type={type}
                    min={type === "number" ? "0" : undefined}
                    step={type === "number" ? "0.01" : undefined}
                    maxLength={type === "text" ? 160 : undefined}
                    value={form[key]}
                    onChange={(event) => update(key, event.target.value)}
                    className={`${inputClass} mt-1 ${uncertain ? "border-amber-400 bg-amber-50" : "border-slate-200"}`}
                  />
                </label>
              );
            })}
          </fieldset>

          {file && !extracting && problems.length > 0 && (
            <div className="text-xs space-y-1 border-t border-slate-100 pt-3">
              {problems.map((check) => (
                <p key={check.id} className={check.status === "fail" ? "text-rose-700" : "text-amber-700"}>
                  {check.status === "fail" ? "⚠" : "•"} {check.label}: {check.detail}
                </p>
              ))}
            </div>
          )}

          {error && (
            <p role="alert" className="text-sm text-rose-700">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="border border-slate-300 px-4 py-2 rounded-lg text-sm"
              disabled={saving}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-60"
              disabled={saving || extracting}
            >
              {saving ? "Uploading..." : "Save & review"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
