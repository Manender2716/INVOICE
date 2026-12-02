import { randomBytes, randomUUID, timingSafeEqual, createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, unlinkSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import express from "express";
import multer from "multer";
import { passwordHash } from "./passwords.mjs";
import { extractInvoice, extractionAvailable, extractionProvider, ExtractionError } from "./extract.mjs";
import { normalizeInvoiceNumber, normalizeVendor, statusFromChecks, validateGstin, validateInvoice } from "./src/utils/validation.js";
import { MAX_ENTRIES, parseGstr2bCsv, parseGstr2bJson, validPeriod } from "./src/utils/gstr2b.js";

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(process.env.LEDGERAI_DATA_DIR || path.join(rootDir, "data"));
const uploadDir = path.join(dataDir, "uploads");
const databasePath = path.join(dataDir, "ledgerai.sqlite");
const isProduction = process.env.NODE_ENV === "production";
const port = Number(process.env.PORT || 5173);
const sessionCookieName = "ledgerai_session";
// "Keep me signed in": a 7-day session that renews while in use. Otherwise the cookie ends with the browser
// session and the server forgets it after 12 hours at most.
const sessionDurationMs = 7 * 24 * 60 * 60 * 1000;
const shortSessionMs = 12 * 60 * 60 * 1000;
const sessionRenewAfterMs = 24 * 60 * 60 * 1000; // renew a remembered session at most once a day
const lastSeenEveryMs = 5 * 60 * 1000;

mkdirSync(uploadDir, { recursive: true });

const database = new Database(databasePath);
database.pragma("journal_mode = WAL");
database.pragma("foreign_keys = ON");
database.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL,
    last_login_at TEXT NOT NULL,
    sign_in_count INTEGER NOT NULL DEFAULT 1
  );
  CREATE TABLE IF NOT EXISTS sessions (
    id_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS invoices (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    vendor TEXT NOT NULL,
    invoice_number TEXT NOT NULL,
    amount REAL NOT NULL,
    gst REAL NOT NULL DEFAULT 0,
    invoice_date TEXT NOT NULL,
    po_number TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Pending Review',
    file_name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS invoices_user_created_idx ON invoices(user_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions(expires_at);
`);

// Additive migrations for databases created before these columns existed.
const invoiceColumns = new Set(database.prepare("PRAGMA table_info(invoices)").all().map((column) => column.name));
for (const [name, definition] of [
  ["gstin", "TEXT NOT NULL DEFAULT ''"],
  ["subtotal", "REAL"],
  ["due_date", "TEXT NOT NULL DEFAULT ''"],
  ["file_hash", "TEXT NOT NULL DEFAULT ''"],
  ["confidence", "INTEGER NOT NULL DEFAULT 0"],
  ["extracted_by_ai", "INTEGER NOT NULL DEFAULT 0"],
  ["checks", "TEXT NOT NULL DEFAULT '[]'"],
  ["reviewed_at", "TEXT NOT NULL DEFAULT ''"],
  ["paid_at", "TEXT NOT NULL DEFAULT ''"],
]) {
  if (!invoiceColumns.has(name)) database.exec(`ALTER TABLE invoices ADD COLUMN ${name} ${definition}`);
}
const sessionColumns = new Set(database.prepare("PRAGMA table_info(sessions)").all().map((column) => column.name));
for (const [name, definition] of [
  ["created_at", "INTEGER NOT NULL DEFAULT 0"],
  ["last_seen_at", "INTEGER NOT NULL DEFAULT 0"],
  ["user_agent", "TEXT NOT NULL DEFAULT ''"],
  ["persistent", "INTEGER NOT NULL DEFAULT 1"],
]) {
  if (!sessionColumns.has(name)) database.exec(`ALTER TABLE sessions ADD COLUMN ${name} ${definition}`);
}
database.exec(`
  CREATE INDEX IF NOT EXISTS invoices_user_hash_idx ON invoices(user_id, file_hash);
  CREATE TABLE IF NOT EXISTS user_settings (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    company_name TEXT NOT NULL DEFAULT '',
    company_gstin TEXT NOT NULL DEFAULT '',
    payment_terms_days INTEGER NOT NULL DEFAULT 30,
    require_clean_approval INTEGER NOT NULL DEFAULT 0,
    high_value_threshold REAL NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS purchase_orders (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    po_number TEXT NOT NULL,
    po_key TEXT NOT NULL,
    vendor TEXT NOT NULL,
    gstin TEXT NOT NULL DEFAULT '',
    amount REAL NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Open',
    created_at TEXT NOT NULL,
    UNIQUE (user_id, po_key)
  );
  CREATE TABLE IF NOT EXISTS gstr2b_imports (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    period TEXT NOT NULL,
    gstin TEXT NOT NULL DEFAULT '',
    file_name TEXT NOT NULL,
    source TEXT NOT NULL,
    entry_count INTEGER NOT NULL,
    imported_at TEXT NOT NULL,
    UNIQUE (user_id, period)
  );
  CREATE TABLE IF NOT EXISTS gstr2b_entries (
    id TEXT PRIMARY KEY,
    import_id TEXT NOT NULL REFERENCES gstr2b_imports(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    period TEXT NOT NULL,
    supplier_gstin TEXT NOT NULL,
    supplier_name TEXT NOT NULL DEFAULT '',
    invoice_number TEXT NOT NULL,
    invoice_date TEXT NOT NULL DEFAULT '',
    invoice_value REAL NOT NULL DEFAULT 0,
    taxable REAL NOT NULL DEFAULT 0,
    igst REAL NOT NULL DEFAULT 0,
    cgst REAL NOT NULL DEFAULT 0,
    sgst REAL NOT NULL DEFAULT 0,
    cess REAL NOT NULL DEFAULT 0,
    itc_available INTEGER NOT NULL DEFAULT 1,
    reason TEXT NOT NULL DEFAULT '',
    reverse_charge INTEGER NOT NULL DEFAULT 0,
    amended INTEGER NOT NULL DEFAULT 0,
    supplier_filing_date TEXT NOT NULL DEFAULT ''
  );
  CREATE INDEX IF NOT EXISTS gstr2b_entries_user ON gstr2b_entries (user_id, period);
  -- Audit trail. invoice_id is plain text (no foreign key) so history survives an invoice being deleted.
  CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    invoice_id TEXT NOT NULL DEFAULT '',
    kind TEXT NOT NULL,
    message TEXT NOT NULL,
    details TEXT NOT NULL DEFAULT '[]',
    actor TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS events_by_invoice ON events (user_id, invoice_id, created_at);
`);

database.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(Date.now());

const app = express();
app.disable("x-powered-by");
// Behind a hosting proxy (Render, Railway, Nginx…), set TRUST_PROXY=1 so req.ip is the visitor's
// address, not the proxy's. Otherwise every visitor shares one rate-limit bucket.
// Leave it unset when the server is reached directly, or visitors could fake their IP.
const trustProxy = Number.parseInt(process.env.TRUST_PROXY, 10);
if (trustProxy > 0) app.set("trust proxy", trustProxy);
app.use(express.json({ limit: "1mb" }));
app.use((req, _res, next) => {
  req.body ??= {}; // Express 5 leaves body undefined when no parser ran
  next();
});

// Security headers. frame-ancestors/X-Frame-Options stop other sites embedding the app (clickjacking).
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Content-Security-Policy", "frame-ancestors 'self'; base-uri 'self'; object-src 'none'");
  res.setHeader("Referrer-Policy", "same-origin");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  if (isProduction) res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  next();
});

// Reject state-changing API calls sent by another website (CSRF defence in depth on top of SameSite cookies).
app.use("/api", (req, res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const origin = req.headers.origin;
  if (origin) {
    let originHost = "";
    try { originHost = new URL(origin).host; } catch { /* malformed origin */ }
    if (originHost !== req.headers.host) return res.status(403).json({ error: "Cross-site request blocked." });
  }
  next();
});

// Small in-memory fixed-window rate limiter (single-process deployment).
const rateBuckets = new Map();
function rateLimit({ windowMs, max, key, message }) {
  return (req, res, next) => {
    const id = `${windowMs}:${max}:${key(req)}`;
    const now = Date.now();
    let bucket = rateBuckets.get(id);
    if (!bucket || bucket.resetAt <= now) bucket = { count: 0, resetAt: now + windowMs };
    bucket.count += 1;
    rateBuckets.set(id, bucket);
    if (bucket.count > max) {
      res.setHeader("Retry-After", Math.ceil((bucket.resetAt - now) / 1000));
      return res.status(429).json({ error: message });
    }
    next();
  };
}
setInterval(() => {
  const now = Date.now();
  for (const [id, bucket] of rateBuckets) if (bucket.resetAt <= now) rateBuckets.delete(id);
}, 10 * 60 * 1000).unref();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 10,
  key: (req) => `login:${req.ip}:${String(req.body.email || "").trim().toLowerCase()}`,
  message: "Too many sign-in attempts. Try again in 15 minutes.",
});
const loginIpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 50, key: (req) => `login-ip:${req.ip}`,
  message: "Too many sign-in attempts. Try again in 15 minutes.",
});
// Sign-ups per network per hour. Override with LEDGERAI_REGISTER_LIMIT (the test suite raises it).
const registerLimit = Math.max(1, Number.parseInt(process.env.LEDGERAI_REGISTER_LIMIT, 10) || 10);
const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, max: registerLimit, key: (req) => `register:${req.ip}`,
  message: "Too many accounts created from this network. Try again later.",
});
// AI calls cost money (or free-tier quota), so cap them per user.
const extractLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, max: 30, key: (req) => `extract:${req.user.id}`,
  message: "AI extraction limit reached (30 per hour). Enter the fields manually or try later.",
});

// Hashed for unknown emails so a failed login takes the same time either way (no account enumeration by timing).
const dummySalt = randomBytes(16).toString("hex");
const dummyHash = passwordHash(randomBytes(16).toString("hex"), dummySalt);
const sessionHash = (sessionId) => createHash("sha256").update(sessionId).digest("hex");
const sessionIdFromRequest = (req) => {
  const cookie = req.headers.cookie?.split(";").map((part) => part.trim())
    .find((part) => part.startsWith(`${sessionCookieName}=`));
  return cookie ? cookie.slice(sessionCookieName.length + 1) : null;
};

const publicUser = (user) => ({
  email: user.email,
  createdAt: user.created_at,
  lastLoginAt: user.last_login_at,
  signInCount: user.sign_in_count,
});

// maxAgeSeconds = null makes a browser-session cookie (deleted when the browser closes).
function setSessionCookie(res, sessionId, maxAgeSeconds) {
  const secure = isProduction ? "; Secure" : "";
  const maxAge = maxAgeSeconds === null ? "" : `; Max-Age=${maxAgeSeconds}`;
  res.setHeader("Set-Cookie", `${sessionCookieName}=${sessionId}; HttpOnly; Path=/; SameSite=Lax${maxAge}${secure}`);
}

// A short public id for a session, so the browser can name one to sign out without ever seeing its secret.
const sessionPublicId = (idHash) => idHash.slice(0, 16);

// "Chrome on macOS" from a user-agent string, for the devices list and the activity log.
function describeDevice(userAgent = "") {
  const browser = /Edg\//.test(userAgent) ? "Edge" : /OPR\/|Opera/.test(userAgent) ? "Opera" : /Firefox\//.test(userAgent) ? "Firefox"
    : /Chrome\//.test(userAgent) ? "Chrome" : /Safari\//.test(userAgent) ? "Safari" : /curl|node|undici/i.test(userAgent) ? "Script" : "Browser";
  const system = /iPhone|iPad/.test(userAgent) ? "iOS" : /Android/.test(userAgent) ? "Android" : /Mac OS X|Macintosh/.test(userAgent) ? "macOS"
    : /Windows/.test(userAgent) ? "Windows" : /Linux/.test(userAgent) ? "Linux" : "";
  return system ? `${browser} on ${system}` : browser;
}

function issueSession(req, res, user, { persistent = true } = {}) {
  // End whatever session this browser already had, so signing in never leaves an orphan behind.
  const previous = sessionIdFromRequest(req);
  if (previous) database.prepare("DELETE FROM sessions WHERE id_hash = ?").run(sessionHash(previous));
  const sessionId = randomBytes(32).toString("base64url");
  const now = Date.now();
  database.prepare(`INSERT INTO sessions (id_hash, user_id, expires_at, created_at, last_seen_at, user_agent, persistent)
    VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(sessionHash(sessionId), user.id, now + (persistent ? sessionDurationMs : shortSessionMs), now, now,
      String(req.headers["user-agent"] || "").slice(0, 300), persistent ? 1 : 0);
  setSessionCookie(res, sessionId, persistent ? sessionDurationMs / 1000 : null);
  return publicUser(user);
}

function requireUser(req, res, next) {
  const sessionId = sessionIdFromRequest(req);
  if (!sessionId) return res.status(401).json({ error: "Please sign in to continue.", code: "NOT_SIGNED_IN" });

  const now = Date.now();
  const session = database.prepare(`
    SELECT users.*, sessions.id_hash, sessions.expires_at, sessions.last_seen_at, sessions.persistent
    FROM sessions JOIN users ON users.id = sessions.user_id
    WHERE sessions.id_hash = ? AND sessions.expires_at > ?
  `).get(sessionHash(sessionId), now);

  if (!session) {
    setSessionCookie(res, "", 0);
    return res.status(401).json({ error: "Your session has expired. Please sign in again.", code: "SESSION_EXPIRED" });
  }
  // Remembered sessions slide: in daily use you stay signed in; after 7 idle days you're signed out.
  if (session.persistent && session.expires_at - now < sessionDurationMs - sessionRenewAfterMs) {
    database.prepare("UPDATE sessions SET expires_at = ?, last_seen_at = ? WHERE id_hash = ?").run(now + sessionDurationMs, now, session.id_hash);
    setSessionCookie(res, sessionId, sessionDurationMs / 1000);
  } else if (now - session.last_seen_at > lastSeenEveryMs) {
    database.prepare("UPDATE sessions SET last_seen_at = ? WHERE id_hash = ?").run(now, session.id_hash);
  }
  req.user = session;
  req.sessionIdHash = session.id_hash;
  next();
}

app.post("/api/auth/register", registerLimiter, (req, res) => {
  const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = typeof req.body.password === "string" ? req.body.password : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: "Enter a valid work email." });
  if (password.length < 10 || password.length > 256) return res.status(400).json({ error: "Password must be between 10 and 256 characters." });
  if (database.prepare("SELECT 1 FROM users WHERE email = ?").get(email)) {
    return res.status(409).json({ error: "An account with this email already exists. Sign in instead." });
  }

  const now = new Date().toISOString();
  const salt = randomBytes(16).toString("hex");
  const user = { id: randomUUID(), email, created_at: now, last_login_at: now, sign_in_count: 1 };
  try {
    database.prepare(`INSERT INTO users (id, email, password_salt, password_hash, created_at, last_login_at)
      VALUES (?, ?, ?, ?, ?, ?)`)
      .run(user.id, email, salt, passwordHash(password, salt), now, now);
  } catch (error) {
    if (error.code === "SQLITE_CONSTRAINT_UNIQUE") return res.status(409).json({ error: "An account with this email already exists." });
    throw error;
  }
  const persistent = req.body.remember !== false;
  const publicProfile = issueSession(req, res, user, { persistent });
  logEvent(user, { kind: "account", message: `Created the account and signed in on ${describeDevice(req.headers["user-agent"])}` });
  res.status(201).json({ user: publicProfile });
});

app.post("/api/auth/login", loginIpLimiter, loginLimiter, (req, res) => {
  const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = typeof req.body.password === "string" ? req.body.password : "";
  const user = database.prepare("SELECT * FROM users WHERE email = ?").get(email);
  if (password.length > 256) return res.status(401).json({ error: "Email or password is incorrect." });

  const actualHash = Buffer.from(passwordHash(password, user?.password_salt ?? dummySalt), "hex");
  const expectedHash = Buffer.from(user?.password_hash ?? dummyHash, "hex");
  if (!timingSafeEqual(actualHash, expectedHash) || !user) {
    // Visible to the account owner in their activity log (rate limiting caps how many can pile up).
    if (user) logEvent(user, { kind: "account", message: `Failed sign-in attempt on ${describeDevice(req.headers["user-agent"])}` });
    return res.status(401).json({ error: "Email or password is incorrect." });
  }

  const now = new Date().toISOString();
  database.prepare("UPDATE users SET last_login_at = ?, sign_in_count = sign_in_count + 1 WHERE id = ?").run(now, user.id);
  const updatedUser = database.prepare("SELECT * FROM users WHERE id = ?").get(user.id);
  const persistent = req.body.remember !== false;
  const publicProfile = { ...issueSession(req, res, updatedUser, { persistent }), previousLoginAt: user.last_login_at };
  logEvent(updatedUser, {
    kind: "account",
    message: `Signed in on ${describeDevice(req.headers["user-agent"])}`,
    details: [persistent ? "Kept signed in for 7 days" : "Signed in until the browser closes"],
  });
  res.json({ user: publicProfile });
});

app.get("/api/auth/me", (req, res) => {
  if (!sessionIdFromRequest(req)) return res.json({ user: null });
  requireUser(req, res, () => res.json({ user: publicUser(req.user) }));
});

const passwordChangeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 5, key: (req) => `password:${req.user.id}`,
  message: "Too many password attempts. Try again in 15 minutes.",
});

