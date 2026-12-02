import { useState } from "react";
import { buttonPrimary, buttonSecondary, CtaBand, Section, Tick } from "./public/PublicLayout";

// Problems LedgerAI catches — each maps to a real check in src/utils/validation.js.
const catches = [
  ["Fake or mistyped GSTINs", "Every GSTIN is verified by format, state code and check digit, so input tax credit isn't lost to a typo."],
  ["Duplicate invoices", "Caught even when the invoice number or vendor name is written differently, or the same file is uploaded twice."],
  ["Over-billed purchase orders", "Each invoice is matched to an open PO for the same vendor, with enough balance left."],
  ["Wrong totals and tax", "Subtotal plus GST must equal the total, and the GST rate must match a standard slab."],
  ["Missed payment dates", "See what's overdue and due this week, and which invoices still need approval first."],
  ["Unauthorised spend", "Invoices without a PO, or against a closed PO, are flagged before anyone approves them."],
];

// Two sample invoices for the hero (fictional suppliers). `audit` says how each check comes out.
const samples = {
  held: {
    supplier: "Rann Logistics",
    address: "Plot 14, GIDC Estate, Ahmedabad",
    gstin: "24AAGFR9012M1Z0",
    number: "RL-5531",
    date: "14 Nov 2026",
    po: "PO-4488",
    lines: [["Freight, Ahmedabad to Pune (3 trips)", "45,000.00"], ["Loading and unloading", "5,000.00"]],
    taxable: "50,000.00",
    taxes: [["IGST 18%", "9,000.00"]],
    total: "₹59,000.00",
    audit: { gstin: "pass", number: "pass", total: "pass", po: "fail" },
    poNote: "Only ₹40,000 left on this PO",
    stamp: ["Held", "PO over balance"],
  },
  passed: {
    supplier: "Northwind Metals Pvt Ltd",
    address: "Gala 7, Bhosari MIDC, Pune",
    gstin: "27AACCN1234B1Z3",
    number: "NM/2026/0142",
    date: "1 Dec 2026",
    po: "PO-4471",
    lines: [["MS sheet 2 mm, 40 nos", "80,000.00"], ["Cutting to size", "20,000.00"]],
    taxable: "1,00,000.00",
    taxes: [["CGST 9%", "9,000.00"], ["SGST 9%", "9,000.00"]],
    total: "₹1,18,000.00",
    audit: { gstin: "pass", number: "pass", total: "pass", po: "pass" },
    poNote: "₹2,48,000 left on this PO",
    stamp: ["Passed for payment", "Due 31 Dec 2026"],
  },
};
const auditOrder = ["gstin", "number", "total", "po"];

function Row({ children, check, invoice, className = "" }) {
  return (
    <div className={`ruled-row relative pl-[3.9rem] sm:pl-[4.25rem] pr-3 sm:pr-5 flex justify-between gap-3 whitespace-nowrap ${className}`}>
      {check && (
        <span className="absolute left-3.5 top-1 tick" style={{ "--i": auditOrder.indexOf(check) }}>
          <Tick status={invoice.audit[check]} />
        </span>
      )}
      {children}
    </div>
  );
}

function SampleInvoice({ invoice }) {
  const held = invoice.audit.po === "fail";
  return (
    <figure
      className="sheet ruled relative text-[12px] sm:text-[13.5px] pt-7 pb-7 overflow-hidden"
      aria-label={`Sample invoice from ${invoice.supplier}: ${held ? "held because it is over the PO balance" : "every check passed"}`}
    >
      <Row className="font-extrabold tracking-[0.14em] text-[12px] text-ink-soft">
        <span>TAX INVOICE</span><span className="tracking-normal font-medium">Original for recipient</span>
      </Row>
      <Row className="font-bold text-[16px]"><span>{invoice.supplier}</span></Row>
      <Row className="text-ink-soft"><span>{invoice.address}</span></Row>
      <Row check="gstin" invoice={invoice}><span className="text-ink-soft">GSTIN</span><span>{invoice.gstin}</span></Row>
      <Row check="number" invoice={invoice}><span className="text-ink-soft">Invoice no. and date</span><span>{invoice.number}, {invoice.date}</span></Row>
      <Row check="po" invoice={invoice}>
        <span className="text-ink-soft">Your PO</span>
        <span className="flex gap-3 items-baseline min-w-0">
          <span className={`check-note hidden sm:inline text-[12.5px] ${held ? "text-margin font-semibold" : "text-rule"}`} style={{ "--i": 3 }}>
            {invoice.poNote}
          </span>
          {invoice.po}
        </span>
      </Row>
      <Row className={`sm:hidden text-[12px] ${held ? "text-margin font-semibold" : "text-rule"}`}>
        <span className="check-note" style={{ "--i": 3 }}>{invoice.poNote}</span>
      </Row>
      <Row className="hidden sm:flex" />
      {invoice.lines.map(([item, amount]) => (
        <Row key={item}><span className="truncate min-w-0">{item}</span><span>{amount}</span></Row>
      ))}
      <Row><span className="text-ink-soft">Taxable value</span><span>{invoice.taxable}</span></Row>
      {invoice.taxes.map(([tax, amount]) => (
        <Row key={tax}><span className="text-ink-soft">{tax}</span><span>{amount}</span></Row>
      ))}
      <Row check="total" invoice={invoice} className="font-bold text-[15px]">
        <span>Total</span><span className="total-line leading-[1.3]">{invoice.total}</span>
      </Row>
      <Row />
      <Row />
      <Row className="text-ink-soft"><span /><span className="border-t border-ink/40 leading-[1.6]">Authorised signatory</span></Row>
      <div className={`stamp landing absolute left-[4.5rem] sm:left-[5.5rem] bottom-8 text-[19px] sm:text-[22px] ${held ? "held" : ""}`} style={{ "--n": auditOrder.length }}>
        {invoice.stamp[0]}
        <small>{invoice.stamp[1]}</small>
      </div>
    </figure>
  );
}

