import ConfBar from "../../components/ConfBar";
import { inr } from "../../utils/format";
import { CheckRow, CtaBand, PageHero, Section, SoonBadge, Tick } from "./PublicLayout";

// Each feature is an entry in the ledger: the account head in the left column, the detail beside it.
function Feature({ eyebrow, title, points, children }) {
  return (
    <div className="grid lg:grid-cols-[12rem_1fr_1fr] gap-6 lg:gap-10 py-12 border-t border-ruling first:border-t-2 first:border-ink">
      <p className="font-semibold text-stamp lg:pt-1.5">{eyebrow}</p>
      <div>
        <h3 className="text-2xl font-bold tracking-[-0.01em] leading-tight">{title}</h3>
        <ul className="mt-5 space-y-2.5 text-ink-soft leading-relaxed">
          {points.map((point) => (
            <li key={point} className="flex gap-2">
              <Tick status="pass" className="mt-0.5" />
              {point}
            </li>
          ))}
        </ul>
      </div>
      <div className="sheet p-5 self-start">{children}</div>
    </div>
  );
}

const sampleFields = [
  ["Vendor", "Nirmal Packaging Pvt Ltd", false],
  ["Supplier GSTIN", "27AAPFU0939F1ZV", false],
  ["Invoice number", "NP-2026-0412", false],
  ["Invoice total", "₹23,600", false],
  ["Due date", "18 Dec 2026", true],
];

