import StatusBadge from "../components/StatusBadge";
import { inr, shortDate } from "../utils/format";
import { normalizeVendor } from "../utils/validation";

// Vendors are derived from uploaded invoices, grouped by normalised name.
function buildVendors(invoices) {
  const byVendor = new Map();
  for (const invoice of invoices) {
    const key = normalizeVendor(invoice.vendor) || invoice.vendor;
    const vendor = byVendor.get(key) || {
      name: invoice.vendor, gstins: new Set(), count: 0, total: 0, last: "", exceptions: 0,
    };
    if (invoice.gstin) vendor.gstins.add(invoice.gstin);
    vendor.count += 1;
    if (invoice.status !== "Rejected") vendor.total += invoice.amount;
    if (invoice.status === "Exception") vendor.exceptions += 1;
    if (invoice.invoiceDate > vendor.last) vendor.last = invoice.invoiceDate;
    byVendor.set(key, vendor);
  }
  return [...byVendor.values()].sort((a, b) => b.total - a.total);
}

export default function VendorsPage({ invoices }) {
  const vendors = buildVendors(invoices);
  if (vendors.length === 0)
    return (
      <div className="p-6">
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-sm text-slate-500">
          Vendors appear here automatically once you upload their invoices.
        </div>
      </div>
    );

  return (
    <div className="p-6">
      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-slate-500 border-b border-slate-200">
              <th className="px-5 py-3 font-medium">Vendor</th>
              <th className="px-3 py-3 font-medium">GSTIN</th>
              <th className="px-3 py-3 font-medium">Invoices</th>
              <th className="px-3 py-3 font-medium">Total amount</th>
              <th className="px-3 py-3 font-medium">Last invoice</th>
              <th className="px-5 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {vendors.map((vendor) => {
              const gstins = [...vendor.gstins];
              return (
                <tr key={vendor.name} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="px-5 py-3 font-medium">{vendor.name}</td>
                  <td className="px-3 py-3 text-slate-500">
                    {gstins[0] || "—"}
                    {gstins.length > 1 && (
                      <p className="text-xs text-rose-600">{gstins.length} different GSTINs used</p>
                    )}
                  </td>
                  <td className="px-3 py-3">{vendor.count}</td>
                  <td className="px-3 py-3">{inr(vendor.total)}</td>
                  <td className="px-3 py-3 text-slate-500">{shortDate(vendor.last)}</td>
                  <td className="px-5 py-3">
                    <StatusBadge s={vendor.exceptions || gstins.length > 1 ? "Review" : "Active"} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
