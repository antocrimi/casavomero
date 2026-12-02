/**
 * Casa Vomero — Configurazione Sicurezza & Accesso
 * ------------------------------------------------
 * Per cambiare la password dei tuoi genitori:
 *   Opzione A (terminale): node scripts/set-password.mjs "LaTuaNuovaPassword"
 *   Opzione B (browser):   apri tools/password-helper.html, genera i valori e incollali qui.
 *
 * La password in chiaro NON viene mai salvata nel repository.
 * Password personalizzata aggiornata tramite scripts/set-password.mjs.
 */
window.CASA_CONFIG = {
  siteTitle: "Casa Vomero",
  lockTitle: "Casa Vomero",
  lockSubtitle: "Progetto arredi e lista acquisti — accesso riservato alla famiglia.",
  passwordSalt: "cv-c8764bed12c17c1b",
  passwordHash: "93dc9f252e0e85182bc407f12c5344d3a3e079e16e816cb0e9c74d5bdde50391",
  rememberDays: 30,
  storageKey: "casa_vomero_auth_v1",
  checklistStorageKey: "casa_vomero_checklist_v1"
};
