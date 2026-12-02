import { scryptSync } from "node:crypto";

// Shared by the server and scripts/reset-password.mjs so both hash passwords identically.
export const passwordHash = (password, salt) => scryptSync(password, salt, 64).toString("hex");
export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 256;