export default function Landing({ go, goApp }) {
  const [sample, setSample] = useState("held");
  const [replay, setReplay] = useState(0);
  const show = (name) => { setSample(name); setReplay((n) => n + 1); };

  return (
    <>
      <section className="max-w-6xl mx-auto px-6 pt-14 pb-16 grid grid-cols-1 lg:grid-cols-[1fr_1.05fr] gap-12 lg:gap-16 items-center">
        <div>
          <h1 className="text-[2.75rem] sm:text-6xl leading-[0.98] font-extrabold tracking-[-0.035em]">
            Check every invoice before it's passed for payment.
          </h1>
          <p className="text-ink-soft mt-6 text-lg leading-relaxed max-w-[34rem]">
            Upload a PDF or a photo. LedgerAI reads it, verifies the GSTIN, catches duplicates, matches the
            purchase order and tracks the due date. Your team approves only the invoices that are right.
          </p>
          <div className="flex flex-wrap gap-3 mt-8">
            <button onClick={goApp} className={buttonPrimary}>Create free account</button>
            <button onClick={() => go("how-it-works")} className={buttonSecondary}>See how it works</button>
          </div>
          <p className="text-sm text-ink-soft mt-6 max-w-[34rem]">
            Built for Indian GST. Works with Google Gemini or Anthropic Claude, or enter invoice details by hand.
          </p>
        </div>

        <div className="min-w-0">
          <SampleInvoice key={`${sample}-${replay}`} invoice={samples[sample]} />
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
            <div role="group" aria-label="Choose a sample invoice" className="inline-flex border border-ink/20 rounded-md p-0.5 bg-white">
              {[["held", "Over the PO"], ["passed", "Clean invoice"]].map(([name, label]) => (
                <button
                  key={name}
                  onClick={() => show(name)}
                  aria-pressed={sample === name}
                  className={`px-3 py-1.5 rounded-[4px] ${sample === name ? "bg-ink text-white font-medium" : "text-ink-soft hover:text-ink"}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <span className="text-ink-soft">Sample invoices from fictional suppliers</span>
          </div>
        </div>
      </section>

      <Section
        title="What gets caught"
        subtitle="Every invoice runs through the same checks the moment it's uploaded. Problems are explained in plain language, with the exact amounts."
        className="border-t border-ruling"
      >
        <dl className="border-t-2 border-ink">
          {catches.map(([title, text]) => (
            <div key={title} className="grid md:grid-cols-[18rem_1fr] gap-1 md:gap-8 py-4 border-b border-ruling">
              <dt className="font-semibold">{title}</dt>
              <dd className="text-ink-soft leading-relaxed max-w-2xl">{text}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section title="From upload to payment" className="border-t border-ruling">
        <ol className="grid md:grid-cols-4 gap-8 md:gap-6">
          {[
            ["Upload", "Drop in a PDF or photo of the invoice."],
            ["AI fills it in", "Vendor, GSTIN, amounts, dates and PO are read for you. You confirm them."],
            ["Checks run", "GSTIN, totals, duplicates, PO balance and dates are verified."],
            ["Approve and pay", "Approve clean invoices and pay them before they're overdue."],
          ].map(([title, text], index) => (
            <li key={title} className="border-t-2 border-ink pt-4">
              <span className="figures text-4xl font-extrabold text-stamp leading-none">{index + 1}</span>
              <p className="font-semibold mt-3">{title}</p>
              <p className="text-ink-soft mt-1 leading-relaxed">{text}</p>
            </li>
          ))}
        </ol>
        <p className="mt-10">
          <button onClick={() => go("how-it-works")} className="font-semibold text-stamp underline underline-offset-4 decoration-2 decoration-stamp/30 hover:decoration-stamp">
            Read the full walkthrough
          </button>
        </p>
      </Section>

      <Section className="border-t border-ruling">
        <div className="grid md:grid-cols-2 gap-10">
          <div>
            <h2 className="text-2xl md:text-[2rem] leading-tight font-bold tracking-[-0.015em]">Your invoices stay yours</h2>
            <p className="text-ink-soft mt-3 leading-relaxed max-w-md">
              Invoices and purchase orders are visible only to your account. AI extraction is optional: use
              Google Gemini or Anthropic Claude, or type the details in yourself.
            </p>
          </div>
          <ul className="space-y-3">
            {[
              "Passwords hashed with scrypt; sessions in HTTP-only cookies",
              "Sign-in attempts and AI usage are rate-limited",
              "Uploaded files are checked to be real PDFs or images",
              "Requests from other websites are blocked",
              "Each account's invoices and POs are kept apart from every other account",
            ].map((item) => (
              <li key={item} className="flex gap-2"><Tick status="pass" />{item}</li>
            ))}
          </ul>
        </div>
      </Section>

      <CtaBand title="Check your next invoice before you pay it." goApp={goApp} label="Create free account" />
    </>
  );
}
