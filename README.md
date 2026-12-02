# LedgerAI — AI Invoice Automation

LedgerAI is a web-based invoice management application designed to simplify invoice handling, review workflows, and vendor management. It provides a centralized workspace where users can upload invoices, track their status, and manage invoice-related information.

## 🚀 Features

- **Dashboard:** View invoice statistics and workflow summaries.
- **Payment Due Tracking:** The dashboard shows unpaid invoices that are overdue, due in the next 7 days, or due later, with totals. Invoices are listed most urgent first, and those still awaiting approval are flagged so they can be approved before the due date. The invoice list has a Due column and Overdue / Due this week filters. When an invoice has no due date, your default payment terms from Settings (30 days unless changed) are assumed and marked with `*`. Paid invoices show whether they were paid on time or late.
- **Sign-in and Sign-out:**
  - **Sign in:** "Keep me signed in" keeps you signed in for 7 days, renewed while you use the app. Untick it on a shared computer to be signed out when the browser closes.
  - **Sign out:** use the account menu (top right) or the sidebar. "Sign out of all devices" signs out everywhere, including this browser.
  - **Session ends while you're working:** the app returns you to the sign-in screen with a message and your email filled in. After signing in, you're back on the page you were on.
  - **Several tabs:** signing in or out in one tab updates the others.
  - **Devices:** Settings → Account lists every device you're signed in on, so you can sign out any one of them.
  - **Activity log:** sign-ins, sign-outs and failed sign-in attempts are recorded.
- **Invoice Management:** Upload and view invoices.
- **AI Invoice Extraction:** Upload a PDF or photo and AI (Google Gemini on the free tier, or Anthropic Claude) reads the vendor, GSTIN, invoice number, dates, PO, subtotal, GST and total. Hard-to-read fields are highlighted so a person confirms them before saving.
- **Automatic Validation:** Every invoice is checked on the server when it is saved:
  - GSTIN format, state code and check digit (catches typos and fake numbers)
  - subtotal + GST = total, and whether the GST rate matches a standard slab
  - duplicates, by invoice number + vendor (ignoring formatting differences) and by identical file
  - date consistency
  - **purchase order matching**: the PO must exist in your register, be open, belong to the same vendor (by name or GSTIN), and have enough balance left. Invoices already billed to it count toward the balance.
  Invoices with a failed check are marked **Exception**.
- **Review Queue:** The Review page lists every invoice waiting for a decision (Pending Review or Exception), most urgent first: overdue, then soonest due. Filter by failed checks, overdue or due this week, and search by vendor, invoice number, GSTIN or PO.
- **Invoice Review:** View the document next to its extracted fields and check results, then Approve, Reject, Reopen or Mark as paid. Decisions are saved.
- **Edit and Delete Invoices:** Correct any field on an invoice and every check runs again. Editing an approved invoice withdraws the approval, so it has to be approved again. You can delete a mistaken upload, with an optional reason. Paid invoices are locked: they can't be edited or deleted.
- **Notes and Audit Trail:** Each invoice has a "Notes & history" timeline. It records the upload, every edit (old → new value), each approval, rejection or payment, any automatic re-check that changed its status, and your notes. Settings → Activity log shows the whole account, including deletions, settings changes, PO and GSTR-2B imports, and password changes. Entries can't be edited or removed.
- **Search and Alerts:** The top-bar search finds invoices by number, vendor, GSTIN or PO. Use the arrow keys and Enter, or show every match on the Invoices page. The bell counts overdue invoices and exceptions, and links to what's overdue, due this week, waiting for approval or failing checks.
- **Your Data:** Settings → Account → Download my data exports everything as one JSON file (no passwords).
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

> **Note:** Not built yet: email reminders, Tally/Excel accounting export, team roles, and TDS deduction.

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
├── server.mjs            # API server (Express + SQLite)
├── extract.mjs           # AI extraction (Gemini / Claude)
├── passwords.mjs         # password hashing shared with scripts
├── scripts/
│   └── reset-password.mjs
├── tests/                # npm test (unit + API tests)
├── samples/              # sample PO CSV and GSTR-2B files
├── Dockerfile
├── package.json
├── index.html
└── src/
    ├── App.jsx
    ├── main.jsx
    ├── components/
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

The server listens on `127.0.0.1` only. Set `HOST=0.0.0.0` to accept connections from other machines; in that case, put it behind HTTPS, since session cookies are marked `Secure` in production.

### 6. Run the Tests

```bash
npm test
```

This runs the unit tests (validation, due dates, reports, GSTR-2B) and API tests. The API tests start the real server on a temporary database, so your data isn't touched.

### 7. Run with Docker

```bash
docker build -t ledgerai .
docker run -d --name ledgerai -p 8080:8080 -v ledgerai-data:/data \
  -e GEMINI_API_KEY=your-key ledgerai
```

Open http://localhost:8080. Your data lives in the `ledgerai-data` volume, so it survives restarts and upgrades. The AI key is optional.