// Change password: verify the current one, then sign out every other session.
app.post("/api/auth/password", requireUser, passwordChangeLimiter, (req, res) => {
  const currentPassword = typeof req.body.currentPassword === "string" ? req.body.currentPassword : "";
  const newPassword = typeof req.body.newPassword === "string" ? req.body.newPassword : "";
  const expected = Buffer.from(req.user.password_hash, "hex");
  const actual = Buffer.from(passwordHash(currentPassword.slice(0, 256), req.user.password_salt), "hex");
  if (!timingSafeEqual(actual, expected)) return res.status(400).json({ error: "Current password is incorrect." });
  if (newPassword.length < 10 || newPassword.length > 256) return res.status(400).json({ error: "New password must be between 10 and 256 characters." });
  if (newPassword === currentPassword) return res.status(400).json({ error: "New password must be different from the current one." });

  const salt = randomBytes(16).toString("hex");
  database.transaction(() => {
    database.prepare("UPDATE users SET password_salt = ?, password_hash = ? WHERE id = ?").run(salt, passwordHash(newPassword, salt), req.user.id);
    database.prepare("DELETE FROM sessions WHERE user_id = ? AND id_hash != ?").run(req.user.id, req.sessionIdHash);
    logEvent(req.user, { kind: "account", message: "Changed password and signed out other devices" });
  })();
  res.status(204).end();
});

