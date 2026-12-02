(() => {
  "use strict";

  const CFG = window.CASA_CONFIG;
  const DATA = window.CASA_DATA;

  // ---------------------------------------------------------------------------
  // Pure-JS SHA-256 fallback (works on file://, HTTP, and HTTPS)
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
  // Auth Gate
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
  // App State
  // ---------------------------------------------------------------------------
  let activeGalleryGroup = "ALL";
  let activeBatch = "ALL";
  let lbList = [];
  let lbIndex = 0;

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

  // ---------------------------------------------------------------------------
  // Mobile Burger Menu
  // ---------------------------------------------------------------------------
  function setupMobileMenu() {
    const burgerBtn = document.getElementById("burger-btn");
    const drawer = document.getElementById("mobile-drawer");
    const backdrop = document.getElementById("mobile-backdrop");
    const mobilePrintBtn = document.getElementById("mobile-print-btn");

    function setOpen(open) {
      burgerBtn.setAttribute("aria-expanded", String(open));
      burgerBtn.setAttribute("aria-label", open ? "Chiudi menu di navigazione" : "Apri menu di navigazione");
      drawer.hidden = !open;
      backdrop.hidden = !open;
    }

    burgerBtn.addEventListener("click", () => {
      const isOpen = burgerBtn.getAttribute("aria-expanded") === "true";
      setOpen(!isOpen);
    });

    backdrop.addEventListener("click", () => setOpen(false));

    drawer.querySelectorAll(".drawer-link").forEach((link) => {
      link.addEventListener("click", () => setOpen(false));
    });

    mobilePrintBtn.addEventListener("click", () => {
      setOpen(false);
      setTimeout(() => window.print(), 120);
    });

    window.addEventListener("resize", () => {
      if (window.innerWidth > 768) setOpen(false);
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && burgerBtn.getAttribute("aria-expanded") === "true") {
        setOpen(false);
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Before / After Floor Plan Comparison Dragger
  // ---------------------------------------------------------------------------
  function setupFloorPlanDragger() {
    const frame = document.getElementById("plan-compare");
    const divider = document.getElementById("compare-divider");
    const jumpBtns = document.querySelectorAll("[data-split-jump]");

    let splitPct = 50;
    let dragging = false;

    function updateSplit(pct) {
      splitPct = Math.max(0, Math.min(100, pct));
      frame.style.setProperty("--split", splitPct.toFixed(2) + "%");
      divider.setAttribute("aria-valuenow", String(Math.round(splitPct)));
      jumpBtns.forEach((b) => {
        const target = Number(b.dataset.splitJump);
        b.classList.toggle("active", Math.abs(splitPct - target) < 3);
      });
    }

    function pctFromClientX(clientX) {
      const rect = frame.getBoundingClientRect();
      return ((clientX - rect.left) / rect.width) * 100;
    }

    // Drag smoothly from the divider/handle (prevents blocking vertical mobile scroll)
    divider.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      dragging = true;
      frame.classList.add("is-dragging");
      if (divider.setPointerCapture) divider.setPointerCapture(e.pointerId);
      updateSplit(pctFromClientX(e.clientX));
    });

    divider.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      updateSplit(pctFromClientX(e.clientX));
    });

    function endDrag(e) {
      if (!dragging) return;
      dragging = false;
      frame.classList.remove("is-dragging");
      if (e && divider.releasePointerCapture) {
        try { divider.releasePointerCapture(e.pointerId); } catch (_) {}
      }
    }

    divider.addEventListener("pointerup", endDrag);
    divider.addEventListener("pointercancel", endDrag);

    // Desktop click-and-drag anywhere on the floor plan; mobile tap-to-jump without blocking vertical scroll
    frame.addEventListener("pointerdown", (e) => {
      if (e.target.closest("#compare-divider")) return;
      if (e.pointerType === "mouse") {
        e.preventDefault();
        dragging = true;
        frame.classList.add("is-dragging");
        if (frame.setPointerCapture) frame.setPointerCapture(e.pointerId);
        updateSplit(pctFromClientX(e.clientX));
      }
    });

    frame.addEventListener("pointermove", (e) => {
      if (!dragging || e.pointerType !== "mouse") return;
      updateSplit(pctFromClientX(e.clientX));
    });

    frame.addEventListener("pointerup", (e) => {
      if (e.pointerType === "mouse") {
        dragging = false;
        frame.classList.remove("is-dragging");
      }
    });

    frame.addEventListener("click", (e) => {
      if (e.target.closest("#compare-divider")) return;
      updateSplit(pctFromClientX(e.clientX));
    });

    // Keyboard accessibility
    divider.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") { e.preventDefault(); updateSplit(splitPct - 5); }
      if (e.key === "ArrowRight") { e.preventDefault(); updateSplit(splitPct + 5); }
      if (e.key === "Home") { e.preventDefault(); updateSplit(0); }
      if (e.key === "End") { e.preventDefault(); updateSplit(100); }
    });

    // Quick preset buttons (Vuota / 50-50 / Arredata)
    jumpBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        updateSplit(Number(btn.dataset.splitJump));
      });
    });

    updateSplit(50);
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
    const heroPhotos = DATA.gallery
      .filter(g => typeof g.heroSlot === "number")
      .sort((a, b) => a.heroSlot - b.heroSlot);

    heroPhotos.forEach((photo) => {
      const tile = document.createElement("div");
      tile.className = "bento-tile";
      tile.innerHTML = `<img src="${photo.file}" alt="${photo.title}" loading="eager" />`;
      tile.addEventListener("click", () => {
        const idx = DATA.gallery.findIndex(x => x.id === photo.id);
        openLightbox(DATA.gallery, idx);
      });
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
  // Render Uniform Walk-Through Photo Grid (Entrance -> Top-Right)
  // ---------------------------------------------------------------------------
  function renderGallery() {
    const filterEl = document.getElementById("gallery-filters");
    const tabs = [
      { id: "ALL", label: `Tutte (${DATA.gallery.length})` },
      { id: "ingresso", label: "Ingresso & Corridoio" },
      { id: "salone", label: "Salone" },
      { id: "cucina", label: "Cucina" },
      { id: "bagno-principale", label: "Bagno Principale" },
      { id: "camera", label: "Camera Padronale" },
      { id: "sala-tv", label: "Sala TV" },
      { id: "studio", label: "Studio" }
    ];

    filterEl.innerHTML = "";
    tabs.forEach(tab => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "filter-pill" + (activeGalleryGroup === tab.id ? " active" : "");
      btn.textContent = tab.label;
      btn.addEventListener("click", () => {
        activeGalleryGroup = tab.id;
        renderGallery();
      });
      filterEl.appendChild(btn);
    });

    const filtered = activeGalleryGroup === "ALL"
      ? DATA.gallery
      : DATA.gallery.filter(g => g.group === activeGalleryGroup);

    const grid = document.getElementById("photo-grid");
    grid.innerHTML = "";
    filtered.forEach((item, idx) => {
      const card = document.createElement("article");
      card.className = "photo-card";
      card.innerHTML = `
        <div class="photo-media">
          <img src="${item.file}" alt="${item.title}" loading="lazy" />
          <span class="photo-step-badge">${item.roomLabel}</span>
        </div>
        <div class="photo-body">
          <h3>${item.title}</h3>
          <p>${item.caption}</p>
        </div>
      `;
      card.addEventListener("click", () => openLightbox(filtered, idx));
      grid.appendChild(card);
    });
  }

  // ---------------------------------------------------------------------------
  // Render Room-by-Room Sections (Entrance -> Top-Right)
  // ---------------------------------------------------------------------------
  function renderRooms() {
    const container = document.getElementById("rooms-container");
    container.innerHTML = "";

    DATA.rooms.forEach((room) => {
      const section = document.createElement("article");
      section.className = "room-section";
      section.id = `room-${room.id}`;

      const roomPhotos = DATA.gallery.filter(g => g.roomId === room.id);
      const roomItems = DATA.shopping.filter(i => i.roomId === room.id);
      const subtotal = roomItems.reduce((s, i) => s + i.price, 0);

      const left = document.createElement("div");
      left.innerHTML = `
        <div class="room-head">
          <h3>${room.name}</h3>
        </div>
        <div class="room-specs-line">${room.area} • ${room.dims} • ${room.exposure}</div>
        <p class="room-desc">${room.description}</p>
        <div class="room-sun-box"><strong>Luce &amp; comfort:</strong> ${room.sunNote}</div>
      `;

      if (roomPhotos.length > 0) {
        const strip = document.createElement("div");
        strip.className = "room-photo-strip";
        roomPhotos.forEach((photo, idx) => {
          const thumb = document.createElement("div");
          thumb.className = "room-thumb";
          thumb.innerHTML = `<img src="${photo.file}" alt="${photo.title}" loading="lazy" />`;
          thumb.addEventListener("click", () => openLightbox(roomPhotos, idx));
          strip.appendChild(thumb);
        });
        left.appendChild(strip);
      } else {
        const note = document.createElement("div");
        note.className = "room-no-photo-note";
        note.innerHTML = `<strong>Finiture coordinate con il Bagno Principale:</strong> stesso mobile sospeso in noce, specchio arrotondato, ottone spazzolato e luce calda 2700K in formato compatto da 60 cm.`;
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
      ...DATA.services.map(s => ({ ...s, isService: true }))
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
        <span class="vendor-pill batch-${row.batch}">${row.roomLabel}</span>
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
    renderLightbox();
    lbEl.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeLightbox() {
    lbEl.hidden = true;
    document.body.style.overflow = "";
  }

  function renderLightbox() {
    const item = lbList[lbIndex];
    if (!item) return;
    document.getElementById("lightbox-counter").textContent = `${lbIndex + 1} / ${lbList.length} • ${item.roomLabel}`;
    document.getElementById("lightbox-title").textContent = item.title;
    document.getElementById("lightbox-desc").textContent = item.caption;
    lbStage.innerHTML = `<img src="${item.file}" alt="${item.title}" />`;
  }

  function stepLightbox(dir) {
    lbIndex = (lbIndex + dir + lbList.length) % lbList.length;
    renderLightbox();
  }

  // ---------------------------------------------------------------------------
  // Init Main App
  // ---------------------------------------------------------------------------
  function initApp() {
    setupMobileMenu();
    setupFloorPlanDragger();
    renderHero();
    renderGallery();
    renderRooms();
    renderTracker();

    document.getElementById("print-btn").addEventListener("click", () => window.print());
    document.getElementById("reset-checks-btn").addEventListener("click", () => {
      if (confirm("Vuoi azzerare tutte le spunte della lista acquisti?")) {
        checkedSet.clear();
        saveChecked();
        renderRooms();
        renderTracker();
      }
    });

    document.getElementById("lightbox-close").addEventListener("click", closeLightbox);
    document.getElementById("lightbox-prev").addEventListener("click", () => stepLightbox(-1));
    document.getElementById("lightbox-next").addEventListener("click", () => stepLightbox(1));
    document.addEventListener("keydown", (e) => {
      if (lbEl.hidden) return;
      if (e.key === "Escape") closeLightbox();
      if (e.key === "ArrowLeft") stepLightbox(-1);
      if (e.key === "ArrowRight") stepLightbox(1);
    });
  }
})();
