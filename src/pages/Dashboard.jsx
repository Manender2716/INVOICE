import StatCard from "../components/StatCard";
import InvoiceTable from "../components/InvoiceTable";
import { inr, shortDate } from "../utils/format";
import DueBadge from "../components/DueBadge";
import { summarizeDues } from "../utils/dueDates";

export default function Dashboard({
  openReview,
  invoices,
  termsDays = 30,
}) {
  const pendingCount = invoices.filter(
    (invoice) => invoice.status === "Pending Review"
  ).length;

  const approvedCount = invoices.filter((invoice) =>
    ["Approved", "Paid"].includes(invoice.status)
  ).length;

  const exceptionCount = invoices.filter(
    (invoice) => invoice.status === "Exception"
  ).length;

  const processedAmount = invoices
    .filter((invoice) =>
      ["Approved", "Paid"].includes(invoice.status)
    )
    .reduce((sum, invoice) => sum + invoice.amount, 0);

  const dues = summarizeDues(invoices);
  const dueCards = [
    ["Overdue", dues.overdue, "border-rose-200 bg-rose-50 text-rose-800"],
    ["Due in next 7 days", dues.week, "border-amber-200 bg-amber-50 text-amber-800"],
    ["Due later", dues.later, "border-slate-200 bg-white text-slate-800"],
  ];

  return (
    <div className="p-6 space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <StatCard
          label="Total invoices"
          value={invoices.length}
        />

        <StatCard
          label="Pending review"
          value={pendingCount}
          sub={
            pendingCount
              ? "needs attention"
              : "all caught up"
          }
        />

        <StatCard
          label="Approved"
          value={approvedCount}
        />

        <StatCard
          label="Exceptions"
          value={exceptionCount}
          sub={
            exceptionCount
              ? "needs attention"
              : "none"
          }
          tone="rose"
        />

        <StatCard
          label="Amount processed"
          value={inr(processedAmount)}
          sub="approved invoices"
        />
      </div>

      <div className="bg-white rounded-xl border border-slate-200">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <p className="font-semibold text-sm">Payments due</p>
          <p className="text-xs text-slate-500">
            Unpaid, non-rejected invoices · * = no due date on invoice, {termsDays}-day terms assumed
          </p>
        </div>

        <div className="grid sm:grid-cols-3 gap-3 p-5">
          {dueCards.map(([label, bucket, tone]) => (
            <div key={label} className={`rounded-lg border px-4 py-3 ${tone}`}>
              <p className="text-xs font-medium">{label}</p>
              <p className="text-xl font-semibold mt-0.5">{inr(bucket.amount)}</p>
              <p className="text-xs opacity-80">
                {bucket.count} invoice{bucket.count === 1 ? "" : "s"}
              </p>
            </div>
          ))}
        </div>

        {dues.upcoming.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-slate-500">
            Nothing to pay right now.
          </p>
        ) : (
          <ul className="border-t border-slate-100">
            {dues.upcoming.slice(0, 6).map(({ invoice, info }) => {
              const needsApproval =
                invoice.status !== "Approved" && info.days <= 7;
              return (
                <li key={invoice.id}>
                  <button
                    onClick={() => openReview(invoice)}
                    className="w-full grid grid-cols-[1fr_auto] sm:grid-cols-[minmax(0,1.5fr)_7rem_8rem_minmax(0,1fr)] gap-3 items-center px-5 py-3 text-left text-sm hover:bg-slate-50 border-b border-slate-100 last:border-0"
                  >
                    <span className="min-w-0">
                      <span className="font-medium block truncate">{invoice.vendor}</span>
                      <span className="text-xs text-slate-500">
                        {invoice.invoiceNumber || invoice.id} · due {shortDate(info.dueDate)}
                      </span>
                    </span>
                    <span className="font-medium text-right sm:text-left">{inr(invoice.amount)}</span>
                    <span className="hidden sm:block"><DueBadge invoice={invoice} info={info} /></span>
                    <span className={`hidden sm:block text-xs ${needsApproval ? "text-rose-700" : "text-slate-500"}`}>
                      {invoice.status === "Approved"
                        ? "Approved · ready to pay"
                        : needsApproval
                          ? `${invoice.status} · approve before paying`
                          : invoice.status}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="bg-white rounded-xl border border-slate-200">
        <div className="px-5 py-4 border-b border-slate-200">
          <p className="font-semibold text-sm">
            Recent invoices
          </p>
        </div>

        <InvoiceTable
          rows={invoices}
          onOpen={openReview}
          compact
        />
      </div>
    </div>
  );
}
