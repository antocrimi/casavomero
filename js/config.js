/**
 * Casa Vomero — Configurazione Sicurezza & Accesso
 * ------------------------------------------------
 * Password di famiglia già impostata (hash SHA-256 salato).
 * Per cambiarla in futuro:
 *   Opzione A (terminale): node scripts/set-password.mjs "LaNuovaPassword"
 *   Opzione B (browser):   apri tools/password-helper.html, genera i valori e incollali qui.
 */
window.CASA_CONFIG = {
  siteTitle: "Casa Vomero",
  lockTitle: "Casa Vomero",
  lockSubtitle: "Progetto arredi e lista acquisti — accesso riservato alla famiglia.",
  passwordSalt: "cv-napoli-2026-9e4b1c",
  passwordHash: "9c75cf06c4145027972bb94eef34f18fd766e7a264084059b5222f93e94b078a",
  rememberDays: 30,
  storageKey: "casa_vomero_auth_v1",
  checklistStorageKey: "casa_vomero_checklist_v1"
};