export default function ProductPage({ goApp }) {
  return (
    <>
      <PageHero title="Everything between receiving an invoice and paying it">
        Connected tools that turn a pile of PDFs into checked, matched, payment-ready invoices.
      </PageHero>

      <Section>
        <Feature
          eyebrow="AI extraction"
          title="Stop typing invoices by hand"
          points={[
            "Upload a PDF, scan or phone photo — up to 10 MB",
            "Vendor, GSTIN, invoice number, dates, PO, subtotal, GST and total are filled in for you",
            "Fields the AI wasn't sure about are highlighted so a person checks them",
            "Works with Google Gemini (free tier) or Anthropic Claude — or enter fields manually",
          ]}
        >
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm font-semibold">Fields filled by AI</p>
            <ConfBar v={92} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            {sampleFields.map(([label, value, uncertain]) => (
              <div key={label} className="text-xs">
                <p className="text-ink-soft">
                  {label}
                  {uncertain && <span className="text-caution"> · verify</span>}
                </p>
                <p className={`mt-1 border rounded-md px-2 py-1.5 text-sm ${uncertain ? "border-caution/50 bg-caution/5" : "border-ruling"}`}>
                  {value}
                </p>
              </div>
            ))}
          </div>
        </Feature>

        <Feature
          eyebrow="Validation engine"
          title="Seven checks on every invoice"
          points={[
            "GSTIN format, state code and check digit",
            "Subtotal + GST = total, and the GST rate matches a standard slab",
            "Duplicates by invoice number and vendor — even if formatted differently — or identical file",
            "Due date isn't before the invoice date",
            "Any failed check marks the invoice as an Exception, with the reason in plain language",
          ]}
        >
          <div className="space-y-1.5">
            <CheckRow status="pass" label="Vendor and invoice number present" />
            <CheckRow status="fail" label="Supplier GSTIN is valid" detail="GSTIN check digit does not match — likely a typo or a fake number." />
            <CheckRow status="fail" label="Subtotal + GST equals total" detail="Off by ₹2,000.00 (₹1,00,000 + ₹18,000 ≠ ₹1,20,000)." />
            <CheckRow status="pass" label="GST rate matches a standard slab" />
            <CheckRow status="fail" label="Not a duplicate of an earlier invoice" detail="Invoice NP-0412 from this vendor already exists." />
            <CheckRow status="pass" label="Dates are consistent" />
          </div>
        </Feature>

        <Feature
          eyebrow="Purchase order matching"
          title="Never pay more than you ordered"
          points={[
            "Keep a PO register — add POs one by one or import a CSV",
            "Each invoice must match an open PO for the same vendor (by name or GSTIN)",
            "Remaining balance is tracked as invoices come in, so over-billing is blocked",
            "Close a PO when the order is complete; rejecting an invoice frees its balance",
          ]}
        >
          {[
            ["PO-4471", "Shree Ganesh Steels", 500000, 452000],
            ["PO-4488", "Kaveri Logistics", 150000, 60000],
            ["PO-4502", "Nirmal Packaging", 75000, 75500],
          ].map(([po, vendor, value, billed]) => {
            const used = Math.min(100, (billed / value) * 100);
            const over = billed > value;
            return (
              <div key={po} className="py-2 border-b border-ruling last:border-0 text-sm">
                <div className="flex justify-between">
                  <span className="font-medium">{po} <span className="font-normal text-ink-soft">· {vendor}</span></span>
                  <span>{inr(value)}</span>
                </div>
                <div className="h-1.5 bg-ruling/60 rounded-full overflow-hidden mt-1.5">
                  <div className={`h-full rounded-full ${over ? "bg-margin" : used >= 90 ? "bg-caution" : "bg-rule"}`} style={{ width: `${used}%` }} />
                </div>
                <p className={`text-xs mt-1 ${over ? "text-margin" : "text-ink-soft"}`}>
                  {inr(billed)} billed · {over ? `${inr(billed - value)} over` : `${inr(value - billed)} left`}
                </p>
              </div>
            );
          })}
        </Feature>

        <Feature
          eyebrow="Payment tracking"
          title="Know what's due before it's late"
          points={[
            "Dashboard totals for overdue, due in the next 7 days, and due later",
            "Most urgent invoices first, with those still needing approval flagged",
            "No due date on the invoice? Your default payment terms are used and clearly marked",
            "Paid invoices show whether they were paid on time or late",
          ]}
        >
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="rounded-md border border-margin/30 bg-margin/5 text-margin p-3"><p>Overdue</p><p className="text-base font-semibold">{inr(129800)}</p></div>
            <div className="rounded-md border border-caution/30 bg-caution/5 text-caution p-3"><p>Next 7 days</p><p className="text-base font-semibold">{inr(82600)}</p></div>
            <div className="rounded-md border border-ruling p-3"><p>Later</p><p className="text-base font-semibold">{inr(35400)}</p></div>
          </div>
          <div className="mt-3 text-sm divide-y divide-ruling">
            <p className="flex justify-between py-2"><span>Shree Ganesh Steels</span><span className="text-margin text-xs">8 days overdue</span></p>
            <p className="flex justify-between py-2"><span>Kaveri Logistics</span><span className="text-caution text-xs">Due in 1 day</span></p>
          </div>
        </Feature>

        <Feature
          eyebrow="GSTR-2B reconciliation"
          title="Claim every rupee of input tax credit"
          points={[
            "Import the GSTR-2B JSON from the GST portal, or a CSV",
            "Every invoice is matched by supplier GSTIN and invoice number",
            "See which invoices suppliers haven't reported, so your credit isn't at risk",
            "Spot amount and date mismatches, blocked credit, and invoices missing from your books",
            "Export a follow-up list for suppliers as CSV",
          ]}
        >
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="rounded-md border border-rule/30 bg-rule/5 text-rule p-3"><p>Matched</p><p className="text-base font-semibold">42</p></div>
            <div className="rounded-md border border-margin/30 bg-margin/5 text-margin p-3"><p>Not in 2B</p><p className="text-base font-semibold">{inr(18900)}</p></div>
            <div className="rounded-md border border-caution/30 bg-caution/5 text-caution p-3"><p>Mismatch</p><p className="text-base font-semibold">3</p></div>
          </div>
          <div className="mt-3 text-sm divide-y divide-ruling">
            <p className="flex justify-between py-2"><span>Shree Ganesh Steels · SG/1187</span><span className="text-margin text-xs">Not reported by supplier</span></p>
            <p className="flex justify-between py-2"><span>Kaveri Logistics · KL-0412</span><span className="text-caution text-xs">GST differs by {inr(540)}</span></p>
          </div>
        </Feature>

        <Feature
          eyebrow="Review & approval"
          title="Decide with everything in one place"
          points={[
            "The invoice document sits next to its extracted fields and check results",
            "Approve, reject, reopen or mark as paid — every decision is saved",
            "Fix a wrong field and every check runs again; notes and a full history sit on each invoice",
            "Failed checks need confirmation to approve, or block approval entirely if you choose",
            "Only approved invoices can be marked as paid",
          ]}
        >
          <div className="flex gap-2">
            <span className="flex-1 text-center bg-rule text-white py-2 rounded-md text-sm font-medium">Approve</span>
            <span className="flex-1 text-center border border-margin/40 text-margin py-2 rounded-md text-sm font-medium">Reject</span>
          </div>
          <p className="text-xs text-ink-soft mt-3">“This invoice has 1 failed check. Approve anyway?”</p>
        </Feature>

        <Feature
          eyebrow="Vendors"
          title="Know who you're paying"
          points={[
            "Vendor list builds itself from your invoices, with totals per vendor",
            "See invoice count, total billed and open exceptions for each vendor",
            "Vendors that have used more than one GSTIN are flagged for review",
          ]}
        >
          <div className="text-sm divide-y divide-ruling">
            <p className="flex justify-between py-2"><span>Northwind Metals · 12 invoices</span><span className="text-ink-soft">₹8,42,500</span></p>
            <p className="flex justify-between py-2"><span>Bluepeak Logistics · 7 invoices</span><span className="text-ink-soft">₹2,15,300</span></p>
            <p className="flex justify-between py-2"><span>Kavya Office Supplies · 4 invoices</span><span className="text-caution text-xs">2 GSTINs used</span></p>
          </div>
        </Feature>
      </Section>

      <Section title="Not built yet" subtitle="Listed so you know what's planned. None of these are available today." className="border-t border-ruling">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
          {[
            ["Email reminders", "A daily summary of what's due, overdue and waiting for approval."],
            ["Tally / Excel export", "Export checked invoices for your accounting software."],
            ["Teams & roles", "Uploader, approver and admin roles with approval limits."],
            ["TDS deduction", "Work out tax deducted at source and the net amount to pay each vendor."],
          ].map(([title, text]) => (
            <div key={title} className="border border-dashed border-ink/25 rounded-md bg-white/50 p-4">
              <p className="font-medium">{title}<SoonBadge /></p>
              <p className="text-ink-soft mt-1">{text}</p>
            </div>
          ))}
        </div>
      </Section>

      <CtaBand title="Try it on your own invoices." goApp={goApp} />
    </>
  );
}
