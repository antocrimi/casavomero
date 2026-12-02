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
  passwordSalt: "cv-5d9b6a9686e2e915",
  passwordHash: "12ddf3c3e844982591c88779d25956e3d9bc129b7cf525fff051b2fc3e48515b",
  rememberDays: 30,
  storageKey: "casa_vomero_auth_v1",
  checklistStorageKey: "casa_vomero_checklist_v1"
};
