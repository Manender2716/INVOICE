import { useState } from "react";
import { CtaBand, PageHero, Section, SoonBadge } from "./PublicLayout";

// Plans are listed with what is built today; unbuilt items are marked "soon".
const plans = [
  {
    name: "Starter",
    monthly: 0,
    blurb: "For freelancers and small businesses getting started.",
    cta: "Start free",
    features: [
      ["Up to 50 invoices a month"],
      ["1 user"],
      ["All seven validation checks"],
      ["Duplicate detection"],
      ["Purchase order matching (up to 25 open POs)"],
      ["Payment due tracking"],
      ["AI extraction with your own Gemini key"],
    ],
  },
  {
    name: "Growth",
    monthly: 1999,
    blurb: "For growing finance teams handling invoices every day.",
    cta: "Start 14-day trial",
    highlight: true,
    features: [
      ["Unlimited invoices"],
      ["Everything in Starter"],
      ["AI extraction included — no key needed"],
      ["Unlimited purchase orders and CSV import"],
      ["Supplier pre-check for your vendors"],
      ["Reports with CSV export"],
      ["GSTR-2B reconciliation"],
      ["Email support"],
    ],
  },
  {
    name: "Enterprise",
    monthly: null,
    blurb: "For companies with approval chains and audit needs.",
    cta: "Contact sales",
    features: [
      ["Everything in Growth"],
      ["Teams, roles and approval limits", "soon"],
      ["Full audit trail and activity log"],
      ["Tally integration", "soon"],
      ["Dedicated onboarding"],
      ["Custom data retention"],
    ],
  },
];

const faqs = [
  ["Do prices include GST?", "No. Prices are in Indian rupees and exclude 18% GST, which is added on your invoice."],
  ["What counts as an invoice?", "Each invoice you upload and save counts once, whether its fields were filled by AI or by hand. Rejected invoices still count."],
  ["Can I change plans later?", "Yes. Upgrade at any time and the new limits apply immediately; downgrades take effect at the next billing date."],
  ["What does “Coming soon” mean?", "Those features aren't available yet. They're on the roadmap and will be added to the plan when they launch, at no extra cost."],
];

export default function PricingPage({ goApp }) {
  const [yearly, setYearly] = useState(false);
  const price = (monthly) => {
    if (monthly === null) return ["Custom", ""];
    if (monthly === 0) return ["₹0", "forever"];
    const perMonth = yearly ? Math.round((monthly * 10) / 12) : monthly;
    return [`₹${perMonth.toLocaleString("en-IN")}`, yearly ? "/ month, billed yearly" : "/ month"];
  };

  return (
    <>
      <PageHero eyebrow="Pricing" title="Simple pricing that grows with you">
        Start free. Upgrade when your invoice volume does.
      </PageHero>

      <div className="flex justify-center -mt-2 mb-2">
        <div role="group" aria-label="Billing period" className="inline-flex bg-slate-100 rounded-lg p-1 text-sm">
          {[["Monthly", false], ["Yearly · 2 months free", true]].map(([label, value]) => (
            <button
              key={label}
              onClick={() => setYearly(value)}
              aria-pressed={yearly === value}
              className={`px-4 py-1.5 rounded-md ${yearly === value ? "bg-white shadow-sm font-medium" : "text-slate-600"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <Section>
        <div className="grid md:grid-cols-3 gap-6 items-stretch">
          {plans.map((plan) => {
            const [amount, period] = price(plan.monthly);
            return (
              <div
                key={plan.name}
                className={`rounded-2xl p-6 flex flex-col ${plan.highlight ? "border-2 border-slate-900 shadow-lg relative" : "border border-slate-200"}`}
              >
                {plan.highlight && (
                  <span className="absolute -top-3 left-6 bg-slate-900 text-white text-xs font-medium px-2.5 py-1 rounded-full">
                    Most popular
                  </span>
                )}
                <h3 className="text-lg font-semibold">{plan.name}</h3>
                <p className="text-sm text-slate-600 mt-1 min-h-10">{plan.blurb}</p>
                <p className="mt-5">
                  <span className="text-4xl font-bold">{amount}</span>
                  <span className="text-sm text-slate-500 ml-1">{period}</span>
                </p>
                <button
                  onClick={goApp}
                  className={`mt-5 py-2.5 rounded-lg text-sm font-medium ${plan.highlight ? "bg-slate-900 text-white hover:bg-slate-800" : "border border-slate-300 hover:bg-slate-50"}`}
                >
                  {plan.cta}
                </button>
                <ul className="mt-6 space-y-2.5 text-sm flex-1">
                  {plan.features.map(([feature, soon]) => (
                    <li key={feature} className={`flex gap-2 ${soon ? "text-slate-500" : "text-slate-700"}`}>
                      <span className={soon ? "text-slate-300" : "text-emerald-600"}>✓</span>
                      <span>
                        {feature}
                        {soon && <SoonBadge />}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
        <p className="text-center text-xs text-slate-500 mt-6">All prices in INR, excluding 18% GST.</p>
      </Section>

      <Section title="Pricing questions" className="border-t border-slate-200">
        <dl className="max-w-3xl mx-auto grid md:grid-cols-2 gap-x-10 gap-y-6">
          {faqs.map(([question, answer]) => (
            <div key={question}>
              <dt className="font-medium">{question}</dt>
              <dd className="text-sm text-slate-600 mt-1">{answer}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <CtaBand title="Start free — no card needed." goApp={goApp} />
    </>
  );
}
