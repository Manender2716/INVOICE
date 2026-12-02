// Report calculations. Pure functions over the invoice list, so they can be tested without the UI.
import { dueInfo, localToday } from "./dueDates.js";
import { normalizeVendor } from "./validation.js";

const monthKey = (iso) => iso.slice(0, 7); // YYYY-MM
const monthLabel = (key) =>
  new Date(`${key}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" });
const lastDayOfMonth = (year, month) => new Date(Date.UTC(year, month + 1, 0)).toISOString().slice(0, 10);
const iso = (year, month, day) => new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);

// ---------- Periods (Indian financial year runs April to March) ----------

export const periodOptions = [
  ["this-month", "This month"],
  ["last-month", "Last month"],
  ["this-quarter", "This quarter"],
  ["this-fy", "This financial year"],
  ["last-fy", "Last financial year"],
  ["all", "All time"],
];

export function periodRange(preset, today = localToday()) {
  const [year, month] = today.split("-").map(Number);
  const m = month - 1; // 0-based
  const fyStartYear = m >= 3 ? year : year - 1;
  const fyLabel = (start) => `FY ${start}-${String(start + 1).slice(2)}`;
  switch (preset) {
    case "this-month":
      return { from: iso(year, m, 1), to: lastDayOfMonth(year, m) };
    case "last-month":
      return { from: iso(year, m - 1, 1), to: lastDayOfMonth(year, m - 1) };
    case "this-quarter": {
      // FY quarters: Apr–Jun, Jul–Sep, Oct–Dec, Jan–Mar
      const startMonth = m - (((m - 3) % 3) + 3) % 3;
      return { from: iso(year, startMonth, 1), to: lastDayOfMonth(year, startMonth + 2) };
    }
    case "this-fy":
      return { from: iso(fyStartYear, 3, 1), to: iso(fyStartYear + 1, 2, 31), label: fyLabel(fyStartYear) };
    case "last-fy":
      return { from: iso(fyStartYear - 1, 3, 1), to: iso(fyStartYear, 2, 31), label: fyLabel(fyStartYear - 1) };
    default:
      return { from: "", to: "" };
  }
}

export const inPeriod = (invoice, { from, to }) =>
  (!from || invoice.invoiceDate >= from) && (!to || invoice.invoiceDate <= to);

// ---------- Helpers ----------

const isSpend = (invoice) => invoice.status !== "Rejected";
const isOutstanding = (invoice) => !["Paid", "Rejected"].includes(invoice.status);
const taxable = (invoice) => (invoice.subtotal ?? invoice.amount - (invoice.gst || 0));
const failedChecks = (invoice) => (invoice.checks || []).filter((check) => check.status === "fail");
// Input tax credit needs a valid supplier GSTIN on the invoice.
const itcEligible = (invoice) => (invoice.checks || []).some((check) => check.id === "gstin" && check.status === "pass");

// ---------- Report sections ----------

export function summary(invoices) {
  const spend = invoices.filter(isSpend);
  const sum = (list, pick) => list.reduce((total, invoice) => total + (pick(invoice) || 0), 0);
  const rejectedFlagged = invoices.filter((invoice) => invoice.status === "Rejected" && failedChecks(invoice).length);
  return {
    count: spend.length,
    total: sum(spend, (invoice) => invoice.amount),
    taxable: sum(spend, taxable),
    gst: sum(spend, (invoice) => invoice.gst),
    itcEligible: sum(spend.filter(itcEligible), (invoice) => invoice.gst),
    itcAtRisk: sum(spend.filter((invoice) => !itcEligible(invoice)), (invoice) => invoice.gst),
    paid: sum(spend.filter((invoice) => invoice.status === "Paid"), (invoice) => invoice.amount),
    outstanding: sum(spend.filter(isOutstanding), (invoice) => invoice.amount),
    exceptions: spend.filter((invoice) => invoice.status === "Exception").length,
    rejectedFlaggedCount: rejectedFlagged.length,
    rejectedFlaggedAmount: sum(rejectedFlagged, (invoice) => invoice.amount),
  };
}

/** One row per calendar month in the range (or across the data, for "all time"), empty months included. */
export function monthly(invoices, range) {
  const spend = invoices.filter(isSpend);
  const dates = spend.map((invoice) => invoice.invoiceDate).sort();
  const start = range.from || dates[0];
  const end = range.to || dates[dates.length - 1];
  if (!start || !end) return [];

  const rows = [];
  let [year, month] = start.split("-").map(Number);
  const endKey = monthKey(end);
  while (rows.length < 36) {
    const key = `${year}-${String(month).padStart(2, "0")}`;
    rows.push({ key, label: monthLabel(key), count: 0, total: 0, taxable: 0, gst: 0, itcEligible: 0, itcAtRisk: 0 });
    if (key >= endKey) break;
    month += 1;
    if (month > 12) { month = 1; year += 1; }
  }
  const byKey = new Map(rows.map((row) => [row.key, row]));
  for (const invoice of spend) {
    const row = byKey.get(monthKey(invoice.invoiceDate));
    if (!row) continue;
    row.count += 1;
    row.total += invoice.amount;
    row.taxable += taxable(invoice);
    row.gst += invoice.gst || 0;
    if (itcEligible(invoice)) row.itcEligible += invoice.gst || 0;
    else row.itcAtRisk += invoice.gst || 0;
  }
  return rows;
}

export function byVendor(invoices) {
  const groups = new Map();
  for (const invoice of invoices.filter(isSpend)) {
    const key = normalizeVendor(invoice.vendor) || invoice.vendor;
    const group = groups.get(key) || { name: invoice.vendor, count: 0, total: 0, gst: 0, outstanding: 0, exceptions: 0 };
    group.count += 1;
    group.total += invoice.amount;
    group.gst += invoice.gst || 0;
    if (isOutstanding(invoice)) group.outstanding += invoice.amount;
    if (invoice.status === "Exception") group.exceptions += 1;
    groups.set(key, group);
  }
  const grandTotal = [...groups.values()].reduce((total, group) => total + group.total, 0);
  return [...groups.values()]
    .map((group) => ({ ...group, share: grandTotal ? group.total / grandTotal : 0 }))
    .sort((a, b) => b.total - a.total);
}

export const ageingBuckets = ["Not yet due", "1–30 days overdue", "31–60 days overdue", "61–90 days overdue", "Over 90 days overdue"];

/** Payables ageing as of today, over every unpaid invoice (not limited to the selected period). */
export function ageing(invoices, today = localToday()) {
  const buckets = ageingBuckets.map((label) => ({ label, count: 0, amount: 0 }));
  let undated = 0;
  for (const invoice of invoices.filter(isOutstanding)) {
    const info = dueInfo(invoice, today);
    if (info.bucket === "none") { undated += 1; continue; }
    const overdue = -info.days;
    const index = overdue <= 0 ? 0 : overdue <= 30 ? 1 : overdue <= 60 ? 2 : overdue <= 90 ? 3 : 4;
    buckets[index].count += 1;
    buckets[index].amount += invoice.amount;
  }
  return { buckets, undated };
}

/** Which checks fail most often — every invoice in the period, including ones later rejected. */
export function exceptionBreakdown(invoices) {
  const counts = new Map();
  for (const invoice of invoices) {
    for (const check of failedChecks(invoice)) {
      const entry = counts.get(check.id) || { id: check.id, label: check.label, count: 0, amount: 0 };
      entry.count += 1;
      entry.amount += invoice.amount;
      counts.set(check.id, entry);
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count);
}

export function paymentPerformance(invoices) {
  const paid = invoices.filter((invoice) => invoice.status === "Paid");
  let onTime = 0;
  let late = 0;
  let daysLate = 0;
  let unknown = 0;
  for (const invoice of paid) {
    const info = dueInfo(invoice);
    if (info.late === null || info.late === undefined) { unknown += 1; continue; }
    if (info.late > 0) { late += 1; daysLate += info.late; } else onTime += 1;
  }
  const measured = onTime + late;
  return {
    paid: paid.length,
    onTime,
    late,
    unknown,
    onTimeRate: measured ? onTime / measured : null,
    averageDaysLate: late ? daysLate / late : 0,
  };
}

// ---------- CSV export ----------

// Cells starting with these characters are executed as formulas by Excel/Sheets (CSV injection).
const FORMULA_PREFIX = /^[=+\-@\t\r]/;
function csvCell(value) {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (typeof value === "string" && FORMULA_PREFIX.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** RFC 4180 CSV with a UTF-8 BOM so Excel shows ₹ and non-English names correctly. */
export function toCsv(header, rows) {
  return `﻿${[header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

const money = (value) => (value === null || value === undefined || value === "" ? "" : Number(value).toFixed(2));

export function invoiceRegisterCsv(invoices) {
  return toCsv(
    ["Invoice ID", "Invoice number", "Vendor", "Supplier GSTIN", "Invoice date", "Due date", "PO number",
      "Taxable value", "GST", "Total", "Status", "Paid on", "Failed checks"],
    invoices.map((invoice) => [
      invoice.id, invoice.invoiceNumber, invoice.vendor, invoice.gstin, invoice.invoiceDate, invoice.dueDate, invoice.po,
      money(taxable(invoice)), money(invoice.gst), money(invoice.amount), invoice.status,
      invoice.paidAt ? invoice.paidAt.slice(0, 10) : "",
      failedChecks(invoice).map((check) => check.label).join("; "),
    ]),
  );
}

export function gstSummaryCsv(rows) {
  return toCsv(
    ["Month", "Invoices", "Taxable value", "GST", "GST with valid GSTIN (ITC eligible)", "GST at risk (missing/invalid GSTIN)", "Total"],
    rows.map((row) => [row.key, row.count, money(row.taxable), money(row.gst), money(row.itcEligible), money(row.itcAtRisk), money(row.total)]),
  );
}

export function vendorSummaryCsv(rows) {
  return toCsv(
    ["Vendor", "Invoices", "Total spend", "GST", "Outstanding", "Share of spend %", "Open exceptions"],
    rows.map((row) => [row.name, row.count, money(row.total), money(row.gst), money(row.outstanding), (row.share * 100).toFixed(1), row.exceptions]),
  );
}

