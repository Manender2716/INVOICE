// End-to-end API tests: starts the real server on a throwaway database.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = mkdtempSync(path.join(tmpdir(), "ledgerai-test-"));
const port = 20000 + Math.floor(Math.random() * 20000);
const base = `http://127.0.0.1:${port}`;
const env = { ...process.env, NODE_ENV: "production", PORT: String(port), LEDGERAI_DATA_DIR: dataDir, ANTHROPIC_API_KEY: "", GEMINI_API_KEY: "", HOST: "127.0.0.1", LEDGERAI_REGISTER_LIMIT: "200" };
let server;

before(async () => {
  server = spawn(process.execPath, ["server.mjs"], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
  let output = "";
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Server didn't start:\n${output}`)), 15000);
    const onData = (chunk) => {
      output += chunk;
      if (output.includes("LedgerAI running")) { clearTimeout(timer); resolve(); }
    };
    server.stdout.on("data", onData);
    server.stderr.on("data", onData);
    server.on("exit", (code) => reject(new Error(`Server exited (${code}):\n${output}`)));
  });
});
after(() => {
  server?.kill();
  rmSync(dataDir, { recursive: true, force: true });
});

// A tiny client with its own cookie, like one browser.
function client() {
  let cookie = "";
  return async (url, { method = "GET", json, form, headers = {} } = {}) => {
    const init = { method, headers: { ...headers, ...(cookie ? { cookie } : {}) } };
    if (json !== undefined) { init.headers["content-type"] = "application/json"; init.body = JSON.stringify(json); }
    if (form) {
      init.body = new FormData();
      for (const [key, value] of Object.entries(form)) Array.isArray(value) ? init.body.append(key, value[0], value[1]) : init.body.append(key, value);
    }
    const response = await fetch(base + url, init);
    const setCookie = response.headers.get("set-cookie");
    if (setCookie) cookie = setCookie.split(";")[0];
    const text = await response.text();
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch { body = text; }
    return { status: response.status, body, setCookie: setCookie || "" };
  };
}
let pdfCounter = 0;
const pdf = () => [new Blob([`%PDF-1.4\n% test ${pdfCounter += 1}\n`], { type: "application/pdf" }), `invoice-${pdfCounter}.pdf`];
const SUPPLIER = "29AADCS5678K1ZM";
const invoiceForm = (overrides = {}) => ({
  invoice: pdf(), vendor: "Sahyadri Packaging LLP", invoiceNumber: `SP-${100 + pdfCounter}`, gstin: SUPPLIER,
  invoiceDate: "2026-11-08", subtotal: "20000", gst: "2400", amount: "22400", ...overrides,
});
const signUp = async (api, email) => {
  const result = await api("/api/auth/register", { method: "POST", json: { email, password: "password1234" } });
  assert.equal(result.status, 201, JSON.stringify(result.body));
};

