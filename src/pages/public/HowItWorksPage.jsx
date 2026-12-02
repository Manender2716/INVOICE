import { useState } from "react";
import { CtaBand, PageHero, Section } from "./PublicLayout";

const buyerSteps = [
  ["Add your purchase orders", "Import a CSV of open POs (PO number, vendor, value, optional GSTIN), or add them one at a time. This is what invoices get matched against."],
  ["Upload an invoice", "Drop in a PDF or a photo. LedgerAI checks it really is a PDF or image before accepting it."],
  ["AI fills in the details", "Vendor, GSTIN, invoice number, dates, PO, subtotal, GST and total are extracted. Anything the AI wasn't sure about is highlighted — you confirm before saving."],
  ["Checks run automatically", "The invoice is verified against the rules below. If any check fails, it's marked as an Exception with the reason."],
  ["Review and decide", "See the document next to the results. Approve, reject or reopen. Rejecting an invoice frees its PO balance, and open invoices are re-checked automatically."],
  ["Pay on time", "The dashboard shows what's overdue and due this week. Mark invoices as paid to record whether they were paid on time."],
];

const checks = [
  ["GSTIN", "Format, state code and check digit are valid", "Missing → warning (no input tax credit). Invalid → exception."],
  ["Totals", "Subtotal + GST = total (₹1 rounding allowed)", "Exception, with the exact difference."],
  ["GST rate", "Effective rate matches a standard slab", "Warning — may be mixed-rate or miscalculated."],
  ["Duplicates", "Same vendor + invoice number (ignoring spaces, case, punctuation), or same file", "Exception, naming the earlier invoice."],
  ["Purchase order", "PO exists, is open, same vendor or GSTIN, and has enough balance", "Exception, with PO value, billed and remaining amounts."],
  ["Dates", "Due date isn't before the invoice date; invoice isn't future-dated", "Exception or warning."],
];

const faqs = [
  ["What if the AI reads something wrong?", "You see every extracted field before saving, and uncertain ones are highlighted. The checks then run on what you saved — so a misread GSTIN or total is usually caught by the validation anyway."],
  ["Do I need an AI key?", "No. Without one, you type the fields in yourself and every check still runs. With a free Google Gemini key, or an Anthropic Claude key, fields are filled in for you."],
  ["Is my invoice data used to train AI?", "It depends on the AI provider you configure. Google may use data sent on Gemini's free tier to improve its products, so use sample invoices on the free tier, and a paid tier for confidential ones. Check your provider's terms."],
  ["What if an invoice has no due date?", "LedgerAI assumes 30-day payment terms from the invoice date and marks it with an asterisk, so you know the date wasn't printed on the invoice."],
  ["Can a supplier check their invoice before sending it?", "Yes. The supplier pre-check runs the same GSTIN, totals and PO-reference rules, so problems are fixed before the invoice reaches you."],
  ["What happens to a duplicate invoice?", "It's marked as an Exception naming the original invoice. Reject it, and it no longer counts toward the PO's billed amount."],
];

export default function HowItWorksPage({ goApp, goSupplier }) {
  const [open, setOpen] = useState(0);
  return (
    <>
      <PageHero eyebrow="How it works" title="From PDF to paid, step by step">
        What happens to an invoice in LedgerAI, and exactly what gets checked.
      </PageHero>

      <Section>
        <ol className="max-w-3xl mx-auto relative border-l-2 border-slate-200 ml-4 md:ml-auto space-y-8">
          {buyerSteps.map(([title, text], index) => (
            <li key={title} className="pl-8 relative">
              <span className="absolute -left-[17px] top-0 w-8 h-8 rounded-full bg-slate-900 text-white text-sm font-semibold flex items-center justify-center">
                {index + 1}
              </span>
              <h3 className="font-semibold text-lg">{title}</h3>
              <p className="text-slate-600 mt-1">{text}</p>
            </li>
          ))}
        </ol>
      </Section>

      <Section title="Exactly what gets checked" subtitle="The same rules run on upload, and again whenever POs change or an invoice is rejected." className="border-t border-slate-200">
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-500 bg-slate-50 border-b border-slate-200">
                <th className="px-5 py-3 font-medium">Check</th>
                <th className="px-5 py-3 font-medium">Passes when</th>
                <th className="px-5 py-3 font-medium">If it doesn't</th>
              </tr>
            </thead>
            <tbody>
              {checks.map(([name, rule, result]) => (
                <tr key={name} className="border-b border-slate-100 last:border-0 align-top">
                  <td className="px-5 py-3 font-medium whitespace-nowrap">{name}</td>
                  <td className="px-5 py-3 text-slate-700">{rule}</td>
                  <td className="px-5 py-3 text-slate-600">{result}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section className="border-t border-slate-200">
        <div className="grid md:grid-cols-2 gap-6">
          <div className="border border-slate-200 rounded-xl p-6">
            <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">For buyers</p>
            <h3 className="text-xl font-semibold mt-2">Receive, check, approve, pay</h3>
            <p className="text-slate-600 mt-2 text-sm">
              Your finance team uploads invoices, resolves exceptions and approves clean ones in a single workspace.
            </p>
            <button onClick={goApp} className="mt-4 bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-medium">
              Open buyer workspace
            </button>
          </div>
          <div className="border border-slate-200 rounded-xl p-6">
            <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">For suppliers</p>
            <h3 className="text-xl font-semibold mt-2">Check before you send</h3>
            <p className="text-slate-600 mt-2 text-sm">
              Run the pre-check on your invoice so it isn't rejected for a wrong GSTIN, a bad total or a missing PO.
            </p>
            <button onClick={goSupplier} className="mt-4 border border-slate-300 px-4 py-2 rounded-lg text-sm font-medium hover:bg-slate-50">
              Run supplier pre-check
            </button>
          </div>
        </div>
      </Section>

      <Section title="Questions" className="border-t border-slate-200">
        <div className="max-w-3xl mx-auto divide-y divide-slate-200 border-y border-slate-200">
          {faqs.map(([question, answer], index) => (
            <div key={question}>
              <button
                onClick={() => setOpen(open === index ? -1 : index)}
                aria-expanded={open === index}
                className="w-full flex justify-between items-center gap-4 py-4 text-left font-medium"
              >
                {question}
                <span className="text-slate-400 text-xl leading-none">{open === index ? "−" : "+"}</span>
              </button>
              {open === index && <p className="pb-4 text-slate-600 text-sm">{answer}</p>}
            </div>
          ))}
        </div>
      </Section>

      <CtaBand title="Upload your first invoice in under a minute." goApp={goApp} />
    </>
  );
}
