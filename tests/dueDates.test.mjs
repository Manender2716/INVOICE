import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addDays, daysBetween, dueInfo, summarizeDues } from "../src/utils/dueDates.js";

const TODAY = "2026-12-02";

describe("due dates", () => {
  it("does calendar arithmetic across months and years", () => {
    assert.equal(addDays("2026-12-20", 30), "2027-01-19");
    assert.equal(daysBetween("2026-02-28", "2026-03-01"), 1);
  });
  it("buckets by urgency", () => {
    const at = (dueDate) => dueInfo({ status: "Pending Review", invoiceDate: "2026-11-01", dueDate }, TODAY);
    assert.equal(at("2026-11-30").bucket, "overdue");
    assert.equal(at("2026-11-30").label, "2 days overdue");
    assert.equal(at(TODAY).bucket, "today");
    assert.equal(at("2026-12-09").bucket, "week");
    assert.equal(at("2026-12-10").bucket, "later");
  });
  it("uses the account's payment terms when the invoice has no due date", () => {
    const info = dueInfo({ status: "Approved", invoiceDate: "2026-11-01", dueDate: "", termsDays: 45 }, TODAY);
    assert.equal(info.dueDate, "2026-12-16");
    assert.equal(info.assumed, true);
    assert.equal(dueInfo({ status: "Approved", invoiceDate: "2026-11-01" }, TODAY).dueDate, "2026-12-01", "30 days by default");
  });
  it("reports late payment", () => {
    const info = dueInfo({ status: "Paid", invoiceDate: "2026-10-01", dueDate: "2026-10-31", paidAt: "2026-11-03T10:00:00Z" }, TODAY);
    assert.equal(info.late, 3);
    assert.equal(info.label, "Paid 3 days late");
  });
  it("summarizes only outstanding invoices", () => {
    const summary = summarizeDues([
      { status: "Approved", amount: 100, invoiceDate: "2026-10-01", dueDate: "2026-11-01" },
      { status: "Pending Review", amount: 50, invoiceDate: "2026-11-25", dueDate: "2026-12-05" },
      { status: "Paid", amount: 999, invoiceDate: "2026-10-01", dueDate: "2026-11-01", paidAt: "2026-11-01" },
      { status: "Rejected", amount: 999, invoiceDate: "2026-10-01", dueDate: "2026-11-01" },
    ], TODAY);
    assert.deepEqual([summary.overdue.amount, summary.week.amount, summary.later.amount], [100, 50, 0]);
  });
});
