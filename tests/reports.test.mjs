import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ageing, byVendor, monthly, periodRange, summary, toCsv } from "../src/utils/reports.js";
import { compactInr } from "../src/utils/format.js";

describe("periods", () => {
  it("uses the Indian financial year (April to March)", () => {
    assert.deepEqual(periodRange("this-fy", "2027-02-10"), { from: "2026-04-01", to: "2027-03-31", label: "FY 2026-27" });
    assert.deepEqual(periodRange("this-fy", "2026-04-01"), { from: "2026-04-01", to: "2027-03-31", label: "FY 2026-27" });
    assert.equal(periodRange("last-fy", "2026-12-02").label, "FY 2025-26");
  });
  it("uses financial-year quarters", () => {
    assert.deepEqual(periodRange("this-quarter", "2026-12-02"), { from: "2026-10-01", to: "2026-12-31" });
    assert.deepEqual(periodRange("this-quarter", "2027-02-02"), { from: "2027-01-01", to: "2027-03-31" });
  });
});

const gstinPass = [{ id: "gstin", status: "pass" }];
const invoices = [
  { vendor: "A Traders", amount: 1180, gst: 180, subtotal: 1000, status: "Paid", invoiceDate: "2026-11-02", checks: gstinPass },
  { vendor: "A Traders Pvt Ltd", amount: 590, gst: 90, subtotal: 500, status: "Approved", invoiceDate: "2026-11-20", checks: [] },
  { vendor: "B Co", amount: 999, gst: 0, subtotal: 999, status: "Rejected", invoiceDate: "2026-11-05", checks: [] },
];

describe("report totals", () => {
  it("excludes rejected invoices and splits input tax credit by GSTIN check", () => {
    const totals = summary(invoices);
    assert.equal(totals.total, 1770);
    assert.equal(totals.itcEligible, 180);
    assert.equal(totals.itcAtRisk, 90);
    assert.equal(totals.outstanding, 590);
  });
  it("groups vendor spelling variants together", () => {
    const vendors = byVendor(invoices);
    assert.equal(vendors.length, 1);
    assert.equal(vendors[0].total, 1770);
  });
  it("includes empty months in a range", () => {
    const rows = monthly(invoices, { from: "2026-10-01", to: "2026-12-31" });
    assert.deepEqual(rows.map((row) => [row.key, row.count]), [["2026-10", 0], ["2026-11", 2], ["2026-12", 0]]);
  });
  it("ages unpaid invoices", () => {
    const result = ageing([{ status: "Approved", amount: 100, invoiceDate: "2026-09-01", dueDate: "2026-10-15" }], "2026-12-02");
    assert.equal(result.buckets[2].amount, 100, "48 days overdue → 31–60");
  });
});

describe("CSV export", () => {
  it("neutralizes spreadsheet formulas and quotes properly", () => {
    const csv = toCsv(["a", "b"], [["=HYPERLINK(\"x\")", "1,2"]]);
    assert.ok(csv.startsWith("﻿"));
    assert.match(csv, /'=HYPERLINK/);
    assert.match(csv, /"1,2"/);
  });
  it("formats compact Indian amounts", () => {
    assert.equal(compactInr(99999), "₹1L");
  });
});
