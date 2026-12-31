(() => {
  'use strict';

  const STORAGE_KEY = 'ahnenarchiv_state_v1';

  // ---- State ----
  let state = loadState();
  let currentView = 'dashboard';
  let privacyMode = false;
  let currentRole = 'admin'; // admin | editor | guest
  let focusPersonId = state.persons.find(p => p.id === 'p5')?.id || state.persons[0]?.id || null;
  let treeMode = 'horizontal'; // horizontal | vertical | fan
  let showDescendantsInTree = false; // Nachkommentafel-Switch
  let showChildrenInTree = false;
  let showSiblingsInTree = false;
  let showSpousesInTree = false;
  let timelineSelectedIds = null; // null = alle angehakt
  let searchQuery = '';
  let sourceFilterType = 'alle';

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.persons)) return parsed;
      }
    } catch (e) {
      console.warn('Speicher konnte nicht gelesen werden:', e);
    }
    return JSON.parse(JSON.stringify(INITIAL_DATA));
  }

  function saveState() {
    try {
      state.meta.updatedAt = todayDDMMYYYY();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      updateBadges();
    } catch (e) {
      showToast('Speicherfehler (LocalStorage voll?). Bitte Export sichern oder große Dateien verkleinern.');
    }
  }

  function uid(prefix = 'id') {
    return prefix + '_' + Math.random().toString(36).slice(2, 9);
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(msg) {
    const root = document.getElementById('toastRoot');
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(() => el.remove(), 3400);
  }

  // ---- Helpers for Privacy & Display ----
  function getPersonById(id) {
    return state.persons.find(p => p.id === id) || null;
  }

  function isHidden(p) {
    return privacyMode && p && p.living;
  }

  function isMobileReadOnly() {
    const cfg = window.GitHubSync?.loadConfig?.();
    return Boolean(cfg && cfg.deviceMode === 'mobile');
  }

  function canEditData() {
    return currentRole !== 'guest' && !isMobileReadOnly();
  }

  // Punkt 3: Ehename statt Geburtsname anzeigen, Geburtsname dahinter: "Huber (geb. Meier)"
  // Punkt 6: Bei Lebendschutz bleiben Namen sichtbar!
  function displayName(p, full = false) {
    if (!p) return 'Unbekannt';
    const first = full ? (p.givenName || p.callingName || '') : (p.callingName || p.givenName || '');
    const birth = (p.birthSurname || '').trim();
    const marriedList = Array.isArray(p.marriedSurnames)
      ? p.marriedSurnames.map(s => String(s).trim()).filter(Boolean)
      : [];

    if (marriedList.length > 0) {
      const activeMarried = marriedList[marriedList.length - 1];
      const gebPart = birth && birth.toLowerCase() !== activeMarried.toLowerCase()
        ? ` (geb. ${birth})`
        : '';
      return `${first} ${activeMarried}${gebPart}`.trim() || 'Namenlos';
    }
    return `${first} ${birth}`.trim() || 'Namenlos';
  }

  function extractYear(dateStr) {
    if (!dateStr) return null;
    const m = String(dateStr).match(/\b(\d{4})\b/);
    return m ? parseInt(m[1], 10) : null;
  }

  function formatDateDDMMYYYY(val) {
    if (!val) return '';
    const s = String(val).trim();
    // YYYY-MM-DD -> DD.MM.YYYY
    const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (iso) return `${iso[3]}.${iso[2]}.${iso[1]}`;
    // YYYY-MM -> MM.YYYY
    const ym = s.match(/^(\d{4})-(\d{2})$/);
    if (ym) return `${ym[2]}.${ym[1]}`;
    return s;
  }

  function todayDDMMYYYY() {
    const d = new Date();
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    return `${dd}.${mm}.${yyyy}`;
  }

  function formatEventDate(ev) {
    if (!ev || !ev.dateStart) return 'Datum unklar';
    const start = formatDateDDMMYYYY(ev.dateStart);
    const end = formatDateDDMMYYYY(ev.dateEnd || '');
    const q = ev.dateQualifier;
    if (q === 'approx') return `ca. ${start}`;
    if (q === 'before') return `vor ${start}`;
    if (q === 'after') return `nach ${start}`;
    if (q === 'between') return `zw. ${start} und ${end || '?'}`;
    return start;
  }

  function splitDisplayNameLines(p, full = false) {
    if (!p) return { main: 'Unbekannt', birthNote: '' };
    const first = full ? (p.givenName || p.callingName || '') : (p.callingName || p.givenName || '');
    const birth = (p.birthSurname || '').trim();
    const marriedList = Array.isArray(p.marriedSurnames)
      ? p.marriedSurnames.map(s => String(s).trim()).filter(Boolean)
      : [];
    if (marriedList.length > 0) {
      const activeMarried = marriedList[marriedList.length - 1];
      const birthNote = birth && birth.toLowerCase() !== activeMarried.toLowerCase()
        ? `(geb. ${birth})`
        : '';
      return { main: `${first} ${activeMarried}`.trim() || 'Namenlos', birthNote };
    }
    return { main: `${first} ${birth}`.trim() || 'Namenlos', birthNote: '' };
  }

  function getEvent(p, type) {
    return (p?.events || []).find(e => e.type === type) || null;
  }

  function lifespan(p) {
    if (isHidden(p)) return 'geschützt';
    const b = getEvent(p, 'Geburt');
    const d = getEvent(p, 'Tod');
    const bs = b ? formatEventDate(b) : '?';
    if (p.living) return `* ${bs} (lebend)`;
    if (p.disappeared) return `* ${bs} (verschollen)`;
    const ds = d ? formatEventDate(d) : '?';
    return `${bs} – ${ds}`;
  }

  function confBadge(conf) {
    if (conf === 'sicher') return `<span class="pill pill-sure">sicher</span>`;
    if (conf === 'wahrscheinlich') return `<span class="pill pill-likely">wahrscheinlich</span>`;
    return `<span class="pill pill-hypo">Hypothese</span>`;
  }

  // ---- Relationship Helpers (Parents, Children, Siblings, Partners) ----
  function isParentRel(r) {
    return ['leibliches Elternteil', 'adoptiert', 'Stiefelternteil', 'Pflegeelternteil'].includes(r.type);
  }

  function isPartnerRel(r) {
    return ['Ehe/Partnerschaft', 'unverheiratete Partnerschaft'].includes(r.type);
  }

  function getParents(personId) {
    const map = new Map();
    state.relationships.forEach(r => {
      if (r.to === personId && isParentRel(r)) {
        const p = getPersonById(r.from);
        if (p && !map.has(p.id)) map.set(p.id, { rel: r, person: p });
      }
    });
    return Array.from(map.values());
  }

  function getChildren(personId) {
    const map = new Map();
    state.relationships.forEach(r => {
      if (r.from === personId && isParentRel(r)) {
        const p = getPersonById(r.to);
        if (p && !map.has(p.id)) map.set(p.id, { rel: r, person: p });
      }
    });
    return Array.from(map.values());
  }

  function getPartners(personId) {
    const map = new Map();
    state.relationships.forEach(r => {
      if ((r.from === personId || r.to === personId) && isPartnerRel(r)) {
        const otherId = r.from === personId ? r.to : r.from;
        const p = getPersonById(otherId);
        if (p && !map.has(p.id)) map.set(p.id, { rel: r, person: p });
      }
    });
    return Array.from(map.values());
  }

  // Geschwister: sowohl direkt als "Geschwister" verknüpft als auch über gemeinsame Eltern abgeleitet
  function getSiblings(personId) {
    const map = new Map();
    // 1. Direkte Geschwister-Verknüpfungen
    state.relationships.forEach(r => {
      if (r.type === 'Geschwister' && (r.from === personId || r.to === personId)) {
        const otherId = r.from === personId ? r.to : r.from;
        const p = getPersonById(otherId);
        if (p && otherId !== personId && !map.has(p.id)) {
          map.set(p.id, { rel: r, person: p });
        }
      }
    });
    // 2. Über gemeinsame Eltern
    const parentIds = getParents(personId).map(x => x.person.id);
    parentIds.forEach(pid => {
      getChildren(pid).forEach(ch => {
        if (ch.person.id !== personId && !map.has(ch.person.id)) {
          map.set(ch.person.id, { rel: { type: 'Geschwister (gemeinsames Elternteil)' }, person: ch.person });
        }
      });
    });
    return Array.from(map.values());
  }

  function getRelativeLabel(targetId, fromId, rel) {
    if (rel.type === 'Geschwister') return 'Geschwister';
    if (isPartnerRel(rel)) return rel.type;
    if (isParentRel(rel)) {
      if (rel.from === fromId && rel.to === targetId) return `Kind (${rel.type})`;
      if (rel.to === fromId && rel.from === targetId) return `Elternteil (${rel.type})`;
    }
    return rel.type;
  }

  // ---- Verwandtschaftsbezeichnung berechnen (Punkt 2) ----
  function getAncestorDistances(personId, maxGen = 6) {
    const dist = new Map([[personId, 0]]);
    const queue = [{ id: personId, d: 0 }];
    while (queue.length) {
      const { id, d } = queue.shift();
      if (d >= maxGen) continue;
      for (const par of getParents(id)) {
        if (!dist.has(par.person.id)) {
          dist.set(par.person.id, d + 1);
          queue.push({ id: par.person.id, d: d + 1 });
        }
      }
    }
    return dist;
  }

  function describeBloodOrDirectKinship(aId, bId) {
    const pA = getPersonById(aId);
    const pB = getPersonById(bId);
    if (!pA || !pB) return null;
    if (aId === bId) return 'Dieselbe Person';

    // Direkte Partner
    if (getPartners(aId).some(x => x.person.id === bId)) {
      return 'Ehepartner / Partner';
    }
    // Direkte Geschwister
    if (getSiblings(aId).some(x => x.person.id === bId)) {
      const g = pB.gender;
      if (g === 'weiblich') return 'Schwester (Geschwister)';
      if (g === 'männlich') return 'Bruder (Geschwister)';
      return 'Geschwister';
    }

    const ancA = getAncestorDistances(aId, 6);
    const ancB = getAncestorDistances(bId, 6);

    // Find lowest common ancestor(s)
    let best = null;
    for (const [ancId, dA] of ancA.entries()) {
      if (ancB.has(ancId)) {
        const dB = ancB.get(ancId);
        const total = dA + dB;
        if (!best || total < best.total) {
          best = { ancId, dA, dB, total };
        }
      }
    }

    if (!best) return null;
    const { dA, dB } = best;
    const g = pB.gender;
    const pick = (m, f, n) => g === 'männlich' ? m : (g === 'weiblich' ? f : n);

    // B ist direkter Vorfahre von A (dB === 0)
    if (dB === 0) {
      if (dA === 1) return pick('Vater', 'Mutter', 'Elternteil');
      if (dA === 2) return pick('Großvater', 'Großmutter', 'Großelternteil');
      if (dA === 3) return pick('Urgroßvater', 'Urgroßmutter', 'Urgroßelternteil');
      return `${'Ur'.repeat(dA - 2)}groß${pick('vater', 'mutter', 'elternteil')}`;
    }

    // B ist direkter Nachkomme von A (dA === 0)
    if (dA === 0) {
      if (dB === 1) return pick('Sohn', 'Tochter', 'Kind');
      if (dB === 2) return pick('Enkel', 'Enkelin', 'Enkelkind');
      if (dB === 3) return pick('Urenkel', 'Urenkelin', 'Urenkelkind');
      return `${'Ur'.repeat(dB - 2)}enkel${pick('', 'in', 'kind')}`;
    }

    // Geschwister (dA === 1, dB === 1)
    if (dA === 1 && dB === 1) {
      return pick('Bruder', 'Schwester', 'Geschwister');
    }

    // Onkel / Tante / Großonkel / Großtante (dB === 1, dA >= 2)
    if (dB === 1 && dA === 2) return pick('Onkel', 'Tante', 'Onkel/Tante');
    if (dB === 1 && dA === 3) return pick('Großonkel', 'Großtante', 'Großonkel/-tante');
    if (dB === 1 && dA > 3) return `${'Ur'.repeat(dA - 3)}groß${pick('onkel', 'tante', 'onkel/-tante')}`;

    // Neffe / Nichte / Großneffe / Großnichte (dA === 1, dB >= 2)
    if (dA === 1 && dB === 2) return pick('Neffe', 'Nichte', 'Neffe/Nichte');
    if (dA === 1 && dB === 3) return pick('Großneffe', 'Großnichte', 'Großneffe/-nichte');
    if (dA === 1 && dB > 3) return `${'Ur'.repeat(dB - 3)}groß${pick('neffe', 'nichte', 'neffe/-nichte')}`;

    // Cousins / Cousinen
    if (dA === 2 && dB === 2) return pick('Cousin', 'Cousine', 'Cousin/Cousine');
    if (dA === 3 && dB === 3) return pick('Cousin 2. Grades', 'Cousine 2. Grades', 'Cousin/Cousine 2. Grades');
    if (dA === dB) return `${pick('Cousin', 'Cousine', 'Cousin/Cousine')} ${dA - 1}. Grades`;

    // Versetzte Cousins (z. B. Großcousin/-cousine)
    const minD = Math.min(dA, dB);
    const diff = Math.abs(dA - dB);
    if (minD === 2 && diff === 1) return pick('Großcousin (1x versetzt)', 'Großcousine (1x versetzt)', 'Großcousin/-cousine');
    return `${pick('Cousin', 'Cousine', 'Verwandt')} (${minD - 1}. Grades, ${diff} Generation(en) versetzt)`;
  }

  function updateBadges() {
    document.getElementById('nav-count-persons').textContent = state.persons.length;
    document.getElementById('nav-count-sources').textContent = state.sources.length;
    const openProps = state.proposals.filter(p => p.status === 'offen').length;
    document.getElementById('nav-count-props').textContent = openProps;
  }

  // ---- Plausibility & Gap Radar ----
  function computeChecks() {
    const warnings = [];
    state.persons.forEach(p => {
      const b = getEvent(p, 'Geburt');
      const d = getEvent(p, 'Tod');
      const by = extractYear(b?.dateStart);
      const dy = extractYear(d?.dateStart);

      if (!b || !b.dateStart) {
        warnings.push({ level: 'warn', personId: p.id, text: `${displayName(p)}: Kein Geburtsdatum eingetragen.` });
      }
      if (by && dy && dy < by) {
        warnings.push({ level: 'warn', personId: p.id, text: `${displayName(p)}: Sterbejahr (${dy}) liegt vor Geburtsjahr (${by})!` });
      }
      if (by && dy && (dy - by) > 110) {
        warnings.push({ level: 'warn', personId: p.id, text: `${displayName(p)}: Unplausibel hohes Sterbealter (${dy - by} Jahre).` });
      }
      if (!p.living && !p.disappeared && !d) {
        warnings.push({ level: 'info', personId: p.id, text: `${displayName(p)}: Als verstorben markiert, aber kein Sterbeereignis hinterlegt.` });
      }
      const unlinkedEvents = (p.events || []).filter(e => !e.sourceId);
      if (unlinkedEvents.length > 0 && !p.living) {
        warnings.push({ level: 'info', personId: p.id, text: `${displayName(p)}: ${unlinkedEvents.length} Ereignis(se) ohne verknüpfte Quelle.` });
      }
    });
    return warnings;
  }

  // ---- Navigation (Kartenansicht entfernt, Punkte 8 & 10 umbenannt) ----
  const VIEW_TITLES = {
    dashboard: 'Forschungs-Dashboard',
    persons: 'Personen & Suche',
    sources: 'Quellen & Medien-Galerie',
    tree: 'Stammbaum',
    bowtie: 'Sanduhr-Ansicht (Bowtie)',
    path: 'Beziehungspfad: „Wie sind wir verwandt?“',
    timeline: 'Zeitleiste (Person & Familie)',
    duplicates: 'Duplikaterkennung & Merge-Assistent',
    moderation: 'Änderungsvorschlag',
    importexport: 'GEDCOM / CSV / JSON & Druck-Export',
    githubsync: 'GitHub-Sync (Privates Daten-Repo)'
  };

  function navigate(view) {
    currentView = view;
    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.view === view);
    });
    document.getElementById('topbarTitle').textContent = VIEW_TITLES[view] || 'StammbaumApp';
    document.getElementById('sidebar').classList.remove('open');
    renderView();
  }

  function renderView() {
    const container = document.getElementById('viewContainer');
    switch (currentView) {
      case 'dashboard': container.innerHTML = renderDashboard(); bindDashboard(); break;
      case 'persons': container.innerHTML = renderPersons(); bindPersons(); break;
      case 'sources': container.innerHTML = renderSources(); bindSources(); break;
      case 'tree': container.innerHTML = renderTree(); bindTree(); break;
      case 'bowtie': container.innerHTML = renderBowtie(); bindBowtie(); break;
      case 'path': container.innerHTML = renderPathFinder(); bindPathFinder(); break;
      case 'timeline': container.innerHTML = renderTimeline(); bindTimeline(); break;
      case 'duplicates': container.innerHTML = renderDuplicates(); bindDuplicates(); break;
      case 'moderation': container.innerHTML = renderModeration(); bindModeration(); break;
      case 'importexport': container.innerHTML = renderImportExport(); bindImportExport(); break;
      case 'githubsync': container.innerHTML = renderGitHubSync(); bindGitHubSync(); break;
      default: container.innerHTML = renderDashboard(); bindDashboard();
    }
  }

  // ---- 1. Dashboard ----
  function renderDashboard() {
    const warnings = computeChecks();
    const totalEvents = state.persons.reduce((sum, p) => sum + (p.events?.length || 0), 0);
    const livingCount = state.persons.filter(p => p.living).length;
    const verifiedCount = state.persons.filter(p => p.confidence === 'sicher').length;
    const openTodos = state.todos.filter(t => !t.done);

    return `
      <div class="stats-grid">
        <div class="stat-card"><div class="stat-val">${state.persons.length}</div><div class="stat-label">Personen (${livingCount} lebend)</div></div>
        <div class="stat-card"><div class="stat-val">${state.relationships.length}</div><div class="stat-label">Beziehungen (inkl. Patchwork)</div></div>
        <div class="stat-card"><div class="stat-val">${totalEvents}</div><div class="stat-label">Lebensereignisse</div></div>
        <div class="stat-card"><div class="stat-val">${state.sources.length}</div><div class="stat-label">Quellen & Belege</div></div>
        <div class="stat-card"><div class="stat-val">${verifiedCount}/${state.persons.length}</div><div class="stat-label">Sicher belegte Personen</div></div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Lücken-Radar & Plausibilitätschecks</h2>
            <span class="pill pill-accent">${warnings.length} Hinweise</span>
          </div>
          ${warnings.length === 0 ? '<p class="alert alert-success">Keine Unstimmigkeiten gefunden!</p>' :
            warnings.slice(0, 8).map(w => `
              <div class="alert alert-${w.level === 'warn' ? 'warn' : 'info'}" style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                <span>${esc(w.text)}</span>
                <button class="btn btn-sm" data-open-person="${w.personId}">Öffnen</button>
              </div>
            `).join('')}
        </div>

        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Offene Forschungs-To-dos pro Linie</h2>
            <button class="btn btn-sm btn-primary" id="btnAddTodo">+ To-do</button>
          </div>
          <div id="todoList">
            ${state.todos.map(t => `
              <div style="display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--border);">
                <input type="checkbox" data-toggle-todo="${t.id}" ${t.done ? 'checked' : ''} />
                <div style="flex:1;${t.done ? 'text-decoration:line-through;color:var(--text-muted);' : ''}">
                  <span class="pill">${esc(t.line)}</span> ${esc(t.text)}
                </div>
                <button class="btn btn-sm btn-danger" data-del-todo="${t.id}">✕</button>
              </div>
            `).join('')}
          </div>
          ${openTodos.length === 0 ? '<p style="color:var(--text-muted);margin-top:8px;">Alle Forschungsaufgaben erledigt.</p>' : ''}
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h2 class="card-title">Schnellstart</h2></div>
        <div class="toolbar">
          <button class="btn btn-primary" id="qsAddPerson">+ Neue Person anlegen</button>
          <button class="btn" data-nav="tree">🌳 Stammbaum öffnen</button>
          <button class="btn" data-nav="bowtie">⏳ Sanduhr-Ansicht</button>
          <button class="btn" data-nav="path">🔗 Verwandtschaft prüfen</button>
          <button class="btn" data-nav="importexport">💾 Backup / GEDCOM</button>
        </div>
      </div>
    `;
  }

  function bindDashboard() {
    document.querySelectorAll('[data-open-person]').forEach(b =>
      b.addEventListener('click', () => openPersonModal(b.dataset.openPerson))
    );
    document.querySelectorAll('[data-nav]').forEach(b =>
      b.addEventListener('click', () => navigate(b.dataset.nav))
    );
    document.getElementById('qsAddPerson')?.addEventListener('click', () => openPersonModal(null));
    document.getElementById('btnAddTodo')?.addEventListener('click', () => {
      const line = prompt('Linie (z. B. Linie Weber):', 'Allgemein');
      if (!line) return;
      const text = prompt('Forschungsaufgabe:');
      if (!text) return;
      state.todos.push({ id: uid('t'), line, text, done: false });
      saveState();
      renderView();
    });
    document.querySelectorAll('[data-toggle-todo]').forEach(cb =>
      cb.addEventListener('change', () => {
        const t = state.todos.find(x => x.id === cb.dataset.toggleTodo);
        if (t) t.done = cb.checked;
        saveState();
        renderView();
      })
    );
    document.querySelectorAll('[data-del-todo]').forEach(btn =>
      btn.addEventListener('click', () => {
        state.todos = state.todos.filter(x => x.id !== btn.dataset.delTodo);
        saveState();
        renderView();
      })
    );
  }

  // ---- 2. Persons List ----
  function renderPersons() {
    const q = searchQuery.trim().toLowerCase();
    const list = state.persons.filter(p => {
      if (!q) return true;
      const hay = [
        p.givenName, p.callingName, p.birthSurname, (p.marriedSurnames || []).join(' '),
        p.nameVariants, p.occupations, p.residence, p.bio,
        ...(p.events || []).map(e => `${e.placeHistoric} ${e.placeModern}`)
      ].join(' ').toLowerCase();
      return hay.includes(q);
    });

    return `
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Personenverzeichnis (${list.length})</h2>
          <button class="btn btn-primary btn-sm" id="btnNewPersonList">+ Neue Person</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Lebensdaten</th>
                <th>Wohnort</th>
                <th>Beruf(e)</th>
                <th>Status</th>
                <th>Sicherheit</th>
                <th>Aktion</th>
              </tr>
            </thead>
            <tbody>
              ${list.map(p => `
                <tr>
                  <td>
                    <strong>${esc(displayName(p, true))}</strong>
                    ${p.nicknames && !isHidden(p) ? `<div style="font-size:11px;color:var(--text-muted);">„${esc(p.nicknames)}“</div>` : ''}
                  </td>
                  <td>${esc(lifespan(p))}</td>
                  <td>${isHidden(p) ? '—' : esc(p.residence || '—')}</td>
                  <td>${isHidden(p) ? '—' : esc(p.occupations || '—')}</td>
                  <td>${p.living ? '<span class="pill pill-living">lebend</span>' : (p.disappeared ? '<span class="pill pill-hypo">verschollen</span>' : '<span class="pill">verstorben</span>')}</td>
                  <td>${confBadge(p.confidence)}</td>
                  <td>
                    <button class="btn btn-sm" data-edit-p="${p.id}">Details / Bearbeiten</button>
                    <button class="btn btn-sm" data-focus-p="${p.id}" title="Als Fokus in Sanduhr setzen">⏳</button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function bindPersons() {
    document.getElementById('btnNewPersonList')?.addEventListener('click', () => openPersonModal(null));
    document.querySelectorAll('[data-edit-p]').forEach(b =>
      b.addEventListener('click', () => openPersonModal(b.dataset.editP))
    );
    document.querySelectorAll('[data-focus-p]').forEach(b =>
      b.addEventListener('click', () => {
        focusPersonId = b.dataset.focusP;
        navigate('bowtie');
      })
    );
  }

  // ---- 3. Sources & Media (Punkte 11, 12, 13: Bearbeiten, Dokument statt Brief/Zeitung, PDF/Bild Upload & Vorschau) ----
  function renderSources() {
    if (isMobileReadOnly()) {
      return `
        <div class="card">
          <div class="card-header"><h2 class="card-title">Quellen & Medien</h2></div>
          <div class="alert alert-info">
            Im Smartphone-Modus (Read-Only) werden Quellen und Dateianhänge ausgeblendet, um Daten und Speicher zu schonen.
            Quellen werden am PC gepflegt und synchronisiert.
          </div>
        </div>
      `;
    }
    const types = ['alle', 'Urkunde', 'Kirchenbuch', 'Foto', 'Dokument', 'Mündliche Überlieferung'];
    const filtered = state.sources.filter(s => sourceFilterType === 'alle' || s.type === sourceFilterType);

    return `
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Quellen- & Medien-Galerie (${filtered.length})</h2>
          <button class="btn btn-primary btn-sm" id="btnAddSource">+ Quelle hinzufügen</button>
        </div>
        <div class="toolbar">
          ${types.map(t => `<button class="btn btn-sm ${sourceFilterType === t ? 'btn-primary' : ''}" data-src-filter="${t}">${t}</button>`).join('')}
        </div>
        <div class="grid-2">
          ${filtered.map(s => {
            const linked = state.persons.filter(p =>
              (p.events || []).some(e => e.sourceId === s.id)
            );
            const hasFile = !!s.fileData;
            return `
              <div class="card" style="margin:0;">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                  <div>
                    <span class="pill pill-accent">${esc(s.type)}</span>
                    ${confBadge(s.confidence)}
                    ${hasFile ? `<span class="pill pill-living">📎 ${esc(s.fileName || 'Anhang')}</span>` : ''}
                    <h3 style="margin-top:6px;font-size:15px;">${esc(s.title)}</h3>
                  </div>
                  <div style="display:flex;gap:4px;">
                    <button class="btn btn-sm" data-edit-src="${s.id}" title="Quelle bearbeiten">✏️</button>
                    <button class="btn btn-sm btn-danger" data-del-src="${s.id}" title="Quelle löschen">✕</button>
                  </div>
                </div>
                <div style="font-size:12px;color:var(--text-muted);margin-top:6px;">
                  Archiv: ${esc(s.archive || '—')} · Datum: ${esc(s.date || '—')}<br/>
                  Signatur: ${esc(s.citation || '—')}
                </div>
                ${s.note ? `<p style="font-size:12.5px;margin-top:6px;">${esc(s.note)}</p>` : ''}
                ${hasFile ? `
                  <div style="margin-top:8px;">
                    <button class="btn btn-sm btn-accent" data-view-src-file="${s.id}">👁️ Datei ansehen (${esc(s.fileName || 'Anhang')})</button>
                  </div>
                ` : ''}
                <div style="margin-top:10px;font-size:12px;">
                  <strong>Verknüpfte Personen:</strong>
                  ${linked.length === 0 ? ' keine' : linked.map(p => `<button class="btn btn-sm" style="margin:2px;" data-open-p="${p.id}">${esc(displayName(p))}</button>`).join('')}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  function bindSources() {
    document.querySelectorAll('[data-src-filter]').forEach(b =>
      b.addEventListener('click', () => { sourceFilterType = b.dataset.srcFilter; renderView(); })
    );
    document.querySelectorAll('[data-open-p]').forEach(b =>
      b.addEventListener('click', () => openPersonModal(b.dataset.openP))
    );
    document.querySelectorAll('[data-edit-src]').forEach(b =>
      b.addEventListener('click', () => openSourceModal(b.dataset.editSrc))
    );
    document.querySelectorAll('[data-view-src-file]').forEach(b =>
      b.addEventListener('click', () => openSourcePreviewModal(b.dataset.viewSrcFile))
    );
    document.querySelectorAll('[data-del-src]').forEach(b =>
      b.addEventListener('click', () => {
        if (currentRole === 'guest') return showToast('Gast-Rolle darf nicht löschen.');
        state.sources = state.sources.filter(s => s.id !== b.dataset.delSrc);
        saveState();
        renderView();
      })
    );
    document.getElementById('btnAddSource')?.addEventListener('click', () => openSourceModal(null));
  }

  function openSourcePreviewModal(srcId) {
    const s = state.sources.find(x => x.id === srcId);
    if (!s || !s.fileData) return;
    const isPdf = (s.fileType || '').includes('pdf') || (s.fileData || '').startsWith('data:application/pdf');
    const root = document.getElementById('modalRoot');
    root.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal">
          <div class="modal-header">
            <h3>Vorschau: ${esc(s.title)}</h3>
            <button class="btn btn-sm" id="closePrev">✕</button>
          </div>
          <div class="modal-body">
            <div class="file-preview-box">
              ${isPdf
                ? `<iframe src="${s.fileData}" title="${esc(s.fileName || 'PDF')}"></iframe>`
                : `<img src="${s.fileData}" alt="${esc(s.fileName || 'Bild')}" />`
              }
            </div>
          </div>
          <div class="modal-footer">
            <a class="btn btn-primary" href="${s.fileData}" download="${esc(s.fileName || 'quelle')}">📥 Datei herunterladen</a>
            <button class="btn" id="closePrevBtn">Schließen</button>
          </div>
        </div>
      </div>
    `;
    const close = () => { root.innerHTML = ''; };
    document.getElementById('closePrev').onclick = close;
    document.getElementById('closePrevBtn').onclick = close;
  }

  function openSourceModal(srcId = null) {
    if (currentRole === 'guest') return showToast('Gast-Rolle darf keine Quellen anlegen oder bearbeiten.');
    const isNew = !srcId;
    const existing = isNew ? null : state.sources.find(x => x.id === srcId);
    const draft = existing ? JSON.parse(JSON.stringify(existing)) : {
      id: uid('s'), title: '', type: 'Urkunde', confidence: 'sicher',
      archive: '', date: '', citation: '', note: '',
      fileData: '', fileName: '', fileType: ''
    };

    const root = document.getElementById('modalRoot');
    root.innerHTML = `
      <div class="modal-backdrop" id="modalBg">
        <div class="modal">
          <div class="modal-header">
            <h3>${isNew ? 'Neue Quelle / Beleg anlegen' : 'Quelle bearbeiten'}</h3>
            <button class="btn btn-sm" id="closeModal">✕</button>
          </div>
          <div class="modal-body">
            <div class="form-grid">
              <div class="form-group full"><label>Titel</label><input id="srcTitle" value="${esc(draft.title)}" placeholder="z. B. Geburtsurkunde Karl Weber" /></div>
              <div class="form-group"><label>Typ</label>
                <select id="srcType">
                  ${['Urkunde','Kirchenbuch','Foto','Dokument','Mündliche Überlieferung'].map(t =>
                    `<option ${draft.type === t ? 'selected' : ''}>${t}</option>`
                  ).join('')}
                </select>
              </div>
              <div class="form-group"><label>Vertrauensstufe</label>
                <select id="srcConf">
                  <option value="sicher" ${draft.confidence === 'sicher' ? 'selected' : ''}>sicher</option>
                  <option value="wahrscheinlich" ${draft.confidence === 'wahrscheinlich' ? 'selected' : ''}>wahrscheinlich</option>
                  <option value="hypothese" ${draft.confidence === 'hypothese' ? 'selected' : ''}>Hypothese</option>
                </select>
              </div>
              <div class="form-group"><label>Archiv / Aufbewahrungsort</label><input id="srcArchive" value="${esc(draft.archive || '')}" /></div>
              <div class="form-group"><label>Datum</label><input id="srcDate" value="${esc(draft.date || '')}" placeholder="z. B. 14.02.1896" /></div>
              <div class="form-group full"><label>Signatur / Zitat</label><input id="srcCitation" value="${esc(draft.citation || '')}" /></div>
              <div class="form-group full"><label>Notiz</label><textarea id="srcNote">${esc(draft.note || '')}</textarea></div>
              <div class="form-group full">
                <label>Datei anhängen (PDF oder Bild, lokal im Browser gespeichert)</label>
                <input type="file" id="srcFileInput" accept=".pdf,image/*" />
                <div id="srcFileStatus" style="font-size:12px;color:var(--text-muted);margin-top:4px;">
                  ${draft.fileData ? `Aktuell gespeichert: <strong>${esc(draft.fileName || 'Anhang')}</strong> <button type="button" class="btn btn-sm btn-danger" id="btnRemoveSrcFile" style="margin-left:6px;">Entfernen</button>` : 'Keine Datei angehängt.'}
                </div>
              </div>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn" id="cancelModal">Abbrechen</button>
            <button class="btn btn-primary" id="saveSrcBtn">Speichern</button>
          </div>
        </div>
      </div>
    `;
    const close = () => { root.innerHTML = ''; };
    document.getElementById('closeModal').onclick = close;
    document.getElementById('cancelModal').onclick = close;

    document.getElementById('btnRemoveSrcFile')?.addEventListener('click', () => {
      draft.fileData = ''; draft.fileName = ''; draft.fileType = '';
      document.getElementById('srcFileStatus').textContent = 'Datei entfernt (bitte speichern).';
    });

    document.getElementById('srcFileInput').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      if (file.size > 3.5 * 1024 * 1024) {
        showToast('Hinweis: Sehr große Datei (>3,5 MB) kann den Browser-Speicher sprengen.');
      }
      const reader = new FileReader();
      reader.onload = () => {
        draft.fileData = reader.result;
        draft.fileName = file.name;
        draft.fileType = file.type;
        document.getElementById('srcFileStatus').innerHTML = `Ausgewählt: <strong>${esc(file.name)}</strong>`;
      };
      reader.readAsDataURL(file);
    });

    document.getElementById('saveSrcBtn').onclick = () => {
      const title = document.getElementById('srcTitle').value.trim();
      if (!title) return showToast('Bitte Titel eingeben.');
      draft.title = title;
      draft.type = document.getElementById('srcType').value;
      draft.confidence = document.getElementById('srcConf').value;
      draft.archive = document.getElementById('srcArchive').value.trim();
      draft.date = document.getElementById('srcDate').value.trim();
      draft.citation = document.getElementById('srcCitation').value.trim();
      draft.note = document.getElementById('srcNote').value.trim();

      if (isNew) {
        state.sources.push(draft);
      } else {
        const idx = state.sources.findIndex(x => x.id === draft.id);
        if (idx >= 0) state.sources[idx] = draft;
      }
      saveState();
      close();
      renderView();
      showToast(isNew ? 'Quelle gespeichert.' : 'Quelle aktualisiert.');
    };
  }

  function renderRingIconSVG(cx, cy, r = 6.5) {
    return `
      <g transform="translate(${cx}, ${cy})" fill="none" stroke="#9f2d2d" stroke-width="1.8">
        <circle cx="${-r * 0.52}" cy="0" r="${r}" />
        <circle cx="${r * 0.52}" cy="0" r="${r}" />
      </g>
    `;
  }

  function renderTreeWatermarkSVG() {
    return `
      <svg class="tree-watermark-svg" viewBox="0 0 600 500" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path d="M300 470 C295 390, 298 330, 286 270 L316 270 C306 330, 312 390, 322 470 Z" fill="#1e3a34"/>
        <path d="M300 320 C245 295, 195 295, 130 315 C180 270, 235 268, 295 292 Z" fill="#1e3a34"/>
        <path d="M305 310 C360 280, 415 278, 475 302 C425 258, 370 256, 310 285 Z" fill="#1e3a34"/>
        <circle cx="300" cy="180" r="128" fill="#2d5a4c"/>
        <circle cx="195" cy="220" r="96" fill="#2d5a4c"/>
        <circle cx="405" cy="220" r="96" fill="#2d5a4c"/>
        <circle cx="245" cy="115" r="88" fill="#3a6e5d"/>
        <circle cx="360" cy="120" r="84" fill="#3a6e5d"/>
      </svg>
    `;
  }

    // ---- 4. Tree View (Punkte 3, 4 & 5: vollständiger Geburtsname, Fokus per Klick, Kinder & Geschwister IM Diagramm) ----
  function renderTree() {
    if (!Array.isArray(state.persons) || state.persons.length === 0) {
      return '<div class="card"><div class="card-header"><h2 class="card-title">Stammbaum</h2></div><p style="color:var(--text-muted);">Keine Personen vorhanden.</p></div>';
    }
    if (!focusPersonId || !getPersonById(focusPersonId)) {
      focusPersonId = state.persons[0].id;
    }
    const focusOptions = state.persons.map(p =>
      `<option value="${p.id}" ${p.id === focusPersonId ? 'selected' : ''}>${esc(displayName(p))}</option>`
    ).join('');

    let svgContent = '';
    if (treeMode === 'fan') {
      svgContent = buildFanChartSVG(focusPersonId);
    } else if (showDescendantsInTree) {
      svgContent = buildDescendantsSVG(focusPersonId, treeMode === 'vertical');
    } else {
      svgContent = buildHierarchySVG(focusPersonId, treeMode === 'vertical');
    }

    return `
      <div class="card tree-print-card">
        <div class="card-header">
          <h2 class="card-title">${showDescendantsInTree ? 'Nachkommentafel' : 'Stammbaum'}</h2>
          <div class="toolbar" style="margin:0;">
            <select id="treeFocusSelect" title="Fokus-Person">${focusOptions}</select>
            <button class="btn btn-sm ${treeMode === 'horizontal' ? 'btn-primary' : ''}" data-tmode="horizontal">Horizontal</button>
            <button class="btn btn-sm ${treeMode === 'vertical' ? 'btn-primary' : ''}" data-tmode="vertical">Vertikal</button>
            <button class="btn btn-sm ${treeMode === 'fan' ? 'btn-primary' : ''}" data-tmode="fan">Fächerdiagramm</button>
            <label class="switch-control" title="Wechselt zwischen Ahnentafel und Nachkommentafel">
              <input type="checkbox" id="toggleDescendants" ${showDescendantsInTree ? 'checked' : ''} />
              <span class="switch-track"></span>
              <span>Nachkommentafel</span>
            </label>
            <label class="toggle-pill"><input type="checkbox" id="toggleShowSiblings" ${showSiblingsInTree ? 'checked' : ''} /> Geschwister einblenden</label>
            <label class="toggle-pill"><input type="checkbox" id="toggleShowSpouses" ${showSpousesInTree ? 'checked' : ''} /> Ehepartner einblenden</label>
            <button class="btn btn-sm" onclick="window.print()">🖨️ Drucken / Poster</button>
          </div>
        </div>
        <div class="tree-print-header"><h1>Stammbaum</h1></div>
        <div class="tree-viewport">
          ${renderTreeWatermarkSVG()}
          ${svgContent}
        </div>
        <p class="tree-print-hint" style="font-size:12px;color:var(--text-muted);margin-top:8px;">
          Tipp: Klicke auf ein anderes Personenkästchen, um diese Person auszuwählen. Klicke auf die <strong>bereits ausgewählte (grüne) Person</strong>, um sie zu bearbeiten.
        </p>
      </div>
    `;
  }

  function renderTreeNodeSVG(p, x, y, w, h, isFocus, roleTag = '') {
    const lines = splitDisplayNameLines(p, false);
    const hasBirthNote = !!lines.birthNote;
    const fill = isFocus ? '#1e3a34' : '#ffffff';
    const txt = isFocus ? '#ffffff' : '#1f2421';
    const sub = isFocus ? '#e2d4b7' : '#5e6661';
    const stroke = p.confidence === 'sicher' ? '#1e3a34' : (p.confidence === 'wahrscheinlich' ? '#c8a96e' : '#9f2d2d');

    const yMain = hasBirthNote ? y + 18 : y + 23;
    const yBirth = y + 34;
    const yLife = hasBirthNote ? y + 51 : y + 44;

    return `
      <g class="tree-node" data-svg-person="${p.id}">
        <rect class="node-box" x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="${isFocus ? 2.5 : 1.6}"/>
        ${roleTag ? `<text x="${x + w - 8}" y="${y + 13}" text-anchor="end" font-size="9" font-weight="600" fill="${isFocus ? '#c8a96e' : '#8a5a0a'}">${esc(roleTag)}</text>` : ''}
        <text x="${x + 10}" y="${yMain}" font-size="11.5" font-weight="700" fill="${txt}">${esc(lines.main)}</text>
        ${hasBirthNote ? `<text x="${x + 10}" y="${yBirth}" font-size="10" font-style="italic" fill="${sub}">${esc(lines.birthNote)}</text>` : ''}
        <text x="${x + 10}" y="${yLife}" font-size="10" fill="${sub}">${esc(lifespan(p))}</text>
      </g>
    `;
  }

  function buildHierarchySVG(rootId, isVertical) {
    const root = getPersonById(rootId) || state.persons[0];
    if (!root) return '<p>Keine Personen vorhanden.</p>';

    const levels = [[root]];
    for (let g = 0; g < 3; g++) {
      const next = [];
      levels[g].forEach(p => {
        if (!p) { next.push(null, null); return; }
        const parents = getParents(p.id).map(x => x.person);
        next.push(parents[0] || null, parents[1] || null);
      });
      if (next.some(Boolean)) levels.push(next);
      else break;
    }

    const siblings = showSiblingsInTree ? getSiblings(root.id).map(x => x.person) : [];
    const children = showChildrenInTree ? getChildren(root.id).map(x => x.person) : [];
    const spouses = showSpousesInTree ? getPartners(root.id).map(x => x.person) : [];

    const nodeW = 228;
    const nodeH = 62;
    const gapX = 24;
    const gapY = 54;

    const maxAncCols = levels[levels.length - 1].length;
    const ancSpan = isVertical
      ? Math.max(780, maxAncCols * (nodeW + gapX) + 80)
      : Math.max(820, levels.length * (nodeW + 78) + 80);
    const ancHeight = isVertical
      ? Math.max(360, levels.length * (nodeH + gapY) + 80)
      : Math.max(420, maxAncCols * (nodeH + 22) + 80);

    // Extra space inside SVG for siblings, spouses & children
    let sibPadTop = 0, sibPadLeft = 0;
    let spPadTop = 0, spPadRight = 0;
    let chPadBottom = 0, chPadLeft = 0;

    if (!isVertical && siblings.length > 0) sibPadTop = siblings.length * (nodeH + 14) + 24;
    if (isVertical && siblings.length > 0) sibPadLeft = siblings.length * (nodeW + 18) + 24;
    let spPadBottom = 0;
    if (spouses.length > 0) spPadBottom = spouses.length * (nodeH + 26) + 56;
    if (!isVertical && children.length > 0) chPadLeft = nodeW + 76;
    if (isVertical && children.length > 0) chPadBottom = nodeH + 74;

    const offsetX = Math.max(36, chPadLeft + sibPadLeft);
    const offsetY = Math.max(36, sibPadTop, spPadTop);

    const totalW = ancSpan + offsetX + spPadRight + 50;
    const totalH = ancHeight + offsetY + chPadBottom + spPadBottom + 50;

    const nodes = [];
    const lines = [];

    // Ancestors & focus root
    levels.forEach((lvl, li) => {
      lvl.forEach((p, idx) => {
        if (!p) return;
        let x, y;
        if (isVertical) {
          const slot = ancSpan / lvl.length;
          x = offsetX + slot * idx + slot / 2 - nodeW / 2;
          y = offsetY + (ancHeight - 90) - li * (nodeH + gapY);
        } else {
          const slot = ancHeight / lvl.length;
          x = offsetX + li * (nodeW + 72);
          y = offsetY + slot * idx + slot / 2 - nodeH / 2;
        }
        nodes.push({ p, x, y, li, idx });

        if (li > 0) {
          const childIdx = Math.floor(idx / 2);
          const childNode = nodes.find(n => n.li === li - 1 && n.idx === childIdx);
          if (childNode) {
            if (isVertical) {
              lines.push(`<path d="M${childNode.x + nodeW/2} ${childNode.y} V${y + nodeH + gapY/2} H${x + nodeW/2} V${y + nodeH}" fill="none" stroke="#9e9688" stroke-width="1.6"/>`);
            } else {
              lines.push(`<path d="M${childNode.x + nodeW} ${childNode.y + nodeH/2} H${x - 32} V${y + nodeH/2} H${x}" fill="none" stroke="#9e9688" stroke-width="1.6"/>`);
            }
          }
        }
      });
    });

    const rootNode = nodes.find(n => n.p.id === root.id);
    const extraNodes = [];

    // Geschwister: horizontal ÜBER ausgewählter Person, vertikal NEBEN ausgewählter Person
    if (rootNode && siblings.length > 0) {
      if (!isVertical) {
        siblings.forEach((sib, i) => {
          const sx = rootNode.x;
          const sy = rootNode.y - (i + 1) * (nodeH + 14);
          lines.push(`<line x1="${rootNode.x + nodeW/2}" y1="${rootNode.y}" x2="${sx + nodeW/2}" y2="${sy + nodeH}" stroke="#b88b4a" stroke-width="1.6" stroke-dasharray="4,3"/>`);
          extraNodes.push({ p: sib, x: sx, y: sy, roleTag: 'Geschwister' });
        });
      } else {
        siblings.forEach((sib, i) => {
          const sx = rootNode.x + (i + 1) * (nodeW + 18);
          const sy = rootNode.y;
          lines.push(`<line x1="${rootNode.x + nodeW}" y1="${rootNode.y + nodeH/2}" x2="${sx}" y2="${sy + nodeH/2}" stroke="#b88b4a" stroke-width="1.6" stroke-dasharray="4,3"/>`);
          extraNodes.push({ p: sib, x: sx, y: sy, roleTag: 'Geschwister' });
        });
      }
    }

    // Kinder: horizontal LINKS von ausgewählter Person, vertikal UNTERHALB ausgewählter Person
    if (rootNode && children.length > 0) {
      if (!isVertical) {
        const spanH = children.length * (nodeH + 12);
        const startY = rootNode.y + nodeH / 2 - spanH / 2;
        children.forEach((ch, i) => {
          const cx = rootNode.x - nodeW - 64;
          const cy = startY + i * (nodeH + 12);
          lines.push(`<path d="M${rootNode.x} ${rootNode.y + nodeH/2} H${rootNode.x - 30} V${cy + nodeH/2} H${cx + nodeW}" fill="none" stroke="#1e3a34" stroke-width="1.8"/>`);
          extraNodes.push({ p: ch, x: cx, y: cy, roleTag: 'Kind' });
        });
      } else {
        const spanW = children.length * (nodeW + 16);
        const startX = rootNode.x + nodeW / 2 - spanW / 2;
        children.forEach((ch, i) => {
          const cx = startX + i * (nodeW + 16);
          const cy = rootNode.y + nodeH + 56;
          lines.push(`<path d="M${rootNode.x + nodeW/2} ${rootNode.y + nodeH} V${rootNode.y + nodeH + 26} H${cx + nodeW/2} V${cy}" fill="none" stroke="#1e3a34" stroke-width="1.8"/>`);
          extraNodes.push({ p: ch, x: cx, y: cy, roleTag: 'Kind' });
        });
      }
    }

    // Ehepartner: in horizontaler UND vertikaler Ansicht UNTERHALB der ausgewählten Person mit Ehering-Symbol
    if (rootNode && spouses.length > 0) {
      spouses.forEach((sp, i) => {
        const sx = rootNode.x;
        const sy = rootNode.y + nodeH + 34 + i * (nodeH + 26);
        const midY = (rootNode.y + nodeH + sy) / 2;
        lines.push(`<path d="M${rootNode.x + nodeW / 2} ${rootNode.y + nodeH} V${sy}" fill="none" stroke="#9f2d2d" stroke-width="2" stroke-dasharray="6,3"/>`);
        lines.push(renderRingIconSVG(rootNode.x + nodeW / 2, midY, 6.5));
        extraNodes.push({ p: sp, x: sx, y: sy, roleTag: '💍 Ehepartner' });
      });
    }

    const nodeSvg = [
      ...nodes.map(({ p, x, y }) => renderTreeNodeSVG(p, x, y, nodeW, nodeH, p.id === root.id, '')),
      ...extraNodes.map(({ p, x, y, roleTag }) => renderTreeNodeSVG(p, x, y, nodeW, nodeH, p.id === root.id, roleTag))
    ].join('');

    return `<svg width="${totalW}" height="${totalH}" viewBox="0 0 ${totalW} ${totalH}" xmlns="http://www.w3.org/2000/svg">${lines.join('')}${nodeSvg}</svg>`;
  }

  function buildDescendantsSVG(rootId, isVertical) {
    const root = getPersonById(rootId) || state.persons[0];
    if (!root) return '<p>Keine Personen vorhanden.</p>';

    const nodeW = 228;
    const nodeH = 62;
    const gapX = 28;
    const gapY = 64;
    const maxDepth = 4;

    const visited = new Set([root.id]);
    const genNodes = [];

    function collect(person, depth) {
      const spouses = showSpousesInTree ? getPartners(person.id).map(x => x.person) : [];
      const kids = depth < maxDepth ? getChildren(person.id).map(x => x.person).filter(k => !visited.has(k.id)) : [];
      kids.forEach(k => visited.add(k.id));
      const childEntries = kids.map(k => collect(k, depth + 1));
      return { person, spouses, children: childEntries, depth };
    }

    const tree = collect(root, 0);

    function measure(entry) {
      const spouseCount = showSpousesInTree ? entry.spouses.length : 0;
      const ownSpan = isVertical
        ? nodeW + spouseCount * (nodeW + 18)
        : nodeH + spouseCount * (nodeH + 26);
      if (!entry.children.length) return ownSpan;
      const childrenSum = entry.children.reduce((acc, ch) => acc + measure(ch), 0) + (entry.children.length - 1) * (isVertical ? gapX : 24);
      return Math.max(ownSpan, childrenSum);
    }

    const rootSpan = measure(tree);
    const svgLines = [];
    const svgNodes = [];

    function layout(entry, posStart, depth) {
      const span = measure(entry);
      const center = posStart + span / 2;
      const x = isVertical ? center - nodeW / 2 : 40 + depth * (nodeW + 96);
      const y = isVertical ? 40 + depth * (nodeH + gapY + (showSpousesInTree ? 44 : 0)) : center - nodeH / 2;

      svgNodes.push({ p: entry.person, x, y, isFocus: entry.person.id === root.id, roleTag: depth === 0 ? 'Stamm' : `Gen. ${depth}` });

      let anchorX = x + nodeW / 2;
      let anchorY = y + nodeH;

      if (showSpousesInTree && entry.spouses.length > 0) {
        entry.spouses.forEach((sp, idx) => {
          const sx = isVertical ? x + (idx + 1) * (nodeW + 18) : x;
          const sy = isVertical ? y : y + nodeH + 30 + idx * (nodeH + 24);
          if (isVertical) {
            svgLines.push(`<line x1="${x + nodeW}" y1="${y + nodeH / 2}" x2="${sx}" y2="${sy + nodeH / 2}" stroke="#9f2d2d" stroke-width="2" stroke-dasharray="6,3"/>`);
            svgLines.push(renderRingIconSVG(x + nodeW + 9, y + nodeH / 2, 5.5));
          } else {
            svgLines.push(`<line x1="${x + nodeW / 2}" y1="${y + nodeH}" x2="${sx + nodeW / 2}" y2="${sy}" stroke="#9f2d2d" stroke-width="2" stroke-dasharray="6,3"/>`);
            svgLines.push(renderRingIconSVG(x + nodeW / 2, y + nodeH + 15, 5.5));
          }
          svgNodes.push({ p: sp, x: sx, y: sy, isFocus: false, roleTag: '💍 Partner' });
        });
      }

      if (entry.children.length > 0) {
        const totalChSpan = entry.children.reduce((acc, ch) => acc + measure(ch), 0) + (entry.children.length - 1) * (isVertical ? gapX : 24);
        let cursor = center - totalChSpan / 2;
        entry.children.forEach(ch => {
          const chSpan = measure(ch);
          const chCenter = cursor + chSpan / 2;
          const chX = isVertical ? chCenter - nodeW / 2 : 40 + (depth + 1) * (nodeW + 96);
          const chY = isVertical ? 40 + (depth + 1) * (nodeH + gapY + (showSpousesInTree ? 44 : 0)) : chCenter - nodeH / 2;

          if (isVertical) {
            const midY = (anchorY + chY) / 2;
            svgLines.push(`<path d="M${anchorX} ${anchorY} V${midY} H${chX + nodeW / 2} V${chY}" fill="none" stroke="#1e3a34" stroke-width="1.8"/>`);
          } else {
            const midX = (x + nodeW + chX) / 2;
            svgLines.push(`<path d="M${x + nodeW} ${y + nodeH / 2} H${midX} V${chY + nodeH / 2} H${chX}" fill="none" stroke="#1e3a34" stroke-width="1.8"/>`);
          }
          layout(ch, cursor, depth + 1);
          cursor += chSpan + (isVertical ? gapX : 24);
        });
      }
    }

    layout(tree, 40, 0);

    const maxX = Math.max(820, ...svgNodes.map(n => n.x + nodeW + 60));
    const maxY = Math.max(440, ...svgNodes.map(n => n.y + nodeH + 60));
    const nodesHtml = svgNodes.map(n => renderTreeNodeSVG(n.p, n.x, n.y, nodeW, nodeH, n.isFocus, n.roleTag)).join('');
    return `<svg width="${maxX}" height="${maxY}" viewBox="0 0 ${maxX} ${maxY}" xmlns="http://www.w3.org/2000/svg">${svgLines.join('')}${nodesHtml}</svg>`;
  }

    function buildFanChartSVG(rootId) {
    const root = getPersonById(rootId) || state.persons[0];
    if (!root) return '<p>Keine Personen vorhanden.</p>';

    const cx = 360, cy = 340;
    const levels = [[root]];
    for (let g = 0; g < 3; g++) {
      const next = [];
      levels[g].forEach(p => {
        if (!p) { next.push(null, null); return; }
        const parents = getParents(p.id).map(x => x.person);
        next.push(parents[0] || null, parents[1] || null);
      });
      levels.push(next);
    }

    const rStep = 72;
    let paths = '';

    levels.forEach((lvl, li) => {
      if (li === 0) {
        const lines = splitDisplayNameLines(root, false);
        paths += `
          <g class="tree-node" data-svg-person="${root.id}">
            <circle cx="${cx}" cy="${cy}" r="62" fill="#1e3a34" stroke="#c8a96e" stroke-width="2"/>
            <text x="${cx}" y="${cy - 10}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#fff">${esc(lines.main)}</text>
            ${lines.birthNote ? `<text x="${cx}" y="${cy + 5}" text-anchor="middle" font-size="8.5" font-style="italic" fill="#e2d4b7">${esc(lines.birthNote)}</text>` : ''}
            <text x="${cx}" y="${cy + (lines.birthNote ? 20 : 12)}" text-anchor="middle" font-size="9" fill="#e2d4b7">${esc(lifespan(root))}</text>
          </g>`;
        return;
      }
      const rIn = 62 + (li - 1) * rStep;
      const rOut = rIn + rStep - 4;
      const count = lvl.length;
      const angleStep = Math.PI / count;

      lvl.forEach((p, idx) => {
        const a0 = Math.PI + idx * angleStep;
        const a1 = a0 + angleStep;
        const x1 = cx + rIn * Math.cos(a0), y1 = cy + rIn * Math.sin(a0);
        const x2 = cx + rOut * Math.cos(a0), y2 = cy + rOut * Math.sin(a0);
        const x3 = cx + rOut * Math.cos(a1), y3 = cy + rOut * Math.sin(a1);
        const x4 = cx + rIn * Math.cos(a1), y4 = cy + rIn * Math.sin(a1);
        const d = `M${x1} ${y1} L${x2} ${y2} A${rOut} ${rOut} 0 0 1 ${x3} ${y3} L${x4} ${y4} A${rIn} ${rIn} 0 0 0 ${x1} ${y1} Z`;
        const midA = (a0 + a1) / 2;
        const tx = cx + ((rIn + rOut) / 2) * Math.cos(midA);
        const ty = cy + ((rIn + rOut) / 2) * Math.sin(midA);

        if (p) {
          const lines = splitDisplayNameLines(p, false);
          paths += `
            <g class="tree-node" data-svg-person="${p.id}">
              <path d="${d}" fill="${li % 2 === 0 ? '#efeae0' : '#ffffff'}" stroke="#1e3a34" stroke-width="1.2"/>
              <text x="${tx}" y="${ty - (lines.birthNote ? 5 : 0)}" text-anchor="middle" dominant-baseline="middle" font-size="${li === 3 ? 8.5 : 10}" font-weight="600" fill="#1f2421">${esc(lines.main)}</text>
              ${lines.birthNote ? `<text x="${tx}" y="${ty + 7}" text-anchor="middle" dominant-baseline="middle" font-size="${li === 3 ? 7.5 : 8.5}" font-style="italic" fill="#5e6661">${esc(lines.birthNote)}</text>` : ''}
            </g>`;
        } else {
          paths += `<path d="${d}" fill="#f6f3ee" stroke="#ddd5c7" stroke-width="1" stroke-dasharray="3,3"/>`;
        }
      });
    });

    return `<svg width="760" height="440" viewBox="0 0 760 440" xmlns="http://www.w3.org/2000/svg">${paths}</svg>`;
  }

  function bindTree() {
    document.getElementById('treeFocusSelect')?.addEventListener('change', (e) => {
      focusPersonId = e.target.value;
      renderView();
    });
    document.querySelectorAll('[data-tmode]').forEach(b =>
      b.addEventListener('click', () => { treeMode = b.dataset.tmode; renderView(); })
    );
    document.getElementById('toggleDescendants')?.addEventListener('change', (e) => {
      showDescendantsInTree = e.target.checked;
      renderView();
    });
    document.getElementById('toggleShowSiblings')?.addEventListener('change', (e) => {
      showSiblingsInTree = e.target.checked;
      renderView();
    });
    document.getElementById('toggleShowSpouses')?.addEventListener('change', (e) => {
      showSpousesInTree = e.target.checked;
      renderView();
    });
    document.querySelectorAll('[data-svg-person]').forEach(g =>
      g.addEventListener('click', () => {
        const clickedId = g.dataset.svgPerson;
        if (clickedId === focusPersonId) {
          openPersonModal(clickedId);
        } else {
          focusPersonId = clickedId;
          renderView();
        }
      })
    );
  }

  // ---- 5. Bowtie / Sanduhr ----
  function renderBowtie() {
    const focus = getPersonById(focusPersonId) || state.persons[0];
    if (!focus) return '<div class="card">Keine Personen vorhanden.</div>';
    const parents = getParents(focus.id);
    const partners = getPartners(focus.id);
    const children = getChildren(focus.id);

    const options = state.persons.map(p =>
      `<option value="${p.id}" ${p.id === focus.id ? 'selected' : ''}>${esc(displayName(p))}</option>`
    ).join('');

    return `
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Sanduhr-Ansicht (Bowtie)</h2>
          <select id="bowtieFocus">${options}</select>
        </div>
        <div class="bowtie-grid">
          <div class="bowtie-col">
            <h4 style="color:var(--text-muted);font-size:12px;text-transform:uppercase;">Vorfahren / Eltern</h4>
            ${parents.length === 0 ? '<p style="color:var(--text-muted);">Keine Eltern verknüpft.</p>' :
              parents.map(x => `
                <div class="person-chip" data-bt-p="${x.person.id}">
                  <div class="chip-name">${esc(displayName(x.person))}</div>
                  <div class="chip-meta">${esc(x.rel.type)} · ${esc(lifespan(x.person))}</div>
                </div>
              `).join('')}
          </div>

          <div style="text-align:center;">
            <div class="person-chip focus" data-open-focus="${focus.id}">
              <div class="chip-name" style="font-size:16px;">${esc(displayName(focus, true))}</div>
              <div class="chip-meta">${esc(lifespan(focus))}</div>
              <div style="margin-top:8px;font-size:11px;text-decoration:underline;">Details öffnen</div>
            </div>
            ${partners.length ? `
              <div style="margin-top:12px;">
                <div style="font-size:11px;color:var(--text-muted);margin-bottom:4px;">Partner</div>
                ${partners.map(x => `
                  <div class="person-chip" data-bt-p="${x.person.id}" style="margin-bottom:6px;">
                    <div class="chip-name">💍 ${esc(displayName(x.person))}</div>
                    <div class="chip-meta">${esc(x.rel.type)}</div>
                  </div>
                `).join('')}
              </div>` : ''}
          </div>

          <div class="bowtie-col">
            <h4 style="color:var(--text-muted);font-size:12px;text-transform:uppercase;">Nachkommen / Kinder</h4>
            ${children.length === 0 ? '<p style="color:var(--text-muted);">Keine Kinder verknüpft.</p>' :
              children.map(x => `
                <div class="person-chip" data-bt-p="${x.person.id}">
                  <div class="chip-name">${esc(displayName(x.person))}</div>
                  <div class="chip-meta">${esc(x.rel.type)} · ${esc(lifespan(x.person))}</div>
                </div>
              `).join('')}
          </div>
        </div>
      </div>
    `;
  }

  function bindBowtie() {
    document.getElementById('bowtieFocus')?.addEventListener('change', (e) => {
      focusPersonId = e.target.value;
      renderView();
    });
    document.querySelectorAll('[data-bt-p]').forEach(el =>
      el.addEventListener('click', () => { focusPersonId = el.dataset.btP; renderView(); })
    );
    document.querySelectorAll('[data-open-focus]').forEach(el =>
      el.addEventListener('click', () => openPersonModal(el.dataset.openFocus))
    );
  }

  // ---- 6. Relationship Path Finder (Punkt 1 & 2: Geschwister, Kinder & Klartext-Bezeichnung) ----
  function renderPathFinder() {
    const opts = (selected) => state.persons.map(p =>
      `<option value="${p.id}" ${p.id === selected ? 'selected' : ''}>${esc(displayName(p))}</option>`
    ).join('');
    const pA = state.persons[0]?.id || '';
    const pB = state.persons[state.persons.length - 1]?.id || '';
    return `
      <div class="card">
        <div class="card-header"><h2 class="card-title">„Wie sind wir verwandt?“ – Pfadfinder</h2></div>
        <div class="form-grid" style="align-items:end;">
          <div class="form-group"><label>Person A (Ausgangsperson)</label><select id="pathA">${opts(pA)}</select></div>
          <div class="form-group"><label>Person B (Zielperson)</label><select id="pathB">${opts(pB)}</select></div>
          <div class="form-group"><button class="btn btn-primary" id="btnFindPath">Verbindung suchen</button></div>
        </div>
        <div id="pathResult" style="margin-top:16px;"></div>
      </div>
    `;
  }

  function bindPathFinder() {
    document.getElementById('btnFindPath')?.addEventListener('click', () => {
      const a = document.getElementById('pathA').value;
      const b = document.getElementById('pathB').value;
      const out = document.getElementById('pathResult');
      if (a === b) { out.innerHTML = '<div class="alert alert-info">Das ist dieselbe Person.</div>'; return; }

      // BFS over undirected relationship graph (includes Eltern/Kinder, Partner & Geschwister)
      const queue = [[a]];
      const visited = new Set([a]);
      let found = null;

      while (queue.length) {
        const path = queue.shift();
        const curr = path[path.length - 1];
        const neighbors = state.relationships.filter(r => r.from === curr || r.to === curr);
        for (const r of neighbors) {
          const next = r.from === curr ? r.to : r.from;
          if (visited.has(next)) continue;
          const nextPath = [...path, next];
          if (next === b) { found = nextPath; break; }
          visited.add(next);
          queue.push(nextPath);
        }
        if (found) break;
      }

      if (!found) {
        out.innerHTML = '<div class="alert alert-warn">Keine Verbindung im aktuellen Stammbaum gefunden.</div>';
        return;
      }

      const pA = getPersonById(a);
      const pB = getPersonById(b);
      const kinshipLabel = describeBloodOrDirectKinship(a, b);

      const steps = found.map((id, i) => {
        const p = getPersonById(id);
        let arrow = '';
        if (i < found.length - 1) {
          const nid = found[i + 1];
          const rel = state.relationships.find(r => (r.from === id && r.to === nid) || (r.from === nid && r.to === id));
          const stepLabel = rel ? getRelativeLabel(nid, id, rel) : 'verbunden';
          arrow = `<div style="margin:6px 0;color:var(--accent);font-size:12px;">↓ ${esc(stepLabel)}</div>`;
        }
        return `<div class="person-chip" style="max-width:380px;"><strong>${esc(displayName(p))}</strong><div class="chip-meta">${esc(lifespan(p))}</div></div>${arrow}`;
      }).join('');

      out.innerHTML = `
        <div class="alert alert-success">
          ${kinshipLabel
            ? `<div style="font-size:15px;margin-bottom:4px;"><strong>Verwandtschaftsverhältnis:</strong> ${esc(displayName(pB))} ist <strong>${esc(kinshipLabel)}</strong> von ${esc(displayName(pA))}.</div>`
            : `<div style="margin-bottom:4px;"><strong>Verbindung über Ehe/Partnerschaft/Patchwork gefunden.</strong></div>`
          }
          <span style="font-size:12px;">Kürzester Pfad (${found.length - 1} Schritt/e):</span>
        </div>
        ${steps}
      `;
    });
  }

  // ---- 7. Timeline ----
  function renderTimeline() {
    const allIds = state.persons.map(p => p.id);
    if (timelineSelectedIds === null) {
      timelineSelectedIds = new Set(allIds);
    } else {
      // Bereinige gelöschte IDs
      timelineSelectedIds = new Set([...timelineSelectedIds].filter(id => allIds.includes(id)));
    }
    const allChecked = allIds.length > 0 && timelineSelectedIds.size === allIds.length;

    const minY = 1860, maxY = 2030, span = maxY - minY;
    const histMarkers = state.historicalEvents.map(h => {
      const left = ((h.year - minY) / span) * 100;
      return `<div class="timeline-hist" style="left:${left}%;" title="${h.year}: ${esc(h.label)}"></div>`;
    }).join('');

    const visiblePersons = state.persons.filter(p => timelineSelectedIds.has(p.id));
    const rows = visiblePersons.map(p => {
      const hidden = isHidden(p);
      const by = hidden ? null : (extractYear(getEvent(p, 'Geburt')?.dateStart) || minY);
      const dy = hidden ? null : (p.living ? 2026 : (extractYear(getEvent(p, 'Tod')?.dateStart) || Math.min(maxY, by + 70)));
      return `
        <div class="timeline-row">
          <div><strong>${esc(displayName(p))}</strong><div style="font-size:11px;color:var(--text-muted);">${hidden ? 'geschützt' : `${by} – ${p.living ? 'heute' : dy}`}</div></div>
          <div class="timeline-track">
            ${histMarkers}
            ${hidden
              ? `<div style="padding:4px 8px;font-size:11px;color:var(--text-muted);">Lebensdaten geschützt</div>`
              : `<div class="timeline-bar ${p.living ? 'living' : ''}" style="left:${Math.max(0, ((by - minY) / span) * 100)}%;width:${Math.max(2, ((Math.min(maxY, dy) - by) / span) * 100)}%;" title="${esc(displayName(p))}: ${by}–${dy}">${by}–${p.living ? 'heute' : dy}</div>`
            }
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Zeitleiste (1860 – 2030)</h2>
          <div class="toolbar" style="margin:0;">
            <div class="dropdown-check" id="timelineFilterDropdown">
              <button type="button" class="btn btn-sm" id="btnTimelineDropdown">
                Personen (${visiblePersons.length}/${allIds.length}) ▾
              </button>
              <div class="dropdown-check-menu">
                <label class="dropdown-check-item select-all">
                  <input type="checkbox" id="tlSelectAll" ${allChecked ? 'checked' : ''} />
                  <span>alle einblenden</span>
                </label>
                ${state.persons.map(p => `
                  <label class="dropdown-check-item">
                    <input type="checkbox" class="tl-person-cb" value="${p.id}" ${timelineSelectedIds.has(p.id) ? 'checked' : ''} />
                    <span>${esc(displayName(p))}</span>
                  </label>
                `).join('')}
              </div>
            </div>
            <span style="font-size:12px;color:var(--text-muted);">Goldene Linien = Historische Ereignisse</span>
          </div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px;">
          ${state.historicalEvents.map(h => `<span class="pill pill-accent">${h.year}: ${esc(h.label)}</span>`).join('')}
        </div>
        ${visiblePersons.length === 0 ? '<div class="alert alert-info">Keine Personen angehakt. Wähle oben im Dropdown Personen oder „alle einblenden“ aus.</div>' : rows}
      </div>
    `;
  }

  function bindTimeline() {
    const dd = document.getElementById('timelineFilterDropdown');
    const btn = document.getElementById('btnTimelineDropdown');
    btn?.addEventListener('click', (e) => {
      e.stopPropagation();
      dd?.classList.toggle('open');
    });
	if (window._tlDocClickHandler) {
      document.removeEventListener('click', window._tlDocClickHandler);
    }
    window._tlDocClickHandler = (e) => {
      const curDd = document.getElementById('timelineFilterDropdown');
      if (curDd && !curDd.contains(e.target)) curDd.classList.remove('open');
    };
    document.addEventListener('click', window._tlDocClickHandler);
    document.getElementById('tlSelectAll')?.addEventListener('change', (e) => {
      if (e.target.checked) {
        timelineSelectedIds = new Set(state.persons.map(p => p.id));
      } else {
        timelineSelectedIds = new Set();
      }
      renderView();
      document.getElementById('timelineFilterDropdown')?.classList.add('open');
    });

    document.querySelectorAll('.tl-person-cb').forEach(cb => {
      cb.addEventListener('change', () => {
        if (!timelineSelectedIds) timelineSelectedIds = new Set(state.persons.map(p => p.id));
        if (cb.checked) timelineSelectedIds.add(cb.value);
        else timelineSelectedIds.delete(cb.value);
        renderView();
        document.getElementById('timelineFilterDropdown')?.classList.add('open');
      });
    });
  }

  // ---- 8. Duplicate Detection & Merge ----
  function renderDuplicates() {
    const pairs = [];
    for (let i = 0; i < state.persons.length; i++) {
      for (let j = i + 1; j < state.persons.length; j++) {
        const a = state.persons[i], b = state.persons[j];
        const sameSurname = (a.birthSurname || '').toLowerCase() === (b.birthSurname || '').toLowerCase();
        const sameFirst = (a.callingName || '').toLowerCase() === (b.callingName || '').toLowerCase();
        const ya = extractYear(getEvent(a, 'Geburt')?.dateStart);
        const yb = extractYear(getEvent(b, 'Geburt')?.dateStart);
        const closeYear = ya && yb && Math.abs(ya - yb) <= 2;
        if (sameSurname && (sameFirst || closeYear)) {
          pairs.push({ a, b, reason: sameFirst ? 'Gleicher Ruf- & Geburtsname' : 'Gleicher Nachname & ähnliches Geburtsjahr' });
        }
      }
    }

    return `
      <div class="card">
        <div class="card-header"><h2 class="card-title">Duplikaterkennung & Merge-Assistent</h2></div>
        ${pairs.length === 0 ? '<div class="alert alert-success">Keine potenziellen Duplikate gefunden.</div>' :
          pairs.map(p => `
            <div class="card" style="background:var(--bg);">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
                <div>
                  <span class="pill pill-likely">${esc(p.reason)}</span>
                  <div style="margin-top:6px;">
                    <strong>A:</strong> ${esc(displayName(p.a, true))} (${esc(lifespan(p.a))})<br/>
                    <strong>B:</strong> ${esc(displayName(p.b, true))} (${esc(lifespan(p.b))})
                  </div>
                </div>
                <button class="btn btn-primary btn-sm" data-merge-a="${p.a.id}" data-merge-b="${p.b.id}">B in A zusammenführen</button>
              </div>
            </div>
          `).join('')}
      </div>
    `;
  }

  function bindDuplicates() {
    document.querySelectorAll('[data-merge-a]').forEach(btn =>
      btn.addEventListener('click', () => {
        if (currentRole === 'guest') return showToast('Gast-Rolle darf nicht zusammenführen.');
        const a = getPersonById(btn.dataset.mergeA);
        const b = getPersonById(btn.dataset.mergeB);
        if (!a || !b) return;
        a.events = [...(a.events || []), ...(b.events || [])];
        if (!a.bio && b.bio) a.bio = b.bio;
        if (!a.residence && b.residence) a.residence = b.residence;
        state.relationships.forEach(r => {
          if (r.from === b.id) r.from = a.id;
          if (r.to === b.id) r.to = a.id;
        });
        state.persons = state.persons.filter(p => p.id !== b.id);
        saveState();
        renderView();
        showToast('Personen wurden zusammengeführt.');
      })
    );
  }

  // ---- 9. Änderungsvorschlag (ehem. Kollaboration & Queue) ----
  function renderModeration() {
    return `
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Änderungsvorschlag</h2>
          <button class="btn btn-sm btn-primary" id="btnNewProposal">+ Änderungsvorschlag einreichen</button>
        </div>
        <p style="font-size:13px;color:var(--text-muted);margin-bottom:14px;">
          Aktive Rolle: <strong>${currentRole}</strong>. Änderungen von Gästen landen hier zur Prüfung statt den Stammbaum direkt zu überschreiben.
        </p>
        ${state.proposals.length === 0 ? '<p>Keine Vorschläge vorhanden.</p>' :
          state.proposals.map(prop => {
            const target = getPersonById(prop.targetPersonId);
            return `
              <div class="card" style="background:var(--bg);">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;">
                  <div>
                    <span class="pill ${prop.status === 'offen' ? 'pill-likely' : 'pill-sure'}">${esc(prop.status)}</span>
                    <strong>${esc(prop.author)}</strong> · ${esc(prop.date)}<br/>
                    <span>Betrifft: <strong>${esc(displayName(target))}</strong> (${esc(prop.field)})</span>
                    <p style="margin-top:6px;">${esc(prop.description)}</p>
                  </div>
                  ${prop.status === 'offen' && currentRole === 'admin' ? `
                    <div style="display:flex;gap:6px;">
                      <button class="btn btn-sm btn-primary" data-prop-ok="${prop.id}">Freigeben</button>
                      <button class="btn btn-sm btn-danger" data-prop-no="${prop.id}">Ablehnen</button>
                    </div>
                  ` : ''}
                </div>
              </div>
            `;
          }).join('')}
      </div>
    `;
  }

  function bindModeration() {
    document.getElementById('btnNewProposal')?.addEventListener('click', () => {
      const targetId = state.persons[0]?.id;
      const desc = prompt('Beschreibe deinen Änderungsvorschlag (z. B. korrigiertes Datum oder Quelle):');
      if (!desc) return;
      state.proposals.unshift({
        id: uid('prop'),
        author: `Nutzer (${currentRole})`,
        date: todayDDMMYYYY(),
        targetPersonId: targetId,
        field: 'Allgemein',
        description: desc,
        status: 'offen'
      });
      saveState();
      renderView();
      showToast('Änderungsvorschlag gespeichert.');
    });
    document.querySelectorAll('[data-prop-ok]').forEach(b =>
      b.addEventListener('click', () => {
        const p = state.proposals.find(x => x.id === b.dataset.propOk);
        if (p) p.status = 'freigegeben';
        saveState();
        renderView();
      })
    );
    document.querySelectorAll('[data-prop-no]').forEach(b =>
      b.addEventListener('click', () => {
        const p = state.proposals.find(x => x.id === b.dataset.propNo);
        if (p) p.status = 'abgelehnt';
        saveState();
        renderView();
      })
    );
  }

  // ---- 10. Import / Export / GEDCOM / Print ----
  function renderImportExport() {
    return `
      <div class="grid-2">
        <div class="card">
          <div class="card-header"><h2 class="card-title">Export & Backup</h2></div>
          <p style="font-size:13px;color:var(--text-muted);margin-bottom:12px;">
            ${privacyMode ? '⚠️ Lebendschutz ist AKTIV – Namen lebender Personen bleiben sichtbar, ihre weiteren Daten werden beim Export ausgeblendet.' : 'Tipp: Aktiviere oben „Lebendschutz“, wenn du den Export teilen möchtest.'}
          </p>
          <div style="display:flex;flex-direction:column;gap:8px;">
            <button class="btn btn-primary" id="btnExportJSON">📥 Vollständiges Backup als JSON</button>
            <button class="btn" id="btnExportGED">📜 GEDCOM (.ged) Export</button>
            <button class="btn" id="btnExportCSV">📊 Personenliste als CSV</button>
            <button class="btn" onclick="window.print()">🖨️ Aktuelle Ansicht drucken / PDF</button>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><h2 class="card-title">Import & Datenpflege</h2></div>
          <div class="form-group" style="margin-bottom:12px;">
            <label>JSON-Backup wiederherstellen</label>
            <input type="file" id="importJsonFile" accept=".json" />
          </div>
          <div class="form-group">
            <label>GEDCOM-Datei (.ged) importieren</label>
            <input type="file" id="importGedFile" accept=".ged,.txt" />
          </div>
          <hr style="border:none;border-top:1px solid var(--border);margin:16px 0;" />
          <button class="btn btn-danger btn-sm" id="btnResetDemo">Auf Beispieldaten zurücksetzen</button>
        </div>
      </div>
    `;
  }

  function downloadFile(filename, content, mime = 'text/plain;charset=utf-8') {
    const blob = new Blob([content], { type: mime });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function exportGEDCOM() {
    const lines = [
      '0 HEAD',
      '1 SOUR StammbaumApp_PWA',
      '1 GEDC',
      '2 VERS 5.5.1',
      '2 FORM LINEAGE-LINKED',
      '1 CHAR UTF-8'
    ];
    state.persons.forEach(p => {
      const hidden = isHidden(p);
      lines.push(`0 @${p.id}@ INDI`);
      lines.push(`1 NAME ${p.givenName || p.callingName} /${p.birthSurname || ''}/`);
      if (!hidden) {
        const b = getEvent(p, 'Geburt');
        if (b) {
          lines.push('1 BIRT');
          if (b.dateStart) lines.push(`2 DATE ${formatEventDate(b)}`);
          if (b.placeModern || b.placeHistoric) lines.push(`2 PLAC ${b.placeModern || b.placeHistoric}`);
        }
        const d = getEvent(p, 'Tod');
        if (d) {
          lines.push('1 DEAT');
          if (d.dateStart) lines.push(`2 DATE ${formatEventDate(d)}`);
          if (d.placeModern || d.placeHistoric) lines.push(`2 PLAC ${d.placeModern || d.placeHistoric}`);
        }
      }
    });
    lines.push('0 TRLR');
    return lines.join('\n');
  }

  function bindImportExport() {
    document.getElementById('btnExportJSON')?.addEventListener('click', () => {
      const copy = JSON.parse(JSON.stringify(state));
      if (privacyMode) {
        copy.persons.forEach(p => {
          if (p.living) {
            p.events = [];
            p.residence = '';
            p.occupations = '';
            p.bio = '';
            p.quotes = '';
            p.notes = '';
            p.sensitive = { contact: '', medical: '', estate: '' };
          }
        });
      }
      downloadFile('stammbaumapp-backup.json', JSON.stringify(copy, null, 2), 'application/json');
      showToast('JSON-Backup heruntergeladen.');
    });

    document.getElementById('btnExportGED')?.addEventListener('click', () => {
      downloadFile('stammbaumapp.ged', exportGEDCOM(), 'text/plain;charset=utf-8');
      showToast('GEDCOM-Datei erstellt.');
    });

    document.getElementById('btnExportCSV')?.addEventListener('click', () => {
      const header = ['ID', 'Anzeigename', 'Geschlecht', 'Lebend', 'Wohnort', 'Berufe', 'Sicherheit'];
      const rows = state.persons.map(p => [
        p.id,
        displayName(p, true),
        p.gender || '',
        p.living ? 'ja' : 'nein',
        isHidden(p) ? '' : (p.residence || ''),
        isHidden(p) ? '' : (p.occupations || ''),
        p.confidence || ''
      ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(','));
      downloadFile('stammbaumapp-personen.csv', [header.join(','), ...rows].join('\n'), 'text/csv;charset=utf-8');
      showToast('CSV-Datei erstellt.');
    });

    document.getElementById('importJsonFile')?.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (!Array.isArray(parsed.persons)) throw new Error('Ungültiges Format');
          state = parsed;
          saveState();
          renderView();
          showToast('JSON-Backup erfolgreich importiert.');
        } catch (err) {
          showToast('Fehler beim JSON-Import.');
        }
      };
      reader.readAsText(file);
    });

    document.getElementById('importGedFile')?.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result || '');
        const blocks = text.split(/\n0 @/);
        let count = 0;
        blocks.forEach(bl => {
          if (!bl.includes('INDI')) return;
          const nameMatch = bl.match(/\n1 NAME ([^\n\r]+)/);
          if (nameMatch) {
            const raw = nameMatch[1].trim();
            const parts = raw.split('/');
            state.persons.push({
              id: uid('p'),
              givenName: (parts[0] || '').trim(),
              callingName: (parts[0] || '').trim().split(' ')[0],
              birthSurname: (parts[1] || '').trim(),
              marriedSurnames: [], nicknames: '', nameVariants: '',
              gender: 'unbekannt', living: false, disappeared: false,
              residence: '', bio: 'Aus GEDCOM importiert', occupations: '', titles: '',
              religion: '', quotes: '', notes: '',
              sensitive: { contact: '', medical: '', estate: '' },
              confidence: 'wahrscheinlich', events: []
            });
            count++;
          }
        });
        saveState();
        renderView();
        showToast(`${count} Person(en) aus GEDCOM importiert.`);
      };
      reader.readAsText(file);
    });

    document.getElementById('btnResetDemo')?.addEventListener('click', () => {
      if (!confirm('Alle lokalen Änderungen verwerfen und Beispieldaten laden?')) return;
      state = JSON.parse(JSON.stringify(INITIAL_DATA));
      saveState();
      renderView();
      showToast('Beispieldaten wiederhergestellt.');
    });
  }

  // ---- GitHub-Sync (Privates Daten-Repo) ----
  function renderGitHubSync() {
    const cfg = window.GitHubSync ? window.GitHubSync.loadConfig() : {};
    const mobileRo = cfg.deviceMode === 'mobile';
    return `
      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Privates Daten-Repository</h2>
            <span class="pill ${mobileRo ? 'pill-likely' : 'pill-sure'}">${mobileRo ? 'Smartphone (Read-Only)' : 'PC (Read/Write)'}</span>
          </div>
          <p style="font-size:13px;color:var(--text-muted);margin-bottom:12px;">
            Verbindet die öffentliche GitHub-Pages-App mit deinem privaten Daten-Repo. Der Token bleibt lokal in diesem Browser (<code>localStorage</code>).
          </p>
          <div class="form-grid">
            <div class="form-group">
              <label>Gerätemodus</label>
              <select id="ghDeviceMode">
                <option value="pc" ${cfg.deviceMode !== 'mobile' ? 'selected' : ''}>PC (Bearbeiten & Quellen + Sync)</option>
                <option value="mobile" ${cfg.deviceMode === 'mobile' ? 'selected' : ''}>Smartphone (Nur Betrachten, ohne Quellen)</option>
              </select>
            </div>
            <div class="form-group">
              <label>Branch</label>
              <input id="ghBranch" value="${esc(cfg.branch || 'main')}" placeholder="main" />
            </div>
            <div class="form-group">
              <label>GitHub Benutzer / Owner</label>
              <input id="ghOwner" value="${esc(cfg.owner || '')}" placeholder="z. B. maxmustermann" />
            </div>
            <div class="form-group">
              <label>Privates Daten-Repo</label>
              <input id="ghRepo" value="${esc(cfg.repo || '')}" placeholder="z. B. stammbaum-daten" />
            </div>
            <div class="form-group">
              <label>PC-Datei (Vollstand)</label>
              <input id="ghFullPath" value="${esc(cfg.fullPath || 'tree-full.json')}" />
            </div>
            <div class="form-group">
              <label>Smartphone-Datei (ohne Medien)</label>
              <input id="ghMobilePath" value="${esc(cfg.mobilePath || 'tree-mobile.json')}" />
            </div>
            <div class="form-group full">
              <label>Fine-Grained Personal Access Token (nur für dieses Gerät)</label>
              <input type="password" id="ghToken" value="${esc(cfg.token || '')}" placeholder="github_pat_..." />
            </div>
            <div class="form-group full">
              <label><input type="checkbox" id="ghStripSensitive" ${cfg.stripSensitiveOnMobile !== false ? 'checked' : ''} /> Sensible Felder (Kontakt, Medizin, Nachlass) in <code>tree-mobile.json</code> entfernen</label>
              <label><input type="checkbox" id="ghAutoPull" ${cfg.autoPullOnStart !== false ? 'checked' : ''} /> Beim Start automatisch aktuellen Stand von GitHub laden</label>
            </div>
          </div>
          <div class="toolbar" style="margin-top:14px;">
            <button class="btn btn-primary" id="btnSaveGhCfg">Einstellungen speichern</button>
            <button class="btn" id="btnGhPull">⬇️ Jetzt von GitHub laden</button>
            <button class="btn btn-accent" id="btnGhPush" ${mobileRo ? 'disabled' : ''}>⬆️ Auf GitHub speichern (Full + Mobile)</button>
          </div>
          <div id="ghSyncStatus" style="margin-top:10px;font-size:12.5px;color:var(--text-muted);"></div>
        </div>

        <div class="card">
          <div class="card-header"><h2 class="card-title">Ablauf & Sicherheit</h2></div>
          <ul style="font-size:13px;line-height:1.6;padding-left:18px;color:var(--text-muted);">
            <li><strong>PC:</strong> Nutzt ein Token mit <em>Contents: Read and write</em> und schreibt beim Sync sowohl <code>tree-full.json</code> als auch die bereinigte <code>tree-mobile.json</code>.</li>
            <li><strong>Smartphone:</strong> Nutzt ein Token mit <em>Contents: Read-only</em>, sperrt Bearbeiten/Quellen und lädt nur <code>tree-mobile.json</code>.</li>
            <li><strong>Offline-Cache:</strong> Jede geladene Version wird zusätzlich im <code>localStorage</code> abgelegt.</li>
          </ul>
        </div>
      </div>
    `;
  }

  function bindGitHubSync() {
    const readForm = () => ({
      deviceMode: document.getElementById('ghDeviceMode').value,
      branch: document.getElementById('ghBranch').value.trim() || 'main',
      owner: document.getElementById('ghOwner').value.trim(),
      repo: document.getElementById('ghRepo').value.trim(),
      fullPath: document.getElementById('ghFullPath').value.trim() || 'tree-full.json',
      mobilePath: document.getElementById('ghMobilePath').value.trim() || 'tree-mobile.json',
      token: document.getElementById('ghToken').value.trim(),
      stripSensitiveOnMobile: !!document.getElementById('ghStripSensitive').checked,
      autoPullOnStart: !!document.getElementById('ghAutoPull').checked
    });

    const statusEl = document.getElementById('ghSyncStatus');

    document.getElementById('btnSaveGhCfg')?.addEventListener('click', () => {
      window.GitHubSync.saveConfig(readForm());
      showToast('GitHub-Einstellungen gespeichert.');
      renderView();
    });

    document.getElementById('btnGhPull')?.addEventListener('click', async () => {
      const cfg = window.GitHubSync.saveConfig(readForm());
      statusEl.textContent = 'Lade Daten von GitHub…';
      try {
        const res = await window.GitHubSync.pullForCurrentDevice(cfg);
        if (res && res.data && Array.isArray(res.data.persons)) {
          state = res.data;
          localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
          updateBadges();
          renderView();
          showToast('Stand erfolgreich von GitHub geladen.');
        } else {
          statusEl.textContent = 'Datei ist leer oder enthält keinen gültigen Stammbaum.';
        }
      } catch (err) {
        statusEl.textContent = err.message;
        showToast(err.message);
      }
    });

    document.getElementById('btnGhPush')?.addEventListener('click', async () => {
      const cfg = window.GitHubSync.saveConfig(readForm());
      statusEl.textContent = 'Speichere Full- und Mobile-JSON auf GitHub…';
      try {
        const res = await window.GitHubSync.pushFromPc(state, cfg);
        statusEl.textContent = `Gespeichert (Full SHA: ${res.fullSha.slice(0, 7)}, Mobile SHA: ${res.mobileSha.slice(0, 7)}).`;
        showToast('Auf GitHub synchronisiert.');
      } catch (err) {
        statusEl.textContent = err.message;
        showToast(err.message);
      }
    });
  }

  // ---- Person Editor Modal (Punkte 1, 14, 15, 16) ----
  function openPersonModal(personId) {
    const isNew = !personId;
    const p = isNew ? {
      id: uid('p'), givenName: '', callingName: '', birthSurname: '', marriedSurnames: [],
      nicknames: '', nameVariants: '', gender: 'unbekannt', living: false, disappeared: false,
      residence: '', bio: '', occupations: '', titles: '', religion: '', quotes: '', notes: '',
      sensitive: { contact: '', medical: '', estate: '' },
      confidence: 'sicher', events: []
    } : JSON.parse(JSON.stringify(getPersonById(personId)));

    if (!p) return;
    const readOnly = currentRole === 'guest';
    let activeTab = 'basis';
    const root = document.getElementById('modalRoot');

    function renderModal() {
      const otherPersons = state.persons.filter(x => x.id !== p.id);
      const myRels = state.relationships.filter(r => r.from === p.id || r.to === p.id);

      root.innerHTML = `
        <div class="modal-backdrop">
          <div class="modal">
            <div class="modal-header">
              <h3>${isNew ? 'Neue Person anlegen' : esc(displayName(p, true))}</h3>
              <button class="btn btn-sm" id="pmClose">✕</button>
            </div>
            <div class="modal-body">
              <div class="tabs">
                <button class="tab-btn ${activeTab === 'basis' ? 'active' : ''}" data-ptab="basis">Stammdaten</button>
                <button class="tab-btn ${activeTab === 'events' ? 'active' : ''}" data-ptab="events">Ereignisse (${p.events.length})</button>
                <button class="tab-btn ${activeTab === 'rels' ? 'active' : ''}" data-ptab="rels">Beziehungen (${myRels.length})</button>
                <button class="tab-btn ${activeTab === 'socio' ? 'active' : ''}" data-ptab="socio">Biografie & Kontext</button>
                <button class="tab-btn ${activeTab === 'sensitive' ? 'active' : ''}" data-ptab="sensitive">🔒 Sensibel</button>
              </div>

              ${activeTab === 'basis' ? `
                <div class="form-grid">
                  <div class="form-group"><label>Vornamen (vollständig)</label><input id="fGiven" value="${esc(p.givenName)}" ${readOnly ? 'disabled' : ''} /></div>
                  <div class="form-group"><label>Rufname</label><input id="fCalling" value="${esc(p.callingName)}" ${readOnly ? 'disabled' : ''} /></div>
                  <div class="form-group"><label>Geburtsname</label><input id="fSurname" value="${esc(p.birthSurname)}" ${readOnly ? 'disabled' : ''} /></div>
                  <div class="form-group"><label>Ehenamen (kommagetrennt)</label><input id="fMarried" value="${esc((p.marriedSurnames || []).join(', '))}" ${readOnly ? 'disabled' : ''} /></div>
                  <div class="form-group"><label>Spitznamen</label><input id="fNick" value="${esc(p.nicknames)}" ${readOnly ? 'disabled' : ''} /></div>
                  <div class="form-group"><label>Schreibvarianten / Transliterationen</label><input id="fVariants" value="${esc(p.nameVariants)}" ${readOnly ? 'disabled' : ''} /></div>
                  <div class="form-group"><label>Geschlecht</label>
                    <select id="fGender" ${readOnly ? 'disabled' : ''}>
                      <option ${p.gender === 'weiblich' ? 'selected' : ''}>weiblich</option>
                      <option ${p.gender === 'männlich' ? 'selected' : ''}>männlich</option>
                      <option ${p.gender === 'unbekannt' ? 'selected' : ''}>unbekannt</option>
                    </select>
                  </div>
                  <div class="form-group"><label>Vertrauensstufe</label>
                    <select id="fConf" ${readOnly ? 'disabled' : ''}>
                      <option value="sicher" ${p.confidence === 'sicher' ? 'selected' : ''}>sicher</option>
                      <option value="wahrscheinlich" ${p.confidence === 'wahrscheinlich' ? 'selected' : ''}>wahrscheinlich</option>
                      <option value="hypothese" ${p.confidence === 'hypothese' ? 'selected' : ''}>Hypothese</option>
                    </select>
                  </div>
                  <div class="form-group">
                    <label><input type="checkbox" id="fLiving" ${p.living ? 'checked' : ''} ${readOnly ? 'disabled' : ''} /> Lebend</label>
                    <label><input type="checkbox" id="fDisappeared" ${p.disappeared ? 'checked' : ''} ${readOnly ? 'disabled' : ''} /> Verschollen</label>
                  </div>
                </div>
              ` : ''}

              ${activeTab === 'events' ? `
                ${p.events.map((e, i) => `
                  <div class="card" style="background:var(--bg);padding:12px;">
                    <div class="form-grid">
                      <div class="form-group"><label>Typ</label>
                        <select data-ev="${i}" data-ef="type">
                          ${['Geburt','Heirat','Scheidung','Tod'].map(t => `<option ${e.type === t ? 'selected' : ''}>${t}</option>`).join('')}
                        </select>
                      </div>
                      <div class="form-group"><label>Genauigkeit</label>
                        <select data-ev="${i}" data-ef="dateQualifier">
                          <option value="exact" ${e.dateQualifier === 'exact' ? 'selected' : ''}>exakt</option>
                          <option value="approx" ${e.dateQualifier === 'approx' ? 'selected' : ''}>ca. (ungefähr)</option>
                          <option value="before" ${e.dateQualifier === 'before' ? 'selected' : ''}>vor</option>
                          <option value="after" ${e.dateQualifier === 'after' ? 'selected' : ''}>nach</option>
                          <option value="between" ${e.dateQualifier === 'between' ? 'selected' : ''}>zwischen</option>
                        </select>
                      </div>
                      <div class="form-group"><label>Datum (Start)</label><input data-ev="${i}" data-ef="dateStart" value="${esc(e.dateStart)}" placeholder="TT.MM.JJJJ" /></div>
                      <div class="form-group"><label>Datum (Ende, falls Zeitraum)</label><input data-ev="${i}" data-ef="dateEnd" value="${esc(e.dateEnd || '')}" /></div>
                      <div class="form-group"><label>Historischer Ort</label><input data-ev="${i}" data-ef="placeHistoric" value="${esc(e.placeHistoric || '')}" /></div>
                      <div class="form-group"><label>Heutiger Ort</label><input data-ev="${i}" data-ef="placeModern" value="${esc(e.placeModern || '')}" /></div>
                      <div class="form-group"><label>Zeugen / Paten / Trauzeugen</label><input data-ev="${i}" data-ef="witnesses" value="${esc(e.witnesses || '')}" /></div>
                      <div class="form-group"><label>Quelle</label>
                        <select data-ev="${i}" data-ef="sourceId">
                          <option value="">– keine –</option>
                          ${state.sources.map(s => `<option value="${s.id}" ${e.sourceId === s.id ? 'selected' : ''}>${esc(s.title)}</option>`).join('')}
                        </select>
                      </div>
                      ${(e.type === 'Heirat' || e.type === 'Scheidung') ? `
                        <div class="form-group full"><label>Ehepartner (Pflicht bei ${e.type})</label>
                          <select data-ev="${i}" data-ef="spouseId" required>
                            <option value="">– Ehepartner wählen –</option>
                            ${otherPersons.map(op => `<option value="${op.id}" ${e.spouseId === op.id ? 'selected' : ''}>${esc(displayName(op))}</option>`).join('')}
                          </select>
                        </div>
                      ` : ''}
                    </div>
                    ${!readOnly ? `<button class="btn btn-sm btn-danger" style="margin-top:8px;" data-del-ev="${i}">Ereignis löschen</button>` : ''}
                  </div>
                `).join('')}
                ${!readOnly ? `<button class="btn btn-sm btn-primary" id="btnAddEv">+ Ereignis hinzufügen</button>` : ''}
              ` : ''}

              ${activeTab === 'rels' ? `
                ${myRels.map(r => {
                  const otherId = r.from === p.id ? r.to : r.from;
                  const other = getPersonById(otherId);
                  const lbl = getRelativeLabel(otherId, p.id, r);
                  return `<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border);">
                    <span><span class="pill">${esc(lbl)}</span> <strong>${esc(displayName(other))}</strong></span>
                    ${!readOnly ? `<button class="btn btn-sm btn-danger" data-del-rel="${r.id}">✕</button>` : ''}
                  </div>`;
                }).join('')}
                ${!readOnly && !isNew ? `
                  <div class="card" style="background:var(--bg);margin-top:12px;">
                    <div class="form-grid">
                      <div class="form-group"><label>Zielperson ist für ${esc(displayName(p))}…</label>
                        <select id="newRelType">
                          <option value="child_bio">Kind (leiblich)</option>
                          <option value="child_adopt">Kind (adoptiert)</option>
                          <option value="child_step">Stiefkind</option>
                          <option value="child_foster">Pflegekind</option>
                          <option value="parent_bio">Elternteil (leiblich)</option>
                          <option value="parent_adopt">Elternteil (adoptiert)</option>
                          <option value="parent_step">Stiefelternteil</option>
                          <option value="parent_foster">Pflegeelternteil</option>
                          <option value="sibling">Geschwister</option>
                          <option value="partner_married">Ehe/Partnerschaft</option>
                          <option value="partner_unmarried">unverheiratete Partnerschaft</option>
                          <option value="godparent">Patenschaft</option>
                        </select>
                      </div>
                      <div class="form-group"><label>Zielperson</label>
                        <select id="newRelTarget">${otherPersons.map(x => `<option value="${x.id}">${esc(displayName(x))}</option>`).join('')}</select>
                      </div>
                    </div>
                    <button class="btn btn-sm btn-primary" style="margin-top:8px;" id="btnAddRel">+ Verknüpfung anlegen</button>
                  </div>
                ` : '<p style="font-size:12px;color:var(--text-muted);margin-top:8px;">Bitte speichere eine neue Person zuerst, bevor du Beziehungen verknüpfst.</p>'}
              ` : ''}

              ${activeTab === 'socio' ? `
                <div class="form-grid">
                  <div class="form-group"><label>Wohnort</label><input id="fResidence" value="${esc(p.residence || '')}" ${readOnly ? 'disabled' : ''} placeholder="z. B. Nürnberg" /></div>
                  <div class="form-group"><label>Berufe</label><input id="fOcc" value="${esc(p.occupations)}" ${readOnly ? 'disabled' : ''} /></div>
                  <div class="form-group"><label>Titel</label><input id="fTitles" value="${esc(p.titles)}" ${readOnly ? 'disabled' : ''} /></div>
                  <div class="form-group"><label>Religion / Konfession</label><input id="fRel" value="${esc(p.religion)}" ${readOnly ? 'disabled' : ''} /></div>
                  <div class="form-group full"><label>Kurzbiografie / Lebensgeschichte</label><textarea id="fBio" ${readOnly ? 'disabled' : ''}>${esc(p.bio)}</textarea></div>
                  <div class="form-group full"><label>Zitate / Anekdoten</label><textarea id="fQuotes" ${readOnly ? 'disabled' : ''}>${esc(p.quotes)}</textarea></div>
                </div>
              ` : ''}

              ${activeTab === 'sensitive' ? `
                <div class="alert alert-info">Nur für den privaten Gebrauch / Admin-Rolle. Im Lebendschutz-Modus ausgeblendet.</div>
                <div class="form-grid">
                  <div class="form-group full"><label>Kontakt (Adresse / Telefon / E-Mail)</label><input id="fContact" value="${esc(p.sensitive?.contact || '')}" ${readOnly ? 'disabled' : ''} /></div>
                  <div class="form-group full"><label>Medizinische Vorgeschichte / Erbkrankheiten (mit Einwilligung)</label><textarea id="fMed" ${readOnly ? 'disabled' : ''}>${esc(p.sensitive?.medical || '')}</textarea></div>
                  <div class="form-group full"><label>Testaments- / Nachlasshinweise</label><textarea id="fEstate" ${readOnly ? 'disabled' : ''}>${esc(p.sensitive?.estate || '')}</textarea></div>
                </div>
              ` : ''}
            </div>
            <div class="modal-footer">
              ${!isNew && currentRole === 'admin' ? `<button class="btn btn-danger" id="pmDelete" style="margin-right:auto;">Person löschen</button>` : ''}
              <button class="btn" id="pmCancel">Schließen</button>
              ${!readOnly ? `<button class="btn btn-primary" id="pmSave">Speichern</button>` : ''}
            </div>
          </div>
        </div>
      `;

      function syncFields() {
        const val = id => document.getElementById(id)?.value;
        if (document.getElementById('fGiven')) {
          p.givenName = val('fGiven').trim();
          p.callingName = val('fCalling').trim();
          p.birthSurname = val('fSurname').trim();
          p.marriedSurnames = val('fMarried').split(',').map(s => s.trim()).filter(Boolean);
          p.nicknames = val('fNick').trim();
          p.nameVariants = val('fVariants').trim();
          p.gender = val('fGender');
          p.confidence = val('fConf');
          p.living = !!document.getElementById('fLiving').checked;
          p.disappeared = !!document.getElementById('fDisappeared').checked;
        }
        if (document.getElementById('fResidence')) {
          p.residence = val('fResidence').trim();
          p.occupations = val('fOcc').trim();
          p.titles = val('fTitles').trim();
          p.religion = val('fRel').trim();
          p.bio = val('fBio').trim();
          p.quotes = val('fQuotes').trim();
        }
        if (document.getElementById('fContact')) {
          p.sensitive = {
            contact: val('fContact').trim(),
            medical: val('fMed').trim(),
            estate: val('fEstate').trim()
          };
        }
        document.querySelectorAll('[data-ev]').forEach(el => {
          const i = Number(el.dataset.ev);
          if (p.events[i]) p.events[i][el.dataset.ef] = el.value;
        });
      }

      document.getElementById('pmClose').onclick = () => { root.innerHTML = ''; };
      document.getElementById('pmCancel').onclick = () => { root.innerHTML = ''; };
      document.querySelectorAll('[data-ptab]').forEach(tb =>
        tb.addEventListener('click', () => { syncFields(); activeTab = tb.dataset.ptab; renderModal(); })
      );
      document.getElementById('btnAddEv')?.addEventListener('click', () => {
        syncFields();
        p.events.push({ id: uid('e'), type: 'Geburt', dateQualifier: 'exact', dateStart: '', dateEnd: '', placeHistoric: '', placeModern: '', witnesses: '', sourceId: '', confidence: 'sicher' });
        renderModal();
      });
      document.querySelectorAll('[data-ev][data-ef="type"]').forEach(sel =>
        sel.addEventListener('change', () => { syncFields(); renderModal(); })
      );
      document.querySelectorAll('[data-del-ev]').forEach(b =>
        b.addEventListener('click', () => { syncFields(); p.events.splice(Number(b.dataset.delEv), 1); renderModal(); })
      );
      document.getElementById('btnAddRel')?.addEventListener('click', () => {
        const mode = document.getElementById('newRelType').value;
        const target = document.getElementById('newRelTarget').value;
        if (!target) return;

        let from = p.id, to = target, type = 'leibliches Elternteil';
        switch (mode) {
          case 'child_bio': from = p.id; to = target; type = 'leibliches Elternteil'; break;
          case 'child_adopt': from = p.id; to = target; type = 'adoptiert'; break;
          case 'child_step': from = p.id; to = target; type = 'Stiefelternteil'; break;
          case 'child_foster': from = p.id; to = target; type = 'Pflegeelternteil'; break;
          case 'parent_bio': from = target; to = p.id; type = 'leibliches Elternteil'; break;
          case 'parent_adopt': from = target; to = p.id; type = 'adoptiert'; break;
          case 'parent_step': from = target; to = p.id; type = 'Stiefelternteil'; break;
          case 'parent_foster': from = target; to = p.id; type = 'Pflegeelternteil'; break;
          case 'sibling': from = p.id; to = target; type = 'Geschwister'; break;
          case 'partner_married': from = p.id; to = target; type = 'Ehe/Partnerschaft'; break;
          case 'partner_unmarried': from = p.id; to = target; type = 'unverheiratete Partnerschaft'; break;
          case 'godparent': from = p.id; to = target; type = 'Patenschaft'; break;
        }
        state.relationships.push({ id: uid('r'), from, to, type, status: 'aktiv', confidence: 'sicher' });
        saveState();
        renderModal();
        showToast('Beziehung verknüpft.');
      });
      document.querySelectorAll('[data-del-rel]').forEach(b =>
        b.addEventListener('click', () => {
          state.relationships = state.relationships.filter(r => r.id !== b.dataset.delRel);
          saveState();
          renderModal();
        })
      );
      function syncMarriageLogic(personObj) {
        for (const ev of (personObj.events || [])) {
          if (ev.type !== 'Heirat' && ev.type !== 'Scheidung') continue;
          const spId = ev.spouseId;
          if (!spId) return `Bitte bei dem Ereignis „${ev.type}“ einen Ehepartner verknüpfen.`;
          const spouse = getPersonById(spId);
          if (!spouse) return `Verknüpfter Ehepartner wurde nicht gefunden.`;

          if (!ev.syncId) ev.syncId = uid('m');

          // 1. Beziehung automatisch anlegen / aktualisieren
          let rel = state.relationships.find(r =>
            isPartnerRel(r) &&
            ((r.from === personObj.id && r.to === spId) || (r.from === spId && r.to === personObj.id))
          );
          if (!rel) {
            rel = {
              id: uid('r'),
              from: personObj.id,
              to: spId,
              type: 'Ehe/Partnerschaft',
              startDate: ev.type === 'Heirat' ? (ev.dateStart || '') : '',
              endDate: ev.type === 'Scheidung' ? (ev.dateStart || '') : '',
              status: ev.type === 'Scheidung' ? 'geschieden' : 'aktiv',
              sourceId: ev.sourceId || '',
              confidence: ev.confidence || 'sicher'
            };
            state.relationships.push(rel);
          } else {
            if (ev.type === 'Heirat' && ev.dateStart) rel.startDate = ev.dateStart;
            if (ev.type === 'Scheidung') {
              rel.status = 'geschieden';
              if (ev.dateStart) rel.endDate = ev.dateStart;
            }
          }

          // 2. Ereignis beim Ehepartner spiegeln / aktualisieren
          spouse.events = spouse.events || [];
          const mirrored = {
            id: ev.mirroredId || uid('e'),
            type: ev.type,
            dateQualifier: ev.dateQualifier || 'exact',
            dateStart: ev.dateStart || '',
            dateEnd: ev.dateEnd || '',
            calendar: ev.calendar || 'gregorianisch',
            placeHistoric: ev.placeHistoric || '',
            placeModern: ev.placeModern || '',
            witnesses: ev.witnesses || '',
            sourceId: ev.sourceId || '',
            confidence: ev.confidence || 'sicher',
            note: ev.note || '',
            spouseId: personObj.id,
            syncId: ev.syncId,
            mirroredId: ev.id
          };
          const existingIdx = spouse.events.findIndex(x => x.syncId === ev.syncId || x.id === ev.mirroredId);
          if (existingIdx >= 0) {
            spouse.events[existingIdx] = mirrored;
          } else {
            spouse.events.push(mirrored);
          }
          ev.mirroredId = mirrored.id;
        }
        return null;
      }

      document.getElementById('pmSave')?.addEventListener('click', () => {
        syncFields();
        const errMsg = syncMarriageLogic(p);
        if (errMsg) {
          activeTab = 'events';
          renderModal();
          return showToast(errMsg);
        }
        if (isNew) {
          state.persons.push(p);
          focusPersonId = p.id;
        } else {
          const idx = state.persons.findIndex(x => x.id === p.id);
          if (idx >= 0) state.persons[idx] = p;
        }
        saveState();
        root.innerHTML = '';
        renderView();
        showToast(isNew ? 'Person angelegt.' : 'Änderungen gespeichert.');
      });
      document.getElementById('pmDelete')?.addEventListener('click', () => {
        if (!confirm('Diese Person und ihre Verknüpfungen löschen?')) return;
        state.persons = state.persons.filter(x => x.id !== p.id);
        state.relationships = state.relationships.filter(r => r.from !== p.id && r.to !== p.id);
        saveState();
        root.innerHTML = '';
        renderView();
        showToast('Person gelöscht.');
      });
    }

    renderModal();
  }

  // ---- Global Event Listeners ----
  document.querySelectorAll('.nav-btn').forEach(btn =>
    btn.addEventListener('click', () => navigate(btn.dataset.view))
  );
  document.getElementById('mobileMenuBtn').addEventListener('click', () =>
    document.getElementById('sidebar').classList.toggle('open')
  );
  document.getElementById('globalSearch').addEventListener('input', (e) => {
    searchQuery = e.target.value;
    if (currentView !== 'persons') navigate('persons');
    else renderView();
  });
  document.getElementById('privacyToggle').addEventListener('click', (e) => {
    privacyMode = !privacyMode;
    document.getElementById('privacyLabel').textContent = privacyMode ? 'AN' : 'AUS';
    e.currentTarget.classList.toggle('active', privacyMode);
    renderView();
  });
  document.getElementById('roleSelect').addEventListener('change', (e) => {
    currentRole = e.target.value;
    renderView();
    showToast(`Aktive Rolle: ${currentRole}`);
  });
  document.getElementById('btnAddPersonTop').addEventListener('click', () => openPersonModal(null));

  // ---- Service Worker Registration ----
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(err =>
        console.log('ServiceWorker Hinweis:', err)
      );
    });
  }

  if (isMobileReadOnly()) {
    const topBtn = document.getElementById('btnAddPersonTop');
    if (topBtn) topBtn.style.display = 'none';
    if (currentRole !== 'guest') currentRole = 'guest';
    const roleSel = document.getElementById('roleSelect');
    if (roleSel) roleSel.value = 'guest';
  }
  updateBadges();
  renderView();

  (async () => {
    const cfg = window.GitHubSync?.loadConfig?.();
    if (cfg && cfg.autoPullOnStart !== false && window.GitHubSync.isConfigured(cfg)) {
      try {
        const res = await window.GitHubSync.pullForCurrentDevice(cfg);
        if (res && res.data && Array.isArray(res.data.persons)) {
          state = res.data;
          localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
          updateBadges();
          renderView();
        }
      } catch (err) {
        console.warn('GitHub Auto-Pull übersprungen:', err.message);
      }
    }
  })();
})();
