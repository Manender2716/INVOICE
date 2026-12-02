# LedgerAI — AI Invoice Automation

LedgerAI is a web-based invoice management application designed to simplify invoice handling, review workflows, and vendor management. It provides a centralized workspace where users can upload invoices, track their status, and manage invoice-related information.

## 🚀 Features

- **Dashboard:** View invoice statistics and workflow summaries.
- **Payment Due Tracking:** The dashboard shows unpaid invoices that are overdue, due in the next 7 days, or due later, with totals. Invoices are listed most urgent first, and those still awaiting approval are flagged so they can be approved before the due date. The invoice list has a Due column and Overdue / Due this week filters. When an invoice has no due date, your default payment terms from Settings (30 days unless changed) are assumed and marked with `*`. Paid invoices show whether they were paid on time or late.
- **User Authentication:** Register and log in using email and password.
- **Invoice Management:** Upload and view invoices.
- **AI Invoice Extraction:** Upload a PDF or photo and AI (Google Gemini on the free tier, or Anthropic Claude) reads the vendor, GSTIN, invoice number, dates, PO, subtotal, GST and total. Hard-to-read fields are highlighted so a person confirms them before saving.
- **Automatic Validation:** Every invoice is checked on the server when it is saved:
  - GSTIN format, state code and check digit (catches typos and fake numbers)
  - subtotal + GST = total, and whether the GST rate matches a standard slab
  - duplicates, by invoice number + vendor (ignoring formatting differences) and by identical file
  - date consistency
  - **purchase order matching**: the PO must exist in your register, be open, belong to the same vendor (by name or GSTIN), and have enough balance left. Invoices already billed to it count toward the balance.
  Invoices with a failed check are marked **Exception**.
- **Invoice Review:** View the document next to its extracted fields and check results, then Approve, Reject, Reopen or Mark as paid. Decisions are saved.
- **Supplier Portal:** Suppliers run the same checks before sending an invoice, so errors are fixed before the buyer rejects it.
- **Purchase Orders:** Keep a PO register: add POs one at a time or import a CSV (sample in `samples/purchase_orders.csv`). It shows how much of each PO is billed and how much is left, and you can close or reopen POs. When POs change, or an invoice is rejected, open invoices are checked again automatically.
- **Reports:** Pick a period (this month, last month, this quarter, this or last financial year (April–March), or all time) to see:
  - total spend, GST input credit (with the amount at risk from missing or invalid GSTINs), outstanding amount and on-time payment rate
  - monthly spend chart, spend by vendor, payables ageing (overdue by 1–30, 31–60, 61–90 and 90+ days), and the most common reasons invoices were flagged
  - a monthly GST summary table
  - CSV exports of the invoice register, GST summary and vendor summary that open correctly in Excel. Cells that could run as formulas are neutralised.
- **Vendor Management:** Vendors are built automatically from uploaded invoices, with totals per vendor. A vendor that has used more than one GSTIN is flagged.
- **GSTR-2B Reconciliation:** Import the GSTR-2B JSON downloaded from the GST portal (Returns → GSTR-2B → Download JSON), or a CSV, including the portal's Excel B2B sheet saved as CSV. Each GSTR-2B invoice is matched to your invoices by supplier GSTIN and invoice number, ignoring separators and leading zeros, with fallbacks for a missing GSTIN or a changed invoice number. Every invoice is then shown as:
  - **Matched:** credit can be claimed.
  - **Mismatch:** taxable value, GST, invoice value or date differ by more than ₹1, or the match needed a fallback.
  - **ITC not available:** GSTR-2B blocks the credit, and the portal's reason is shown.
  - **Not in GSTR-2B:** the supplier hasn't reported the invoice, so the credit is at risk. Only invoices dated within the imported months are flagged, because late filings appear in later months.
  - **Not in your books:** the supplier reported an invoice you haven't recorded.

  Totals show the GST in each group, and the list exports as CSV for supplier follow-up. Re-importing a month replaces it. Samples: `samples/gstr2b_sample.json` and `samples/gstr2b_template.csv`.
- **Settings:** Saved per account and enforced on the server.
  - **Company:** your company name and GSTIN. An invoice carrying your own GSTIN as the supplier's is flagged, and each invoice shows whether it is an intra-state (CGST + SGST) or inter-state (IGST) supply.
  - **Invoice rules:** default payment terms (0–365 days), a high-value limit that adds a warning above a set amount, and an option to block approval of any invoice with a failed check. Changing a rule re-checks every open invoice.
  - **Account:** change your password (signs out your other devices) and sign out other devices on demand.
  - **AI extraction:** shows whether AI reading is on and which provider is in use; keys stay in server environment variables.
- **File Upload:** Supports PDF, PNG, and JPG/JPEG invoice files up to 10 MB.
- **Database Integration:** Store user accounts, sessions, and invoice metadata using SQLite.

> **Note:** This project is under development. Purchase-order matching against real PO data, and automated reconciliation, are not built yet.

## 🛠️ Tech Stack

