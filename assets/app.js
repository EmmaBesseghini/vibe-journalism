/* Vibe Journalism Archive — vanilla JS, no build step. */
(function () {
  "use strict";

  const REL_ORDER = { High: 0, Medium: 1, Low: 2 };
  const RELS = ["High", "Medium", "Low"];
  const CRITS = ["C1", "C2", "C3", "C4", "C5"];
  const CRIT_SHORT = {
    C1: "Building for news",
    C2: "Natural language to gen AI",
    C3: "Iteration",
    C4: "Journalists as builders",
    C5: "Human verification",
  };
  const STATUS_LABEL = { met: "Met", partial: "Partial / weak", missing: "Missing / not documented", unknown: "Not stated" };
  const DIMS = [
    ["education", "Education"],
    ["accessibility", "Accessibility"],
    ["inclusivity", "Inclusivity"],
    ["sdgs", "SDGs"],
    ["environment", "Environment"],
  ];
  const FLAGS = {
    USA: "🇺🇸", Italy: "🇮🇹", UK: "🇬🇧", Germany: "🇩🇪", Canada: "🇨🇦", Netherlands: "🇳🇱", Ukraine: "🇺🇦",
    Norway: "🇳🇴", Ireland: "🇮🇪", Philippines: "🇵🇭", International: "🌐", Switzerland: "🇨🇭", Colombia: "🇨🇴",
    Greece: "🇬🇷", Nigeria: "🇳🇬", France: "🇫🇷", Argentina: "🇦🇷", Brazil: "🇧🇷", Uganda: "🇺🇬", Venezuela: "🇻🇪",
    Finland: "🇫🇮", Portugal: "🇵🇹", Sweden: "🇸🇪", India: "🇮🇳", Croatia: "🇭🇷", Austria: "🇦🇹", Spain: "🇪🇸",
    Russia: "🇷🇺", Syria: "🇸🇾", China: "🇨🇳", Iran: "🇮🇷", Ghana: "🇬🇭", Cameroon: "🇨🇲", Indonesia: "🇮🇩",
    Liberia: "🇱🇷", "Sierra Leone": "🇸🇱", "The Gambia": "🇬🇲", Belgium: "🇧🇪", Denmark: "🇩🇰", Poland: "🇵🇱",
    Australia: "🇦🇺", Japan: "🇯🇵", Mexico: "🇲🇽", Kenya: "🇰🇪", "South Africa": "🇿🇦",
  };
  const SORTS = { relevance: "Relevance (High → Low)", title: "Title (A → Z)", id: "Case number" };

  let CASES = [];
  let META = {};
  let INDEX = new Map();
  let lastArchiveHash = "#/";

  const $ = (s, el = document) => el.querySelector(s);
  const main = $("#main");

  const cap = (s) => String(s || "").charAt(0).toUpperCase() + String(s || "").slice(1);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const flag = (c) => FLAGS[c] || "";
  const countriesOf = (c) => [c.country, ...(c.additional_countries || [])];
  const critStatus = (c, k) => (c.criteria && c.criteria[k]) || "unknown";
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return ""; } };

  /* ---------- Data ---------- */
  async function load() {
    try {
      if (window.__VJ_DATA__) {
        CASES = window.__VJ_DATA__.cases;
        META = window.__VJ_DATA__.meta;
      } else {
        const [c, m] = await Promise.all([fetch("data/cases.json"), fetch("data/meta.json")]);
        if (!c.ok) throw new Error("cases.json " + c.status);
        CASES = await c.json();
        META = m.ok ? await m.json() : {};
      }
    } catch (err) {
      main.innerHTML = `<div class="empty"><h2>Could not load the data</h2><p>${esc(err.message)}. If you opened the file directly from disk, serve the folder with <code>python -m http.server</code>.</p></div>`;
      return;
    }
    CASES.forEach((c) => {
      c._search = norm([c.title, c.description, c.why_relevant, countriesOf(c).join(" "), c.education, c.accessibility, c.inclusivity, c.sdgs].join(" "));
      INDEX.set(String(c.id), c);
    });
    $("#footer-meta").innerHTML = `${CASES.length} cases · data updated ${esc(META.updated || "")}${META.source_file ? " · source: " + esc(META.source_file) : ""}`;
    const today = $("#today");
    if (today) today.textContent = new Date().toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
    window.addEventListener("hashchange", route);
    route();
  }

  /* ---------- State <-> URL ---------- */
  function readState(hash = location.hash) {
    const q = hash.split("?")[1] || "";
    const p = new URLSearchParams(q);
    const list = (k) => (p.get(k) ? p.get(k).split(",").filter(Boolean) : []);
    return {
      q: p.get("q") || "",
      rel: list("rel"),
      country: list("country"),
      crit: list("crit"),
      dim: list("dim"),
      sort: SORTS[p.get("sort")] ? p.get("sort") : "relevance",
    };
  }
  function stateToHash(s) {
    const p = new URLSearchParams();
    if (s.q) p.set("q", s.q);
    ["rel", "country", "crit", "dim"].forEach((k) => s[k].length && p.set(k, s[k].join(",")));
    if (s.sort !== "relevance") p.set("sort", s.sort);
    const qs = p.toString();
    return "#/" + (qs ? "?" + qs : "");
  }

  function filterCases(s, skip) {
    const terms = norm(s.q).split(/\s+/).filter(Boolean);
    return CASES.filter((c) => {
      if (terms.length && !terms.every((t) => c._search.includes(t))) return false;
      if (skip !== "rel" && s.rel.length && !s.rel.includes(c.relevance)) return false;
      if (skip !== "country" && s.country.length && !countriesOf(c).some((x) => s.country.includes(x))) return false;
      if (skip !== "crit" && s.crit.length && !s.crit.every((k) => critStatus(c, k) === "met")) return false;
      if (skip !== "dim" && s.dim.length && !s.dim.every((k) => c[k])) return false;
      return true;
    });
  }
  function sortCases(list, sort) {
    const l = list.slice();
    if (sort === "title") l.sort((a, b) => a.title.localeCompare(b.title));
    else if (sort === "id") l.sort((a, b) => a.id - b.id);
    else l.sort((a, b) => (REL_ORDER[a.relevance] ?? 9) - (REL_ORDER[b.relevance] ?? 9) || a.id - b.id);
    return l;
  }

  /* ---------- Router ---------- */
  function route() {
    const h = location.hash || "#/";
    const m = h.match(/^#\/case\/([^/?]+)/);
    let view = "archive";
    if (m) { view = "case"; renderCase(decodeURIComponent(m[1])); }
    else if (h.startsWith("#/about")) { view = "about"; renderAbout(); }
    else { lastArchiveHash = h; renderArchive(); }
    let navKey = view === "case" ? "" : view;
    if (view === "archive") {
      const st = readState();
      const onlyRel = st.rel.length === 1 && !st.q && !st.country.length && !st.crit.length && !st.dim.length;
      navKey = onlyRel ? "rel-" + st.rel[0] : (activeCount(st) || st.q ? "" : "archive");
    }
    document.querySelectorAll("[data-nav]").forEach((a) => {
      if (a.dataset.nav === navKey) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  }

  /* ---------- Archive ---------- */
  function counts(list, fn) {
    const m = new Map();
    list.forEach((c) => [].concat(fn(c)).forEach((k) => m.set(k, (m.get(k) || 0) + 1)));
    return m;
  }

  function renderArchive() {
    const s = readState();
    const rc = counts(CASES, (c) => c.relevance);
    const cc = [...counts(CASES, (c) => c.country)].sort((a, b) => b[1] - a[1]);
    const total = CASES.length;
    document.title = "Vibe Journalism Archive";

    const def = META.definition || "";
    const shortDef = def.split(/(?<=\.)\s/)[0];

    main.innerHTML = `
      <section class="hero" aria-labelledby="hero-title">
        <div>
          <span class="section-label">The archive</span>
          <h1 id="hero-title">How journalists are building news tools by talking to AI</h1>
          <p>${esc(shortDef)}</p>
          <a class="more" href="#/about">Definition, criteria C1–C5 and relevance scale →</a>
        </div>
        <div class="stats" aria-label="Archive statistics">
          <div class="stat-row"><span class="stat-num">${total}</span><span class="stat-label">cases from ${new Set(CASES.flatMap(countriesOf)).size} countries</span></div>
          <div class="relbar" role="img" aria-label="${RELS.map((r) => `${rc.get(r) || 0} ${r}`).join(", ")}">
            ${RELS.map((r) => `<span class="${r}" style="width:${((rc.get(r) || 0) / total) * 100}%"></span>`).join("")}
          </div>
          <ul class="legend">${RELS.map((r) => `<li><i style="background:var(--${r.toLowerCase()})"></i>${rc.get(r) || 0} ${r}</li>`).join("")}</ul>
          <div class="top-countries">Most represented: ${cc.slice(0, 4).map(([k, v]) => `<strong>${flag(k)} ${esc(k)}</strong> ${v}`).join(" · ")}</div>
        </div>
      </section>

      <div class="archive">
        <aside class="filters" data-open="false" aria-label="Filters">
          <button class="btn filters-toggle" type="button" aria-expanded="false" aria-controls="filters-body">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 5h18M6 12h12M10 19h4"/></svg>
            Filters <span class="fcount"></span>
          </button>
          <div class="filters-body" id="filters-body"></div>
        </aside>
        <section aria-labelledby="results-title">
          <h2 id="results-title" class="visually-hidden">Cases</h2>
          <div class="toolbar">
            <label class="search">
              <span class="visually-hidden">Search cases</span>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
              <input type="search" id="q" placeholder="Search titles, descriptions, motivations…" value="${esc(s.q)}" autocomplete="off">
            </label>
            <label><span class="visually-hidden">Sort by</span>
              <select id="sort">${Object.entries(SORTS).map(([k, v]) => `<option value="${k}"${k === s.sort ? " selected" : ""}>${v}</option>`).join("")}</select>
            </label>
            <button class="btn" id="csv" type="button" title="Download the filtered cases as CSV">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3v12m0 0-4-4m4 4 4-4M4 19h16"/></svg>CSV
            </button>
          </div>
          <div class="result-line" id="result-line" aria-live="polite"></div>
          <ul class="grid" id="grid"></ul>
        </section>
      </div>`;

    const aside = $(".filters");
    $(".filters-toggle").addEventListener("click", (e) => {
      const open = aside.dataset.open !== "true";
      aside.dataset.open = String(open);
      e.currentTarget.setAttribute("aria-expanded", String(open));
    });

    let t;
    $("#q").addEventListener("input", (e) => {
      clearTimeout(t);
      t = setTimeout(() => update({ q: e.target.value.trim() }), 120);
    });
    $("#sort").addEventListener("change", (e) => update({ sort: e.target.value }));
    $("#csv").addEventListener("click", () => exportCSV(sortCases(filterCases(readState()), readState().sort)));

    renderFilters(s);
    renderResults(s);
  }

  function update(patch) {
    const s = Object.assign(readState(), patch);
    const h = stateToHash(s);
    history.replaceState(null, "", h);
    lastArchiveHash = h;
    renderFilters(s);
    renderResults(s);
  }

  function renderFilters(s) {
    const body = $("#filters-body");
    if (!body) return;
    const focusedId = document.activeElement && document.activeElement.id;
    const relC = counts(filterCases(s, "rel"), (c) => c.relevance);
    const critC = counts(filterCases(s, "crit"), (c) => CRITS.filter((k) => critStatus(c, k) === "met"));
    const dimC = counts(filterCases(s, "dim"), (c) => DIMS.filter(([k]) => c[k]).map(([k]) => k));
    const ctyBase = counts(filterCases(s, "country"), countriesOf);
    const allCountries = [...counts(CASES, countriesOf)].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k]) => k);

    const opt = (group, value, label, n, extra = "") => {
      const id = `f-${group}-${value.replace(/\W+/g, "_")}`;
      const checked = s[group].includes(value);
      return `<label class="fopt" for="${id}"><input type="checkbox" id="${id}" data-group="${group}" value="${esc(value)}"${checked ? " checked" : ""}${!n && !checked ? " disabled" : ""}> <span>${label}${extra}</span><span class="cnt">${n || 0}</span></label>`;
    };

    body.innerHTML = `
      <fieldset class="fgroup"><legend>Relevance</legend>
        ${RELS.map((r) => opt("rel", r, `<span class="badge ${r}">${r}</span>`, relC.get(r))).join("")}
      </fieldset>
      <fieldset class="fgroup"><legend>Criteria met</legend>
        ${CRITS.map((k) => opt("crit", k, `<strong>${k}</strong> <span class="hint">${CRIT_SHORT[k]}</span>`, critC.get(k))).join("")}
      </fieldset>
      <fieldset class="fgroup"><legend>Has notes on</legend>
        ${DIMS.filter(([k]) => CASES.some((c) => !c[k])).map(([k, l]) => opt("dim", k, l, dimC.get(k))).join("")}
      </fieldset>
      <fieldset class="fgroup"><legend>Country</legend>
        <div class="country-list">
          ${allCountries.map((k) => opt("country", k, `${flag(k)} ${esc(k)}`, ctyBase.get(k))).join("")}
        </div>
      </fieldset>
      <button type="button" class="clear-btn" id="clear"${activeCount(s) ? "" : " disabled"}>Clear all filters</button>`;

    body.querySelectorAll("input[type=checkbox]").forEach((el) =>
      el.addEventListener("change", () => {
        const g = el.dataset.group;
        const cur = readState()[g];
        update({ [g]: el.checked ? [...cur, el.value] : cur.filter((v) => v !== el.value) });
      })
    );
    $("#clear").addEventListener("click", () => {
      $("#q").value = "";
      update({ q: "", rel: [], country: [], crit: [], dim: [] });
    });
    if (focusedId && focusedId.startsWith("f-")) { const el = document.getElementById(focusedId); if (el) el.focus(); }
    const n = activeCount(s);
    $(".fcount").textContent = n ? `(${n})` : "";
  }

  const activeCount = (s) => s.rel.length + s.country.length + s.crit.length + s.dim.length;

  function renderResults(s) {
    const list = sortCases(filterCases(s), s.sort);
    const chips = [
      ...(s.q ? [["q", s.q, `“${s.q}”`]] : []),
      ...s.rel.map((v) => ["rel", v, v]),
      ...s.crit.map((v) => ["crit", v, `${v} met`]),
      ...s.dim.map((v) => ["dim", v, DIMS.find((d) => d[0] === v)[1]]),
      ...s.country.map((v) => ["country", v, `${flag(v)} ${v}`]),
    ];
    $("#result-line").innerHTML = `<span><strong>${list.length}</strong> of ${CASES.length} cases</span>` +
      chips.map(([g, v, l]) => `<button type="button" class="chip" data-g="${g}" data-v="${esc(v)}" aria-label="Remove filter ${esc(l)}">${esc(l)} <span aria-hidden="true">×</span></button>`).join("");
    $("#result-line").querySelectorAll(".chip").forEach((b) =>
      b.addEventListener("click", () => {
        const g = b.dataset.g;
        if (g === "q") { $("#q").value = ""; update({ q: "" }); }
        else update({ [g]: readState()[g].filter((x) => x !== b.dataset.v) });
      })
    );

    const grid = $("#grid");
    if (!list.length) {
      grid.innerHTML = `<li class="empty" style="grid-column:1/-1"><h2>No cases match</h2><p>Try removing a filter or searching for a different word.</p></li>`;
      return;
    }
    grid.innerHTML = list.map(card).join("");
  }

  function critDots(c) {
    return `<span class="crit" aria-label="Criteria: ${CRITS.map((k) => `${k} ${STATUS_LABEL[critStatus(c, k)]}`).join(", ")}">${CRITS.map((k) => `<span class="${critStatus(c, k)}" aria-hidden="true">${k.slice(1)}</span>`).join("")}</span>`;
  }

  function card(c) {
    return `<li class="card">
      <div class="card-body">
        <div class="card-top"><span class="badge ${esc(c.relevance)}">${esc(c.relevance)}</span><span>${flag(c.country)} ${esc(c.country)}${c.additional_countries.length ? ` +${c.additional_countries.length}` : ""}</span></div>
        <h2><a href="#/case/${c.id}">${esc(c.title)}</a></h2>
        <p>${esc(c.description)}</p>
      </div>
      <div class="card-foot"><span>Case #${c.id}</span>${critDots(c)}</div>
    </li>`;
  }

  /* ---------- Case detail ---------- */
  function renderCase(id) {
    const c = INDEX.get(String(id));
    if (!c) {
      main.innerHTML = `<div class="detail"><a class="back" href="${lastArchiveHash}">← Back to archive</a><div class="empty"><h2>Case not found</h2><p>There is no case #${esc(id)}.</p></div></div>`;
      return;
    }
    document.title = `${c.title} · Vibe Journalism Archive`;
    // prev / next follow the current archive filters and sort
    const s = readState(lastArchiveHash);
    let seq = sortCases(filterCases(s), s.sort);
    if (!seq.includes(c)) seq = sortCases(CASES, "relevance");
    const i = seq.indexOf(c);
    const prev = seq[i - 1], next = seq[i + 1];

    const dims = DIMS.filter(([k]) => c[k]);
    main.innerHTML = `
      <article class="detail">
        <a class="back" href="${lastArchiveHash}">← Back to archive</a>
        <div class="detail-meta">
          <span class="badge ${esc(c.relevance)}">${esc(c.relevance)} relevance</span>
        </div>
        <h1>${esc(c.title)}</h1>
        <div class="byline">
          <span><b>Case #${c.id}</b></span>
          <span>${countriesOf(c).map((x) => `${flag(x)} ${esc(x)}`).join(" · ")}</span>
          <span>${c.sources.length} source${c.sources.length === 1 ? "" : "s"}</span>
        </div>
        <p class="lead">${esc(c.description)}</p>

        <section class="section" aria-labelledby="why-h">
          <h2 id="why-h">The assessment: ${esc(c.relevance.toLowerCase())} relevance</h2>
          <div class="crit-table">
            ${CRITS.map((k) => { const st = critStatus(c, k); return `<div class="crit-cell ${st}"><b>${k}</b>${CRIT_SHORT[k]}<div class="st">${STATUS_LABEL[st]}</div></div>`; }).join("")}
          </div>
          <p class="crit-note">Criteria status is extracted automatically from the assessment below; the text is authoritative.</p>
          <div class="why ${esc(c.relevance)}"><p>${esc(c.why_relevant)}</p></div>
        </section>

        ${dims.length ? `<section class="section" aria-labelledby="dims-h"><h2 id="dims-h">Relevance to other dimensions</h2>
          <div class="dims">${dims.map(([k, l]) => `<div class="dim"><h3>${l}</h3><p>${esc(c[k])}</p></div>`).join("")}</div></section>` : ""}

        ${c.sources.length ? `<section class="section" aria-labelledby="src-h"><h2 id="src-h">Sources</h2>
          <ul class="sources">${c.sources.map((x) => x.url
            ? `<li><span class="host">${esc(host(x.url))}</span><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.label || x.url)}</a></li>`
            : `<li>${esc(x.label)}</li>`).join("")}</ul></section>` : ""}

        <nav class="pager" aria-label="Other cases">
          ${prev ? `<a class="prev" href="#/case/${prev.id}"><small>← Previous</small>${esc(prev.title)}</a>` : ""}
          ${next ? `<a class="next" href="#/case/${next.id}"><small>Next →</small>${esc(next.title)}</a>` : ""}
        </nav>
      </article>`;
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
  }

  /* ---------- About ---------- */
  function renderAbout() {
    document.title = "About · Vibe Journalism Archive";
    const txt = META.criteria_text || "";
    const crit = [...txt.matchAll(/C([1-5])\s*[–-]\s*([^:\n]+):\s*([^\n]+)/g)];
    const scale = [...txt.matchAll(/^(High|Medium|Low):\s*(.+)$/gm)];
    const rc = counts(CASES, (c) => c.relevance);
    main.innerHTML = `
      <article class="about">
        <span class="section-label">About &amp; criteria</span>
        <h1>What is vibe journalism?</h1>
        <blockquote class="definition">${esc(META.definition)}</blockquote>

        <h2>The five criteria</h2>
        <p>Each case in the archive is assessed against five criteria.</p>
        <ol class="criteria-list">
          ${crit.map((m) => `<li><span class="code">C${m[1]}</span><strong>${esc(m[2].trim())}</strong><span>${esc(cap(m[3].trim()))}</span></li>`).join("")}
        </ol>

        <h2>Relevance scale</h2>
        <div class="scale">
          ${scale.map((m) => `<div><span><a class="badge ${m[1]}" href="#/?rel=${m[1]}">${m[1]} · ${rc.get(m[1]) || 0}</a></span><p>${esc(cap(m[2]))}</p></div>`).join("")}
        </div>

        <h2>About the data</h2>
        <p>The archive contains ${CASES.length} cases, last updated on ${esc(META.updated || "—")}. Every case records a short description, sources, a relevance rating and the reasoning behind it, plus notes on education, accessibility, inclusivity, SDGs and environmental measures where applicable. You can download any filtered selection as CSV from the archive page.</p>
      </article>`;
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
  }

  /* ---------- CSV ---------- */
  function exportCSV(list) {
    const cols = ["id", "title", "country", "additional_countries", "relevance", "C1", "C2", "C3", "C4", "C5", "description", "why_relevant", "education", "accessibility", "inclusivity", "sdgs", "environment", "sources"];
    const cell = (v) => `"${String(v == null ? "" : v).replace(/"/g, '""')}"`;
    const rows = list.map((c) => cols.map((k) => {
      if (k === "additional_countries") return cell(c[k].join("; "));
      if (k === "sources") return cell(c.sources.map((x) => x.url || x.label).join(" \n"));
      if (/^C\d$/.test(k)) return cell(critStatus(c, k));
      return cell(c[k]);
    }).join(","));
    const blob = new Blob(["﻿" + [cols.join(","), ...rows].join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `vibe-journalism-cases-${list.length}.csv`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }

  load();
})();