### 8. Deploy on Render

LedgerAI keeps its SQLite database and uploaded invoices on disk, so it needs a host with a persistent disk.

1. Push the repository to GitHub.
2. In Render, choose **New → Blueprint** and pick the repository. `render.yaml` sets up a Node web service with a 1 GB disk at `/var/data`.
3. When asked, enter `GEMINI_API_KEY` or `ANTHROPIC_API_KEY` (optional; leave blank to type invoice details by hand).
4. Open the `onrender.com` URL once the deploy finishes and create your account.

Notes:
- A persistent disk needs a paid instance. On the free plan, remove the `disk` block from `render.yaml`. The app then works, but every account and invoice is erased whenever the service restarts or redeploys, so only use it for a demo.
- `TRUST_PROXY=1` makes rate limits use each visitor's IP address instead of Render's proxy. Don't set it when the server is reached directly.
- To reset a password, open the service's **Shell** tab and run `npm run reset-password -- you@company.com`.

**Vercel is not supported.** Vercel runs code as short-lived serverless functions with no lasting disk, so the database and uploads would disappear between requests. Its request size limit (4.5 MB) is also below the 10 MB upload limit.

### Forgotten Passwords

There's no email reset. Whoever runs the server can reset a password:

```bash
npm run reset-password -- someone@company.com
# with Docker:
docker exec ledgerai npm run reset-password -- someone@company.com
```

This prints a temporary password, signs that user out everywhere, and records the reset in their activity log. They should sign in and change it in Settings → Account.

### Backups

All data is in the data folder (`data/` by default, `/data` in Docker): `ledgerai.sqlite` plus `uploads/` for the invoice files. To back up while the server is running:

```bash
sqlite3 data/ledgerai.sqlite ".backup 'ledgerai-backup.sqlite'"
cp -r data/uploads ledgerai-uploads-backup
```

Each user can also download their own data from Settings → Account.

## 🔌 API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/register` | Register a new user |
| POST | `/api/auth/login` | Sign in (`remember: false` for a browser-session sign-in) |
| GET | `/api/auth/me` | Check the current session |
| POST | `/api/auth/logout` | Sign out this browser (always succeeds) |
| POST | `/api/auth/logout-all` | Sign out every device, including this one |
| GET | `/api/auth/sessions` | Devices signed in to this account |
| DELETE | `/api/auth/sessions/:sessionId` | Sign out one other device |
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
| PATCH | `/api/invoices/:invoiceId` | Edit an invoice's fields; re-runs checks |
| DELETE | `/api/invoices/:invoiceId` | Delete an invoice (not paid ones); optional `reason` |
| POST | `/api/invoices/:invoiceId/notes` | Add a note |
| GET | `/api/invoices/:invoiceId/events` | An invoice's notes and history |
| GET | `/api/activity` | Account activity log, newest first (`?limit=`, max 1000) |
| GET | `/api/export` | Download all your data as JSON |

Invoice endpoints require authentication.

## 📄 Supported Invoice Files

- PDF
- PNG
- JPG/JPEG

**Maximum file size:** 10 MB

## 🔐 Security

- Passwords are hashed with scrypt and a per-user salt. Login takes the same time whether or not the email exists.
- Sessions use HTTP-only, SameSite cookies, marked `Secure` in production. Only a hash of each session token is stored, so a copy of the database can't be used to sign in.
- A remembered session lasts 7 days from your last use. Without "Keep me signed in", the cookie ends with the browser, and the server drops the session after 12 hours at most.
- Signing in replaces the browser's previous session. Changing your password signs out your other devices.
- Failed sign-in attempts appear in the account's activity log.
- Requests that change data from another website are blocked.
- Logins, sign-ups, password changes and AI extraction are rate-limited. Sign-ups are capped at 10 per network per hour; change this with `LEDGERAI_REGISTER_LIMIT`.
- Uploads are checked by their file contents, not just the extension.
- CSV exports are protected against spreadsheet formula injection.
- Every change to an invoice is recorded in an audit trail that can't be edited.
- Each user sees only their own data.

Not included yet: HTTPS (put the server behind a reverse proxy such as Caddy or nginx), email-based password reset, two-factor login, and team roles.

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
- [x] Edit, delete, notes and audit trail.
- [x] Search and alerts.
- [x] Automated tests, Docker, data export and password reset.
- [ ] Teams and roles.
- [ ] Email reminders.

## 🤝 Contributing

Contributions, suggestions, and feedback are welcome.

1. Fork the repository.
2. Create a feature branch.
3. Implement and test your changes.
4. Submit a pull request.

## 📌 Project Status

**Status:** Working and self-hostable (see Docker above); new features are still being added.

LedgerAI aims to make invoice workflows more organized and efficient through a centralized invoice management platform.

## 👨‍💻 Author

**Manender Rathore**

GitHub: [@Manender2716](https://github.com/Manender2716)

---

⭐ If you find this project interesting, consider giving the repository a star!
