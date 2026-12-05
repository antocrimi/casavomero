/**
 * Nonni Club / Casa Vomero — Configurazione Sicurezza & Accesso
 * ------------------------------------------------
 * Caricato da index.html. Password di famiglia (hash SHA-256 salato).
 * Per cambiarla:
 *   Opzione A (terminale): node scripts/set-password.mjs "LaNuovaPassword"
 *   Opzione B (browser):   apri tools/password-helper.html, genera i valori e incollali qui.
 */
window.CASA_CONFIG = {
  siteTitle: "Nonni Club",
  lockTitle: "Nonni Club",
  lockSubtitle: "Casa Vomero — Via Santo Stefano 23, Napoli • Accesso riservato alla famiglia.",
  passwordSalt: "cv-napoli-2026-9e4b1c",
  passwordHash: "9c75cf06c4145027972bb94eef34f18fd766e7a264084059b5222f93e94b078a",
  rememberDays: 30,
  storageKey: "casa_vomero_auth_v1",
  checklistStorageKey: "casa_vomero_checklist_v1"
};
