import ConfBar from "../../components/ConfBar";
import { inr } from "../../utils/format";
import { CheckRow, CtaBand, PageHero, Section, SoonBadge } from "./PublicLayout";

function Feature({ eyebrow, title, points, children, flip = false }) {
  return (
    <div className="grid md:grid-cols-2 gap-10 items-center py-10 border-t border-slate-100 first:border-0">
      <div className={flip ? "md:order-2" : ""}>
        <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">{eyebrow}</p>
        <h3 className="text-2xl font-semibold mt-2">{title}</h3>
        <ul className="mt-4 space-y-2 text-sm text-slate-700">
          {points.map((point) => (
            <li key={point} className="flex gap-2">
              <span className="text-emerald-600">✓</span>
              {point}
            </li>
          ))}
        </ul>
      </div>
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5">{children}</div>
      </div>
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
      <PageHero eyebrow="Product" title="Everything between receiving an invoice and paying it">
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
                <p className="text-slate-500">
                  {label}
                  {uncertain && <span className="text-amber-600"> · verify</span>}
                </p>
                <p className={`mt-1 border rounded-md px-2 py-1.5 text-sm ${uncertain ? "border-amber-400 bg-amber-50" : "border-slate-200"}`}>
                  {value}
                </p>
              </div>
            ))}
          </div>
        </Feature>

        <Feature
          flip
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
              <div key={po} className="py-2 border-b border-slate-100 last:border-0 text-sm">
                <div className="flex justify-between">
                  <span className="font-medium">{po} <span className="font-normal text-slate-500">· {vendor}</span></span>
                  <span>{inr(value)}</span>
                </div>
                <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden mt-1.5">
                  <div className={`h-full rounded-full ${over ? "bg-rose-500" : used >= 90 ? "bg-amber-500" : "bg-emerald-500"}`} style={{ width: `${used}%` }} />
                </div>
                <p className={`text-xs mt-1 ${over ? "text-rose-700" : "text-slate-500"}`}>
                  {inr(billed)} billed · {over ? `${inr(billed - value)} over` : `${inr(value - billed)} left`}
                </p>
              </div>
            );
          })}
        </Feature>

        <Feature
          flip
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
            <div className="rounded-lg border border-rose-200 bg-rose-50 text-rose-800 p-3"><p>Overdue</p><p className="text-base font-semibold">{inr(129800)}</p></div>
            <div className="rounded-lg border border-amber-200 bg-amber-50 text-amber-800 p-3"><p>Next 7 days</p><p className="text-base font-semibold">{inr(82600)}</p></div>
            <div className="rounded-lg border border-slate-200 p-3"><p>Later</p><p className="text-base font-semibold">{inr(35400)}</p></div>
          </div>
          <div className="mt-3 text-sm divide-y divide-slate-100">
            <p className="flex justify-between py-2"><span>Shree Ganesh Steels</span><span className="text-rose-700 text-xs">8 days overdue</span></p>
            <p className="flex justify-between py-2"><span>Kaveri Logistics</span><span className="text-amber-700 text-xs">Due in 1 day</span></p>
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
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 p-3"><p>Matched</p><p className="text-base font-semibold">42</p></div>
            <div className="rounded-lg border border-rose-200 bg-rose-50 text-rose-800 p-3"><p>Not in 2B</p><p className="text-base font-semibold">{inr(18900)}</p></div>
            <div className="rounded-lg border border-amber-200 bg-amber-50 text-amber-800 p-3"><p>Mismatch</p><p className="text-base font-semibold">3</p></div>
          </div>
          <div className="mt-3 text-sm divide-y divide-slate-100">
            <p className="flex justify-between py-2"><span>Shree Ganesh Steels · SG/1187</span><span className="text-rose-700 text-xs">Not reported by supplier</span></p>
            <p className="flex justify-between py-2"><span>Kaveri Logistics · KL-0412</span><span className="text-amber-700 text-xs">GST differs by {inr(540)}</span></p>
          </div>
        </Feature>

        <Feature
          flip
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
            <span className="flex-1 text-center bg-emerald-600 text-white py-2 rounded-lg text-sm font-medium">Approve</span>
            <span className="flex-1 text-center border border-rose-300 text-rose-700 py-2 rounded-lg text-sm font-medium">Reject</span>
          </div>
          <p className="text-xs text-slate-500 mt-3">“This invoice has 1 failed check. Approve anyway?”</p>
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
          <div className="text-sm divide-y divide-slate-100">
            <p className="flex justify-between py-2"><span>Northwind Metals · 12 invoices</span><span className="text-slate-600">₹8,42,500</span></p>
            <p className="flex justify-between py-2"><span>Bluepeak Logistics · 7 invoices</span><span className="text-slate-600">₹2,15,300</span></p>
            <p className="flex justify-between py-2"><span>Kavya Office Supplies · 4 invoices</span><span className="text-amber-700 text-xs">2 GSTINs used</span></p>
          </div>
        </Feature>
      </Section>

      <Section title="On the roadmap" subtitle="Not available yet — listed so you know what's coming." className="border-t border-slate-200">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
          {[
            ["Email reminders", "A daily summary of what's due, overdue and waiting for approval."],
            ["Tally / Excel export", "Export checked invoices for your accounting software."],
            ["Teams & roles", "Uploader, approver and admin roles with approval limits."],
            ["TDS deduction", "Work out tax deducted at source and the net amount to pay each vendor."],
          ].map(([title, text]) => (
            <div key={title} className="border border-dashed border-slate-300 rounded-xl p-4">
              <p className="font-medium">{title}<SoonBadge /></p>
              <p className="text-slate-600 mt-1">{text}</p>
            </div>
          ))}
        </div>
      </Section>

      <CtaBand title="Try it on your own invoices." goApp={goApp} />
    </>
  );
}