**Frontend**
- React.js
- Vite
- Tailwind CSS

**Backend**
- Node.js
- Express.js
- Multer

**Database**
- SQLite
- better-sqlite3

**Other Tools**
- Git and GitHub
- JavaScript (ES Modules)

## 📁 Project Structure

```text
INVOICE/
├── server.mjs
├── package.json
├── index.html
└── src/
    ├── App.jsx
    ├── main.jsx
    ├── components/
    ├── data/
    ├── modals/
    ├── pages/
    └── utils/
        └── api.js
```

## ⚙️ Installation and Setup

### Prerequisites

Install the following:

- Node.js
- npm
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/Manender2716/INVOICE.git
cd INVOICE
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Enable AI Extraction (optional)

Choose one provider and set its key before starting the server.

**Free: Google Gemini.** Get a key at [Google AI Studio](https://aistudio.google.com/apikey); no card is needed.

```bash
export GEMINI_API_KEY=your-key
```

Free-tier limits are low and meant for testing, and Google may use free-tier data to improve its products. Use sample invoices, not confidential ones.

**Paid: Anthropic Claude.**

```bash
export ANTHROPIC_API_KEY=sk-ant-...
```

If both keys are set, Claude is used. Set `LEDGERAI_PROVIDER=gemini` or `LEDGERAI_PROVIDER=claude` to choose. To change the model, set `LEDGERAI_GEMINI_MODEL` (default `gemini-flash-latest`) or `LEDGERAI_MODEL` (default `claude-opus-5-5`).

Without a key the app still works, and you enter the invoice fields by hand.

### 4. Start the Application

```bash
npm run dev
```

Open your browser and visit:

http://127.0.0.1:5173

Keep the terminal running while using the application.

### 5. Build for Production

```bash
npm run build
```

To start the production server after building:

```bash
npm start
```

## 🔌 API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/register` | Register a new user |
| POST | `/api/auth/login` | Authenticate a user |
| GET | `/api/auth/me` | Check the current session |
| POST | `/api/auth/logout` | Log out |
| GET | `/api/invoices` | Retrieve invoices |
| POST | `/api/invoices/extract` | Read invoice fields from a file with AI (file is not stored) |
| POST | `/api/invoices` | Upload an invoice; runs validation |
| PATCH | `/api/invoices/:invoiceId/status` | Approve, reject, reopen or mark paid |
| GET | `/api/config` | Whether AI extraction is enabled, and the provider |
| GET | `/api/settings` | Your settings and number of active sessions |
| PUT | `/api/settings` | Save company details and invoice rules; re-checks open invoices |
| POST | `/api/auth/password` | Change password; signs out other sessions |
| POST | `/api/auth/sessions/revoke-others` | Sign out every other session |
| GET | `/api/purchase-orders` | List POs with billed and remaining amounts |
| POST | `/api/purchase-orders` | Add one PO, or `{ "purchaseOrders": [...] }` to import many |
| PATCH | `/api/purchase-orders/:poId` | Close or reopen a PO |
| GET | `/api/uploads/:invoiceId` | Retrieve an uploaded invoice file |
| GET | `/api/gstr2b` | Imported GSTR-2B months and their invoices |
| POST | `/api/gstr2b` | Import a GSTR-2B JSON or CSV (`file`, plus `period` as YYYY-MM for CSV); replaces that month |
| DELETE | `/api/gstr2b/:importId` | Remove an imported month |

Invoice endpoints require authentication.

## 📄 Supported Invoice Files

- PDF
- PNG
- JPG/JPEG

**Maximum file size:** 10 MB

## 🔐 Security

- Passwords are hashed using Node.js cryptographic functions.
- Authentication uses HTTP-only session cookies.
- SQLite stores user and invoice records.
- Uploaded files are handled by the backend.

For production use, additional security testing, HTTPS, access controls, backups, and upload validation should be reviewed.

## 🗺️ Roadmap

- [x] Real settings: company GSTIN, payment terms, approval rules, password change.
- [x] Invoice review and approval workflow.
- [ ] Develop vendor management features.
- [x] Build Purchase Orders module.
- [x] Payment due-date tracking.
- [x] Build Reports module.
- [x] Integrate AI-powered invoice data extraction.
- [x] Add duplicate invoice detection.
- [x] GSTIN checksum and GST arithmetic validation.
- [x] Implement invoice-to-purchase-order matching.
- [x] GSTR-2B reconciliation.
- [ ] Add testing and production deployment support.

## 🤝 Contributing

Contributions, suggestions, and feedback are welcome.

1. Fork the repository.
2. Create a feature branch.
3. Implement and test your changes.
4. Submit a pull request.

## 📌 Project Status

**Status:** In Development

LedgerAI aims to make invoice workflows more organized and efficient through a centralized invoice management platform.

## 👨‍💻 Author

**Manender Rathore**

GitHub: [@Manender2716](https://github.com/Manender2716)

---

⭐ If you find this project interesting, consider giving the repository a star!