app.post("/api/auth/sessions/revoke-others", requireUser, (req, res) => {
  const result = database.prepare("DELETE FROM sessions WHERE user_id = ? AND id_hash != ?").run(req.user.id, req.sessionIdHash);
  if (result.changes) logEvent(req.user, { kind: "account", message: `Signed out ${result.changes} other device${result.changes === 1 ? "" : "s"}` });
  res.json({ signedOut: result.changes });
});

// Signing out always succeeds and always clears the cookie, even if the session had already expired.
app.post("/api/auth/logout", (req, res) => {
  const sessionId = sessionIdFromRequest(req);
  if (sessionId) {
    const session = database.prepare("SELECT users.id, users.email FROM sessions JOIN users ON users.id = sessions.user_id WHERE sessions.id_hash = ?")
      .get(sessionHash(sessionId));
    database.prepare("DELETE FROM sessions WHERE id_hash = ?").run(sessionHash(sessionId));
    if (session) logEvent(session, { kind: "account", message: `Signed out on ${describeDevice(req.headers["user-agent"])}` });
  }
  setSessionCookie(res, "", 0);
  res.status(204).end();
});

// Sign out of every device, including this one (e.g. after losing a laptop).
app.post("/api/auth/logout-all", requireUser, (req, res) => {
  const result = database.prepare("DELETE FROM sessions WHERE user_id = ?").run(req.user.id);
  logEvent(req.user, { kind: "account", message: `Signed out everywhere (${result.changes} session${result.changes === 1 ? "" : "s"})` });
  setSessionCookie(res, "", 0);
  res.status(204).end();
});

app.get("/api/auth/sessions", requireUser, (req, res) => {
  const rows = database.prepare("SELECT * FROM sessions WHERE user_id = ? AND expires_at > ? ORDER BY last_seen_at DESC")
    .all(req.user.id, Date.now());
  res.json({
    sessions: rows.map((row) => ({
      id: sessionPublicId(row.id_hash),
      current: row.id_hash === req.sessionIdHash,
      device: describeDevice(row.user_agent),
      createdAt: row.created_at ? new Date(row.created_at).toISOString() : null,
      lastSeenAt: row.last_seen_at ? new Date(row.last_seen_at).toISOString() : null,
      expiresAt: new Date(row.expires_at).toISOString(),
      persistent: Boolean(row.persistent),
    })),
  });
});

// Sign out one other device. To end this one, use /api/auth/logout.
app.delete("/api/auth/sessions/:sessionId", requireUser, (req, res) => {
  const publicId = String(req.params.sessionId || "");
  if (!/^[0-9a-f]{16}$/.test(publicId)) return res.status(404).json({ error: "Session not found." });
  if (sessionPublicId(req.sessionIdHash) === publicId) return res.status(400).json({ error: "Use Sign out to end this session." });
  const row = database.prepare("SELECT id_hash, user_agent FROM sessions WHERE user_id = ? AND substr(id_hash, 1, 16) = ?").get(req.user.id, publicId);
  if (!row) return res.status(404).json({ error: "Session not found." });
  database.prepare("DELETE FROM sessions WHERE id_hash = ?").run(row.id_hash);
  logEvent(req.user, { kind: "account", message: `Signed out ${describeDevice(row.user_agent)} remotely` });
  res.status(204).end();
});