describe("accounts", () => {
  it("registers, signs in and rejects a wrong password", async () => {
    const api = client();
    await signUp(api, "owner@example.com");
    assert.equal((await api("/api/auth/me")).body.user.email, "owner@example.com");
    const wrong = await client()("/api/auth/login", { method: "POST", json: { email: "owner@example.com", password: "nope-nope-nope" } });
    assert.equal(wrong.status, 401);
  });

  it("resets a password with the admin script and signs out every session", async () => {
    const api = client();
    await signUp(api, "forgetful@example.com");
    const run = spawnSync(process.execPath, ["scripts/reset-password.mjs", "forgetful@example.com"], { cwd: root, env, encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr);
    const temporary = run.stdout.match(/Temporary password: (\S+)/)[1];
    assert.equal((await api("/api/settings")).status, 401, "old session signed out");
    const fresh = client();
    assert.equal((await fresh("/api/auth/login", { method: "POST", json: { email: "forgetful@example.com", password: temporary } })).status, 200);
    const log = await fresh("/api/activity");
    assert.ok(log.body.events.some((event) => event.message.includes("reset by the server administrator")));
    const missing = spawnSync(process.execPath, ["scripts/reset-password.mjs", "nobody@example.com"], { cwd: root, env, encoding: "utf8" });
    assert.equal(missing.status, 1);
  });
});

describe("invoices: edit, delete, notes, audit trail", () => {
  const api = client();
  const other = client();
  let invoice;
  before(async () => {
    await signUp(api, "ap@example.com");
    await signUp(other, "someone-else@example.com");
    const created = await api("/api/invoices", { method: "POST", form: invoiceForm({ amount: "22500" }) });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    invoice = created.body.invoice;
  });

  it("records the upload", async () => {
    assert.equal(invoice.status, "Exception", "₹100 arithmetic error");
    const { body } = await api(`/api/invoices/${invoice.id}/events`);
    assert.equal(body.events[0].kind, "uploaded");
    assert.equal(body.events[0].actor, "ap@example.com");
  });

  it("edits fields, re-runs the checks and logs what changed", async () => {
    const fields = { vendor: invoice.vendor, invoiceNumber: invoice.invoiceNumber, gstin: invoice.gstin, poNumber: "",
      invoiceDate: invoice.invoiceDate, dueDate: "", subtotal: 20000, gst: 2400, amount: 22400 };
    const edited = await api(`/api/invoices/${invoice.id}`, { method: "PATCH", json: fields });
    assert.equal(edited.status, 200, JSON.stringify(edited.body));
    assert.equal(edited.body.invoice.status, "Pending Review");
    assert.equal(edited.body.invoice.checks.find((check) => check.id === "math").status, "pass");
    const { body } = await api(`/api/invoices/${invoice.id}/events`);
    const event = body.events.find((entry) => entry.kind === "edited");
    assert.deepEqual(event.details, ["Total: ₹22,500 → ₹22,400"]);
    invoice = edited.body.invoice;
  });

  it("ignores an edit that changes nothing", async () => {
    const before = (await api(`/api/invoices/${invoice.id}/events`)).body.events.length;
    await api(`/api/invoices/${invoice.id}`, { method: "PATCH", json: { vendor: invoice.vendor, invoiceNumber: invoice.invoiceNumber,
      gstin: invoice.gstin, poNumber: "", invoiceDate: invoice.invoiceDate, dueDate: "", subtotal: 20000, gst: 2400, amount: 22400 } });
    assert.equal((await api(`/api/invoices/${invoice.id}/events`)).body.events.length, before);
  });

  it("rejects invalid edits", async () => {
    const bad = await api(`/api/invoices/${invoice.id}`, { method: "PATCH", json: { vendor: "", invoiceNumber: "X", amount: 1 } });
    assert.equal(bad.status, 400);
    const negative = await api(`/api/invoices/${invoice.id}`, { method: "PATCH", json: { vendor: "V", invoiceNumber: "X", amount: -5 } });
    assert.equal(negative.status, 400);
  });

  it("withdraws approval when an approved invoice is edited", async () => {
    await api(`/api/invoices/${invoice.id}/status`, { method: "PATCH", json: { status: "Approved" } });
    const edited = await api(`/api/invoices/${invoice.id}`, { method: "PATCH", json: { vendor: invoice.vendor, invoiceNumber: invoice.invoiceNumber,
      gstin: invoice.gstin, poNumber: "PO-9", invoiceDate: invoice.invoiceDate, dueDate: "", subtotal: 20000, gst: 2400, amount: 22400 } });
    assert.equal(edited.body.invoice.status, "Pending Review");
    const events = (await api(`/api/invoices/${invoice.id}/events`)).body.events;
    assert.match(events.at(-1).message, /approval withdrawn/);
  });

  it("adds notes and keeps other users out", async () => {
    const added = await api(`/api/invoices/${invoice.id}/notes`, { method: "POST", json: { text: "Supplier confirmed the PO by email." } });
    assert.equal(added.status, 201);
    assert.equal(added.body.events.at(-1).message, "Supplier confirmed the PO by email.");
    assert.equal((await api(`/api/invoices/${invoice.id}/notes`, { method: "POST", json: { text: "   " } })).status, 400);
    assert.equal((await other(`/api/invoices/${invoice.id}/notes`, { method: "POST", json: { text: "hi" } })).status, 404);
    assert.deepEqual((await other(`/api/invoices/${invoice.id}/events`)).body.events, []);
    assert.equal((await other(`/api/invoices/${invoice.id}`, { method: "PATCH", json: { vendor: "x", invoiceNumber: "y", amount: 1 } })).status, 404);
    assert.equal((await other(`/api/invoices/${invoice.id}`, { method: "DELETE", json: {} })).status, 404);
  });

  it("locks paid invoices", async () => {
    await api(`/api/invoices/${invoice.id}/status`, { method: "PATCH", json: { status: "Approved" } });
    await api(`/api/invoices/${invoice.id}/status`, { method: "PATCH", json: { status: "Paid" } });
    assert.equal((await api(`/api/invoices/${invoice.id}`, { method: "PATCH", json: { vendor: "x", invoiceNumber: "y", amount: 1 } })).status, 409);
    assert.equal((await api(`/api/invoices/${invoice.id}`, { method: "DELETE", json: {} })).status, 409);
  });

  it("deletes a mistaken upload, re-checks the others, and keeps the record in the log", async () => {
    const first = (await api("/api/invoices", { method: "POST", form: invoiceForm({ invoiceNumber: "DUP-1" }) })).body.invoice;
    const second = (await api("/api/invoices", { method: "POST", form: invoiceForm({ invoiceNumber: "DUP-1" }) })).body.invoice;
    assert.equal(second.checks.find((check) => check.id === "duplicate").status, "fail");
    const deleted = await api(`/api/invoices/${first.id}`, { method: "DELETE", json: { reason: "Uploaded twice" } });
    assert.equal(deleted.status, 204);
    const list = (await api("/api/invoices")).body.invoices;
    assert.equal(list.some((entry) => entry.id === first.id), false);
    const survivor = list.find((entry) => entry.id === second.id);
    assert.equal(survivor.checks.find((check) => check.id === "duplicate").status, "pass", "duplicate cleared by re-check");
    const trail = (await api(`/api/invoices/${first.id}/events`)).body.events;
    assert.equal(trail.at(-1).kind, "deleted");
    assert.deepEqual(trail.at(-1).details, ["Reason: Uploaded twice"]);
    const recheck = (await api(`/api/invoices/${second.id}/events`)).body.events.find((event) => event.kind === "recheck");
    assert.match(recheck.message, /Exception → Pending Review/);
    assert.equal((await api(`/api/uploads/${first.id}`)).status, 404, "file removed");
  });

  it("logs settings changes in the activity log", async () => {
    await api("/api/settings", { method: "PUT", json: { companyName: "Acme", companyGstin: "", paymentTermsDays: 45, requireCleanApproval: false, highValueThreshold: 0 } });
    const events = (await api("/api/activity")).body.events;
    const settings = events.find((event) => event.kind === "settings");
    assert.ok(settings.details.includes("Payment terms (days): 30 → 45"));
    assert.equal(events[0].createdAt >= events.at(-1).createdAt, true, "newest first");
  });

  it("exports everything without secrets", async () => {
    const result = await api("/api/export");
    assert.equal(result.status, 200);
    assert.equal(result.body.format, "ledgerai-export-v1");
    assert.equal(result.body.settings.companyName, "Acme");
    assert.ok(result.body.invoices.length >= 2);
    assert.ok(result.body.auditTrail.length >= 5);
    const text = JSON.stringify(result.body);
    assert.equal(/password|file_path|filePath|salt/i.test(text), false);
  });
});

describe("protection", () => {
  it("needs a session", async () => {
    for (const url of ["/api/invoices", "/api/activity", "/api/export", "/api/gstr2b"]) {
      assert.equal((await client()(url)).status, 401, url);
    }
  });
  it("blocks cross-site writes", async () => {
    const api = client();
    await signUp(api, "csrf@example.com");
    const result = await api("/api/settings", { method: "PUT", headers: { origin: "https://evil.example" },
      json: { companyName: "x", companyGstin: "", paymentTermsDays: 30, requireCleanApproval: false, highValueThreshold: 0 } });
    assert.equal(result.status, 403);
  });
});

describe("GSTR-2B import", () => {
  it("imports the sample and replaces a month on re-import", async () => {
    const api = client();
    await signUp(api, "tax@example.com");
    const { readFileSync } = await import("node:fs");
    const file = () => [new Blob([readFileSync(path.join(root, "samples/gstr2b_sample.json"))], { type: "application/json" }), "2b.json"];
    const first = await api("/api/gstr2b", { method: "POST", form: { file: file() } });
    assert.equal(first.status, 201, JSON.stringify(first.body));
    assert.equal(first.body.imported, 5);
    const again = await api("/api/gstr2b", { method: "POST", form: { file: file() } });
    assert.equal(again.body.replaced, true);
    assert.equal(again.body.entries.length, 5);
  });
});

describe("sign-in sessions", () => {
  const login = (api, email, remember, headers = {}) =>
    api("/api/auth/login", { method: "POST", json: { email, password: "password1234", remember }, headers });
  const chrome = { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36" };
  const firefox = { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0" };

  it("keeps you signed in for 7 days, or only until the browser closes", async () => {
    const api = client();
    await signUp(api, "remember@example.com");
    const kept = await login(client(), "remember@example.com", true);
    assert.match(kept.setCookie, /Max-Age=604800/);
    const session = await login(client(), "remember@example.com", false);
    assert.equal(/Max-Age/.test(session.setCookie), false, "browser-session cookie");
    assert.match(session.setCookie, /HttpOnly/);
  });

  it("lists devices, signs one out remotely, and never lets you remove someone else's", async () => {
    const laptop = client();
    const phone = client();
    await signUp(laptop, "devices@example.com");
    await login(laptop, "devices@example.com", true, chrome); // signing in again replaces this browser's session
    await login(phone, "devices@example.com", false, firefox);
    const { body } = await laptop("/api/auth/sessions");
    assert.equal(body.sessions.length, 2, "re-login didn't leave an orphan session");
    const current = body.sessions.find((session) => session.current);
    const other = body.sessions.find((session) => !session.current);
    assert.equal(current.device, "Chrome on macOS");
    assert.equal(other.device, "Firefox on Windows");
    assert.equal(other.persistent, false);
    assert.match(other.id, /^[0-9a-f]{16}$/);

    assert.equal((await laptop(`/api/auth/sessions/${current.id}`, { method: "DELETE" })).status, 400);
    assert.equal((await laptop("/api/auth/sessions/not-an-id", { method: "DELETE" })).status, 404);
    const stranger = client();
    await signUp(stranger, "stranger@example.com");
    assert.equal((await stranger(`/api/auth/sessions/${other.id}`, { method: "DELETE" })).status, 404);

    assert.equal((await laptop(`/api/auth/sessions/${other.id}`, { method: "DELETE" })).status, 204);
    const kicked = await phone("/api/invoices");
    assert.equal(kicked.status, 401);
    assert.equal(kicked.body.code, "SESSION_EXPIRED");
    assert.equal((await laptop("/api/invoices")).status, 200);
  });

  it("signs out of every device at once", async () => {
    const a = client();
    const b = client();
    await signUp(a, "everywhere@example.com");
    await login(b, "everywhere@example.com", true);
    const result = await a("/api/auth/logout-all", { method: "POST" });
    assert.equal(result.status, 204);
    assert.match(result.setCookie, /Max-Age=0/);
    assert.equal((await a("/api/invoices")).status, 401);
    assert.equal((await b("/api/invoices")).status, 401);
  });

  it("signs out cleanly, even when already signed out", async () => {
    const api = client();
    await signUp(api, "bye@example.com");
    const out = await api("/api/auth/logout", { method: "POST" });
    assert.equal(out.status, 204);
    assert.match(out.setCookie, /Max-Age=0/);
    assert.equal((await api("/api/auth/me")).body.user, null);
    assert.equal((await client()("/api/auth/logout", { method: "POST" })).status, 204);
    const fresh = await client()("/api/invoices");
    assert.equal(fresh.body.code, "NOT_SIGNED_IN");
  });

  it("renews remembered sessions in use, and expires idle ones", async () => {
    const api = client();
    await signUp(api, "sliding@example.com");
    const { default: Database } = await import("better-sqlite3");
    const db = new Database(path.join(dataDir, "ledgerai.sqlite"));
    const userId = db.prepare("SELECT id FROM users WHERE email = ?").get("sliding@example.com").id;
    const day = 24 * 60 * 60 * 1000;
    db.prepare("UPDATE sessions SET expires_at = ? WHERE user_id = ?").run(Date.now() + day, userId);
    const renewed = await api("/api/invoices");
    assert.match(renewed.setCookie, /Max-Age=604800/);
    const expiresAt = db.prepare("SELECT expires_at FROM sessions WHERE user_id = ?").get(userId).expires_at;
    assert.ok(expiresAt > Date.now() + 6.9 * day, "pushed back to 7 days");
    assert.equal((await api("/api/invoices")).setCookie, "", "not renewed on every request");

    db.prepare("UPDATE sessions SET expires_at = ? WHERE user_id = ?").run(Date.now() - 1000, userId);
    const expired = await api("/api/invoices");
    assert.equal(expired.status, 401);
    assert.equal(expired.body.code, "SESSION_EXPIRED");
    db.close();
  });

  it("records sign-ins, sign-outs and failed attempts in the activity log", async () => {
    const api = client();
    await signUp(api, "audit-login@example.com");
    await client()("/api/auth/login", { method: "POST", json: { email: "audit-login@example.com", password: "wrong-password-1" }, headers: firefox });
    const other = client();
    await login(other, "audit-login@example.com", true, chrome);
    await other("/api/auth/logout", { method: "POST", headers: chrome });
    const messages = (await api("/api/activity")).body.events.map((event) => event.message);
    assert.ok(messages.includes("Failed sign-in attempt on Firefox on Windows"), messages.join(" | "));
    assert.ok(messages.includes("Signed in on Chrome on macOS"));
    assert.ok(messages.includes("Signed out on Chrome on macOS"));
    assert.ok(messages.some((message) => message.startsWith("Created the account")));
  });

  it("tells you when you last signed in", async () => {
    const api = client();
    await signUp(api, "previous@example.com");
    const first = (await api("/api/auth/me")).body.user.lastLoginAt;
    const again = await login(client(), "previous@example.com", true);
    assert.equal(again.body.user.previousLoginAt, first);
  });
});
