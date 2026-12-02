import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { parseDate, parseGstr2bCsv, parseGstr2bJson, parsePeriod, reconcile, reconcileSummary } from "../src/utils/gstr2b.js";

const sample = JSON.parse(readFileSync(new URL("../samples/gstr2b_sample.json", import.meta.url), "utf8"));

describe("GSTR-2B parsing", () => {
  it("reads the portal JSON", () => {
    const parsed = parseGstr2bJson(sample);
    assert.equal(parsed.gstin, "27AAPFU0939F1ZV");
    assert.equal(parsed.period, "2026-11");
    assert.equal(parsed.entries.length, 5);
    const first = parsed.entries[0];
    assert.deepEqual([first.taxable, first.cgst, first.sgst, first.invoiceValue, first.invoiceDate], [100000, 9000, 9000, 118000, "2026-11-03"]);
    assert.equal(parsed.entries[3].itcAvailable, false);
  });
  it("rejects JSON that isn't GSTR-2B", () => {
    assert.throws(() => parseGstr2bJson({ hello: "world" }), /doesn't look like a GSTR-2B/);
  });
  it("reads the portal's Excel B2B sheet saved as CSV (two header rows)", () => {
    const csv = [
      "Goods and Services Tax - GSTR-2B",
      "GSTIN of supplier,Trade/Legal name,Invoice Details,,,,,Supply Attract Reverse Charge,Taxable Value (₹),Tax Amount,,,,GSTR-1/IFF/GSTR-5 Period,GSTR-1/IFF/GSTR-5 Filing Date,ITC Availability,Reason",
      ",,Invoice number,Invoice type,Invoice Date,Invoice Value(₹),Place of supply,,,Integrated Tax(₹),Central Tax(₹),State/UT Tax(₹),Cess(₹),,,,",
      '27AACCN1234B1Z3,Northwind Metals Pvt Ltd,NM/2026/0142,Regular,03-11-2026,"1,18,000.00",Maharashtra,N,"1,00,000.00",0,"9,000.00","9,000.00",0,Nov-2026,11-12-2026,Yes,',
      "29AADCS5678K1ZM,Sahyadri Packaging LLP,SP-0091,Regular,21-Nov-2026,9440,Maharashtra,N,8000,1440,0,0,0,Nov-2026,10-12-2026,No,POS mismatch",
    ].join("\r\n");
    const { entries } = parseGstr2bCsv(csv);
    assert.equal(entries.length, 2);
    assert.deepEqual([entries[0].invoiceValue, entries[0].taxable, entries[0].cgst, entries[0].igst], [118000, 100000, 9000, 0]);
    assert.deepEqual([entries[1].itcAvailable, entries[1].invoiceDate, entries[1].reason], [false, "2026-11-21", "POS mismatch"]);
  });
  it("reads the simple CSV template", () => {
    const { entries } = parseGstr2bCsv(readFileSync(new URL("../samples/gstr2b_template.csv", import.meta.url), "utf8"));
    assert.equal(entries.length, 2);
  });
  it("parses dates and periods strictly", () => {
    assert.equal(parseDate("31-02-2026"), "");
    assert.equal(parseDate("5/11/2026"), "2026-11-05");
    assert.equal(parsePeriod("042027"), "2027-04");
  });
});

describe("reconciliation", () => {
  const entries = parseGstr2bJson(sample).entries.map((entry, index) => ({ ...entry, id: `e${index}`, period: "2026-11" }));
  const invoice = (id, gstin, invoiceNumber, invoiceDate, subtotal, gst, status = "Pending Review") =>
    ({ id, gstin, invoiceNumber, invoiceDate, subtotal, gst, amount: subtotal + gst, status });
  const books = [
    invoice("i1", "27AACCN1234B1Z3", "NM-2026-142", "2026-11-03", 100000, 18000),
    invoice("i2", "27AACCN1234B1Z3", "NM/2026/0151", "2026-11-12", 50000, 8000),
    invoice("i3", "", "SP-87", "2026-11-08", 20000, 2400),
    invoice("i4", "29AADCS5678K1ZM", "SP-0091", "2026-11-21", 8000, 1440),
    invoice("i5", "24AAGFR9012M1Z0", "RL5531X", "2026-11-15", 12000, 600),
    invoice("i6", "27AACCN1234B1Z3", "NM/2026/0160", "2026-11-28", 10000, 1800),
    invoice("i7", "27AACCN1234B1Z3", "NM/2026/0170", "2026-12-02", 10000, 1800),
    invoice("i8", "27AACCN1234B1Z3", "NM/2026/0099", "2026-11-01", 5000, 900, "Rejected"),
  ];
  const rows = reconcile(books, entries, ["2026-11"]);
  const status = Object.fromEntries(rows.filter((row) => row.invoice).map((row) => [row.invoice.id, row.status]));

  it("matches despite separators and leading zeros", () => assert.equal(status.i1, "matched"));
  it("flags amount differences", () => assert.equal(status.i2, "mismatch"));
  it("matches when your record lacks the GSTIN, but flags it", () => assert.equal(status.i3, "mismatch"));
  it("flags blocked credit", () => assert.equal(status.i4, "itc-blocked"));
  it("matches a changed invoice number by GSTIN, value and date, but flags it", () => assert.equal(status.i5, "mismatch"));
  it("flags invoices the supplier hasn't reported", () => assert.equal(status.i6, "not-in-2b"));
  it("ignores invoices outside the imported months and rejected invoices", () => {
    assert.equal(status.i7, undefined);
    assert.equal(status.i8, undefined);
  });
  it("finds GSTR-2B invoices missing from your books", () => {
    const missing = reconcile(books.slice(1), entries, ["2026-11"]).filter((row) => row.status === "not-in-books");
    assert.deepEqual(missing.map((row) => row.entry.invoiceNumber), ["NM/2026/0142"]);
  });
  it("never matches one invoice twice", () => {
    const result = reconcile([books[0]], [entries[0], { ...entries[0], id: "copy" }], ["2026-11"]);
    assert.deepEqual(result.map((row) => row.status).sort(), ["matched", "not-in-books"]);
  });
  it("totals GST per status", () => {
    const totals = reconcileSummary(rows);
    assert.deepEqual([totals.matched.count, totals.matched.gst, totals["not-in-2b"].gst], [1, 18000, 1800]);
  });
});