const defaultSettings = {
  company_name: "", company_gstin: "", payment_terms_days: 30, require_clean_approval: 0, high_value_threshold: 0, updated_at: "",
};
const getSettings = (userId) =>
  database.prepare("SELECT * FROM user_settings WHERE user_id = ?").get(userId) || defaultSettings;
const settingsToClient = (settings) => ({
  companyName: settings.company_name,
  companyGstin: settings.company_gstin,
  paymentTermsDays: settings.payment_terms_days,
  requireCleanApproval: Boolean(settings.require_clean_approval),
  highValueThreshold: settings.high_value_threshold,
  updatedAt: settings.updated_at,
});
// Settings-driven extras for the shared validation rules.
const validationSettings = (settings) => ({
  companyGstin: settings.company_gstin,
  highValueThreshold: settings.high_value_threshold,
});

// ---------- Audit trail ----------

const rupees = (value) => `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
// actor is recorded separately from user_id so the log stays meaningful once accounts have several members.
function logEvent(user, { invoiceId = "", kind, message, details = [] }) {
  database.prepare("INSERT INTO events (id, user_id, invoice_id, kind, message, details, actor, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .run(randomUUID(), user.id, invoiceId, kind, message, JSON.stringify(details), user.email || "", new Date().toISOString());
}
const eventToClient = (row) => ({
  id: row.id, invoiceId: row.invoice_id, kind: row.kind, message: row.message,
  details: JSON.parse(row.details || "[]"), actor: row.actor, createdAt: row.created_at,
});

const invoiceToClient = (row, settings = defaultSettings) => ({
  termsDays: settings.payment_terms_days,
  id: row.id,
  invoiceNumber: row.invoice_number,
  vendor: row.vendor,
  gstin: row.gstin,
  amount: row.amount,
  subtotal: row.subtotal,
  gst: row.gst,
  invoiceDate: row.invoice_date.slice(0, 10),
  dueDate: row.due_date,
  po: row.po_number,
  status: row.status,
  conf: row.confidence,
  extractedByAi: Boolean(row.extracted_by_ai),
  checks: JSON.parse(row.checks || "[]"),
  reviewedAt: row.reviewed_at,
  paidAt: row.paid_at,
  createdAt: row.created_at,
  fileName: row.file_name,
  fileUrl: `/api/uploads/${row.id}`,
});

app.get("/api/config", (_req, res) => {
  res.json({ aiExtraction: extractionAvailable(), aiProvider: extractionProvider() });
});

app.get("/api/settings", requireUser, (req, res) => {
  const sessions = database.prepare("SELECT COUNT(*) AS count FROM sessions WHERE user_id = ? AND expires_at > ?").get(req.user.id, Date.now()).count;
  res.json({ settings: settingsToClient(getSettings(req.user.id)), activeSessions: sessions });
});

app.put("/api/settings", requireUser, (req, res) => {
  const companyName = text(req.body.companyName, 160);
  const companyGstin = text(req.body.companyGstin, 20).toUpperCase();
  const paymentTermsDays = Number(req.body.paymentTermsDays);
  const highValueThreshold = Number(req.body.highValueThreshold || 0);
  if (companyGstin && !validateGstin(companyGstin).ok) return res.status(400).json({ error: `GSTIN ${companyGstin} is not valid.` });
  if (!Number.isInteger(paymentTermsDays) || paymentTermsDays < 0 || paymentTermsDays > 365) {
    return res.status(400).json({ error: "Payment terms must be a whole number of days between 0 and 365." });
  }
  if (!Number.isFinite(highValueThreshold) || highValueThreshold < 0) return res.status(400).json({ error: "High-value limit must be zero or a positive amount." });

  const before = settingsToClient(getSettings(req.user.id));
  database.prepare(`INSERT INTO user_settings (user_id, company_name, company_gstin, payment_terms_days, require_clean_approval, high_value_threshold, updated_at)
    VALUES (@userId, @companyName, @companyGstin, @paymentTermsDays, @requireCleanApproval, @highValueThreshold, @updatedAt)
    ON CONFLICT (user_id) DO UPDATE SET company_name = excluded.company_name, company_gstin = excluded.company_gstin,
      payment_terms_days = excluded.payment_terms_days, require_clean_approval = excluded.require_clean_approval,
      high_value_threshold = excluded.high_value_threshold, updated_at = excluded.updated_at`)
    .run({
      userId: req.user.id, companyName, companyGstin, paymentTermsDays,
      requireCleanApproval: req.body.requireCleanApproval === true ? 1 : 0,
      highValueThreshold, updatedAt: new Date().toISOString(),
    });
  const after = settingsToClient(getSettings(req.user.id));
  const labels = { companyName: "Company name", companyGstin: "Company GSTIN", paymentTermsDays: "Payment terms (days)",
    requireCleanApproval: "Block approval when a check fails", highValueThreshold: "High-value limit" };
  const changes = Object.keys(labels).filter((key) => before[key] !== after[key])
    .map((key) => `${labels[key]}: ${before[key] === "" ? "—" : before[key]} → ${after[key] === "" ? "—" : after[key]}`);
  if (changes.length) logEvent(req.user, { kind: "settings", message: "Updated settings", details: changes });
  // Your GSTIN and the high-value limit feed the checks, so re-check invoices still awaiting a decision.
  recheckOpenInvoices(req.user.id);
  res.json({ settings: after });
});

app.get("/api/invoices", requireUser, (req, res) => {
  const rows = database.prepare("SELECT * FROM invoices WHERE user_id = ? ORDER BY created_at DESC")
    .all(req.user.id);
  const settings = getSettings(req.user.id);
  res.json({ invoices: rows.map((row) => invoiceToClient(row, settings)) });
});

const allowedFiles = new Map([
  [".pdf", new Set(["application/pdf"])],
  [".png", new Set(["image/png"])],
  [".jpg", new Set(["image/jpeg"])],
  [".jpeg", new Set(["image/jpeg"])],
]);
const fileFilter = (_req, file, callback) => {
  const extension = path.extname(file.originalname).toLowerCase();
  if (!allowedFiles.get(extension)?.has(file.mimetype)) return callback(new Error("Upload a PDF, PNG, or JPG invoice."));
  callback(null, true);
};
const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, callback) => callback(null, uploadDir),
    filename: (_req, file, callback) => callback(null, `${randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter,
});
// The browser-supplied MIME type can be faked, so also check the file's leading bytes.
const fileSignatures = {
  ".pdf": [[0x25, 0x50, 0x44, 0x46, 0x2d]], // %PDF-
  ".png": [[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
  ".jpg": [[0xff, 0xd8, 0xff]],
  ".jpeg": [[0xff, 0xd8, 0xff]],
};
const hasValidSignature = (buffer, originalName) =>
  (fileSignatures[path.extname(originalName).toLowerCase()] || [])
    .some((signature) => signature.every((byte, index) => buffer[index] === byte));
const invalidFileMessage = "This file is not a real PDF, PNG, or JPG.";

// Extraction reads the file in memory and does not keep it.
const extractUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 }, fileFilter });

app.post("/api/invoices/extract", requireUser, extractLimiter, (req, res, next) => {
  extractUpload.single("invoice")(req, res, (error) => error ? next(error) : next());
}, async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Choose an invoice file to read." });
  if (!hasValidSignature(req.file.buffer, req.file.originalname)) return res.status(400).json({ error: invalidFileMessage });
  if (!extractionAvailable()) return res.status(503).json({ error: "AI extraction is not configured on this server. Enter the fields manually." });
  try {
    res.json({ fields: await extractInvoice(req.file.buffer, req.file.mimetype) });
  } catch (error) {
    if (error instanceof ExtractionError) return res.status(error.status).json({ error: error.message });
    throw error;
  }
});

