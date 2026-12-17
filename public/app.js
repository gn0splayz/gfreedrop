(() => {
  const GIVEAWAYS_URL = "https://www.gamerpower.com/api/giveaways?platform=pc";
  const F2P_URL = "https://www.freetogame.com/api/games?platform=pc&sort-by=popularity";
  const F2P_PAGE = 24;

  const $ = (sel) => document.querySelector(sel);
  const state = {
    drops: null,
    f2p: null,
    store: "all",
    genre: "all",
    f2pLimit: F2P_PAGE,
  };

  // ---------- helpers ----------
  const parseDate = (s) => {
    if (!s || s === "N/A") return null;
    const d = new Date(s.replace(" ", "T") + "Z");
    return isNaN(d) ? null : d;
  };
  const parseWorth = (w) => {
    const n = parseFloat(String(w || "").replace(/[^0-9.]/g, ""));
    return isNaN(n) ? 0 : n;
  };
  const money = (n) => "$" + n.toLocaleString("en-US", { maximumFractionDigits: 0 });
  const safeUrl = (u) => {
    try {
      const url = new URL(u);
      return url.protocol === "https:" || url.protocol === "http:" ? url.href : "#";
    } catch { return "#"; }
  };
  const cleanTitle = (t) => t.replace(/\s*\((Steam|Epic Games|GOG|Itch\.io|IndieGala|Ubisoft|EA|Origin|Battle\.net|Amazon Prime|Prime Gaming)\)\s*/gi, " ").replace(/\s*Giveaway\s*$/i, "").trim();

  const STORES = [
    { key: "steam", label: "Steam", test: (p, t) => /steam/i.test(p) || /\(steam\)/i.test(t) },
    { key: "epic", label: "Epic Games", test: (p, t) => /epic/i.test(p) || /\(epic/i.test(t) },
    { key: "gog", label: "GOG", test: (p, t) => /\bgog\b/i.test(p) || /\(gog\)/i.test(t) },
    { key: "itch", label: "Itch.io", test: (p) => /itch/i.test(p) },
    { key: "drmfree", label: "DRM-Free", test: (p) => /drm-free/i.test(p) },
  ];
  const storeOf = (g) => {
    const s = STORES.find((s) => s.test(g.platforms || "", g.title || ""));
    return s || { key: "other", label: "Other" };
  };

  const timeLeft = (end) => {
    if (!end) return { text: "No end date", cls: "" };
    const ms = end - Date.now();
    if (ms <= 0) return { text: "Ending now", cls: "soon" };
    const h = Math.floor(ms / 36e5);
    const d = Math.floor(h / 24);
    const text = d >= 1 ? `${d}d ${h % 24}h left` : h >= 1 ? `${h}h ${Math.floor((ms % 36e5) / 6e4)}m left` : `${Math.max(1, Math.floor(ms / 6e4))}m left`;
    return { text, cls: h < 48 ? "soon" : d < 7 ? "week" : "" };
  };

  const skeletons = (el, n = 8) => {
    el.innerHTML = "";
    for (let i = 0; i < n; i++) {
      const s = document.createElement("div");
      s.className = "skeleton";
      el.appendChild(s);
    }
  };
  const emptyState = (el, title, msg, retry) => {
    el.innerHTML = "";
    const box = document.createElement("div");
    box.className = "empty";
    const strong = document.createElement("strong");
    strong.textContent = title;
    box.append(strong, document.createTextNode(msg));
    if (retry) {
      const b = document.createElement("button");
      b.textContent = "Try again";
      b.addEventListener("click", retry);
      box.append(document.createElement("br"), b);
    }
    el.appendChild(box);
  };

  async function getJSON(url) {
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data)) throw new Error("Unexpected response");
    return data;
  }

  // ---------- drops ----------
  async function loadDrops() {
    const grid = $("#drops-grid");
    skeletons(grid);
    try {
      const raw = await getJSON(GIVEAWAYS_URL);
      state.drops = raw
        .filter((g) => (g.status || "Active") === "Active")
        .map((g, i) => ({
          ...g,
          _i: i,
          _store: storeOf(g),
          _end: parseDate(g.end_date),
          _pub: parseDate(g.published_date),
          _worth: parseWorth(g.worth),
          _title: cleanTitle(g.title || ""),
        }))
        .filter((g) => !g._end || g._end > Date.now());
      renderStats();
      renderStoreChips();
      renderDrops();
    } catch (e) {
      console.error(e);
      emptyState(grid, "Couldn't load drops.", "The giveaway feed is unavailable right now.", loadDrops);
    }
  }

  function renderStats() {
    const all = state.drops;
    const games = all.filter((g) => g.type === "Game");
    $("#stat-count").textContent = all.length;
    $("#stat-worth").textContent = money(all.reduce((s, g) => s + g._worth, 0));
    $("#stat-ending").textContent = all.filter((g) => g._end && g._end - Date.now() < 48 * 36e5).length;
    document.title = `gfreedrop: ${games.length} free PC games right now`;
  }

  function renderStoreChips() {
    const wrap = $("#store-chips");
    const type = $("#drop-type").value;
    const pool = state.drops.filter((g) => type === "all" || g.type === type);
    const counts = {};
    pool.forEach((g) => (counts[g._store.key] = (counts[g._store.key] || 0) + 1));
    if (state.store !== "all" && !counts[state.store]) state.store = "all";
    const opts = [{ key: "all", label: "All stores", n: pool.length }]
      .concat([...STORES, { key: "other", label: "Other" }].filter((s) => counts[s.key]).map((s) => ({ ...s, n: counts[s.key] })));
    wrap.innerHTML = "";
    opts.forEach((o) => {
      const b = document.createElement("button");
      b.className = "chip";
      b.type = "button";
      b.setAttribute("aria-pressed", String(state.store === o.key));
      b.textContent = o.label;
      const small = document.createElement("small");
      small.textContent = o.n;
      b.appendChild(small);
      b.addEventListener("click", () => {
        state.store = o.key;
        wrap.querySelectorAll(".chip").forEach((c) => c.setAttribute("aria-pressed", String(c === b)));
        renderDrops();
      });
      wrap.appendChild(b);
    });
  }

  function renderDrops() {
    if (!state.drops) return;
    const grid = $("#drops-grid");
    const q = $("#drop-search").value.trim().toLowerCase();
    const type = $("#drop-type").value;
    const sort = $("#drop-sort").value;

    let list = state.drops.filter((g) =>
      (state.store === "all" || g._store.key === state.store) &&
      (type === "all" || g.type === type) &&
      (!q || g.title.toLowerCase().includes(q) || (g.description || "").toLowerCase().includes(q))
    );
    const byEnd = (a, b) => (a._end ? a._end.getTime() : Infinity) - (b._end ? b._end.getTime() : Infinity);
    const sorters = {
      newest: (a, b) => (b._pub || 0) - (a._pub || 0) || a._i - b._i,
      ending: byEnd,
      value: (a, b) => b._worth - a._worth,
      popular: (a, b) => (b.users || 0) - (a.users || 0),
    };
    list.sort(sorters[sort] || sorters.newest);

    grid.innerHTML = "";
    if (!list.length) {
      emptyState(grid, "No drops match.", "Try a different store, type or search.");
      return;
    }
    const tpl = $("#drop-card");
    const frag = document.createDocumentFragment();
    list.forEach((g, i) => {
      const node = tpl.content.cloneNode(true);
      const card = node.querySelector(".card");
      card.style.animationDelay = Math.min(i, 12) * 30 + "ms";
      const claimUrl = safeUrl(g.open_giveaway_url || g.gamerpower_url);
      const thumb = node.querySelector(".thumb");
      thumb.href = claimUrl;
      thumb.setAttribute("aria-label", `Claim ${g._title}`);
      const img = node.querySelector("img");
      img.src = safeUrl(g.thumbnail);
      img.alt = g._title;
      node.querySelector(".store").textContent = g._store.label;
      node.querySelector(".kind").textContent = g.type === "Game" ? "Full game" : g.type;
      const t = timeLeft(g._end);
      const timer = node.querySelector(".timer");
      timer.textContent = t.text;
      if (t.cls) timer.classList.add(t.cls);
      if (g._end) { timer.title = "Ends " + g._end.toLocaleString(); timer.dataset.end = g._end.getTime(); }
      node.querySelector("h3").textContent = g._title;
      node.querySelector(".desc").textContent = g.description || "";
      const s = node.querySelector(".price s");
      if (g._worth > 0) s.textContent = g.worth; else s.remove();
      const claim = node.querySelector(".claim");
      claim.href = claimUrl;
      claim.setAttribute("aria-label", `Claim ${g._title} for free`);
      frag.appendChild(node);
    });
    grid.appendChild(frag);
  }

  // ---------- free to play ----------
  async function loadF2P() {
    const grid = $("#f2p-grid");
    skeletons(grid);
    try {
      const raw = await getJSON(F2P_URL);
      state.f2p = raw.map((g, i) => ({ ...g, _i: i, _genre: (g.genre || "Other").trim() }));
      renderGenreChips();
      renderF2P();
    } catch (e) {
      console.error(e);
      state.f2p = null;
      emptyState(grid, "Couldn't load games.", "The free-to-play catalog is unavailable right now.", loadF2P);
    }
  }

  function renderGenreChips() {
    const wrap = $("#genre-chips");
    const counts = {};
    state.f2p.forEach((g) => (counts[g._genre] = (counts[g._genre] || 0) + 1));
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 10);
    const opts = [["all", state.f2p.length]].concat(top);
    wrap.innerHTML = "";
    opts.forEach(([key, n]) => {
      const b = document.createElement("button");
      b.className = "chip";
      b.type = "button";
      b.setAttribute("aria-pressed", String(state.genre === key));
      b.textContent = key === "all" ? "All genres" : key;
      const small = document.createElement("small");
      small.textContent = n;
      b.appendChild(small);
      b.addEventListener("click", () => {
        state.genre = key;
        state.f2pLimit = F2P_PAGE;
        wrap.querySelectorAll(".chip").forEach((c) => c.setAttribute("aria-pressed", String(c === b)));
        renderF2P();
      });
      wrap.appendChild(b);
    });
  }

  function renderF2P() {
    if (!state.f2p) return;
    const grid = $("#f2p-grid");
    const more = $("#f2p-more");
    const q = $("#f2p-search").value.trim().toLowerCase();
    const sort = $("#f2p-sort").value;

    let list = state.f2p.filter((g) =>
      (state.genre === "all" || g._genre === state.genre) &&
      (!q || g.title.toLowerCase().includes(q) || (g.publisher || "").toLowerCase().includes(q))
    );
    if (sort === "release-date") list.sort((a, b) => String(b.release_date).localeCompare(String(a.release_date)));
    else if (sort === "alphabetical") list.sort((a, b) => a.title.localeCompare(b.title));
    else list.sort((a, b) => a._i - b._i);

    grid.innerHTML = "";
    if (!list.length) {
      more.hidden = true;
      emptyState(grid, "No games match.", "Try a different genre or search.");
      return;
    }
    const tpl = $("#f2p-card");
    const frag = document.createDocumentFragment();
    list.slice(0, state.f2pLimit).forEach((g, i) => {
      const node = tpl.content.cloneNode(true);
      node.querySelector(".card").style.animationDelay = Math.min(i % F2P_PAGE, 12) * 30 + "ms";
      const url = safeUrl(g.game_url || g.freetogame_profile_url);
      const thumb = node.querySelector(".thumb");
      thumb.href = url;
      thumb.setAttribute("aria-label", `Play ${g.title}`);
      const img = node.querySelector("img");
      img.src = safeUrl(g.thumbnail);
      img.alt = g.title;
      node.querySelector(".store").textContent = g._genre;
      node.querySelector(".kind").textContent = /browser/i.test(g.platform || "") ? "Browser" : "PC";
      const year = String(g.release_date || "").slice(0, 4);
      node.querySelector(".date").textContent = /^\d{4}$/.test(year) ? year : "";
      node.querySelector("h3").textContent = g.title;
      node.querySelector(".desc").textContent = g.short_description || "";
      node.querySelector(".pub").textContent = g.publisher || "";
      const claim = node.querySelector(".claim");
      claim.href = url;
      claim.setAttribute("aria-label", `Play ${g.title} for free`);
      frag.appendChild(node);
    });
    grid.appendChild(frag);
    more.hidden = list.length <= state.f2pLimit;
    more.textContent = `Show more (${list.length - state.f2pLimit} left)`;
  }

  // ---------- tabs ----------
  function showTab(name, push) {
    const tabs = document.querySelectorAll('[role="tab"]');
    tabs.forEach((t) => {
      const on = t.dataset.tab === name;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
    });
    if (name === "f2p" && !state.f2p) loadF2P();
    if (push) history.replaceState(null, "", name === "f2p" ? "#free-to-play" : location.pathname);
  }
  document.querySelectorAll('[role="tab"]').forEach((t, i, all) => {
    t.addEventListener("click", () => showTab(t.dataset.tab, true));
    t.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const next = all[(i + (e.key === "ArrowRight" ? 1 : all.length - 1)) % all.length];
      next.focus();
      showTab(next.dataset.tab, true);
    });
  });

  // ---------- wire up ----------
  let dTimer, fTimer;
  $("#drop-search").addEventListener("input", () => { clearTimeout(dTimer); dTimer = setTimeout(renderDrops, 120); });
  $("#drop-type").addEventListener("change", () => { if (state.drops) renderStoreChips(); renderDrops(); });
  $("#drop-sort").addEventListener("change", renderDrops);
  $("#f2p-search").addEventListener("input", () => { clearTimeout(fTimer); fTimer = setTimeout(() => { state.f2pLimit = F2P_PAGE; renderF2P(); }, 120); });
  $("#f2p-sort").addEventListener("change", () => { state.f2pLimit = F2P_PAGE; renderF2P(); });
  $("#f2p-more").addEventListener("click", () => { state.f2pLimit += F2P_PAGE; renderF2P(); });

  // Keep countdowns fresh
  setInterval(() => {
    document.querySelectorAll("#drops-grid .timer[data-end]").forEach((el) => {
      const t = timeLeft(new Date(Number(el.dataset.end)));
      el.textContent = t.text;
      el.classList.remove("soon", "week");
      if (t.cls) el.classList.add(t.cls);
    });
  }, 60_000);

  loadDrops();
  showTab(location.hash === "#free-to-play" ? "f2p" : "drops", false);
})();
