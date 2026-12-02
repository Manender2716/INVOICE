// Minimal CSV parser: handles quoted fields, escaped quotes and CRLF line endings.
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { field += '"'; i += 1; }
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") { row.push(field); field = ""; }
    else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += char;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.filter((cells) => cells.some((cell) => cell.trim()));
}

// Map common header spellings to our field names.
const headerAliases = {
  poNumber: ["po number", "po_number", "po", "po no", "purchase order", "ponumber"],
  vendor: ["vendor", "supplier", "vendor name", "supplier name"],
  gstin: ["gstin", "supplier gstin", "vendor gstin", "gst number"],
  amount: ["amount", "po value", "value", "total", "po amount"],
  description: ["description", "notes", "item", "items"],
};

export function csvToPurchaseOrders(text) {
  const [header = [], ...rows] = parseCsv(text);
  const columns = header.map((name) => {
    const clean = name.trim().toLowerCase();
    return Object.keys(headerAliases).find((key) => headerAliases[key].includes(clean));
  });
  if (!columns.includes("poNumber") || !columns.includes("vendor") || !columns.includes("amount")) {
    throw new Error("The CSV needs a header row with at least: po_number, vendor, amount (gstin and description are optional).");
  }
  return rows.map((cells) => {
    const po = {};
    columns.forEach((key, index) => {
      if (key) po[key] = (cells[index] || "").trim();
    });
    if (po.amount) po.amount = po.amount.replace(/[₹,\s]/g, "");
    return po;
  });
}
