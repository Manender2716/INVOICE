export const inr = (value) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 })
    .format(Number(value) || 0);

export const shortDate = (iso) =>
  iso ? new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";

// Short Indian-style amounts for chart axes: ₹950, ₹45K, ₹1.2L, ₹3Cr.
export const compactInr = (value) => {
  const n = Number(value) || 0;
  const trim = (x) => String(Number(x.toFixed(1)));
  // Pick the unit after rounding, so ₹99,999 reads ₹1L rather than ₹100K.
  const units = [[1e7, "Cr"], [1e5, "L"], [1e3, "K"]];
  for (let i = 0; i < units.length; i += 1) {
    const [size, suffix] = units[i];
    const nextUp = units[i - 1];
    if (nextUp && Math.abs(Number(trim(n / size))) >= nextUp[0] / size) return `₹${trim(n / nextUp[0])}${nextUp[1]}`;
    if (Math.abs(n) >= size || Math.abs(Math.round(n)) >= size) return `₹${trim(n / size)}${suffix}`;
  }
  return `₹${Math.round(n)}`;
};