const text = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const optionalAmount = (value) => (value === undefined || value === "" ? null : Number(value));
const isoDate = (value) => (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : "");

// When re-checking an existing invoice, `self` excludes it and limits comparison to invoices uploaded before it.
const FAR_FUTURE = "9999";
function findDuplicates(userId, { vendor, invoiceNumber, fileHash }, self = { id: "", createdAt: FAR_FUTURE }) {
  const duplicates = [];
  const sameFile = database.prepare("SELECT id FROM invoices WHERE user_id = ? AND file_hash = ? AND id != ? AND created_at < ?")
    .get(userId, fileHash, self.id, self.createdAt);
  if (sameFile) duplicates.push({ id: sameFile.id, reason: "Identical file already uploaded" });
  const wantedNumber = normalizeInvoiceNumber(invoiceNumber);
  const wantedVendor = normalizeVendor(vendor);
  const candidates = database.prepare("SELECT id, vendor, invoice_number FROM invoices WHERE user_id = ? AND status != 'Rejected' AND id != ? AND created_at < ?")
    .all(userId, self.id, self.createdAt);
  for (const row of candidates) {
    if (row.id === sameFile?.id) continue;
    if (normalizeInvoiceNumber(row.invoice_number) === wantedNumber && normalizeVendor(row.vendor) === wantedVendor) {
      duplicates.push({ id: row.id, reason: `Invoice ${invoiceNumber} from this vendor already exists` });
    }
  }
  return duplicates;
}

// PO register lookup for matching. `billed` counts earlier, non-rejected invoices on the same PO,
// so the first invoice in gets the balance.
function purchaseOrderLookup(userId, poNumber, self = { id: "", createdAt: FAR_FUTURE }) {
  const registerEmpty = !database.prepare("SELECT 1 FROM purchase_orders WHERE user_id = ? LIMIT 1").get(userId);
  const key = normalizeInvoiceNumber(poNumber);
  if (registerEmpty || !key) return { registerEmpty, po: null, billed: 0 };
  const row = database.prepare("SELECT * FROM purchase_orders WHERE user_id = ? AND po_key = ?").get(userId, key);
  const billed = database.prepare("SELECT po_number, amount FROM invoices WHERE user_id = ? AND status != 'Rejected' AND id != ? AND created_at < ?")
    .all(userId, self.id, self.createdAt)
    .filter((invoice) => normalizeInvoiceNumber(invoice.po_number) === key)
    .reduce((sum, invoice) => sum + invoice.amount, 0);
  const po = row && { poNumber: row.po_number, vendor: row.vendor, gstin: row.gstin, amount: row.amount, status: row.status };
  return { registerEmpty, po: po || null, billed };
}

const rowToFields = (row) => ({
  vendor: row.vendor, invoiceNumber: row.invoice_number, poNumber: row.po_number, gstin: row.gstin,
  invoiceDate: row.invoice_date.slice(0, 10), dueDate: row.due_date, amount: row.amount, gst: row.gst, subtotal: row.subtotal,
});

// Re-run checks on invoices still awaiting a decision, e.g. after a PO is added or another invoice is rejected.
// Approved, Paid and Rejected invoices keep the checks they were decided on.
// `actor` is who triggered the re-check (for the audit trail); defaults to a system entry.
function recheckOpenInvoices(userId, actor = { id: userId, email: "Automatic re-check" }) {
  const rows = database.prepare("SELECT * FROM invoices WHERE user_id = ? AND status IN ('Pending Review', 'Exception') ORDER BY created_at")
    .all(userId);
  const update = database.prepare("UPDATE invoices SET checks = ?, status = ? WHERE id = ?");
  const settings = validationSettings(getSettings(userId));
  database.transaction(() => {
    for (const row of rows) {
      const self = { id: row.id, createdAt: row.created_at };
      const fields = rowToFields(row);
      const checks = validateInvoice(fields, {
        duplicates: findDuplicates(userId, { ...fields, fileHash: row.file_hash }, self),
        po: purchaseOrderLookup(userId, row.po_number, self),
        ...settings,
      });
      const status = statusFromChecks(checks);
      update.run(JSON.stringify(checks), status, row.id);
      if (status !== row.status) {
        const failed = checks.filter((check) => check.status === "fail").map((check) => check.label);
        logEvent(actor, {
          invoiceId: row.id, kind: "recheck",
          message: `Checks re-run automatically: ${row.status} → ${status}`,
          details: failed.length ? [`Failing: ${failed.join(", ")}`] : ["All checks pass"],
        });
      }
    }
  })();
}

app.post("/api/invoices", requireUser, (req, res, next) => {
  upload.single("invoice")(req, res, (error) => error ? next(error) : next());
}, (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Choose an invoice file to upload." });
  try {
    saveInvoice(req, res);
  } catch (error) {
    if (existsSync(req.file.path)) unlinkSync(req.file.path);
    throw error;
  }
});

const fieldLabels = {
  vendor: "Vendor", invoiceNumber: "Invoice number", poNumber: "PO number", gstin: "Supplier GSTIN",
  invoiceDate: "Invoice date", dueDate: "Due date", subtotal: "Subtotal", gst: "GST", amount: "Total",
};
function parseInvoiceFields(body) {
  const fields = {
    vendor: text(body.vendor, 160),
    invoiceNumber: text(body.invoiceNumber, 80),
    poNumber: text(body.poNumber, 80),
    gstin: text(body.gstin, 20).toUpperCase(),
    invoiceDate: isoDate(body.invoiceDate),
    dueDate: isoDate(body.dueDate),
    amount: Number(body.amount),
    gst: Number(body.gst || 0),
    subtotal: optionalAmount(body.subtotal),
  };
  const amountsValid = [fields.amount, fields.gst, fields.subtotal ?? 0].every((value) => Number.isFinite(value) && value >= 0);
  if (!fields.vendor || !fields.invoiceNumber || !amountsValid) {
    return { error: "Enter a vendor, invoice number, and valid non-negative amounts." };
  }
  return { fields };
}

function saveInvoice(req, res) {
  const fileBytes = readFileSync(req.file.path);
  if (!hasValidSignature(fileBytes, req.file.originalname)) {
    unlinkSync(req.file.path);
    return res.status(400).json({ error: invalidFileMessage });
  }
  const { fields, error } = parseInvoiceFields(req.body);
  if (error) {
    unlinkSync(req.file.path);
    return res.status(400).json({ error });
  }

  const fileHash = createHash("sha256").update(fileBytes).digest("hex");
  const checks = validateInvoice(fields, {
    duplicates: findDuplicates(req.user.id, { ...fields, fileHash }),
    po: purchaseOrderLookup(req.user.id, fields.poNumber),
    ...validationSettings(getSettings(req.user.id)),
  });
  const confidence = Number(req.body.confidence);
  const now = new Date().toISOString();
  const invoice = {
    id: `INV-${randomUUID().slice(0, 8).toUpperCase()}`,
    userId: req.user.id,
    ...fields,
    invoiceDate: fields.invoiceDate || now.slice(0, 10),
    status: statusFromChecks(checks),
    fileName: path.basename(req.file.originalname).slice(0, 180),
    filePath: req.file.path,
    fileHash,
    confidence: Number.isFinite(confidence) ? Math.max(0, Math.min(100, Math.round(confidence))) : 0,
    extractedByAi: req.body.extractedByAi === "true" ? 1 : 0,
    checks: JSON.stringify(checks),
    createdAt: now,
  };
  database.prepare(`INSERT INTO invoices (id, user_id, vendor, invoice_number, amount, gst, subtotal, gstin, invoice_date, due_date,
      po_number, status, file_name, file_path, file_hash, confidence, extracted_by_ai, checks, created_at)
    VALUES (@id, @userId, @vendor, @invoiceNumber, @amount, @gst, @subtotal, @gstin, @invoiceDate, @dueDate,
      @poNumber, @status, @fileName, @filePath, @fileHash, @confidence, @extractedByAi, @checks, @createdAt)`)
    .run(invoice);
  const failed = checks.filter((check) => check.status === "fail").map((check) => check.label);
  logEvent(req.user, {
    invoiceId: invoice.id, kind: "uploaded",
    message: `Uploaded ${invoice.fileName}${invoice.extractedByAi ? " (fields read by AI, then confirmed)" : ""} — ${invoice.status}`,
    details: failed.length ? [`Failing: ${failed.join(", ")}`] : ["All checks pass"],
  });
  const row = database.prepare("SELECT * FROM invoices WHERE id = ?").get(invoice.id);
  res.status(201).json({ invoice: invoiceToClient(row, getSettings(req.user.id)) });
}

