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
  ["What happens to a duplicate invoice?", "It's marked as an Exception naming the original invoice. Reject it, and it no longer counts toward the PO's billed amount."],
];

export default function HowItWorksPage({ goApp }) {
  const [open, setOpen] = useState(0);
  return (
    <>
      <PageHero title="From PDF to paid, step by step">
        What happens to an invoice in LedgerAI, and exactly what gets checked.
      </PageHero>

      <Section>
        <ol className="border-t-2 border-ink">
          {buyerSteps.map(([title, text], index) => (
            <li key={title} className="grid grid-cols-[3rem_1fr] md:grid-cols-[4rem_16rem_1fr] gap-x-6 gap-y-1 py-5 border-b border-ruling">
              <span className="figures text-3xl font-extrabold text-stamp leading-none md:row-span-1 row-span-2">{index + 1}</span>
              <h3 className="font-semibold text-lg leading-snug">{title}</h3>
              <p className="text-ink-soft leading-relaxed max-w-2xl">{text}</p>
            </li>
          ))}
        </ol>
      </Section>

      <Section title="Exactly what gets checked" subtitle="The same rules run on upload, and again whenever POs change or an invoice is rejected." className="border-t border-ruling">
        <div className="overflow-x-auto sheet">
          <table className="w-full text-[15px]">
            <thead>
              <tr className="text-left border-b-2 border-ink">
                <th className="px-5 py-3 font-semibold">Check</th>
                <th className="px-5 py-3 font-semibold">Passes when</th>
                <th className="px-5 py-3 font-semibold">If it doesn't</th>
              </tr>
            </thead>
            <tbody>
              {checks.map(([name, rule, result]) => (
                <tr key={name} className="border-b border-ruling last:border-0 align-top">
                  <td className="px-5 py-3 font-medium whitespace-nowrap">{name}</td>
                  <td className="px-5 py-3 text-ink">{rule}</td>
                  <td className="px-5 py-3 text-ink-soft">{result}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Questions" className="border-t border-ruling">
        <div className="divide-y divide-ruling border-y border-ink/60">
          {faqs.map(([question, answer], index) => (
            <div key={question}>
              <button
                onClick={() => setOpen(open === index ? -1 : index)}
                aria-expanded={open === index}
                className="w-full flex justify-between items-center gap-4 py-4 text-left font-semibold text-[17px] hover:text-stamp"
              >
                {question}
                <span aria-hidden="true" className="text-stamp text-2xl leading-none w-5 text-center">{open === index ? "−" : "+"}</span>
              </button>
              {open === index && <p className="pb-5 text-ink-soft leading-relaxed max-w-2xl">{answer}</p>}
            </div>
          ))}
        </div>
      </Section>

      <CtaBand title="Upload your first invoice in under a minute." goApp={goApp} />
    </>
  );
}
