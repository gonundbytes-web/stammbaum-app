(() => {
  'use strict';

  const CFG_KEY = 'stammbaum_gh_sync_v1';

  const DEFAULT_CFG = {
    owner: '',
    repo: '',
    branch: 'main',
    fullPath: 'tree-full.json',
    mobilePath: 'tree-mobile.json',
    token: '',
    deviceMode: 'pc', // 'pc' | 'mobile'
    stripSensitiveOnMobile: true,
    autoPullOnStart: true
  };

  function loadConfig() {
    try {
      const raw = localStorage.getItem(CFG_KEY);
      if (!raw) return { ...DEFAULT_CFG };
      return { ...DEFAULT_CFG, ...JSON.parse(raw) };
    } catch (_) {
      return { ...DEFAULT_CFG };
    }
  }

  function saveConfig(cfg) {
    const merged = { ...DEFAULT_CFG, ...(cfg || {}) };
    localStorage.setItem(CFG_KEY, JSON.stringify(merged));
    return merged;
  }

  function isConfigured(cfg = loadConfig()) {
    return Boolean(cfg.owner && cfg.repo && cfg.token);
  }

  function encodeBase64Utf8(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) {
      bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin);
  }

  function decodeBase64Utf8(b64) {
    const clean = String(b64 || '').replace(/\s+/g, '');
    const bin = atob(clean);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }

  function buildMobilePayload(state, stripSensitive = true) {
    const copy = JSON.parse(JSON.stringify(state));
    copy.meta = {
      ...(copy.meta || {}),
      variant: 'mobile-readonly',
      syncedAt: new Date().toISOString()
    };

    if (Array.isArray(copy.sources)) {
      copy.sources = copy.sources.map(s => ({
        id: s.id,
        title: s.title,
        type: s.type,
        archive: s.archive || '',
        date: s.date || '',
        confidence: s.confidence || 'sicher',
        citation: s.citation || '',
        note: s.note || '',
        hasAttachment: Boolean(s.fileData),
        fileName: s.fileName || ''
      }));
    }

    if (stripSensitive && Array.isArray(copy.persons)) {
      copy.persons = copy.persons.map(p => {
        const next = { ...p };
        next.sensitive = { contact: '', medical: '', estate: '' };
        return next;
      });
    }

    return copy;
  }

  async function ghRequest(cfg, path, options = {}) {
    const branch = encodeURIComponent(cfg.branch || 'main');
    const sep = path.includes('?') ? '&' : '?';
    const url = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${path}${options.method === 'PUT' ? '' : `${sep}ref=${branch}`}`;

    const headers = {
      Authorization: `Bearer ${cfg.token}`,
      Accept: 'application/vnd.github+json',
      ...(options.headers || {})
    };

    const res = await fetch(url, { ...options, headers });
    if (!res.ok) {
      let detail = '';
      try {
        const errJson = await res.json();
        detail = errJson.message || '';
      } catch (_) {}
      const err = new Error(`GitHub API Fehler (${res.status})${detail ? `: ${detail}` : ''}`);
      err.status = res.status;
      throw err;
    }
    return res.json();
  }

  async function pullFile(cfg, filePath) {
    const data = await ghRequest(cfg, filePath, { method: 'GET' });
    const text = decodeBase64Utf8(data.content || '');
    const parsed = JSON.parse(text);
    return { data: parsed, sha: data.sha };
  }

  async function pushFile(cfg, filePath, payload, message) {
    let sha;
    try {
      const current = await ghRequest(cfg, filePath, { method: 'GET' });
      sha = current.sha;
    } catch (err) {
      if (err.status !== 404) throw err;
    }

    const body = {
      message: message || `Update ${filePath}`,
      content: encodeBase64Utf8(JSON.stringify(payload, null, 2)),
      branch: cfg.branch || 'main'
    };
    if (sha) body.sha = sha;

    const res = await ghRequest(cfg, filePath, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    return { sha: res.content?.sha || '' };
  }

  async function pullForCurrentDevice(cfg = loadConfig()) {
    if (!isConfigured(cfg)) {
      throw new Error('GitHub-Sync ist noch nicht vollständig konfiguriert.');
    }
    const targetPath = cfg.deviceMode === 'mobile'
      ? (cfg.mobilePath || 'tree-mobile.json')
      : (cfg.fullPath || 'tree-full.json');
    return pullFile(cfg, targetPath);
  }

  async function pushFromPc(state, cfg = loadConfig()) {
    if (!isConfigured(cfg)) {
      throw new Error('GitHub-Sync ist noch nicht vollständig konfiguriert.');
    }
    if (cfg.deviceMode === 'mobile') {
      throw new Error('Im Smartphone-Modus (Read-Only) ist kein Schreiben auf GitHub erlaubt.');
    }

    const stamp = new Date().toLocaleString('de-DE');
    const fullPath = cfg.fullPath || 'tree-full.json';
    const mobilePath = cfg.mobilePath || 'tree-mobile.json';

    const fullRes = await pushFile(cfg, fullPath, state, `PC Sync: ${stamp}`);
    const mobilePayload = buildMobilePayload(state, cfg.stripSensitiveOnMobile !== false);
    const mobileRes = await pushFile(cfg, mobilePath, mobilePayload, `Mobile Sync: ${stamp}`);

    return { fullSha: fullRes.sha, mobileSha: mobileRes.sha };
  }

  window.GitHubSync = {
    loadConfig,
    saveConfig,
    isConfigured,
    buildMobilePayload,
    pullFile,
    pushFile,
    pullForCurrentDevice,
    pushFromPc
  };
})();
