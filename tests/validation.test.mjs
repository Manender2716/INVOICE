import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  checkPurchaseOrder, gstinCheckDigit, normalizeInvoiceNumber, normalizeVendor, statusFromChecks, supplyType,
  validateGstin, validateInvoice,
} from "../src/utils/validation.js";

const SUPPLIER = "29AADCS5678K1ZM"; // Karnataka
const BUYER = "27AAPFU0939F1ZV"; // Maharashtra
const byId = (checks) => Object.fromEntries(checks.map((check) => [check.id, check]));
const clean = {
  vendor: "Sahyadri Packaging LLP", invoiceNumber: "SP-0087", gstin: SUPPLIER, poNumber: "PO-1",
  invoiceDate: "2026-11-08", dueDate: "2026-12-08", subtotal: 20000, gst: 2400, amount: 22400,
};

describe("GSTIN", () => {
  it("computes the check digit", () => {
    assert.equal(gstinCheckDigit("27AAPFU0939F1Z"), "V");
    assert.equal(gstinCheckDigit("29AADCS5678K1Z"), "M");
  });
  it("accepts valid and rejects invalid GSTINs", () => {
    assert.equal(validateGstin(BUYER).ok, true);
    assert.equal(validateGstin(" 27aapfu0939f1zv ").ok, true, "trims and upper-cases");
    assert.equal(validateGstin("27AAPFU0939F1ZX").ok, false, "wrong check digit");
    assert.equal(validateGstin("99AAPFU0939F1ZV").ok, false, "unknown state code");
    assert.equal(validateGstin("").reason, "missing");
  });
  it("tells intra-state from inter-state supply", () => {
    assert.equal(supplyType(SUPPLIER, BUYER), "inter");
    assert.equal(supplyType("27AACCN1234B1Z3", BUYER), "intra");
    assert.equal(supplyType(BUYER, BUYER), null, "own GSTIN is not a supply");
    assert.equal(supplyType("", BUYER), null);
  });
});

describe("validateInvoice", () => {
  it("passes a clean invoice", () => {
    const checks = validateInvoice(clean, { today: "2026-12-01" });
    assert.equal(statusFromChecks(checks), "Pending Review");
    assert.deepEqual(checks.filter((check) => check.status === "fail"), []);
  });
  it("fails wrong arithmetic but tolerates ₹1 rounding", () => {
    assert.equal(byId(validateInvoice({ ...clean, amount: 22401 }, { today: "2026-12-01" })).math.status, "pass");
    const checks = validateInvoice({ ...clean, amount: 22500 }, { today: "2026-12-01" });
    assert.equal(byId(checks).math.status, "fail");
    assert.equal(statusFromChecks(checks), "Exception");
  });
  it("warns on a non-standard GST rate", () => {
    assert.equal(byId(validateInvoice({ ...clean, gst: 2000, amount: 22000 }, { today: "2026-12-01" })).rate.status, "warn");
  });
  it("fails duplicates and the buyer's own GSTIN", () => {
    const dup = validateInvoice(clean, { today: "2026-12-01", duplicates: [{ id: "INV-1", reason: "Same number" }] });
    assert.equal(byId(dup).duplicate.status, "fail");
    const own = validateInvoice({ ...clean, gstin: BUYER }, { today: "2026-12-01", companyGstin: BUYER });
    assert.equal(byId(own).gstin.status, "fail");
  });
  it("checks dates", () => {
    assert.equal(byId(validateInvoice({ ...clean, dueDate: "2026-11-01" }, { today: "2026-12-01" })).dates.status, "fail");
    assert.equal(byId(validateInvoice({ ...clean, invoiceDate: "2027-01-01", dueDate: "" }, { today: "2026-12-01" })).dates.status, "warn");
  });
  it("warns above the high-value limit only when one is set", () => {
    assert.equal(byId(validateInvoice(clean, { today: "2026-12-01", highValueThreshold: 10000 })).amount.status, "warn");
    assert.equal(byId(validateInvoice(clean, { today: "2026-12-01", highValueThreshold: 50000 })).amount.status, "pass");
    assert.equal(byId(validateInvoice(clean, { today: "2026-12-01" })).amount, undefined);
  });
});

describe("purchase order matching", () => {
  const po = { poNumber: "PO-1", vendor: "Sahyadri Packaging Pvt Ltd", gstin: SUPPLIER, amount: 50000, status: "Open" };
  it("passes within the remaining balance", () => {
    assert.equal(checkPurchaseOrder(clean, { registerEmpty: false, po, billed: 20000 }).status, "pass");
  });
  it("fails over the balance, closed POs, unknown POs and other suppliers", () => {
    assert.equal(checkPurchaseOrder(clean, { registerEmpty: false, po, billed: 40000 }).status, "fail");
    assert.equal(checkPurchaseOrder(clean, { registerEmpty: false, po: { ...po, status: "Closed" }, billed: 0 }).status, "fail");
    assert.equal(checkPurchaseOrder(clean, { registerEmpty: false, po: null, billed: 0 }).status, "fail");
    assert.equal(checkPurchaseOrder(clean, { registerEmpty: false, po: { ...po, gstin: BUYER }, billed: 0 }).status, "fail");
  });
  it("only warns when there's no register yet", () => {
    assert.equal(checkPurchaseOrder(clean, { registerEmpty: true }).status, "warn");
  });
});

describe("normalizing", () => {
  it("ignores punctuation and company suffixes", () => {
    assert.equal(normalizeInvoiceNumber("inv/2026-01"), normalizeInvoiceNumber("INV 2026 01"));
    assert.equal(normalizeVendor("Sahyadri Packaging Pvt. Ltd."), normalizeVendor("sahyadri packaging"));
  });
});
