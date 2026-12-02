// GSTR-2B parsing and reconciliation against the invoice register.
// Pure functions shared by the server (parsing an upload) and the browser (reconciling).
import { parseCsv } from "./csv.js";
import { normalizeInvoiceNumber } from "./validation.js";

export const MAX_ENTRIES = 20000;
const TOLERANCE = 1; // rupees, for rounding differences

const round2 = (value) => Math.round(value * 100) / 100;
const num = (value) => {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  const parsed = Number(String(value ?? "").replace(/[₹,\s]/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
};
const str = (value, max = 120) => String(value ?? "").trim().slice(0, max);

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

/** Accepts dd-mm-yyyy, dd/mm/yyyy, dd.mm.yyyy, yyyy-mm-dd and dd-Mon-yyyy. Returns yyyy-mm-dd or "". */
export function parseDate(value) {
  const text = str(value, 30);
  let day; let month; let year;
  let match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (match) [, year, month, day] = match.map(Number);
  else if ((match = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/))) [, day, month, year] = match.map(Number);
  else if ((match = text.match(/^(\d{1,2})[-/ ]([A-Za-z]{3})[A-Za-z]*[-/ ](\d{4})$/))) {
    day = Number(match[1]); month = MONTHS[match[2].toLowerCase()]; year = Number(match[3]);
  } else return "";
  const date = new Date(Date.UTC(year, month - 1, day));
  if (!month || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return "";
  return date.toISOString().slice(0, 10);
}

/** "112026" or "11-2026" or "2026-11" → "2026-11". */
export function parsePeriod(value) {
  const text = str(value, 20);
  let match = text.match(/^(\d{1,2})[-/]?(\d{4})$/);
  if (match) return `${match[2]}-${match[1].padStart(2, "0")}`;
  match = text.match(/^(\d{4})-(\d{1,2})$/);
  if (match) return `${match[1]}-${match[2].padStart(2, "0")}`;
  return "";
}
export const validPeriod = (period) => /^\d{4}-(0[1-9]|1[0-2])$/.test(period);

export const periodLabel = (period) =>
  new Date(`${period}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });

function makeEntry(fields) {
  const taxable = round2(num(fields.taxable));
  const igst = round2(num(fields.igst));
  const cgst = round2(num(fields.cgst));
  const sgst = round2(num(fields.sgst));
  const cess = round2(num(fields.cess));
  return {
    supplierGstin: str(fields.supplierGstin, 15).toUpperCase(),
    supplierName: str(fields.supplierName, 160),
    invoiceNumber: str(fields.invoiceNumber, 40),
    invoiceDate: parseDate(fields.invoiceDate),
    invoiceValue: round2(num(fields.invoiceValue)) || round2(taxable + igst + cgst + sgst + cess),
    taxable, igst, cgst, sgst, cess,
    itcAvailable: !/^(n|no)$/i.test(str(fields.itcAvailable, 5)),
    reason: str(fields.reason, 160),
    reverseCharge: /^(y|yes)$/i.test(str(fields.reverseCharge, 5)),
    amended: Boolean(fields.amended),
    supplierFilingDate: parseDate(fields.supplierFilingDate),
  };
}

const sumItems = (items, key) => (Array.isArray(items) ? items.reduce((total, item) => total + num(item?.[key]), 0) : 0);
// Invoice-level amounts when present, otherwise the sum over rate-wise items.
const amount = (invoice, key) => (invoice?.[key] !== undefined ? num(invoice[key]) : sumItems(invoice?.items, key));

/** Parse the JSON file downloaded from the GST portal (Returns → GSTR-2B → Download JSON). */
export function parseGstr2bJson(json) {
  const root = json?.data ?? json;
  const docs = root?.docdata ?? root;
  const sections = [["b2b", false], ["b2ba", true]];
  if (!sections.some(([key]) => Array.isArray(docs?.[key]))) {
    throw new Error("This JSON doesn't look like a GSTR-2B file: no B2B invoices were found under data.docdata.b2b.");
  }
  const entries = [];
  for (const [key, amended] of sections) {
    for (const supplier of docs[key] || []) {
      for (const invoice of supplier?.inv || []) {
        entries.push(makeEntry({
          supplierGstin: supplier.ctin,
          supplierName: supplier.trdnm,
          supplierFilingDate: supplier.supfildt,
          invoiceNumber: invoice.inum,
          invoiceDate: invoice.dt,
          invoiceValue: invoice.val,
          taxable: amount(invoice, "txval"),
          igst: amount(invoice, "igst"),
          cgst: amount(invoice, "cgst"),
          sgst: amount(invoice, "sgst"),
          cess: amount(invoice, "cess"),
          itcAvailable: invoice.itcavl,
          reason: invoice.rsn,
          reverseCharge: invoice.rev,
          amended,
        }));
      }
    }
  }
  return {
    gstin: str(root?.gstin, 15).toUpperCase(),
    period: parsePeriod(root?.rtnprd),
    entries: entries.filter((entry) => entry.invoiceNumber),
  };
}

// Header text (lower-cased, symbols removed) → field. Covers the portal's Excel "B2B" sheet saved as CSV
// and a simple one-row-header template.
const csvColumns = [
  ["supplierGstin", (h) => h.includes("gstin")],
  ["supplierName", (h) => h.includes("trade") || h.includes("legal name") || h === "supplier name" || h === "supplier"],
  ["invoiceNumber", (h) => h.includes("invoice number") || h.includes("invoice no")],
  ["invoiceDate", (h) => h.includes("invoice date")],
  ["invoiceValue", (h) => h.includes("invoice value")],
  ["taxable", (h) => h.includes("taxable")],
  ["igst", (h) => h.includes("integrated") || h === "igst"],
  ["cgst", (h) => h.includes("central") || h === "cgst"],
  ["sgst", (h) => h.includes("state") || h === "sgst" || h === "utgst"],
  ["cess", (h) => h.includes("cess")],
  ["itcAvailable", (h) => h.includes("itc avail")],
  ["reason", (h) => h === "reason"],
  ["reverseCharge", (h) => h.includes("reverse charge")],
  ["supplierFilingDate", (h) => h.includes("filing date")],
];
const cleanHeader = (value) => str(value, 80).toLowerCase().replace(/[₹()]/g, "").replace(/\s+/g, " ").trim();

/** Parse a CSV: either the portal's Excel B2B sheet saved as CSV (two header rows) or a plain template. */
export function parseGstr2bCsv(text) {
  const rows = parseCsv(String(text).replace(/^﻿/, ""));
  // The portal sheet has two header rows: group headings ("Invoice Details", "Tax Amount") above
  // the real column names (Invoice number, Integrated Tax, ...). A plain template has one.
  const isInvoiceNumber = (h) => h.includes("invoice number") || h.includes("invoice no");
  const headerIndex = rows.slice(0, 15).findIndex((row, i) => {
    const cells = [...row, ...(rows[i + 1] || [])].map(cleanHeader);
    return row.map(cleanHeader).some((h) => h.includes("gstin")) && cells.some(isInvoiceNumber);
  });
  if (headerIndex === -1) {
    throw new Error("Couldn't find the header row. The CSV needs columns for supplier GSTIN, invoice number, invoice date, taxable value and tax amounts.");
  }
  const header = rows[headerIndex].map(cleanHeader);
  const next = (rows[headerIndex + 1] || []).map(cleanHeader);
  const subHeaderRow = !header.some(isInvoiceNumber) && next.some(isInvoiceNumber);
  const width = Math.max(header.length, next.length);
  const columns = Array.from({ length: width }, (_, i) => {
    const names = subHeaderRow ? [next[i], header[i]] : [header[i]];
    for (const name of names) {
      const field = name && csvColumns.find(([, test]) => test(name))?.[0];
      if (field) return field;
    }
    return undefined;
  });
  for (const required of ["supplierGstin", "invoiceNumber", "taxable"]) {
    if (!columns.includes(required)) throw new Error(`The CSV is missing a column for ${{ supplierGstin: "supplier GSTIN", invoiceNumber: "invoice number", taxable: "taxable value" }[required]}.`);
  }
  const entries = rows.slice(headerIndex + (subHeaderRow ? 2 : 1)).map((row) => {
    const fields = {};
    columns.forEach((field, i) => { if (field && fields[field] === undefined) fields[field] = row[i]; });
    return makeEntry(fields);
  }).filter((entry) => entry.invoiceNumber && /^[0-9A-Z]{15}$/.test(entry.supplierGstin));
  if (entries.length === 0) throw new Error("No invoice rows with a supplier GSTIN were found in the CSV.");
  return { gstin: "", period: "", entries };
}

// ---------- Reconciliation ----------

const lastDay = (period) => {
  const [year, month] = period.split("-").map(Number);
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
};
const bookTaxable = (invoice) => (invoice.subtotal ?? invoice.amount - (invoice.gst || 0));
export const entryTax = (entry) => round2(entry.igst + entry.cgst + entry.sgst + entry.cess);
// "INV/0042", "INV-42" and "inv 042" are the same number for matching purposes:
// drop leading zeros in each separator-delimited segment, then compare like normalizeInvoiceNumber.
const looseNumber = (value) => String(value || "").toUpperCase().split(/[^A-Z0-9]+/)
  .map((segment) => segment.replace(/(^|[A-Z])0+(?=\d)/g, "$1")).join("");

export const statusInfo = {
  matched: { label: "Matched", tone: "text-emerald-700 bg-emerald-50 ring-emerald-200" },
  mismatch: { label: "Mismatch", tone: "text-amber-800 bg-amber-50 ring-amber-200" },
  "itc-blocked": { label: "ITC not available", tone: "text-rose-700 bg-rose-50 ring-rose-200" },
  "not-in-2b": { label: "Not in GSTR-2B", tone: "text-rose-700 bg-rose-50 ring-rose-200" },
  "not-in-books": { label: "Not in your books", tone: "text-indigo-700 bg-indigo-50 ring-indigo-200" },
};

function differences(invoice, entry) {
  const diffs = [];
  const money = (value) => `₹${Number(value).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const compare = (label, books, portal) => {
    if (Math.abs(books - portal) > TOLERANCE) diffs.push(`${label}: ${money(books)} in your books, ${money(portal)} in GSTR-2B`);
  };
  compare("Taxable value", bookTaxable(invoice), entry.taxable);
  compare("GST", invoice.gst || 0, entryTax(entry));
  compare("Invoice value", invoice.amount, entry.invoiceValue);
  if (invoice.invoiceDate && entry.invoiceDate && invoice.invoiceDate !== entry.invoiceDate) {
    diffs.push(`Invoice date: ${invoice.invoiceDate} in your books, ${entry.invoiceDate} in GSTR-2B`);
  }
  return diffs;
}

/**
 * Match GSTR-2B entries against your invoices.
 * Matching order: same GSTIN + invoice number → same GSTIN + number ignoring leading zeros →
 * same number + value where your record has no GSTIN → same GSTIN + value + date (number differs).
 * Invoices are flagged "not in GSTR-2B" only if dated within the imported periods, since 2B for a later
 * month may still include them.
 */
export function reconcile(invoices, entries, periods = []) {
  const books = invoices.filter((invoice) => invoice.status !== "Rejected");
  const used = new Set();
  const byKey = new Map();
  const byLooseKey = new Map();
  for (const invoice of books) {
    const gstin = String(invoice.gstin || "").toUpperCase();
    const key = `${gstin}|${normalizeInvoiceNumber(invoice.invoiceNumber || invoice.id)}`;
    const loose = `${gstin}|${looseNumber(invoice.invoiceNumber || invoice.id)}`;
    if (!byKey.has(key)) byKey.set(key, invoice);
    if (!byLooseKey.has(loose)) byLooseKey.set(loose, invoice);
  }
  const free = (invoice) => invoice && !used.has(invoice.id) ? invoice : null;
  const sameValue = (invoice, entry) => Math.abs(invoice.amount - entry.invoiceValue) <= TOLERANCE;

  const rows = [];
  for (const entry of entries) {
    const notes = [];
    let invoice = free(byKey.get(`${entry.supplierGstin}|${normalizeInvoiceNumber(entry.invoiceNumber)}`));
    if (!invoice) invoice = free(byLooseKey.get(`${entry.supplierGstin}|${looseNumber(entry.invoiceNumber)}`));
    if (!invoice) {
      invoice = books.find((candidate) => !used.has(candidate.id) && !candidate.gstin &&
        looseNumber(candidate.invoiceNumber) === looseNumber(entry.invoiceNumber) && sameValue(candidate, entry));
      if (invoice) notes.push("Supplier GSTIN is missing on your record");
    }
    if (!invoice) {
      invoice = books.find((candidate) => !used.has(candidate.id) &&
        String(candidate.gstin || "").toUpperCase() === entry.supplierGstin &&
        sameValue(candidate, entry) && candidate.invoiceDate === entry.invoiceDate);
      if (invoice) notes.push(`Invoice number differs: ${invoice.invoiceNumber || invoice.id} in your books, ${entry.invoiceNumber} in GSTR-2B`);
    }

    if (!invoice) {
      rows.push({ key: `e-${entry.id ?? rows.length}`, status: "not-in-books", entry, invoice: null, notes: [], period: entry.period });
      continue;
    }
    used.add(invoice.id);
    notes.push(...differences(invoice, entry));
    const status = !entry.itcAvailable ? "itc-blocked" : notes.length ? "mismatch" : "matched";
    if (!entry.itcAvailable) notes.unshift(`GSTR-2B marks ITC as not available${entry.reason ? ` (${entry.reason})` : ""}`);
    rows.push({ key: `m-${invoice.id}`, status, entry, invoice, notes, period: entry.period });
  }

  const sorted = [...periods].sort();
  const from = sorted.length ? `${sorted[0]}-01` : "";
  const to = sorted.length ? lastDay(sorted[sorted.length - 1]) : "";
  for (const invoice of books) {
    if (used.has(invoice.id) || !from || !invoice.invoiceDate || invoice.invoiceDate < from || invoice.invoiceDate > to) continue;
    rows.push({
      key: `b-${invoice.id}`,
      status: "not-in-2b",
      entry: null,
      invoice,
      notes: [invoice.gstin
        ? "Supplier hasn't reported this invoice yet. Follow up: it may appear in a later month's GSTR-2B if they file late."
        : "No supplier GSTIN on this invoice, so it can't appear in GSTR-2B."],
      period: invoice.invoiceDate.slice(0, 7),
    });
  }
  return rows;
}

export function reconcileSummary(rows) {
  const blank = () => ({ count: 0, gst: 0 });
  const summary = { matched: blank(), mismatch: blank(), "itc-blocked": blank(), "not-in-2b": blank(), "not-in-books": blank() };
  for (const row of rows) {
    const bucket = summary[row.status];
    bucket.count += 1;
    bucket.gst += row.entry ? entryTax(row.entry) : row.invoice.gst || 0;
  }
  for (const bucket of Object.values(summary)) bucket.gst = round2(bucket.gst);
  return summary;
}
