// Payment due-date tracking. Dates are "YYYY-MM-DD" strings, compared as calendar days.

// Used when an invoice has no due date printed on it.
export const DEFAULT_PAYMENT_TERMS_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export const localToday = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD in local time

export const daysBetween = (fromIso, toIso) =>
  Math.round((Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / DAY_MS);

export const addDays = (iso, days) =>
  new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

/**
 * Where an invoice stands on payment.
 * bucket: "overdue" | "today" | "week" | "later" | "none" (no dates at all) | "paid" | "rejected"
 */
export function dueInfo(invoice, today = localToday()) {
  if (invoice.status === "Rejected") return { bucket: "rejected", outstanding: false, label: "Rejected" };

  // termsDays comes from the account's settings (sent with each invoice by the server).
  const termsDays = invoice.termsDays ?? DEFAULT_PAYMENT_TERMS_DAYS;
  const assumed = !invoice.dueDate;
  const dueDate = invoice.dueDate || (invoice.invoiceDate ? addDays(invoice.invoiceDate, termsDays) : "");

  if (invoice.status === "Paid") {
    const paidOn = invoice.paidAt ? invoice.paidAt.slice(0, 10) : "";
    const late = dueDate && paidOn ? daysBetween(dueDate, paidOn) : null;
    const label = late === null ? "Paid" : late > 0 ? `Paid ${plural(late, "day")} late` : "Paid on time";
    return { bucket: "paid", outstanding: false, dueDate, assumed, termsDays, paidOn, late, label };
  }

  if (!dueDate) return { bucket: "none", outstanding: true, label: "No due date" };
  const days = daysBetween(today, dueDate);
  const bucket = days < 0 ? "overdue" : days === 0 ? "today" : days <= 7 ? "week" : "later";
  const label = days < 0 ? `${plural(-days, "day")} overdue` : days === 0 ? "Due today" : `Due in ${plural(days, "day")}`;
  return { bucket, outstanding: true, dueDate, assumed, termsDays, days, label };
}

/** Totals for the dashboard. */
export function summarizeDues(invoices, today = localToday()) {
  const summary = {
    overdue: { count: 0, amount: 0 },
    week: { count: 0, amount: 0 }, // includes due today
    later: { count: 0, amount: 0 },
    upcoming: [], // outstanding invoices with a due date, most urgent first
  };
  for (const invoice of invoices) {
    const info = dueInfo(invoice, today);
    if (!info.outstanding || info.bucket === "none") continue;
    const key = info.bucket === "today" ? "week" : info.bucket;
    summary[key].count += 1;
    summary[key].amount += invoice.amount;
    summary.upcoming.push({ invoice, info });
  }
  summary.upcoming.sort((a, b) => a.info.days - b.info.days);
  return summary;
}
