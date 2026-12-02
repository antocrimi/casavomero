# Casa Vomero — Sito Progetto Arredi & Lista Acquisti

Sito statico responsive ispirato a una scheda Airbnb in **Google Sans**, pronto per Git, completo di:
- **Accesso protetto da password** (schermata di blocco con hash SHA-256 salato + "Resta connesso 30 giorni" per i tuoi genitori)
- **Planimetria vettoriale 1:100 interattiva** (`assets/floorplan-1-100.svg`) con pin cliccabili `R1`–`R9`
- **Galleria Masonry filtrabile** con Lightbox e confronto Prima / Dopo
- **Schede stanza per stanza** e **Lista Acquisti Master** (€9.621 chiavi in mano su 3 lotti: IKEA, Westwing, Leroy Merlin + elettricista)
- **Protezione anti-indicizzazione** (`robots.txt`, meta `noindex`, `_headers`, `netlify.toml`)

---

## 1. Come impostare la password per i tuoi genitori

La password iniziale di test è **`vomero23`**. Prima di pubblicare, cambiala con uno di questi due metodi:

### Metodo A — Da terminale (consigliato, 5 secondi)
```bash
node scripts/set-password.mjs "LaNuovaPassword"
```
Lo script genera un nuovo `salt` casuale, calcola l'hash SHA-256 e aggiorna automaticamente `js/config.js` (la password in chiaro non viene mai salvata nel codice).

### Metodo B — Senza terminale (da browser)
1. Apri `tools/password-helper.html` con doppio clic in Chrome/Safari.
2. Digita la password scelta per i tuoi genitori e clicca **Genera Salt & Hash**.
3. Copia le 2 righe generate dentro `js/config.js`.

---

## 2. Aggiungere le foto delle stanze

1. Copia i tuoi render in `images/` seguendo i nomi elencati in `images/README.md` (es. `r4a-01.webp`, `r1-01.webp`, `floorplan-design-a.png`).
2. *(Opzionale)* Se hai foto `.jpg`/`.png` pesanti, mettile in una cartella `raw-images/` e lancia `./scripts/optimize-images.sh` per convertirle automaticamente in WebP leggeri.

---

## 3. Pubblicare con Git (Consigliato: Repo Privato + Cloudflare Pages o Netlify)

```bash
git init
git add .
git commit -m "Initial commit: Casa Vomero site"
git branch -M main
git remote add origin https://github.com/<TUO-USER>/casa-vomero.git
git push -u origin main
```

**Dove pubblicare (gratis e senza login per i tuoi genitori):**
1. **Cloudflare Pages** *(consigliato)*: crea un repo GitHub **Privato**, collegalo su `dash.cloudflare.com → Workers & Pages → Create → Pages`, lascia Build Command vuoto e Directory `/`.
2. **Netlify**: stessa procedura da repo GitHub **Privato** (rileva automaticamente `netlify.toml`).
3. **GitHub Pages**: se usi un repo pubblico (o GitHub Pro privato), vai in *Settings → Pages → Source: GitHub Actions* (il workflow `.github/workflows/deploy-pages.yml` è già pronto).

> **Nota sulla privacy:** Il blocco password in `js/app.js` impedisce l'accesso casuale e mantiene il sito fuori dai motori di ricerca. Se vuoi che nemmeno chi conosce GitHub possa ispezionare il codice sorgente, usa un **repository GitHub Privato** collegato a Cloudflare Pages o Netlify.
