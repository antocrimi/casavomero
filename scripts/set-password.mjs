#!/usr/bin/env node
/**
 * Imposta o aggiorna la password di Casa Vomero senza salvarla in chiaro nel repo.
 * Uso:
 *   node scripts/set-password.mjs "LaNuovaPassword"
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const password = process.argv[2];
if (!password || password.trim().length < 4) {
  console.error('Uso: node scripts/set-password.mjs "NuovaPassword" (minimo 4 caratteri)');
  process.exit(1);
}

const cleanPassword = password.trim();
const salt = "cv-" + crypto.randomBytes(8).toString("hex");
const hash = crypto.createHash("sha256").update(`${salt}:${cleanPassword}`, "utf8").digest("hex");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const configPath = path.resolve(__dirname, "../js/config.js");

let content = fs.readFileSync(configPath, "utf8");
content = content.replace(/passwordSalt:\s*"[^"]*"/, `passwordSalt: "${salt}"`);
content = content.replace(/passwordHash:\s*"[^"]*"/, `passwordHash: "${hash}"`);
content = content.replace(/Password iniziale di test:[^\n]*/, "Password personalizzata aggiornata tramite scripts/set-password.mjs.");

fs.writeFileSync(configPath, content, "utf8");

// Cache-bust config.js in index.html so browsers pick up the new hash at once.
const indexPath = path.resolve(__dirname, "../index.html");
let html = fs.readFileSync(indexPath, "utf8");
html = html.replace(/js\/config\.js(\?v=[0-9a-f]*)?"/, `js/config.js?v=${hash.slice(0, 8)}"`);
fs.writeFileSync(indexPath, html, "utf8");
console.log("Password aggiornata con successo in js/config.js!");
console.log("  Salt:", salt);
console.log("  SHA-256:", hash);
console.log("\nProssimo passo: git add js/config.js index.html && git commit -m 'Update family password' && git push");
