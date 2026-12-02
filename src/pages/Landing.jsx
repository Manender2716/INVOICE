import ConfBar from "../components/ConfBar";
import StatusBadge from "../components/StatusBadge";
import { inr } from "../utils/format";
import { CheckRow, CtaBand, Section } from "./public/PublicLayout";

// Problems LedgerAI catches — each maps to a real check in src/utils/validation.js.
const catches = [
  ["Fake or mistyped GSTINs", "Every GSTIN is verified by format, state code and check digit — so input tax credit isn't lost to a typo."],
  ["Duplicate invoices", "Caught even when the invoice number or vendor name is written differently, or the same file is uploaded twice."],
  ["Over-billed purchase orders", "Each invoice is matched to an open PO for the same vendor, with enough balance left."],
  ["Wrong totals and tax", "Subtotal + GST must equal the total, and the GST rate must match a standard slab."],
  ["Missed payment dates", "See what's overdue and due this week, and which invoices still need approval first."],
  ["Unauthorised spend", "Invoices without a PO, or against a closed PO, are flagged before anyone approves them."],
];

export default function Landing({ go, goApp, goSupplier }) {
  return (
    <>
      <section className="max-w-6xl mx-auto px-6 pt-16 pb-14 grid lg:grid-cols-2 gap-12 items-center">
        <div>
          <p className="inline-flex text-xs font-medium text-indigo-700 bg-indigo-50 ring-1 ring-indigo-200 px-3 py-1 rounded-full mb-5">
            Built for Indian GST invoices
          </p>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight">
            AI reads your invoices. LedgerAI checks them before you pay.
          </h1>
          <p className="text-slate-600 mt-5 text-lg">
            Upload a PDF or photo. LedgerAI fills in the details, verifies the GSTIN, catches duplicates,
            matches the purchase order and tracks the due date — so your team only approves invoices that
            are right.
          </p>
          <div className="flex flex-wrap gap-3 mt-8">
            <button onClick={goApp} className="bg-slate-900 text-white px-5 py-2.5 rounded-lg text-sm font-medium hover:bg-slate-800">
              Get started free
            </button>
            <button onClick={() => go("how-it-works")} className="border border-slate-300 px-5 py-2.5 rounded-lg text-sm font-medium hover:bg-slate-50">
              See how it works
            </button>
          </div>
          <p className="text-xs text-slate-500 mt-4">
            Sending invoices instead?{" "}
            <button onClick={goSupplier} className="text-indigo-600 hover:text-indigo-800 font-medium">
              Run a free supplier pre-check →
            </button>
          </p>
        </div>

        {/* Illustrative review card */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 shadow-sm">
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-slate-500">Kaveri Logistics · KL/2026/118</p>
                <p className="text-2xl font-semibold">{inr(59000)}</p>
              </div>
              <div className="text-right space-y-1">
                <StatusBadge s="Exception" />
                <div className="flex items-center justify-end gap-1 text-xs text-slate-500">
                  AI read <ConfBar v={96} />
                </div>
              </div>
            </div>
            <div className="space-y-1.5 border-t border-slate-100 pt-3">
              <CheckRow status="pass" label="Supplier GSTIN is valid" />
              <CheckRow status="pass" label="Subtotal + GST equals total" />
              <CheckRow status="pass" label="Not a duplicate of an earlier invoice" />
              <CheckRow
                status="fail"
                label="Matches an open purchase order"
                detail="Invoice ₹59,000 exceeds the remaining PO balance of ₹40,000."
              />
              <CheckRow status="warn" label="Dates are consistent" detail="Due in 2 days — approve before paying." />
            </div>
          </div>
          <p className="text-[11px] text-slate-400 text-center mt-2">Illustration with sample data</p>
        </div>
      </section>

      <Section
        title="What LedgerAI catches"
        subtitle="Every invoice runs through the same checks the moment it's uploaded. Problems are explained in plain language, with the exact amounts."
        className="border-t border-slate-200"
      >
        <div className="grid md:grid-cols-3 gap-5">
          {catches.map(([title, text]) => (
            <div key={title} className="border border-slate-200 rounded-xl p-5">
              <h3 className="font-semibold mb-1.5">{title}</h3>
              <p className="text-sm text-slate-600">{text}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section title="From upload to payment in four steps" className="border-t border-slate-200">
        <div className="grid md:grid-cols-4 gap-6 text-sm">
          {[
            ["Upload", "Drop in a PDF or photo of the invoice."],
            ["AI fills it in", "Vendor, GSTIN, amounts, dates and PO are extracted. You confirm."],
            ["Checks run", "GSTIN, totals, duplicates, PO balance and dates are verified."],
            ["Approve & pay", "Approve clean invoices and pay them before they're overdue."],
          ].map(([title, text], index) => (
            <div key={title} className="text-center">
              <div className="w-9 h-9 mx-auto rounded-full bg-slate-900 text-white flex items-center justify-center font-semibold mb-3">
                {index + 1}
              </div>
              <p className="font-medium">{title}</p>
              <p className="text-slate-600 mt-1">{text}</p>
            </div>
          ))}
        </div>
        <p className="text-center mt-8">
          <button onClick={() => go("how-it-works")} className="text-sm text-indigo-600 hover:text-indigo-800 font-medium">
            See the full walkthrough →
          </button>
        </p>
      </Section>

      <Section className="border-t border-slate-200">
        <div className="grid md:grid-cols-2 gap-10 items-center">
          <div>
            <h2 className="text-2xl font-semibold">Secure by default</h2>
            <p className="text-slate-600 mt-3">
              Your invoices and purchase orders are visible only to your account. AI extraction works with
              Google Gemini (free tier) or Anthropic Claude, and you can always enter details by hand instead.
            </p>
          </div>
          <ul className="text-sm text-slate-700 space-y-2">
            {[
              "Passwords hashed with scrypt; sessions in HTTP-only cookies",
              "Sign-in attempts and AI usage are rate-limited",
              "Uploaded files are checked to be real PDFs or images",
              "Requests from other websites are blocked",
              "Each account's invoices and POs are isolated from every other account",
            ].map((item) => (
              <li key={item} className="flex gap-2">
                <span className="text-emerald-600">✓</span>
                {item}
              </li>
            ))}
          </ul>
        </div>
      </Section>

      <CtaBand title="Check your next invoice before you pay it." goApp={goApp} label="Get started free" />
    </>
  );
}
