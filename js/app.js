(() => {
  "use strict";

  const CFG = window.CASA_CONFIG;
  const DATA = window.CASA_DATA;

  // ---------------------------------------------------------------------------
  // Pure-JS SHA-256 fallback (ensures password works even on file:// or HTTP)
  // ---------------------------------------------------------------------------
  function sha256Fallback(ascii) {
    const rightRotate = (v, a) => (v >>> a) | (v << (32 - a));
    const maxWord = Math.pow(2, 32);
    let result = "";
    const words = [];
    const bytes = new TextEncoder().encode(ascii);
    const bitLen = bytes.length * 8;
    const hash = [];
    const k = [];
    let primeCounter = 0;
    const isComposite = {};

    for (let candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
        hash[primeCounter] = (Math.pow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (Math.pow(candidate, 1 / 3) * maxWord) | 0;
      }
    }

    const padded = new Uint8Array(((bytes.length + 9 + 63) >> 6) << 6);
    padded.set(bytes);
    padded[bytes.length] = 0x80;
    const view = new DataView(padded.buffer);
    view.setUint32(padded.length - 4, bitLen, false);
    view.setUint32(padded.length - 8, Math.floor(bitLen / maxWord), false);

    for (let i = 0; i < padded.length; i += 4) {
      words.push(view.getUint32(i, false));
    }

    for (let j = 0; j < words.length;) {
      const w = words.slice(j, (j += 16));
      const oldHash = hash.slice(0);
      for (let i = 0; i < 64; i++) {
        const w15 = w[i - 15], w2 = w[i - 2];
        const a = hash[0], e = hash[4];
        const temp1 = hash[7]
          + (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25))
          + ((e & hash[5]) ^ ((~e) & hash[6]))
          + k[i]
          + (w[i] = (i < 16) ? w[i] : (
            w[i - 16]
            + (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3))
            + w[i - 7]
            + (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))
          ) | 0);
        const temp2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22))
          + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash[7] = hash[6]; hash[6] = hash[5]; hash[5] = hash[4];
        hash[4] = (hash[3] + temp1) | 0;
        hash[3] = hash[2]; hash[2] = hash[1]; hash[1] = hash[0];
        hash[0] = (temp1 + temp2) | 0;
      }
      for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
    }

    for (let i = 0; i < 8; i++) {
      for (let j = 3; j >= 0; j--) {
        const b = (hash[i] >> (j * 8)) & 255;
        result += (b < 16 ? "0" : "") + b.toString(16);
      }
    }
    return result;
  }

  async function hashPassword(password) {
    const input = `${CFG.passwordSalt}:${password}`;
    if (window.crypto && window.crypto.subtle) {
      try {
        const buf = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
        return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
      } catch (_) {
        return sha256Fallback(input);
      }
    }
    return sha256Fallback(input);
  }

  // ---------------------------------------------------------------------------
  // Auth State & Lock Screen
  // ---------------------------------------------------------------------------
  const authGate = document.getElementById("auth-gate");
  const appEl = document.getElementById("app");
  const authForm = document.getElementById("auth-form");
  const pwdInput = document.getElementById("auth-password");
  const togglePwdBtn = document.getElementById("toggle-pwd-btn");
  const rememberChk = document.getElementById("auth-remember");
  const authError = document.getElementById("auth-error");

  let appInitialized = false;

  function isSessionValid() {
    try {
      const saved = JSON.parse(localStorage.getItem(CFG.storageKey) || sessionStorage.getItem(CFG.storageKey) || "null");
      if (!saved || saved.hash !== CFG.passwordHash) return false;
      if (saved.expiresAt && Date.now() > saved.expiresAt) {
        localStorage.removeItem(CFG.storageKey);
        return false;
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function unlockApp() {
    authGate.hidden = true;
    appEl.hidden = false;
    if (!appInitialized) {
      initApp();
      appInitialized = true;
    }
  }

  function lockApp() {
    localStorage.removeItem(CFG.storageKey);
    sessionStorage.removeItem(CFG.storageKey);
    pwdInput.value = "";
    authError.hidden = true;
    appEl.hidden = true;
    authGate.hidden = false;
    pwdInput.focus();
  }

  document.getElementById("auth-title").textContent = CFG.lockTitle;
  document.getElementById("auth-subtitle").textContent = CFG.lockSubtitle;

  togglePwdBtn.addEventListener("click", () => {
    const showing = pwdInput.type === "text";
    pwdInput.type = showing ? "password" : "text";
    togglePwdBtn.textContent = showing ? "Mostra" : "Nascondi";
  });

  authForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    authError.hidden = true;
    const candidate = pwdInput.value.trim();
    const digest = await hashPassword(candidate);
    if (digest === CFG.passwordHash) {
      const payload = {
        hash: CFG.passwordHash,
        expiresAt: rememberChk.checked ? Date.now() + CFG.rememberDays * 86400000 : null
      };
      if (rememberChk.checked) {
        localStorage.setItem(CFG.storageKey, JSON.stringify(payload));
      } else {
        sessionStorage.setItem(CFG.storageKey, JSON.stringify(payload));
      }
      unlockApp();
    } else {
      authError.hidden = false;
      pwdInput.select();
    }
  });

  if (isSessionValid()) {
    unlockApp();
  } else {
    pwdInput.focus();
  }

  // ---------------------------------------------------------------------------
  // Main App State
  // ---------------------------------------------------------------------------
  const localPhotoMap = new Map(); // filename.toLowerCase() -> objectURL
  let activeGalleryRoom = "ALL";
  let activeBatch = "ALL";
  let selectedPlanRoom = "R4A";
  let lbList = [];
  let lbIndex = 0;
  let lbMode = "after";

  const formatEUR = (n) => "€" + Number(n).toLocaleString("it-IT");

  function loadChecked() {
    try {
      return new Set(JSON.parse(localStorage.getItem(CFG.checklistStorageKey) || "[]"));
    } catch (_) {
      return new Set();
    }
  }
  let checkedSet = loadChecked();

  function saveChecked() {
    localStorage.setItem(CFG.checklistStorageKey, JSON.stringify([...checkedSet]));
  }

  function toggleChecked(id) {
    if (checkedSet.has(id)) checkedSet.delete(id);
    else checkedSet.add(id);
    saveChecked();
    renderRooms();
    renderTracker();
  }

  function resolveImgUrl(path) {
    if (!path) return "";
    const base = path.split("/").pop().toLowerCase();
    if (localPhotoMap.has(base)) return localPhotoMap.get(base);
    // Also match without extension (e.g. user drops r1-01.jpg instead of r1-01.webp)
    const stem = base.replace(/\.[^.]+$/, "");
    for (const [k, url] of localPhotoMap.entries()) {
      if (k.replace(/\.[^.]+$/, "") === stem) return url;
    }
    return path;
  }

  function createMediaEl(item, mode = "after") {
    const srcPath = mode === "before" ? item.beforeFile : item.file;
    const resolved = resolveImgUrl(srcPath);
    const wrap = document.createElement("div");
    wrap.style.width = "100%";
    wrap.style.height = "100%";

    const img = document.createElement("img");
    img.src = resolved;
    img.alt = item.title;
    img.loading = "lazy";

    const placeholder = document.createElement("div");
    placeholder.className = "photo-placeholder";
    placeholder.style.setProperty("--tone", item.tone || "#d8d1c7");
    placeholder.innerHTML = `
      <div class="ph-top">
        <span class="ph-badge">${item.room}${mode === "before" ? " • PRIMA" : ""}</span>
        <span class="ph-file">${srcPath}</span>
      </div>
      <div>
        <div class="ph-title">${item.title}</div>
        <div class="ph-sub">${mode === "before" ? "Aggiungi la foto originale prima dei lavori in questa posizione." : item.caption}</div>
      </div>
    `;
    placeholder.hidden = true;

    img.addEventListener("error", () => {
      img.hidden = true;
      placeholder.hidden = false;
    });

    wrap.appendChild(img);
    wrap.appendChild(placeholder);
    return wrap;
  }

  // ---------------------------------------------------------------------------
  // Render Hero
  // ---------------------------------------------------------------------------
  function renderHero() {
    document.getElementById("site-title").textContent = DATA.meta.title;
    document.getElementById("hero-total").textContent = formatEUR(DATA.meta.grandTotal);
    document.getElementById("hero-meta").innerHTML = `
      <span>${DATA.meta.location}</span>
      <span>${DATA.meta.area}</span>
      <span>${DATA.meta.view}</span>
    `;

    const heroEl = document.getElementById("bento-hero");
    heroEl.innerHTML = "";
    const heroPhotos = DATA.gallery.filter(g => typeof g.heroSlot === "number").sort((a, b) => a.heroSlot - b.heroSlot);
    heroPhotos.forEach((photo) => {
      const tile = document.createElement("div");
      tile.className = "bento-tile";
      tile.appendChild(createMediaEl(photo));
      tile.addEventListener("click", () => openLightbox(DATA.gallery, DATA.gallery.findIndex(x => x.id === photo.id)));
      heroEl.appendChild(tile);
    });

    const allBtn = document.createElement("button");
    allBtn.type = "button";
    allBtn.className = "bento-all-btn";
    allBtn.textContent = `Mostra tutte le foto (${DATA.gallery.length})`;
    allBtn.addEventListener("click", () => openLightbox(DATA.gallery, 0));
    heroEl.appendChild(allBtn);
  }

  // ---------------------------------------------------------------------------
  // Render Interactive Floor Plan
  // ---------------------------------------------------------------------------
  function renderPlan() {
    const pinsEl = document.getElementById("plan-pins");
    pinsEl.innerHTML = "";
    DATA.rooms.forEach((room) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "plan-pin" + (room.id === selectedPlanRoom ? " active" : "");
      btn.style.left = room.pin.x + "%";
      btn.style.top = room.pin.y + "%";
      btn.textContent = room.code;
      btn.title = `${room.code} — ${room.name}`;
      btn.addEventListener("click", () => {
        selectedPlanRoom = room.id;
        renderPlan();
      });
      pinsEl.appendChild(btn);
    });

    const room = DATA.rooms.find(r => r.id === selectedPlanRoom) || DATA.rooms[0];
    const items = DATA.shopping.filter(i => i.room === room.id);
    const roomTotal = items.reduce((sum, i) => sum + i.price, 0);

    document.getElementById("plan-inspector").innerHTML = `
      <span class="inspector-code">${room.code}</span>
      <h3>${room.name}</h3>
      <div class="inspector-meta">${room.area} • ${room.dims} • ${room.exposure}</div>
      <p class="inspector-desc">${room.description}</p>
      <div class="inspector-sun"><strong>Luce &amp; comfort:</strong> ${room.sunNote}</div>
      <div class="inspector-stats">
        <span>Arredi da acquistare (${items.length} ${items.length === 1 ? "voce" : "voci"})</span>
        <strong>${roomTotal > 0 ? formatEUR(roomTotal) : "Già completa"}</strong>
      </div>
      <a href="#room-${room.id}" class="btn-primary" style="width:100%">Vai alla scheda ${room.code} ↓</a>
    `;
  }

  function setupPlanModeToggle() {
    const svgImg = document.getElementById("plan-img-svg");
    const designImg = document.getElementById("plan-img-designA");
    const fallback = document.getElementById("plan-designA-fallback");
    const pins = document.getElementById("plan-pins");

    designImg.addEventListener("error", () => {
      if (!designImg.hidden) {
        designImg.hidden = true;
        fallback.hidden = false;
      }
    });

    document.querySelectorAll("[data-plan-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-plan-mode]").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        const mode = btn.dataset.planMode;
        if (mode === "svg") {
          svgImg.hidden = false;
          designImg.hidden = true;
          fallback.hidden = true;
          pins.hidden = false;
        } else {
          svgImg.hidden = true;
          fallback.hidden = true;
          designImg.src = resolveImgUrl("images/floorplan-design-a.webp");
          designImg.hidden = false;
          pins.hidden = true;
        }
      });
    });
  }

  // ---------------------------------------------------------------------------
  // Render Masonry Gallery
  // ---------------------------------------------------------------------------
  function renderGallery() {
    const filterEl = document.getElementById("gallery-filters");
    const roomTabs = [
      { id: "ALL", label: `Tutti (${DATA.gallery.length})` },
      { id: "R4A", label: "R4A Pranzo" },
      { id: "R4B", label: "R4B Lounge" },
      { id: "R1", label: "R1 Camera" },
      { id: "R2", label: "R2 Sala TV" },
      { id: "R3", label: "R3 Studio" },
      { id: "R5", label: "R5 Cucina" },
      { id: "R6", label: "R6 Bagno" },
      { id: "R8", label: "R8/R9 Ingresso" }
    ];

    filterEl.innerHTML = "";
    roomTabs.forEach(tab => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "filter-pill" + (activeGalleryRoom === tab.id ? " active" : "");
      btn.textContent = tab.label;
      btn.addEventListener("click", () => {
        activeGalleryRoom = tab.id;
        renderGallery();
      });
      filterEl.appendChild(btn);
    });

    const filtered = activeGalleryRoom === "ALL"
      ? DATA.gallery
      : DATA.gallery.filter(g => g.room === activeGalleryRoom);

    const grid = document.getElementById("masonry-grid");
    grid.innerHTML = "";
    filtered.forEach((item, idx) => {
      const card = document.createElement("article");
      card.className = "masonry-card";
      const media = document.createElement("div");
      media.className = "masonry-media";
      media.style.aspectRatio = item.aspect || "4 / 3";
      media.appendChild(createMediaEl(item));

      const body = document.createElement("div");
      body.className = "masonry-body";
      body.innerHTML = `
        <div class="masonry-tag">${item.room}</div>
        <h3>${item.title}</h3>
        <p>${item.caption}</p>
      `;

      card.appendChild(media);
      card.appendChild(body);
      card.addEventListener("click", () => openLightbox(filtered, idx));
      grid.appendChild(card);
    });
  }

  // ---------------------------------------------------------------------------
  // Render Room-by-Room Sections
  // ---------------------------------------------------------------------------
  function renderRooms() {
    const container = document.getElementById("rooms-container");
    container.innerHTML = "";

    DATA.rooms.forEach((room) => {
      const section = document.createElement("article");
      section.className = "room-section";
      section.id = `room-${room.id}`;

      const roomPhotos = DATA.gallery.filter(g => g.room === room.id);
      const roomItems = DATA.shopping.filter(i => i.room === room.id);
      const subtotal = roomItems.reduce((s, i) => s + i.price, 0);

      const left = document.createElement("div");
      left.innerHTML = `
        <div class="room-head">
          <span class="room-code-pill">${room.code}</span>
          <h3>${room.name}</h3>
        </div>
        <div class="room-specs-line">${room.area} • ${room.dims} • ${room.exposure}</div>
        <p class="room-desc">${room.description}</p>
        <div class="room-sun-box"><strong>Nota tecnica &amp; luce:</strong> ${room.sunNote}</div>
      `;

      if (roomPhotos.length > 0) {
        const strip = document.createElement("div");
        strip.className = "room-photo-strip";
        roomPhotos.forEach((photo, idx) => {
          const thumb = document.createElement("div");
          thumb.className = "room-thumb";
          thumb.appendChild(createMediaEl(photo));
          thumb.addEventListener("click", () => openLightbox(roomPhotos, idx));
          strip.appendChild(thumb);
        });
        left.appendChild(strip);
      } else {
        const note = document.createElement("div");
        note.className = "room-no-photo-note";
        note.innerHTML = `<strong>Finiture coordinate con R6:</strong> stesso mobile sospeso in noce, specchio arrotondato, ottone spazzolato e luce calda 2700K in formato compatto da 60 cm.`;
        left.appendChild(note);
      }

      const right = document.createElement("aside");
      right.className = "purchase-card";
      right.innerHTML = `
        <div class="purchase-card-head">
          <span>Acquista questa stanza</span>
          <strong>${subtotal > 0 ? formatEUR(subtotal) : "€0"}</strong>
        </div>
      `;

      const itemsWrap = document.createElement("div");
      itemsWrap.className = "purchase-items";
      if (roomItems.length === 0) {
        itemsWrap.innerHTML = `<p style="margin:0;font-size:14px;color:var(--muted)">Nessun acquisto obbligatorio in Fase 1: gli arredi principali sono già presenti o portati da casa.</p>`;
      } else {
        roomItems.forEach((item) => {
          const done = checkedSet.has(item.id);
          const row = document.createElement("div");
          row.className = "purchase-item" + (done ? " is-done" : "");
          row.innerHTML = `
            <input type="checkbox" ${done ? "checked" : ""} aria-label="Segna ${item.name} come ordinato" />
            <div>
              <div class="pi-name">${item.name}</div>
              <div class="pi-meta">${item.vendor} • ${item.spec}</div>
            </div>
            <div class="pi-right">
              <span class="pi-price">${formatEUR(item.price)}</span>
              ${item.url ? `<a href="${item.url}" target="_blank" rel="noopener noreferrer" class="pi-link">Acquista ↗</a>` : ""}
            </div>
          `;
          row.querySelector("input").addEventListener("change", () => toggleChecked(item.id));
          itemsWrap.appendChild(row);
        });
      }
      right.appendChild(itemsWrap);

      if (room.alreadyOwned && room.alreadyOwned.length) {
        const owned = document.createElement("div");
        owned.className = "owned-box";
        owned.innerHTML = `
          <div class="owned-title">Già in casa / Da portare</div>
          <ul>${room.alreadyOwned.map(o => `<li>${o}</li>`).join("")}</ul>
        `;
        right.appendChild(owned);
      }

      section.appendChild(left);
      section.appendChild(right);
      container.appendChild(section);
    });
  }

  // ---------------------------------------------------------------------------
  // Render Master 3-Batch Checkout Tracker
  // ---------------------------------------------------------------------------
  function renderTracker() {
    const allRows = [
      ...DATA.shopping.map(i => ({ ...i, isService: false })),
      ...DATA.services.map(s => ({ ...s, room: "Servizi", isService: true }))
    ];
    const doneCount = allRows.filter(r => checkedSet.has(r.id)).length;
    const doneEuro = allRows.filter(r => checkedSet.has(r.id)).reduce((s, r) => s + r.price, 0);
    const pct = Math.round((doneCount / allRows.length) * 100);

    document.getElementById("tracker-summary").innerHTML = `
      <div class="stat-card">
        <div class="stat-label">Arredi (19 voci)</div>
        <div class="stat-val">${formatEUR(DATA.meta.goodsTotal)}</div>
        <div class="stat-sub">3 negozi coordinati</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Consegna, Montaggio &amp; Posa</div>
        <div class="stat-val">${formatEUR(DATA.meta.servicesTotal)}</div>
        <div class="stat-sub">4° piano • zero fatica</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Totale Chiavi in Mano</div>
        <div class="stat-val">${formatEUR(DATA.meta.grandTotal)}</div>
        <div class="stat-sub">Margine €${DATA.meta.budgetCap - DATA.meta.grandTotal} sotto €10.000</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Ordini completati</div>
        <div class="stat-val">${doneCount} / ${allRows.length}</div>
        <div class="stat-sub">${formatEUR(doneEuro)} spuntati (${pct}%)</div>
        <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
      </div>
    `;

    const batches = [
      { id: "ALL", label: `Tutti (${allRows.length})` },
      { id: "lotto1", label: "Lotto 1 • IKEA (€5.267)" },
      { id: "lotto2", label: "Lotto 2 • Westwing (€2.294)" },
      { id: "lotto3", label: "Lotto 3 • Leroy Merlin (€880)" },
      { id: "services", label: "Consegna & Posa (€1.180)" }
    ];

    const bf = document.getElementById("batch-filters");
    bf.innerHTML = "";
    batches.forEach(b => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "filter-pill" + (activeBatch === b.id ? " active" : "");
      btn.textContent = b.label;
      btn.addEventListener("click", () => {
        activeBatch = b.id;
        renderTracker();
      });
      bf.appendChild(btn);
    });

    const filtered = activeBatch === "ALL" ? allRows : allRows.filter(r => r.batch === activeBatch);
    const listEl = document.getElementById("tracker-list");
    listEl.innerHTML = "";

    filtered.forEach(row => {
      const done = checkedSet.has(row.id);
      const el = document.createElement("div");
      el.className = "tracker-row" + (done ? " is-done" : "");
      el.innerHTML = `
        <input type="checkbox" ${done ? "checked" : ""} aria-label="Segna ${row.name}" />
        <span class="vendor-pill batch-${row.batch}">${row.room}</span>
        <div>
          <div class="tr-title">${row.name}</div>
          <div class="tr-spec">${row.vendor} • ${row.spec}</div>
        </div>
        <div class="tr-price">${formatEUR(row.price)}</div>
        ${row.url ? `<a href="${row.url}" target="_blank" rel="noopener noreferrer" class="btn-ghost btn-sm">Apri ↗</a>` : `<span style="font-size:12px;color:var(--muted)">Locale</span>`}
      `;
      el.querySelector("input").addEventListener("change", () => toggleChecked(row.id));
      listEl.appendChild(el);
    });
  }

  // ---------------------------------------------------------------------------
  // Lightbox
  // ---------------------------------------------------------------------------
  const lbEl = document.getElementById("lightbox");
  const lbStage = document.getElementById("lightbox-stage");

  function openLightbox(list, index) {
    lbList = list;
    lbIndex = Math.max(0, index);
    lbMode = "after";
    updateLightboxToggleUI();
    renderLightbox();
    lbEl.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeLightbox() {
    lbEl.hidden = true;
    document.body.style.overflow = "";
  }

  function updateLightboxToggleUI() {
    document.querySelectorAll("[data-lb-mode]").forEach(b => {
      b.classList.toggle("active", b.dataset.lbMode === lbMode);
    });
  }

  function renderLightbox() {
    const item = lbList[lbIndex];
    if (!item) return;
    const toggleWrap = document.getElementById("lightbox-mode-toggle");
    if (toggleWrap) toggleWrap.hidden = !item.beforeFile;
    if (!item.beforeFile) lbMode = "after";
    document.getElementById("lightbox-counter").textContent = `${lbIndex + 1} / ${lbList.length} • ${item.room}`;
    document.getElementById("lightbox-title").textContent = item.title + (lbMode === "before" ? " (Foto Prima)" : "");
    document.getElementById("lightbox-desc").textContent = item.caption;
    lbStage.innerHTML = "";
    lbStage.appendChild(createMediaEl(item, lbMode));
  }

  function stepLightbox(dir) {
    lbIndex = (lbIndex + dir + lbList.length) % lbList.length;
    renderLightbox();
  }

  // ---------------------------------------------------------------------------
  // Init Main App Events
  // ---------------------------------------------------------------------------
  function initApp() {
    renderHero();
    renderPlan();
    setupPlanModeToggle();
    renderGallery();
    renderRooms();
    renderTracker();

    document.getElementById("lock-btn").addEventListener("click", lockApp);
    document.getElementById("footer-lock-btn").addEventListener("click", lockApp);
    document.getElementById("print-btn").addEventListener("click", () => window.print());
    document.getElementById("reset-checks-btn").addEventListener("click", () => {
      if (confirm("Vuoi azzerare tutte le spunte della lista acquisti?")) {
        checkedSet.clear();
        saveChecked();
        renderRooms();
        renderTracker();
      }
    });

    // Local photo tester
    document.getElementById("local-photo-input").addEventListener("change", (e) => {
      const files = Array.from(e.target.files || []);
      if (!files.length) return;
      files.forEach(f => localPhotoMap.set(f.name.toLowerCase(), URL.createObjectURL(f)));
      renderHero();
      renderGallery();
      renderRooms();
    });

    // Lightbox events
    document.getElementById("lightbox-close").addEventListener("click", closeLightbox);
    document.getElementById("lightbox-prev").addEventListener("click", () => stepLightbox(-1));
    document.getElementById("lightbox-next").addEventListener("click", () => stepLightbox(1));
    document.querySelectorAll("[data-lb-mode]").forEach(btn => {
      btn.addEventListener("click", () => {
        lbMode = btn.dataset.lbMode;
        updateLightboxToggleUI();
        renderLightbox();
      });
    });
    document.addEventListener("keydown", (e) => {
      if (lbEl.hidden) return;
      if (e.key === "Escape") closeLightbox();
      if (e.key === "ArrowLeft") stepLightbox(-1);
      if (e.key === "ArrowRight") stepLightbox(1);
    });
  }
})();