const reviewStatuses = new Set(["Approved", "Rejected", "Paid", "Pending Review"]);
app.patch("/api/invoices/:invoiceId/status", requireUser, (req, res) => {
  const status = text(req.body.status, 40);
  if (!reviewStatuses.has(status)) return res.status(400).json({ error: "Unknown status." });
  const row = database.prepare("SELECT * FROM invoices WHERE id = ? AND user_id = ?").get(req.params.invoiceId, req.user.id);
  if (!row) return res.status(404).json({ error: "Invoice not found." });
  if (status === "Paid" && row.status !== "Approved") return res.status(409).json({ error: "Only approved invoices can be marked as paid." });
  const settings = getSettings(req.user.id);
  if (status === "Approved" && settings.require_clean_approval && JSON.parse(row.checks || "[]").some((check) => check.status === "fail")) {
    return res.status(409).json({ error: "Your settings require every check to pass before an invoice can be approved." });
  }
  const now = new Date().toISOString();
  const reason = text(req.body.note, 1000);
  database.prepare("UPDATE invoices SET status = ?, reviewed_at = ?, paid_at = ? WHERE id = ?")
    .run(status, now, status === "Paid" ? now : "", row.id);
  const verbs = { Approved: "Approved", Rejected: "Rejected", Paid: "Marked as paid", "Pending Review": "Reopened for review" };
  const failedCount = JSON.parse(row.checks || "[]").filter((check) => check.status === "fail").length;
  logEvent(req.user, {
    invoiceId: row.id, kind: "status",
    message: `${verbs[status]}${status === "Approved" && failedCount ? ` despite ${failedCount} failed check${failedCount === 1 ? "" : "s"}` : ""}`,
    details: reason ? [`Note: ${reason}`] : [],
  });
  // Rejecting or reopening changes how much of a PO is billed, which can change other invoices' checks.
  recheckOpenInvoices(req.user.id);
  res.json({ invoice: invoiceToClient(database.prepare("SELECT * FROM invoices WHERE id = ?").get(row.id), settings) });
});

const sameValue = (a, b) => (a ?? "") === (b ?? "") || (typeof a === "number" && typeof b === "number" && Math.abs(a - b) < 0.005);
const showValue = (key, value) =>
  value === null || value === undefined || value === "" ? "—" : ["subtotal", "gst", "amount"].includes(key) ? rupees(value) : value;

// Correct an invoice's fields. Checks run again; an approved invoice goes back for review if anything changed.
app.patch("/api/invoices/:invoiceId", requireUser, (req, res) => {
  const row = database.prepare("SELECT * FROM invoices WHERE id = ? AND user_id = ?").get(req.params.invoiceId, req.user.id);
  if (!row) return res.status(404).json({ error: "Invoice not found." });
  if (row.status === "Paid") return res.status(409).json({ error: "Paid invoices are locked and can't be edited." });
  if (row.status === "Rejected") return res.status(409).json({ error: "Reopen this invoice before editing it." });
  const { fields, error } = parseInvoiceFields(req.body);
  if (error) return res.status(400).json({ error });
  fields.invoiceDate ||= row.invoice_date.slice(0, 10);

  const previous = rowToFields(row);
  const changes = Object.keys(fieldLabels).filter((key) => !sameValue(previous[key], fields[key]))
    .map((key) => `${fieldLabels[key]}: ${showValue(key, previous[key])} → ${showValue(key, fields[key])}`);
  const settings = getSettings(req.user.id);
  if (changes.length === 0) return res.json({ invoice: invoiceToClient(row, settings) });

  const self = { id: row.id, createdAt: row.created_at };
  const checks = validateInvoice(fields, {
    duplicates: findDuplicates(req.user.id, { ...fields, fileHash: row.file_hash }, self),
    po: purchaseOrderLookup(req.user.id, fields.poNumber, self),
    ...validationSettings(settings),
  });
  const status = statusFromChecks(checks);
  database.transaction(() => {
    database.prepare(`UPDATE invoices SET vendor = @vendor, invoice_number = @invoiceNumber, po_number = @poNumber, gstin = @gstin,
      invoice_date = @invoiceDate, due_date = @dueDate, amount = @amount, gst = @gst, subtotal = @subtotal,
      checks = @checks, status = @status, reviewed_at = @reviewedAt WHERE id = @id`)
      .run({ ...fields, checks: JSON.stringify(checks), status, reviewedAt: row.status === "Approved" ? "" : row.reviewed_at, id: row.id });
    logEvent(req.user, {
      invoiceId: row.id, kind: "edited",
      message: row.status === "Approved" ? `Edited — approval withdrawn, now ${status}` : `Edited — ${status}`,
      details: changes,
    });
  })();
  recheckOpenInvoices(req.user.id);
  res.json({ invoice: invoiceToClient(database.prepare("SELECT * FROM invoices WHERE id = ?").get(row.id), settings) });
});

// Delete a mistaken upload. Paid invoices are kept as payment records. The audit trail keeps the deletion.
app.delete("/api/invoices/:invoiceId", requireUser, (req, res) => {
  const row = database.prepare("SELECT * FROM invoices WHERE id = ? AND user_id = ?").get(req.params.invoiceId, req.user.id);
  if (!row) return res.status(404).json({ error: "Invoice not found." });
  if (row.status === "Paid") return res.status(409).json({ error: "Paid invoices are kept as payment records and can't be deleted." });
  const reason = text(req.body.reason, 500);
  database.transaction(() => {
    database.prepare("DELETE FROM invoices WHERE id = ?").run(row.id);
    logEvent(req.user, {
      invoiceId: row.id, kind: "deleted",
      message: `Deleted invoice ${row.invoice_number} from ${row.vendor} (${rupees(row.amount)}, was ${row.status})`,
      details: reason ? [`Reason: ${reason}`] : [],
    });
  })();
  if (row.file_path && existsSync(row.file_path)) unlinkSync(row.file_path);
  recheckOpenInvoices(req.user.id);
  res.status(204).end();
});

