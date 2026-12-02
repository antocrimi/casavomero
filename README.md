# Casa Vomero — Sito Progetto Arredi & Lista Acquisti

Sito statico responsive ispirato a una scheda Airbnb in **Google Sans**, pronto per Git, completo di:
- **Accesso protetto da password** (schermata di blocco con hash SHA-256 salato + "Resta connesso 30 giorni")
- **Confronto Planimetria Prima / Dopo** con cursore interattivo tra pianta vuota e pianta arredata
- **Galleria uniforme stanza per stanza** dall'ingresso fino allo studio, con Lightbox a schermo intero
- **Schede stanza per stanza** e **Lista Acquisti Master** (€9.621 chiavi in mano su 3 lotti: IKEA, Westwing, Leroy Merlin + elettricista)
- **Menu burger mobile** e protezione anti-indicizzazione (`robots.txt`, meta `noindex`, `_headers`, `netlify.toml`)

## Cambiare la password dei tuoi genitori
La password attuale è già configurata in `js/config.js`. Per cambiarla in futuro:
```bash
node scripts/set-password.mjs "LaNuovaPassword"
```
Oppure apri `tools/password-helper.html` nel browser e copia le due righe in `js/config.js`.
