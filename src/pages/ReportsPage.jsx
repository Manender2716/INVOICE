import { useMemo, useState } from "react";
import { BarList, ColumnChart } from "../components/charts";
import { compactInr, inr, shortDate } from "../utils/format";
import {
  ageing,
  byVendor,
  exceptionBreakdown,
  gstSummaryCsv,
  inPeriod,
  invoiceRegisterCsv,
  monthly,
  paymentPerformance,
  periodOptions,
  periodRange,
  summary,
  vendorSummaryCsv,
} from "../utils/reports";

const TOP_VENDORS = 8;

function download(filename, csv) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function Card({ title, subtitle, action, children, className = "" }) {
  return (
    <section className={`bg-white rounded-xl border border-slate-200 ${className}`}>
      <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-sm">{title}</h2>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        {action}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

function Kpi({ label, value, sub, tone }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="text-2xl font-semibold mt-1">{value}</p>
      {sub && <p className={`text-xs mt-1 ${tone === "warn" ? "text-amber-700" : "text-slate-500"}`}>{sub}</p>}
    </div>
  );
}

export default function ReportsPage({ invoices }) {
  const [preset, setPreset] = useState("this-fy");
  const range = periodRange(preset);
  const periodLabel = range.label || periodOptions.find(([id]) => id === preset)[1];
  const rangeText = range.from ? `${shortDate(range.from)} – ${shortDate(range.to)}` : "All invoices";

  const report = useMemo(() => {
    const selected = invoices.filter((invoice) => inPeriod(invoice, range));
    const vendors = byVendor(selected);
    return {
      selected,
      totals: summary(selected),
      months: monthly(selected, range),
      vendors,
      ageing: ageing(invoices),
      exceptions: exceptionBreakdown(selected),
      payments: paymentPerformance(selected),
    };
  }, [invoices, range.from, range.to]); // eslint-disable-line react-hooks/exhaustive-deps

  const { totals, months, vendors, payments } = report;
  const fileSuffix = (range.label || preset).replace(/\s+/g, "-");
  const topVendors = vendors.slice(0, TOP_VENDORS);
  const otherVendors = vendors.slice(TOP_VENDORS);
  const vendorRows = [
    ...topVendors.map((vendor) => ({
      label: vendor.name,
      value: vendor.total,
      sub: `${vendor.count} invoice${vendor.count === 1 ? "" : "s"} · ${(vendor.share * 100).toFixed(1)}%`,
    })),
    ...(otherVendors.length
      ? [{
        label: `Other (${otherVendors.length} vendors)`,
        value: otherVendors.reduce((sum, vendor) => sum + vendor.total, 0),
        sub: `${(otherVendors.reduce((sum, vendor) => sum + vendor.share, 0) * 100).toFixed(1)}%`,
      }]
      : []),
  ];
  const failedTotal = report.exceptions.reduce((sum, entry) => sum + entry.count, 0);

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Report period" className="flex flex-wrap gap-2">
          {periodOptions.map(([id, label]) => (
            <button
              key={id}
              onClick={() => setPreset(id)}
              aria-pressed={preset === id}
              className={`px-3 py-1.5 rounded-lg text-sm ${preset === id ? "bg-slate-900 text-white" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="text-sm text-slate-500">
          {periodLabel} · {rangeText} · by invoice date
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Kpi label="Total spend" value={inr(totals.total)} sub={`${totals.count} invoices · ${inr(totals.taxable)} taxable`} />
        <Kpi
          label="GST input credit"
          value={inr(totals.itcEligible)}
          sub={totals.itcAtRisk > 0 ? `${inr(totals.itcAtRisk)} at risk — missing or invalid GSTIN` : "All GST backed by a valid GSTIN"}
          tone={totals.itcAtRisk > 0 ? "warn" : undefined}
        />
        <Kpi label="Outstanding" value={inr(totals.outstanding)} sub={`${inr(totals.paid)} paid`} />
        <Kpi
          label="Paid on time"
          value={payments.onTimeRate === null ? "—" : `${Math.round(payments.onTimeRate * 100)}%`}
          sub={payments.late ? `${payments.late} paid late, ${Number(payments.averageDaysLate.toFixed(1))} days late on average` : payments.paid ? "No late payments" : "No paid invoices yet"}
          tone={payments.late ? "warn" : undefined}
        />
      </div>

      {(failedTotal > 0 || totals.rejectedFlaggedCount > 0) && (
        <div className="bg-indigo-50 border border-indigo-200 text-indigo-900 rounded-xl px-5 py-3 text-sm">
          <strong>{failedTotal} problem{failedTotal === 1 ? "" : "s"}</strong> caught by automatic checks this period
          {totals.rejectedFlaggedCount > 0 && (
            <> · <strong>{inr(totals.rejectedFlaggedAmount)}</strong> in {totals.rejectedFlaggedCount} flagged invoice{totals.rejectedFlaggedCount === 1 ? "" : "s"} rejected instead of paid</>
          )}
        </div>
      )}

      <Card
        title="Monthly spend"
        subtitle="Invoice totals including GST, excluding rejected invoices"
        action={
          <div className="flex flex-wrap gap-2 justify-end">
            <button onClick={() => download(`invoice-register-${fileSuffix}.csv`, invoiceRegisterCsv(report.selected))} className="text-xs border border-slate-300 px-3 py-1.5 rounded-lg hover:bg-slate-50">
              Export invoices
            </button>
            <button onClick={() => download(`gst-summary-${fileSuffix}.csv`, gstSummaryCsv(months))} className="text-xs border border-slate-300 px-3 py-1.5 rounded-lg hover:bg-slate-50">
              Export GST summary
            </button>
            <button onClick={() => download(`vendor-summary-${fileSuffix}.csv`, vendorSummaryCsv(vendors))} className="text-xs border border-slate-300 px-3 py-1.5 rounded-lg hover:bg-slate-50">
              Export vendors
            </button>
          </div>
        }
      >
        {totals.count === 0 ? (
          <p className="text-sm text-slate-500 py-10 text-center">No invoices dated in this period.</p>
        ) : (
          <ColumnChart
            ariaLabel={`Monthly spend, ${periodLabel}`}
            rows={months.map((row) => ({
              key: row.key,
              label: row.label,
              value: row.total,
              detail: `${row.count} invoice${row.count === 1 ? "" : "s"} · GST ${inr(row.gst)}`,
            }))}
          />
        )}
      </Card>

      <div className="grid lg:grid-cols-2 gap-6">
        <Card title="Spend by vendor" subtitle={`Top ${TOP_VENDORS} · ${range.label || periodLabel.toLowerCase()}`}>
          <BarList rows={vendorRows} />
        </Card>

        <Card title="Payables ageing" subtitle="Every unpaid invoice, as of today">
          <BarList
            rows={report.ageing.buckets.map((bucket) => ({
              label: bucket.label,
              value: bucket.amount,
              sub: `${bucket.count} invoice${bucket.count === 1 ? "" : "s"}`,
            }))}
          />
          {report.ageing.undated > 0 && (
            <p className="text-xs text-slate-500 mt-4">
              {report.ageing.undated} unpaid invoice{report.ageing.undated === 1 ? " has" : "s have"} no invoice or due date and {report.ageing.undated === 1 ? "is" : "are"} not shown.
            </p>
          )}
        </Card>
      </div>

      <Card title="Why invoices were flagged" subtitle="Failed checks in this period, including invoices later rejected">
        <BarList
          emptyText="No failed checks in this period."
          rows={report.exceptions.map((entry) => ({
            label: entry.label,
            value: entry.count,
            valueLabel: `${entry.count} invoice${entry.count === 1 ? "" : "s"}`,
            sub: compactInr(entry.amount),
          }))}
        />
      </Card>

      <Card title="GST summary by month" subtitle="Input tax credit needs a valid supplier GSTIN on the invoice. Also the table view of the monthly chart.">
        {months.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-4">No invoices dated in this period.</p>
        ) : (
          <div className="overflow-x-auto -mx-5 -mb-5">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-slate-500 border-b border-slate-200">
                  <th className="px-5 py-3 font-medium">Month</th>
                  <th className="px-3 py-3 font-medium text-right">Invoices</th>
                  <th className="px-3 py-3 font-medium text-right">Taxable value</th>
                  <th className="px-3 py-3 font-medium text-right">GST</th>
                  <th className="px-3 py-3 font-medium text-right">ITC eligible</th>
                  <th className="px-3 py-3 font-medium text-right">GST at risk</th>
                  <th className="px-5 py-3 font-medium text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {months.map((row) => (
                  <tr key={row.key} className="border-b border-slate-100">
                    <td className="px-5 py-2.5">{row.label}</td>
                    <td className="px-3 py-2.5 text-right">{row.count}</td>
                    <td className="px-3 py-2.5 text-right">{inr(row.taxable)}</td>
                    <td className="px-3 py-2.5 text-right">{inr(row.gst)}</td>
                    <td className="px-3 py-2.5 text-right">{inr(row.itcEligible)}</td>
                    <td className={`px-3 py-2.5 text-right ${row.itcAtRisk > 0 ? "text-amber-700" : ""}`}>{inr(row.itcAtRisk)}</td>
                    <td className="px-5 py-2.5 text-right font-medium">{inr(row.total)}</td>
                  </tr>
                ))}
                <tr className="bg-slate-50 font-semibold">
                  <td className="px-5 py-2.5">Total</td>
                  <td className="px-3 py-2.5 text-right">{totals.count}</td>
                  <td className="px-3 py-2.5 text-right">{inr(totals.taxable)}</td>
                  <td className="px-3 py-2.5 text-right">{inr(totals.gst)}</td>
                  <td className="px-3 py-2.5 text-right">{inr(totals.itcEligible)}</td>
                  <td className={`px-3 py-2.5 text-right ${totals.itcAtRisk > 0 ? "text-amber-700" : ""}`}>{inr(totals.itcAtRisk)}</td>
                  <td className="px-5 py-2.5 text-right">{inr(totals.total)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