app.post("/api/invoices/:invoiceId/notes", requireUser, (req, res) => {
  const row = database.prepare("SELECT id FROM invoices WHERE id = ? AND user_id = ?").get(req.params.invoiceId, req.user.id);
  if (!row) return res.status(404).json({ error: "Invoice not found." });
  const note = text(req.body.text, 1000);
  if (!note) return res.status(400).json({ error: "Write a note first." });
  logEvent(req.user, { invoiceId: row.id, kind: "note", message: note });
  res.status(201).json({ events: invoiceEvents(req.user.id, row.id) });
});

const invoiceEvents = (userId, invoiceId) =>
  database.prepare("SELECT * FROM events WHERE user_id = ? AND invoice_id = ? ORDER BY created_at, rowid").all(userId, invoiceId).map(eventToClient);

app.get("/api/invoices/:invoiceId/events", requireUser, (req, res) => {
  res.json({ events: invoiceEvents(req.user.id, req.params.invoiceId) });
});

// Everything that happened in the account, newest first.
app.get("/api/activity", requireUser, (req, res) => {
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 200, 1), 1000);
  const rows = database.prepare("SELECT * FROM events WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?").all(req.user.id, limit);
  res.json({ events: rows.map(eventToClient) });
});

// ---------- Purchase orders ----------

const purchaseOrderToClient = (row, invoices) => {
  const linked = invoices.filter((invoice) => normalizeInvoiceNumber(invoice.po_number) === row.po_key && invoice.status !== "Rejected");
  const billed = linked.reduce((sum, invoice) => sum + invoice.amount, 0);
  return {
    id: row.id,
    poNumber: row.po_number,
    vendor: row.vendor,
    gstin: row.gstin,
    amount: row.amount,
    description: row.description,
    status: row.status,
    createdAt: row.created_at,
    billed,
    remaining: row.amount - billed,
    invoiceCount: linked.length,
  };
};

function listPurchaseOrders(userId) {
  const invoices = database.prepare("SELECT po_number, amount, status FROM invoices WHERE user_id = ?").all(userId);
  return database.prepare("SELECT * FROM purchase_orders WHERE user_id = ? ORDER BY created_at DESC")
    .all(userId).map((row) => purchaseOrderToClient(row, invoices));
}

function parsePurchaseOrder(input) {
  const poNumber = text(input?.poNumber, 80);
  const vendor = text(input?.vendor, 160);
  const gstin = text(input?.gstin, 20).toUpperCase();
  const amount = Number(input?.amount);
  if (!poNumber || !normalizeInvoiceNumber(poNumber)) return { error: "PO number is required." };
  if (!vendor) return { error: "Vendor is required." };
  if (!Number.isFinite(amount) || amount <= 0) return { error: "PO value must be a positive amount." };
  if (gstin && !validateGstin(gstin).ok) return { error: `GSTIN ${gstin} is not valid.` };
  return { po: { poNumber, poKey: normalizeInvoiceNumber(poNumber), vendor, gstin, amount, description: text(input?.description, 300) } };
}

app.get("/api/purchase-orders", requireUser, (req, res) => {
  res.json({ purchaseOrders: listPurchaseOrders(req.user.id) });
});

// Accepts one PO, or { purchaseOrders: [...] } for CSV import. Existing PO numbers are skipped, not overwritten.
app.post("/api/purchase-orders", requireUser, (req, res) => {
  const items = Array.isArray(req.body.purchaseOrders) ? req.body.purchaseOrders : [req.body];
  if (items.length === 0 || items.length > 1000) return res.status(400).json({ error: "Send between 1 and 1000 purchase orders." });

  const insert = database.prepare(`INSERT INTO purchase_orders (id, user_id, po_number, po_key, vendor, gstin, amount, description, created_at)
    VALUES (@id, @userId, @poNumber, @poKey, @vendor, @gstin, @amount, @description, @createdAt)
    ON CONFLICT (user_id, po_key) DO NOTHING`);
  const skipped = [];
  let created = 0;
  database.transaction(() => {
    items.forEach((item, index) => {
      const { po, error } = parsePurchaseOrder(item);
      const label = text(item?.poNumber, 80) || `row ${index + 1}`;
      if (error) return skipped.push({ poNumber: label, reason: error });
      const result = insert.run({ ...po, id: randomUUID(), userId: req.user.id, createdAt: new Date().toISOString() });
      if (result.changes) created += 1;
      else skipped.push({ poNumber: po.poNumber, reason: "Already exists." });
    });
  })();

  if (created === 0 && items.length === 1) return res.status(400).json({ error: skipped[0].reason });
  if (created) {
    logEvent(req.user, {
      kind: "purchase-order",
      message: items.length === 1 ? `Added purchase order ${text(items[0]?.poNumber, 80)}` : `Imported ${created} purchase order${created === 1 ? "" : "s"}`,
      details: skipped.length ? [`${skipped.length} skipped`] : [],
    });
    recheckOpenInvoices(req.user.id);
  }
  res.status(created ? 201 : 200).json({ created, skipped, purchaseOrders: listPurchaseOrders(req.user.id) });
});

app.patch("/api/purchase-orders/:poId", requireUser, (req, res) => {
  const status = text(req.body.status, 20);
  if (!["Open", "Closed"].includes(status)) return res.status(400).json({ error: "Status must be Open or Closed." });
  const result = database.prepare("UPDATE purchase_orders SET status = ? WHERE id = ? AND user_id = ?")
    .run(status, req.params.poId, req.user.id);
  if (!result.changes) return res.status(404).json({ error: "Purchase order not found." });
  const po = database.prepare("SELECT po_number FROM purchase_orders WHERE id = ?").get(req.params.poId);
  logEvent(req.user, { kind: "purchase-order", message: `${status === "Closed" ? "Closed" : "Reopened"} purchase order ${po.po_number}` });
  recheckOpenInvoices(req.user.id);
  res.json({ purchaseOrders: listPurchaseOrders(req.user.id) });
});

// ---------- GSTR-2B reconciliation ----------

const gstr2bUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (![".json", ".csv"].includes(path.extname(file.originalname).toLowerCase())) {
      return callback(new Error("Upload the GSTR-2B JSON file from the GST portal, or a CSV."));
    }
    callback(null, true);
  },
});

const importToClient = (row) => ({
  id: row.id, period: row.period, gstin: row.gstin, fileName: row.file_name,
  source: row.source, entryCount: row.entry_count, importedAt: row.imported_at,
});
const entryToClient = (row) => ({
  id: row.id, importId: row.import_id, period: row.period,
  supplierGstin: row.supplier_gstin, supplierName: row.supplier_name,
  invoiceNumber: row.invoice_number, invoiceDate: row.invoice_date, invoiceValue: row.invoice_value,
  taxable: row.taxable, igst: row.igst, cgst: row.cgst, sgst: row.sgst, cess: row.cess,
  itcAvailable: Boolean(row.itc_available), reason: row.reason, reverseCharge: Boolean(row.reverse_charge),
  amended: Boolean(row.amended), supplierFilingDate: row.supplier_filing_date,
});
const listGstr2b = (userId) => ({
  imports: database.prepare("SELECT * FROM gstr2b_imports WHERE user_id = ? ORDER BY period DESC").all(userId).map(importToClient),
  entries: database.prepare("SELECT * FROM gstr2b_entries WHERE user_id = ? ORDER BY period DESC, supplier_name, invoice_number").all(userId).map(entryToClient),
});

app.get("/api/gstr2b", requireUser, (req, res) => {
  res.json(listGstr2b(req.user.id));
});

