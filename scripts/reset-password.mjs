// Reset a user's password from the server, for when they've forgotten it.
// Usage: npm run reset-password -- someone@company.com
// Prints a one-time temporary password and signs the user out everywhere. They should change it in Settings → Account.
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import { passwordHash } from "../passwords.mjs";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = path.resolve(process.env.LEDGERAI_DATA_DIR || path.join(rootDir, "data"));
const databasePath = path.join(dataDir, "ledgerai.sqlite");
const email = String(process.argv[2] || "").trim().toLowerCase();

if (!email) {
  console.error("Usage: npm run reset-password -- someone@company.com");
  process.exit(1);
}
if (!existsSync(databasePath)) {
  console.error(`No database at ${databasePath}. Set LEDGERAI_DATA_DIR if your data lives elsewhere.`);
  process.exit(1);
}

const database = new Database(databasePath);
database.pragma("foreign_keys = ON");
const user = database.prepare("SELECT id FROM users WHERE email = ?").get(email);
if (!user) {
  console.error(`No account with the email ${email}.`);
  process.exit(1);
}

// 16 characters from an unambiguous alphabet (no 0/O, 1/l/I).
const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
const temporary = Array.from(randomBytes(16), (byte) => alphabet[byte % alphabet.length]).join("");
const salt = randomBytes(16).toString("hex");
const now = new Date().toISOString();
database.transaction(() => {
  database.prepare("UPDATE users SET password_salt = ?, password_hash = ? WHERE id = ?").run(salt, passwordHash(temporary, salt), user.id);
  const signedOut = database.prepare("DELETE FROM sessions WHERE user_id = ?").run(user.id).changes;
  database.prepare("INSERT INTO events (id, user_id, invoice_id, kind, message, details, actor, created_at) VALUES (?, ?, '', 'account', ?, ?, 'Server administrator', ?)")
    .run(randomBytes(16).toString("hex"), user.id, "Password reset by the server administrator", JSON.stringify([`Signed out ${signedOut} session(s)`]), now);
})();
database.close();

console.log(`Password reset for ${email}.`);
console.log(`Temporary password: ${temporary}`);
console.log("Give it to the user privately. They should sign in and change it in Settings → Account.");
