// Invoice validation rules shared by the server (authoritative) and the
// supplier pre-check page (instant feedback). Pure functions, no dependencies.

const GSTIN_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
// GST rate slabs seen on Indian invoices (old and post-2025 structure).
const GST_SLABS = [0, 0.25, 3, 5, 12, 18, 28, 40];

// GSTIN check digit: weighted base-36 sum over the first 14 characters.
export function gstinCheckDigit(first14) {
  let sum = 0;
  for (let i = 0; i < 14; i += 1) {
    const value = GSTIN_CHARS.indexOf(first14[i]);
    const product = value * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return GSTIN_CHARS[(36 - (sum % 36)) % 36];
}

export function validateGstin(raw) {
  const gstin = String(raw || "").trim().toUpperCase();
  if (!gstin) return { ok: false, reason: "missing" };
  if (!GSTIN_PATTERN.test(gstin)) return { ok: false, reason: "GSTIN format is invalid (expected 15 characters like 27AAPFU0939F1ZV)." };
  const state = Number(gstin.slice(0, 2));
  if (!((state >= 1 && state <= 38) || state === 97)) return { ok: false, reason: `State code ${gstin.slice(0, 2)} is not a valid GST state code.` };
  if (gstinCheckDigit(gstin) !== gstin[14]) return { ok: false, reason: "GSTIN check digit does not match — likely a typo or a fake number." };
  return { ok: true, gstin };
}

const num = (value) => (value === "" || value === null || value === undefined ? null : Number(value));
const isNum = (value) => value !== null && Number.isFinite(value);

/**
 * Run every check on an invoice.
 * @param invoice  { vendor, invoiceNumber, gstin, poNumber, subtotal, gst, amount, invoiceDate, dueDate }
 * @param context  { duplicates: [{ id, reason }], today: "YYYY-MM-DD",
 *                   po?: PO register lookup (see checkPurchaseOrder); omit to only check a PO is referenced,
 *                   companyGstin?: the buyer's own GSTIN, highValueThreshold?: rupees (0 = off) }
 * @returns [{ id, label, status: "pass" | "warn" | "fail", detail }]
 */
export function validateInvoice(invoice, context = {}) {
  const checks = [];
  const add = (id, label, status, detail = "") => checks.push({ id, label, status, detail });

  const hasBasics = Boolean(String(invoice.vendor || "").trim() && String(invoice.invoiceNumber || "").trim());
  add("required", "Vendor and invoice number present", hasBasics ? "pass" : "fail",
    hasBasics ? "" : "Every invoice needs a supplier name and an invoice number.");

  const gstin = validateGstin(invoice.gstin);
  const ownGstin = String(context.companyGstin || "").toUpperCase();
  if (gstin.ok && ownGstin && gstin.gstin === ownGstin) {
    add("gstin", "Supplier GSTIN is valid", "fail", "This is your own company's GSTIN — the invoice needs the supplier's GSTIN.");
  } else if (gstin.ok) add("gstin", "Supplier GSTIN is valid", "pass", gstin.gstin);
  else if (gstin.reason === "missing") add("gstin", "Supplier GSTIN is valid", "warn", "No GSTIN on the invoice — input tax credit cannot be claimed without it.");
  else add("gstin", "Supplier GSTIN is valid", "fail", gstin.reason);

  const subtotal = num(invoice.subtotal);
  const gst = num(invoice.gst) ?? 0;
  const total = num(invoice.amount);
  if (!isNum(total)) {
    add("math", "Subtotal + GST equals total", "fail", "Invoice total is missing.");
  } else if (!isNum(subtotal)) {
    add("math", "Subtotal + GST equals total", "warn", "Subtotal not provided, so the arithmetic could not be verified.");
  } else {
    const diff = subtotal + gst - total;
    add("math", "Subtotal + GST equals total", Math.abs(diff) <= 1 ? "pass" : "fail",
      Math.abs(diff) <= 1 ? "" : `Off by ₹${Math.abs(diff).toFixed(2)} (₹${subtotal} + ₹${gst} ≠ ₹${total}).`);
    if (subtotal > 0) {
      const rate = (gst / subtotal) * 100;
      const nearSlab = GST_SLABS.some((slab) => Math.abs(rate - slab) <= 0.5);
      add("rate", "GST rate matches a standard slab", nearSlab ? "pass" : "warn",
        `Effective rate ${rate.toFixed(2)}%${nearSlab ? "" : " — not a standard GST slab; may be mixed-rate or miscalculated."}`);
    }
  }

  const duplicates = context.duplicates || [];
  add("duplicate", "Not a duplicate of an earlier invoice", duplicates.length ? "fail" : "pass",
    duplicates.map((dup) => `${dup.reason} (${dup.id})`).join("; "));

  const today = context.today || new Date().toISOString().slice(0, 10);
  if (invoice.invoiceDate && invoice.invoiceDate > today) {
    add("dates", "Dates are consistent", "warn", `Invoice is dated in the future (${invoice.invoiceDate}).`);
  } else if (invoice.invoiceDate && invoice.dueDate && invoice.dueDate < invoice.invoiceDate) {
    add("dates", "Dates are consistent", "fail", "Due date is before the invoice date.");
  } else {
    add("dates", "Dates are consistent", invoice.invoiceDate ? "pass" : "warn", invoice.invoiceDate ? "" : "Invoice date missing.");
  }

  const threshold = Number(context.highValueThreshold) || 0;
  if (threshold > 0 && isNum(total)) {
    const above = total > threshold;
    add("amount", "Within high-value limit", above ? "warn" : "pass",
      above ? `Above your ₹${threshold.toLocaleString("en-IN")} limit — get a senior approver's sign-off.` : "");
  }

  if (context.po) {
    const result = checkPurchaseOrder(invoice, context.po);
    add("po", "Matches an open purchase order", result.status, result.detail);
  } else {
    const po = String(invoice.poNumber || "").trim();
    add("po", "Purchase order referenced", po ? "pass" : "warn", po || "No PO number — approver must confirm this spend was authorised.");
  }

  return checks;
}

export const statusFromChecks = (checks) =>
  checks.some((check) => check.status === "fail") ? "Exception" : "Pending Review";

export const normalizeInvoiceNumber = (value) => String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
export const normalizeVendor = (value) =>
  String(value || "").toLowerCase().replace(/\b(pvt|private|ltd|limited|llp|inc|co)\b\.?/g, "").replace(/[^a-z0-9]/g, "");

const rupees = (value) => `₹${Number(value).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const PO_TOLERANCE = 1; // rupees, for rounding

/**
 * Match an invoice against the buyer's purchase order register.
 * @param lookup { registerEmpty: boolean, po: { poNumber, vendor, gstin, amount, status } | null, billed: number }
 *               billed = total of earlier, non-rejected invoices already charged to this PO.
 */
export function checkPurchaseOrder(invoice, lookup) {
  const poNumber = String(invoice.poNumber || "").trim();
  if (!poNumber) return { status: "warn", detail: "No PO number — approver must confirm this spend was authorised." };
  if (lookup.registerEmpty) return { status: "warn", detail: `${poNumber} could not be verified — no purchase orders have been added yet.` };
  const { po, billed } = lookup;
  if (!po) return { status: "fail", detail: `${poNumber} is not in the purchase order register.` };
  if (po.status === "Closed") return { status: "fail", detail: `${po.poNumber} is closed and cannot be billed.` };

  const poGstin = String(po.gstin || "").toUpperCase();
  const invoiceGstin = String(invoice.gstin || "").trim().toUpperCase();
  if (poGstin && invoiceGstin && poGstin !== invoiceGstin) {
    return { status: "fail", detail: `${po.poNumber} was issued to GSTIN ${poGstin}, but this invoice is from ${invoiceGstin}.` };
  }
  const vendorMatches = normalizeVendor(po.vendor) === normalizeVendor(invoice.vendor);
  if (!vendorMatches && !(poGstin && poGstin === invoiceGstin)) {
    return { status: "fail", detail: `${po.poNumber} was issued to "${po.vendor}", not "${invoice.vendor}".` };
  }

  const amount = Number(invoice.amount) || 0;
  const remaining = po.amount - billed;
  if (amount > remaining + PO_TOLERANCE) {
    return {
      status: "fail",
      detail: `Invoice ${rupees(amount)} exceeds the remaining PO balance of ${rupees(Math.max(remaining, 0))} `
        + `(PO value ${rupees(po.amount)}, already billed ${rupees(billed)}).`,
    };
  }
  return { status: "pass", detail: `${po.poNumber} · ${rupees(Math.max(remaining - amount, 0))} left after this invoice` };
}

/** "intra" (CGST + SGST) when supplier and buyer are in the same state, "inter" (IGST) otherwise, null if unknown. */
export function supplyType(supplierGstin, companyGstin) {
  const supplier = validateGstin(supplierGstin);
  const company = validateGstin(companyGstin);
  if (!supplier.ok || !company.ok || supplier.gstin === company.gstin) return null;
  return supplier.gstin.slice(0, 2) === company.gstin.slice(0, 2) ? "intra" : "inter";
}