// Import one month's GSTR-2B. Re-importing a month replaces it, so a corrected file can be uploaded again.
app.post("/api/gstr2b", requireUser, (req, res, next) => {
  gstr2bUpload.single("file")(req, res, (error) => error ? next(error) : next());
}, (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Choose a GSTR-2B file to import." });
  const isJson = path.extname(req.file.originalname).toLowerCase() === ".json";
  let parsed;
  try {
    const content = req.file.buffer.toString("utf8");
    parsed = isJson ? parseGstr2bJson(JSON.parse(content.replace(/^\uFEFF/, ""))) : parseGstr2bCsv(content);
  } catch (error) {
    const message = error instanceof SyntaxError ? "The file isn't valid JSON." : error.message;
    return res.status(400).json({ error: message });
  }

  // The JSON carries its return period; a CSV needs the month chosen in the form.
  const period = parsed.period || text(req.body.period, 7);
  if (!validPeriod(period)) return res.status(400).json({ error: "Choose the GSTR-2B month (return period) for this file." });
  if (parsed.entries.length === 0) return res.status(400).json({ error: "No B2B invoices were found in this file." });
  if (parsed.entries.length > MAX_ENTRIES) return res.status(400).json({ error: `Files with more than ${MAX_ENTRIES} invoices aren't supported.` });

  const companyGstin = getSettings(req.user.id).company_gstin;
  if (parsed.gstin && companyGstin && parsed.gstin !== companyGstin) {
    return res.status(400).json({ error: `This GSTR-2B is for GSTIN ${parsed.gstin}, but your company GSTIN in Settings is ${companyGstin}.` });
  }

  const importId = randomUUID();
  const insertEntry = database.prepare(`INSERT INTO gstr2b_entries (id, import_id, user_id, period, supplier_gstin, supplier_name,
    invoice_number, invoice_date, invoice_value, taxable, igst, cgst, sgst, cess, itc_available, reason, reverse_charge, amended,
    supplier_filing_date) VALUES (@id, @importId, @userId, @period, @supplierGstin, @supplierName, @invoiceNumber, @invoiceDate,
    @invoiceValue, @taxable, @igst, @cgst, @sgst, @cess, @itcAvailable, @reason, @reverseCharge, @amended, @supplierFilingDate)`);
  let replaced = false;
  database.transaction(() => {
    replaced = database.prepare("DELETE FROM gstr2b_imports WHERE user_id = ? AND period = ?").run(req.user.id, period).changes > 0;
    database.prepare(`INSERT INTO gstr2b_imports (id, user_id, period, gstin, file_name, source, entry_count, imported_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(importId, req.user.id, period, parsed.gstin, text(req.file.originalname, 160), isJson ? "json" : "csv",
        parsed.entries.length, new Date().toISOString());
    for (const entry of parsed.entries) {
      insertEntry.run({
        ...entry, id: randomUUID(), importId, userId: req.user.id, period,
        itcAvailable: entry.itcAvailable ? 1 : 0, reverseCharge: entry.reverseCharge ? 1 : 0, amended: entry.amended ? 1 : 0,
      });
    }
  })();
  logEvent(req.user, {
    kind: "gstr2b",
    message: `${replaced ? "Re-imported" : "Imported"} GSTR-2B for ${period} (${parsed.entries.length} invoices)`,
    details: [`File: ${text(req.file.originalname, 160)}`],
  });
  res.status(201).json({ imported: parsed.entries.length, period, replaced, ...listGstr2b(req.user.id) });
});

app.delete("/api/gstr2b/:importId", requireUser, (req, res) => {
  const existing = database.prepare("SELECT period FROM gstr2b_imports WHERE id = ? AND user_id = ?").get(req.params.importId, req.user.id);
  if (!existing) return res.status(404).json({ error: "Import not found." });
  database.prepare("DELETE FROM gstr2b_imports WHERE id = ?").run(req.params.importId);
  logEvent(req.user, { kind: "gstr2b", message: `Removed GSTR-2B import for ${existing.period}` });
  res.json(listGstr2b(req.user.id));
});

// Download everything in the account as one JSON file (no password data, no server file paths).
app.get("/api/export", requireUser, (req, res) => {
  const userId = req.user.id;
  const settings = getSettings(userId);
  const data = {
    exportedAt: new Date().toISOString(),
    format: "ledgerai-export-v1",
    account: publicUser(req.user),
    settings: settingsToClient(settings),
    invoices: database.prepare("SELECT * FROM invoices WHERE user_id = ? ORDER BY created_at").all(userId).map((row) => invoiceToClient(row, settings)),
    purchaseOrders: listPurchaseOrders(userId),
    gstr2b: listGstr2b(userId),
    auditTrail: database.prepare("SELECT * FROM events WHERE user_id = ? ORDER BY created_at, rowid").all(userId).map(eventToClient),
  };
  res.setHeader("Content-Disposition", `attachment; filename="ledgerai-export-${data.exportedAt.slice(0, 10)}.json"`);
  res.setHeader("Cache-Control", "private, no-store");
  res.json(data);
});

app.get("/api/uploads/:invoiceId", requireUser, (req, res) => {
  const invoice = database.prepare("SELECT file_path, file_name FROM invoices WHERE id = ? AND user_id = ?")
    .get(req.params.invoiceId, req.user.id);
  if (!invoice || !existsSync(invoice.file_path)) return res.status(404).json({ error: "Invoice file not found." });
  const extension = path.extname(invoice.file_name).toLowerCase();
  if (extension !== ".pdf") res.setHeader("Content-Security-Policy", "default-src 'none'; img-src 'self'; sandbox");
  res.setHeader("Cache-Control", "private, no-store");
  res.type(extension).sendFile(invoice.file_path);
});

app.use((error, _req, res, _next) => {
  if (error instanceof multer.MulterError) {
    const message = error.code === "LIMIT_FILE_SIZE" ? "That file is too large (invoices up to 10 MB, GSTR-2B files up to 5 MB)." : "Only one invoice file can be uploaded at a time.";
    return res.status(400).json({ error: message });
  }
  if (error.message === "Upload a PDF, PNG, or JPG invoice." || error.message.startsWith("Upload the GSTR-2B")) {
    return res.status(400).json({ error: error.message });
  }
  if (error.type === "entity.parse.failed" || error.type === "entity.too.large") return res.status(400).json({ error: "Invalid request body." });
  console.error(error);
  res.status(500).json({ error: "Something went wrong. Please try again." });
});

if (isProduction) {
  const distDir = path.join(rootDir, "dist");
  app.use(express.static(distDir));
  app.use((req, res) => {
    if (req.method !== "GET") return res.status(404).end();
    res.sendFile(path.join(distDir, "index.html"));
  });
} else {
  // Vite is a dev dependency, so load it only in development; production serves the built dist/.
  const { createServer: createViteServer } = await import("vite");
  const vite = await createViteServer({ server: { middlewareMode: true }, appType: "custom" });
  app.use(vite.middlewares);
  app.use(async (req, res, next) => {
    if (req.method !== "GET" || req.path.startsWith("/api/")) return next();
    try {
      const template = await readFile(path.join(rootDir, "index.html"), "utf8");
      const html = await vite.transformIndexHtml(req.originalUrl, template);
      res.status(200).type("html").send(html);
    } catch (error) {
      vite.ssrFixStacktrace(error);
      next(error);
    }
  });
}

// Local-only by default. Set HOST=0.0.0.0 to accept outside connections (e.g. inside Docker, behind a proxy).
const host = process.env.HOST || "127.0.0.1";
app.listen(port, host, () => {
  console.log(`LedgerAI running at http://${host}:${port}`);
});
