(function () {
  'use strict';

  // Ключ специально НЕ начинается с MyDiary_, чтобы токен никогда не попадал в бэкапы
  const LS_SYNC_CFG = 'MyDiarySync_githubCfg_v1';
  const CLOUD_FILE = 'diary_sync.json';

  const style = document.createElement('style');
  style.id = 'mydiary-sync-styles';
  style.textContent = `
    .sync-backdrop {
      position: fixed;
      inset: 0;
      z-index: 1300;
      background: rgba(5, 10, 22, 0.72);
      backdrop-filter: blur(6px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 14px;
    }
    .sync-backdrop.hidden { display: none !important; }
    .sync-modal {
      width: 100%;
      max-width: 440px;
      max-height: 92dvh;
      overflow-y: auto;
      background: var(--bg-panel, #0f172a);
      color: var(--text-primary, #f1f5f9);
      border: 1px solid var(--border, rgba(148, 163, 184, 0.25));
      border-radius: 16px;
      padding: 18px;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.5);
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .sync-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .sync-head h3 { margin: 0; font-size: 17px; }
    .sync-close {
      width: 32px; height: 32px;
      border-radius: 8px;
      border: 1px solid var(--border, rgba(148, 163, 184, 0.25));
      background: transparent;
      color: inherit;
      cursor: pointer;
      font-size: 16px;
    }
    .sync-field {
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .sync-field label {
      font-size: 12.5px;
      color: var(--text-secondary, #94a3b8);
    }
    .sync-check {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 13px;
      cursor: pointer;
    }
    .sync-actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .sync-actions .btn {
      flex: 1;
      justify-content: center;
    }
    .sync-status {
      font-size: 12.5px;
      line-height: 1.45;
      padding: 10px 12px;
      border-radius: 10px;
      background: rgba(148, 163, 184, 0.1);
      color: var(--text-secondary, #cbd5e1);
      word-break: break-word;
    }
    .sync-status.ok { color: #4ade80; background: rgba(74, 222, 128, 0.12); }
    .sync-status.err { color: #f87171; background: rgba(248, 113, 113, 0.12); }
  `;
  document.head.appendChild(style);

  function loadCfg() {
    try {
      const raw = localStorage.getItem(LS_SYNC_CFG);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return { owner: '', repo: 'mydiary-data', token: '', syncSettings: true, lastSync: '' };
  }

function publishCfgToSw(cfg) {
    if (location.protocol === 'file:' || typeof caches === 'undefined') return;
    if (!cfg || !cfg.owner || !cfg.repo || !cfg.token) return;
    try {
      const cfgUrl = new URL('./__sync_cfg__', location.href).href;
      caches.open('mydiary-sync-cfg-v1').then((cache) => {
        cache.put(cfgUrl, new Response(JSON.stringify({
          owner: cfg.owner,
          repo: cfg.repo,
          token: cfg.token
        }), { headers: { 'Content-Type': 'application/json' } }));
      }).catch(() => {});
    } catch (e) {}
  }

  function saveCfg(cfg) {
    try { localStorage.setItem(LS_SYNC_CFG, JSON.stringify(cfg)); } catch (e) {}
    publishCfgToSw(cfg);
  }

  // Безопасная кодировка UTF-8 <-> Base64 для кириллицы, эмодзи и больших файлов
  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  function base64ToUtf8(b64) {
    const clean = (b64 || '').replace(/\s+/g, '');
    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8').decode(bytes);
  }

  function getLocalEntries() {
    const App = window.DiaryApp;
    if (App && typeof App.getEntries === 'function') return App.getEntries();
    if (App && App.state && Array.isArray(App.state.entries)) return App.state.entries;
    return [];
  }

  function collectAppSettings() {
    const settings = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('MyDiary_') && k !== 'MyDiary_autosaveDraft_v1') {
          settings[k] = localStorage.getItem(k);
        }
      }
    } catch (e) {}
    return settings;
  }

  function pickBetterEntry(localE, cloudE) {
    const lTime = Date.parse(localE.updatedAt || localE.createdAt || '') || 0;
    const cTime = Date.parse(cloudE.updatedAt || cloudE.createdAt || '') || 0;
    if (lTime !== cTime) return lTime > cTime ? localE : cloudE;

    // Если меток времени нет — берём более полную версию (больше текста/медиа/тегов)
    const score = (e) =>
      String(e.body || e.text || '').length +
      (Array.isArray(e.media) ? e.media.length * 100 : 0) +
      (Array.isArray(e.tags) ? e.tags.length * 10 : 0);

    return score(localE) >= score(cloudE) ? localE : cloudE;
  }

  function mergeEntries(localList, cloudList) {
    const byId = new Map();
    let pulledFromCloud = 0;

    localList.forEach((e) => {
      if (e && e.id) byId.set(e.id, e);
    });

    cloudList.forEach((ce) => {
      if (!ce || !ce.id) return;
      if (!byId.has(ce.id)) {
        byId.set(ce.id, ce);
        pulledFromCloud++;
      } else {
        const chosen = pickBetterEntry(byId.get(ce.id), ce);
        if (chosen === ce) {
          byId.set(ce.id, ce);
          pulledFromCloud++;
        }
      }
    });

    const merged = Array.from(byId.values()).sort((a, b) =>
      String(b.date || '').localeCompare(String(a.date || ''))
    );

    return { merged, pulledFromCloud };
  }

  async function ghRequest(url, token, options) {
    const res = await fetch(url, Object.assign({
      headers: {
        'Accept': 'application/vnd.github+json',
        'Authorization': `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28'
      }
    }, options || {}));
    return res;
  }

  async function fetchCloudState(cfg) {
    const apiBase = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}`;
    const res = await ghRequest(`${apiBase}/contents/${CLOUD_FILE}`, cfg.token, { cache: 'no-store' });

    if (res.status === 404) {
      return { exists: false, sha: null, data: null };
    }
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Ошибка GitHub (${res.status}): проверь логин, название репо и права токена. ${errText.slice(0, 120)}`);
    }

    const meta = await res.json();
    let rawJson = '';

    if (meta.content) {
      rawJson = base64ToUtf8(meta.content);
    } else if (meta.sha) {
      // Если база весит больше 1 МБ — забираем через Git Blobs API
      const blobRes = await ghRequest(`${apiBase}/git/blobs/${meta.sha}`, cfg.token, { cache: 'no-store' });
      if (!blobRes.ok) throw new Error(`Не удалось скачать большой файл облака (${blobRes.status})`);
      const blobData = await blobRes.json();
      rawJson = base64ToUtf8(blobData.content);
    }

    return {
      exists: true,
      sha: meta.sha,
      data: rawJson ? JSON.parse(rawJson) : null
    };
  }

  async function uploadCloudState(cfg, payload, sha) {
    const apiUrl = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${CLOUD_FILE}`;
    const body = {
      message: `Sync MyDiary (${new Date().toISOString().slice(0, 16).replace('T', ' ')})`,
      content: utf8ToBase64(JSON.stringify(payload))
    };
    if (sha) body.sha = sha;

    const res = await ghRequest(apiUrl, cfg.token, {
      method: 'PUT',
      body: JSON.stringify(body)
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Не удалось загрузить в облако (${res.status}): ${errText.slice(0, 140)}`);
    }
    return res.json();
  }

  // Применяем скачанные данные через штатный импорт app.js (сохранит в IndexedDB и перерисует экран)
  function applyMergedLocally(payload) {
    const fileInput = document.getElementById('file-input');
    if (!fileInput || typeof DataTransfer === 'undefined') return false;
    const file = new File([JSON.stringify(payload)], CLOUD_FILE, { type: 'application/json' });
    const dt = new DataTransfer();
    dt.items.add(file);
    fileInput.files = dt.files;
    fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  function createSyncUI() {
    const actions = document.querySelector('.topbar-actions');
    if (!actions || document.getElementById('btn-cloud-sync')) return;

    const btn = document.createElement('button');
    btn.id = 'btn-cloud-sync';
    btn.type = 'button';
    btn.className = 'btn btn-secondary mob-icon-btn';
    btn.dataset.mobIcon = '☁️';
    btn.title = 'Облачная синхронизация (GitHub)';
    btn.textContent = '☁️';

    // Вставляем перед кнопкой тем 🎨, если она уже есть
    const themeBtn = actions.lastElementChild;
    if (themeBtn && themeBtn.id !== 'btn-import') {
      actions.insertBefore(btn, themeBtn);
    } else {
      actions.appendChild(btn);
    }

    const backdrop = document.createElement('div');
    backdrop.id = 'sync-backdrop';
    backdrop.className = 'sync-backdrop hidden';
    backdrop.innerHTML = `
      <div class="sync-modal" role="dialog" aria-label="Синхронизация GitHub">
        <div class="sync-head">
          <h3>☁️ Синхронизация (GitHub)</h3>
          <button type="button" class="sync-close" id="sync-close-btn">✕</button>
        </div>

        <div class="sync-field">
          <label for="sync-owner">Твой логин GitHub (username)</label>
          <input id="sync-owner" class="input-control" type="text" placeholder="например, Nemeku" autocomplete="off">
        </div>

        <div class="sync-field">
          <label for="sync-repo">Название ПРИВАТНОГО репозитория для данных</label>
          <input id="sync-repo" class="input-control" type="text" placeholder="mydiary-data" autocomplete="off">
        </div>

        <div class="sync-field">
          <label for="sync-token">Personal Access Token (Fine-grained)</label>
          <input id="sync-token" class="input-control" type="password" placeholder="github_pat_..." autocomplete="off">
        </div>

        <label class="sync-check">
          <input id="sync-settings-chk" type="checkbox">
          <span>Синхронизировать теги, персонажей, ачивки и темы</span>
        </label>

        <div class="sync-actions">
          <button type="button" id="sync-btn-run" class="btn btn-primary">🔄 Синхронизировать</button>
          <button type="button" id="sync-btn-save" class="btn btn-secondary">Сохранить данные</button>
        </div>

        <div id="sync-status" class="sync-status">Укажи данные приватного репозитория — токен хранится только в этом браузере.</div>
      </div>
    `;
    document.body.appendChild(backdrop);

    const ownerEl = backdrop.querySelector('#sync-owner');
    const repoEl = backdrop.querySelector('#sync-repo');
    const tokenEl = backdrop.querySelector('#sync-token');
    const chkEl = backdrop.querySelector('#sync-settings-chk');
    const statusEl = backdrop.querySelector('#sync-status');
    const runBtn = backdrop.querySelector('#sync-btn-run');
    const saveBtn = backdrop.querySelector('#sync-btn-save');

    function setStatus(text, kind) {
      statusEl.textContent = text;
      statusEl.className = 'sync-status' + (kind ? ` ${kind}` : '');
    }

    function openModal() {
      const cfg = loadCfg();
      ownerEl.value = cfg.owner || '';
      repoEl.value = cfg.repo || 'mydiary-data';
      tokenEl.value = cfg.token || '';
      chkEl.checked = cfg.syncSettings !== false;
      if (cfg.lastSync) {
        setStatus(`Последняя синхронизация: ${cfg.lastSync}`, 'ok');
      }
      backdrop.classList.remove('hidden');
    }

    function readFormCfg() {
      const prev = loadCfg();
      return {
        owner: ownerEl.value.trim(),
        repo: repoEl.value.trim(),
        token: tokenEl.value.trim(),
        syncSettings: chkEl.checked,
        lastSync: prev.lastSync || ''
      };
    }

    btn.addEventListener('click', openModal);
    backdrop.querySelector('#sync-close-btn').addEventListener('click', () => backdrop.classList.add('hidden'));
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.classList.add('hidden');
    });

    saveBtn.addEventListener('click', () => {
      const cfg = readFormCfg();
      saveCfg(cfg);
      setStatus('Настройки подключения сохранены локально.', 'ok');
    });

    runBtn.addEventListener('click', async () => {
      const cfg = readFormCfg();
      if (!cfg.owner || !cfg.repo || !cfg.token) {
        setStatus('Заполни логин, название приватного репозитория и токен.', 'err');
        return;
      }
      saveCfg(cfg);
      runBtn.disabled = true;
      setStatus('Подключаюсь к GitHub и проверяю облако...', '');

      try {
        const localEntries = getLocalEntries();
        const cloud = await fetchCloudState(cfg);
        const cloudEntries = (cloud.data && Array.isArray(cloud.data.entries)) ? cloud.data.entries : [];

        const { merged, pulledFromCloud } = mergeEntries(localEntries, cloudEntries);

        const localSettings = collectAppSettings();
        const cloudSettings = (cloud.data && cloud.data.appSettings && typeof cloud.data.appSettings === 'object')
          ? cloud.data.appSettings
          : {};
        // Если локально база была пустой (например, первый вход с телефона) — забираем настройки из облака
        const mergedSettings = localEntries.length === 0
          ? Object.assign({}, localSettings, cloudSettings)
          : Object.assign({}, cloudSettings, localSettings);

        const payload = {
          app: 'MyDiaryLocal',
          version: 4,
          exportedAt: new Date().toISOString(),
          entries: merged,
          appSettings: cfg.syncSettings ? mergedSettings : undefined
        };

        // Сначала применяем к локальному браузеру, если в облаке было что-то новое
        const shouldApplyLocally = pulledFromCloud > 0 || (localEntries.length === 0 && Object.keys(cloudSettings).length > 0);
        if (shouldApplyLocally) {
          applyMergedLocally(payload);
        }

        setStatus(`Отправляю объединённую базу (${merged.length} зап.) в приватное облако...`, '');
        await uploadCloudState(cfg, payload, cloud.sha);

        cfg.lastSync = new Date().toLocaleString('ru-RU');
        saveCfg(cfg);

        const msg = pulledFromCloud > 0
          ? `Готово! Подтянуто из облака: ${pulledFromCloud}, всего записей: ${merged.length}.`
          : `Готово! Облако обновлено (${merged.length} зап.).`;
        setStatus(msg, 'ok');
        if (window.DiaryApp && window.DiaryApp.showToast) {
          window.DiaryApp.showToast(msg, 'success');
        }
      } catch (err) {
        setStatus(err.message || 'Ошибка синхронизации.', 'err');
      } finally {
        runBtn.disabled = false;
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      publishCfgToSw(loadCfg());
      createSyncUI();
      setTimeout(createSyncUI, 300);
    });
  } else {
    publishCfgToSw(loadCfg());
    createSyncUI();
    setTimeout(createSyncUI, 300);
  }
})();