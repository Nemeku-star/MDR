/**
 * MyDiary Local — Этап 3.2: Редактор с удаляемыми тегами/персонажами и вставкой медиа прямо в текст
 */
(function () {
  'use strict';

  if (!window.DiaryApp) {
    console.error('editor.js должен подключаться ПОСЛЕ app.js');
    return;
  }

  const App = window.DiaryApp;
  const LS_LEGACY_PERSONAS = 'MyDiary_customPersonas_v1';
  const LS_PERSONAS = 'MyDiary_personas_v2';
  const LS_PRESET_TAGS = 'MyDiary_presetTags_v1';
  const LS_MEDIA_PREFIX = 'MyDiary_mediaPrefix_v1';
  const LS_AUTO_INLINE_PASTE = 'MyDiary_autoInlinePaste_v1';
  const LS_AUTOSAVE_DRAFT = 'MyDiary_autosaveDraft_v1';

  const DEFAULT_TAGS = [
    'заряженный', 'грустикс', 'овощ', 'шилозадый',
    'учёба', 'прогулка', 'философия', 'сценарная комната', 'важное'
  ];

  const DEFAULT_PERSONAS = [
    { name: 'Редиска', cmd: 'ред' },
    { name: 'Ворчун', cmd: 'ворч' },
    { name: 'Лапочка', cmd: 'лап' },
    { name: 'Няша', cmd: 'няш' },
    { name: 'Философ', cmd: 'фил' },
    { name: 'Нытик', cmd: 'ныт' },
    { name: 'Вадимка', cmd: 'вад' },
    { name: 'Старый', cmd: 'стар' },
    { name: 'Авантюрист', cmd: 'ав' },
    { name: 'Зефир', cmd: 'зеф' }
  ];

  function getTodayInputDate() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function toSlashDate(dashDate) {
    return (dashDate || getTodayInputDate()).replace(/-/g, '/');
  }

  function toDashDate(slashDate) {
    return (slashDate || '').replace(/\//g, '-') || getTodayInputDate();
  }

  // =========================================================================
  // Хранение управляемых списков персонажей и тегов (можно удалять любые)
  // =========================================================================
  function getPersonas() {
    try {
      const raw = localStorage.getItem(LS_PERSONAS);
      if (raw !== null) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
      // Первая миграция: переносим ранее добавленных персонажей (например, Язву)
      const legacyRaw = localStorage.getItem(LS_LEGACY_PERSONAS);
      const legacy = legacyRaw ? JSON.parse(legacyRaw) : [];
      const merged = [...DEFAULT_PERSONAS, ...(Array.isArray(legacy) ? legacy : [])];
      localStorage.setItem(LS_PERSONAS, JSON.stringify(merged));
      return merged;
    } catch (e) {
      return [...DEFAULT_PERSONAS];
    }
  }

  function savePersonas(list) {
    try { localStorage.setItem(LS_PERSONAS, JSON.stringify(list)); } catch (e) {}
  }

  function getPresetTags() {
    try {
      const raw = localStorage.getItem(LS_PRESET_TAGS);
      if (raw !== null) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {}
    return [...DEFAULT_TAGS];
  }

  function savePresetTags(list) {
    try { localStorage.setItem(LS_PRESET_TAGS, JSON.stringify(list)); } catch (e) {}
  }

  function getSavedMediaPrefix() {
    try { return localStorage.getItem(LS_MEDIA_PREFIX) || 'media/'; } catch (e) { return 'media/'; }
  }

  function getAutoInlinePaste() {
    try {
      const raw = localStorage.getItem(LS_AUTO_INLINE_PASTE);
      return raw === null ? true : raw === '1';
    } catch (e) {
      return true;
    }
  }

  function normalizePrefix(val) {
    let p = (val || '').trim().replace(/\\/g, '/').replace(/^\/+/, '');
    if (p && !p.endsWith('/')) p += '/';
    return p;
  }

  // =========================================================================
  // Состояние черновика и история Undo / Redo
  // =========================================================================
  const draft = {
    editingId: null,
    date: getTodayInputDate(),
    title: '',
    body: '',
    tags: [],
    media: [],
    mediaPrefix: getSavedMediaPrefix(),
    autoInlinePaste: getAutoInlinePaste(),
    showPersonas: false,
    lastSelStart: 0,
    lastSelEnd: 0
  };

  const history = {
    stack: [],
    index: -1,
    maxSteps: 80,
    debounceTimer: null
  };

  let editorContainer = null;
  let globalListenersBound = false;
function saveAutosaveDraft() {
    const hasContent = Boolean(
      (draft.title && draft.title.trim()) ||
      (draft.body && draft.body.trim()) ||
      (draft.media && draft.media.length > 0)
    );
    if (!hasContent) {
      clearAutosaveDraft();
      return;
    }
    const payload = {
      editingId: draft.editingId,
      date: draft.date,
      title: draft.title,
      body: draft.body,
      tags: draft.tags,
      media: draft.media
    };
    try {
      localStorage.setItem(LS_AUTOSAVE_DRAFT, JSON.stringify(payload));
    } catch (e) {
      // Если в черновике тяжёлые скриншоты и не хватило места — спасаем хотя бы текст
      try {
        payload.media = payload.media.filter((m) => !(m.src && m.src.startsWith('data:')));
        localStorage.setItem(LS_AUTOSAVE_DRAFT, JSON.stringify(payload));
      } catch (err) {}
    }
  }

  function clearAutosaveDraft() {
    try { localStorage.removeItem(LS_AUTOSAVE_DRAFT); } catch (e) {}
  }

  function restoreAutosaveDraft() {
    try {
      const raw = localStorage.getItem(LS_AUTOSAVE_DRAFT);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (!saved || typeof saved !== 'object') return;
      draft.editingId = saved.editingId || null;
      draft.date = saved.date || getTodayInputDate();
      draft.title = saved.title || '';
      draft.body = saved.body || '';
      draft.tags = Array.isArray(saved.tags) ? saved.tags : [];
      draft.media = Array.isArray(saved.media) ? saved.media : [];
    } catch (e) {}
  }

  restoreAutosaveDraft();
  function makeSnapshot() {
    const textarea = editorContainer ? editorContainer.querySelector('#ed-body') : null;
    return {
      date: draft.date,
      title: draft.title,
      body: draft.body,
      tags: [...draft.tags],
      media: draft.media.map((m) => ({ ...m })),
      selStart: textarea ? textarea.selectionStart : draft.body.length,
      selEnd: textarea ? textarea.selectionEnd : draft.body.length
    };
  }

  function snapshotsEqual(a, b) {
    if (!a || !b) return false;
    if (a.date !== b.date || a.title !== b.title || a.body !== b.body) return false;
    if (a.tags.length !== b.tags.length || a.media.length !== b.media.length) return false;
    for (let i = 0; i < a.tags.length; i++) {
      if (a.tags[i] !== b.tags[i]) return false;
    }
    for (let i = 0; i < a.media.length; i++) {
      if (a.media[i].src !== b.media[i].src) return false;
    }
    return true;
  }

  function resetHistory() {
    clearTimeout(history.debounceTimer);
    history.stack = [makeSnapshot()];
    history.index = 0;
    updateUndoRedoButtons();
  }

  function pushSnapshotNow() {
    clearTimeout(history.debounceTimer);
    const snap = makeSnapshot();
    if (history.index >= 0 && snapshotsEqual(history.stack[history.index], snap)) {
      updateUndoRedoButtons();
      return;
    saveAutosaveDraft();
    }
    history.stack = history.stack.slice(0, history.index + 1);
    history.stack.push(snap);
    if (history.stack.length > history.maxSteps) history.stack.shift();
    history.index = history.stack.length - 1;
    updateUndoRedoButtons();
  }

  function scheduleTextSnapshot() {
    clearTimeout(history.debounceTimer);
    history.debounceTimer = setTimeout(() => {
      pushSnapshotNow();
    }, 450);
  }

  function updateUndoRedoButtons() {
    if (!editorContainer) return;
    const undoBtn = editorContainer.querySelector('#ed-btn-undo');
    const redoBtn = editorContainer.querySelector('#ed-btn-redo');
    const hasPendingEdits = history.index >= 0 && !snapshotsEqual(history.stack[history.index], makeSnapshot());

    if (undoBtn) undoBtn.disabled = history.index <= 0 && !hasPendingEdits;
    if (redoBtn) redoBtn.disabled = history.index >= history.stack.length - 1;
  }

  function applySnapshot(snap) {
    if (!snap) return;
    const prevTagsStr = JSON.stringify(draft.tags);
    const prevMediaKey = draft.media.map((m) => m.src).join('|');
    const prevInlineKey = Array.from(getInlineMediaIndices(draft.body)).join(',');

    draft.date = snap.date;
    draft.title = snap.title;
    draft.body = snap.body;
    draft.tags = [...snap.tags];
    draft.media = snap.media.map((m) => ({ ...m }));
    draft.lastSelStart = snap.selStart;
    draft.lastSelEnd = snap.selEnd;

    if (!editorContainer) return;

    const dateEl = editorContainer.querySelector('#ed-date');
    const titleEl = editorContainer.querySelector('#ed-title');
    const bodyEl = editorContainer.querySelector('#ed-body');

    if (dateEl && dateEl.value !== draft.date) dateEl.value = draft.date;
    if (titleEl && titleEl.value !== draft.title) titleEl.value = draft.title;
    if (bodyEl && bodyEl.value !== draft.body) {
      bodyEl.value = draft.body;
      try { bodyEl.setSelectionRange(snap.selStart, snap.selEnd); } catch (e) {}
    }

    if (prevTagsStr !== JSON.stringify(draft.tags)) {
      const slot = editorContainer.querySelector('#ed-slot-tags');
      if (slot) slot.innerHTML = renderTagsSectionHtml();
    }

    const nextInlineKey = Array.from(getInlineMediaIndices(draft.body)).join(',');
    if (prevMediaKey !== draft.media.map((m) => m.src).join('|') || prevInlineKey !== nextInlineKey) {
      const slot = editorContainer.querySelector('#ed-slot-media');
      if (slot) slot.innerHTML = renderMediaSectionHtml();
    }

    updateWordCounter();
    updateUndoRedoButtons();
  }

  function performUndo() {
    clearTimeout(history.debounceTimer);
    if (history.index >= 0 && !snapshotsEqual(history.stack[history.index], makeSnapshot())) {
      pushSnapshotNow();
    }
    if (history.index <= 0) return;
    history.index--;
    applySnapshot(history.stack[history.index]);
  }

  function performRedo() {
    clearTimeout(history.debounceTimer);
    if (history.index >= history.stack.length - 1) return;
    history.index++;
    applySnapshot(history.stack[history.index]);
  }

  function resetDraft() {
    draft.editingId = null;
    draft.date = getTodayInputDate();
    draft.title = '';
    draft.body = '';
    draft.tags = [];
    draft.media = [];
    draft.mediaPrefix = getSavedMediaPrefix();
    draft.lastSelStart = 0;
    draft.lastSelEnd = 0;
    clearAutosaveDraft();
    resetHistory();
  }

  function loadEntryIntoDraft(entryId) {
    const entry = App.getEntryById(entryId);
    if (!entry) return;
    draft.editingId = entry.id;
    draft.date = toDashDate(entry.date);
    draft.title = entry.title === 'Без заголовка' ? '' : entry.title;
    draft.body = entry.body || '';
    draft.tags = [...(entry.tags || [])];
    draft.media = (entry.media || []).map((m) => ({ ...m }));
    draft.lastSelStart = draft.body.length;
    draft.lastSelEnd = draft.body.length;
    resetHistory();
  }

  // =========================================================================
  // Работа с inline-метками [[фото:N]] / [[видео:N]] в тексте
  // =========================================================================
  const INLINE_TAG_RX = /\[\[(фото|видео|медиа):\s*(\d+)\]\]/gi;

  function getInlineMediaIndices(bodyText) {
    const set = new Set();
    if (!bodyText) return set;
    let m;
    const rx = new RegExp(INLINE_TAG_RX.source, 'gi');
    while ((m = rx.exec(bodyText)) !== null) {
      const idx = parseInt(m[2], 10) - 1;
      if (idx >= 0) set.add(idx);
    }
    return set;
  }

  function buildMediaMarker(idx) {
    const m = draft.media[idx];
    const kind = m && m.type === 'video' ? 'видео' : 'фото';
    return `[[${kind}:${idx + 1}]]`;
  }

  function insertMediaMarkerIntoBody(idx) {
    const textarea = editorContainer ? editorContainer.querySelector('#ed-body') : null;
    if (!textarea) return;

    const val = textarea.value;
    const start = Math.max(0, Math.min(draft.lastSelStart, val.length));
    const end = Math.max(start, Math.min(draft.lastSelEnd, val.length));

    const before = val.slice(0, start);
    const after = val.slice(end);
    const marker = buildMediaMarker(idx);

    const lead = before.length === 0
      ? ''
      : before.endsWith('\n\n')
        ? ''
        : before.endsWith('\n')
          ? '\n'
          : '\n\n';
    const trail = after.length === 0
      ? '\n\n'
      : after.startsWith('\n\n')
        ? ''
        : after.startsWith('\n')
          ? '\n'
          : '\n\n';

    const insertStr = lead + marker + trail;
    textarea.value = before + insertStr + after;
    const newPos = start + insertStr.length;
    draft.body = textarea.value;
    draft.lastSelStart = newPos;
    draft.lastSelEnd = newPos;
    textarea.setSelectionRange(newPos, newPos);
    textarea.focus();
    updateWordCounter();
  }

  function remapBodyRefsOnSwap(body, idxA, idxB) {
    const numA = idxA + 1;
    const numB = idxB + 1;
    return (body || '').replace(INLINE_TAG_RX, (full, kind, numStr) => {
      const n = parseInt(numStr, 10);
      if (n === numA) return `[[${kind}:${numB}]]`;
      if (n === numB) return `[[${kind}:${numA}]]`;
      return full;
    });
  }

  function remapBodyRefsOnDelete(body, delIdx) {
    const delNum = delIdx + 1;
    const updated = (body || '').replace(INLINE_TAG_RX, (full, kind, numStr) => {
      const n = parseInt(numStr, 10);
      if (n === delNum) return '';
      if (n > delNum) return `[[${kind}:${n - 1}]]`;
      return full;
    });
    return updated.replace(/\n{3,}/g, '\n\n');
  }

  // =========================================================================
  // Сжатие скриншотов из буфера обмена (WebP/JPEG, макс. 1800px)
  // =========================================================================
  function compressBlobToDataUrl(blob, maxSide = 1800) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          let w = img.width;
          let h = img.height;
          if (w > maxSide || h > maxSide) {
            const scale = maxSide / Math.max(w, h);
            w = Math.round(w * scale);
            h = Math.round(h * scale);
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx2d = canvas.getContext('2d');
          ctx2d.drawImage(img, 0, 0, w, h);

          try {
            const webp = canvas.toDataURL('image/webp', 0.9);
            resolve(webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.9));
          } catch (err) {
            resolve(canvas.toDataURL('image/jpeg', 0.9));
          }
        };
        img.onerror = reject;
        img.src = reader.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  async function attachClipboardImages(blobs) {
    if (!blobs || blobs.length === 0) return;

    pushSnapshotNow();
    let added = 0;
    const insertedIndices = [];

    for (const blob of blobs) {
      try {
        const dataUrl = await compressBlobToDataUrl(blob, 1800);
        const now = new Date();
        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        const ss = String(now.getSeconds()).padStart(2, '0');
        const name = `Скриншот_${hh}-${mm}-${ss}.webp`;

        const newIdx = draft.media.length;
        draft.media.push({
          type: 'image',
          src: dataUrl,
          name,
          isClipboard: true
        });
        insertedIndices.push(newIdx);
        added++;
      } catch (err) {
        console.error('Ошибка обработки скриншота:', err);
      }
    }

    if (added > 0) {
      if (draft.autoInlinePaste) {
        insertedIndices.forEach((idx) => insertMediaMarkerIntoBody(idx));
      }
      pushSnapshotNow();
      if (editorContainer) {
        const slot = editorContainer.querySelector('#ed-slot-media');
        if (slot) slot.innerHTML = renderMediaSectionHtml();
      }
      const suffix = draft.autoInlinePaste ? ' и добавлен в текст!' : '!';
      App.showToast(
        added === 1 ? `Скриншот вставлен${suffix}` : `Вставлено скриншотов: ${added}`,
        'success'
      );
    }
  }

  // =========================================================================
  // Вспомогательные функции текста
  // =========================================================================
  function insertAtCursor(textarea, insertText) {
    pushSnapshotNow();
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const before = textarea.value.slice(0, start);
    const after = textarea.value.slice(end);
    textarea.value = before + insertText + after;
    const newPos = start + insertText.length;
    textarea.setSelectionRange(newPos, newPos);
    textarea.focus();
    draft.body = textarea.value;
    draft.lastSelStart = newPos;
    draft.lastSelEnd = newPos;
    updateWordCounter();
    pushSnapshotNow();
  }

  function insertNextNumberedPoint(textarea) {
    const text = textarea.value;
    const matches = text.match(/^\s*(\d+)\.\s/gm);
    let nextNum = 1;
    if (matches && matches.length > 0) {
      const nums = matches.map((m) => parseInt(m.trim(), 10)).filter((n) => !isNaN(n));
      if (nums.length > 0) nextNum = Math.max(...nums) + 1;
    }

    const pos = textarea.selectionStart;
    const needNewline = pos > 0 && text[pos - 1] !== '\n' ? '\n' : '';
    insertAtCursor(textarea, `${needNewline}${nextNum}. `);
  }

  function handleSlashShortcuts(textarea) {
    const pos = textarea.selectionStart;
    const textBefore = textarea.value.slice(0, pos);
    const m = textBefore.match(/(^|\n)\/([а-яёa-z0-9]+)\s$/i);
    if (!m) return false;

    const cmd = m[2].toLowerCase();
    const persona = getPersonas().find((p) => p.cmd.toLowerCase() === cmd);
    if (!persona) return false;

    pushSnapshotNow();
    const replaceStart = pos - m[2].length - 2;
    const replacement = `${persona.name}: `;
    textarea.value = textarea.value.slice(0, replaceStart) + replacement + textarea.value.slice(pos);
    const newPos = replaceStart + replacement.length;
    textarea.setSelectionRange(newPos, newPos);
    draft.body = textarea.value;
    draft.lastSelStart = newPos;
    draft.lastSelEnd = newPos;
    pushSnapshotNow();
    return true;
  }

  function updateWordCounter() {
    if (!editorContainer) return;
    const el = editorContainer.querySelector('#ed-word-count');
    if (!el) return;
    const cnt = App.parser.countWords(draft.title + ' ' + draft.body);
    el.textContent = `${App.utils.formatNumber(cnt)} ${App.utils.pluralize(cnt, 'слово', 'слова', 'слов')}`;
  }

  // =========================================================================
  // Рендеринг подблоков (Теги, Персонажи, Медиа)
  // =========================================================================
  function renderTagsSectionHtml() {
    const savedPalette = getPresetTags();
    const allTags = Array.from(new Set([...savedPalette, ...draft.tags]));

    const pills = allTags.map((tag) => {
      const active = draft.tags.includes(tag);
      return `
        <span class="ed-tag-pill ${active ? 'active' : ''}">
          <button type="button" class="ed-tag-main" data-toggle-tag="${App.utils.escapeHtml(tag)}">#${App.utils.escapeHtml(tag)}</button>
          <button type="button" class="ed-tag-del" data-del-tag="${App.utils.escapeHtml(tag)}" title="Удалить тег из списка">×</button>
        </span>
      `;
    }).join('');

    return `
      <div class="ed-tags-wrap">
        <div class="ed-chip-row">${pills}</div>
        <div class="ed-custom-tag-row">
          <input type="text" id="ed-custom-tag" class="input-control ed-sm-input" placeholder="Свой тег + Enter..." autocomplete="off">
          <button type="button" id="ed-reset-tags" class="btn btn-secondary btn-sm" title="Восстановить базовый список тегов">↺ Базовые</button>
        </div>
      </div>
    `;
  }

  function renderPersonasBarHtml() {
    if (!draft.showPersonas) return '';
    const personas = getPersonas();
    const btns = personas.map((p, idx) => `
      <span class="ed-persona-pill">
        <button type="button" class="ed-persona-btn" data-insert-persona="${App.utils.escapeHtml(p.name)}" title="Быстрая команда: /${App.utils.escapeHtml(p.cmd)} + пробел">
          <strong>${App.utils.escapeHtml(p.name)}</strong>
          <span>/${App.utils.escapeHtml(p.cmd)}</span>
        </button>
        <button type="button" class="ed-persona-del" data-del-persona="${idx}" title="Удалить персонажа">×</button>
      </span>
    `).join('');

    return `
      <div class="ed-personas-panel">
        <div class="ed-personas-hint">
          Нажми на персонажа или просто печатай <code>/ред</code>, <code>/ворч</code>, <code>/лап</code> и пробел прямо в тексте:
        </div>
        <div class="ed-personas-list">
          ${btns}
          <button type="button" class="ed-persona-btn ed-persona-add" id="ed-add-persona">+ Персонаж</button>
          <button type="button" class="ed-persona-btn ed-persona-reset" id="ed-reset-personas" title="Вернуть стандартный список персонажей">↺ Базовые</button>
        </div>
      </div>
    `;
  }

  function renderMediaSectionHtml() {
    const inlineIndices = getInlineMediaIndices(draft.body);

    const listHtml = draft.media.length === 0
      ? '<div class="ed-media-empty">Вложений пока нет. Просто нажми <strong>Ctrl + V</strong>, чтобы вставить скриншот прямо в текст, или выбери файлы из папки <code>media/</code>. Первые 3 файла будут на превью в Ленте.</div>'
      : draft.media.map((m, idx) => {
          const safeSrc = App.utils.escapeHtml(m.src);
          const safeName = App.utils.escapeHtml(m.name || 'Вложение');
          const isCover = idx < 3;
          const isClip = m.isClipboard || (m.src && m.src.startsWith('data:'));
          const isInText = inlineIndices.has(idx);

          const preview = m.type === 'video'
            ? `<video src="${safeSrc}" muted preload="metadata" onerror="this.parentElement.classList.add('is-broken')"></video><span class="ed-m-vid-badge">▶ Видео</span>`
            : `<img src="${safeSrc}" alt="" onerror="this.parentElement.classList.add('is-broken')">`;

          return `
            <div class="ed-media-card ${isCover ? 'is-cover' : ''}">
              <div class="ed-media-preview">
                ${preview}
                <div class="ed-media-broken">Файл не найден в<br><code>${isClip ? 'буфере' : safeSrc}</code></div>
                <span class="ed-m-order ${isCover ? 'is-top3' : ''}" title="${isCover ? 'Попадёт в превью карточки в списке' : 'Номер вложения'}">#${idx + 1}</span>
                ${isClip ? `<span class="ed-m-clip-badge" title="Вставлено из буфера — хранится в базе и бэкапе">📋</span>` : ''}
                ${isInText ? `<span class="ed-m-intext-badge" title="Уже вставлено в текст записи">✓ В тексте</span>` : ''}
              </div>
              <div class="ed-media-name" title="${safeName}">${safeName}</div>
              <button type="button" class="ed-m-insert-btn" data-media-insert="${idx}" title="Вставить ${buildMediaMarker(idx)} прямо между абзацами на место курсора">
                📍 В текст
              </button>
              <div class="ed-media-btns">
                <button type="button" class="ed-m-btn" data-media-move="${idx}:-1" ${idx === 0 ? 'disabled' : ''} title="Левее">←</button>
                <button type="button" class="ed-m-btn" data-media-move="${idx}:1" ${idx === draft.media.length - 1 ? 'disabled' : ''} title="Правее">→</button>
                <button type="button" class="ed-m-btn is-del" data-media-del="${idx}" title="Убрать из записи">✕</button>
              </div>
            </div>
          `;
        }).join('');

    return `
      <div class="ed-media-box">
        <div class="ed-media-head">
          <div>
            <h4>Фото, скриншоты и видео</h4>
            <p class="ed-sub">Поставь курсор между абзацами и жми <strong>«📍 В текст»</strong> на любой картинке (или просто <strong>Ctrl + V</strong> для скриншота) — фото встанет прямо внутри текста.</p>
          </div>
          <div class="ed-media-controls">
            <input
              type="text"
              id="ed-media-prefix"
              class="input-control ed-prefix-input"
              value="${App.utils.escapeHtml(draft.mediaPrefix)}"
              title="Папка относительно index.html (по умолчанию media/)"
              placeholder="media/"
            >
            <button type="button" id="ed-btn-paste-clip" class="btn btn-secondary btn-sm" title="Вставить картинку из буфера обмена (Ctrl+V)">📋 Из буфера</button>
            <input type="file" id="ed-media-input" accept="image/*,video/*" multiple hidden>
            <button type="button" id="ed-btn-add-media" class="btn btn-secondary btn-sm">🖼️ Из media/</button>
          </div>
        </div>

        <label class="ed-inline-paste-chk">
          <input type="checkbox" id="ed-chk-auto-inline" ${draft.autoInlinePaste ? 'checked' : ''}>
          <span>Автоматически вставлять скриншоты (Ctrl + V) прямо в текст на место курсора</span>
        </label>

        <div class="ed-media-grid">${listHtml}</div>
      </div>
    `;
  }

  // =========================================================================
  // Главный рендер вкладки «Новая запись / Редактор»
  // =========================================================================
function renderOnThisDayBannerHtml() {
    const slashDate = toSlashDate(draft.date);
    const parts = slashDate.split('/');
    if (parts.length !== 3) return '';
    const [selYear, selMonth, selDay] = parts;
    const targetMd = `${selMonth}/${selDay}`;

    const matches = App.getEntries().filter((e) => {
      if (!e.date || e.id === draft.editingId) return false;
      return e.date.slice(5) === targetMd && e.year !== selYear;
    });

    if (matches.length === 0) return '';

    const monthsGen = [
      'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
      'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'
    ];
    const mNum = parseInt(selMonth, 10);
    const dNum = parseInt(selDay, 10);
    const dateText = `${dNum} ${monthsGen[mNum - 1] || selMonth}`;
    const yearsList = Array.from(new Set(matches.map((e) => e.year))).sort();

    const summaryText = matches.length === 1
      ? `В этот день (${dateText}) в ${matches[0].year} году уже была запись: «${matches[0].title}»`
      : `В этот день (${dateText}) в прошлых годах уже было ${matches.length} ${App.utils.pluralize(matches.length, 'запись', 'записи', 'записей')} (${yearsList.join(', ')} гг.)`;

    return `
      <button
        type="button"
        class="ed-memory-banner"
        id="ed-btn-open-archive-day"
        data-arch-month="${mNum}"
        data-arch-day="${dNum}"
        title="Открыть этот день в Архиве Старого"
      >
        <span class="ed-memory-ico">🕰️</span>
        <span class="ed-memory-text">
          <strong>В этот день уже есть запись в прошлом</strong>
          <span>${App.utils.escapeHtml(summaryText)}</span>
        </span>
        <span class="ed-memory-cta">В Архив Старого →</span>
      </button>
    `;
  }
  function renderEditorTab(container) {
    injectEditorStylesOnce();
    editorContainer = container;

    if (history.stack.length === 0) {
      resetHistory();
    }

    const isEditing = Boolean(draft.editingId);
    const wordCnt = App.parser.countWords(draft.title + ' ' + draft.body);

    const dangerZoneHtml = isEditing
      ? `
        <details class="ed-danger-zone">
          <summary>⚠️ Опасная зона (удалить эту запись)</summary>
          <div class="ed-danger-body">
            <p class="ed-sub">Запись будет удалена из базы браузера (файлы в папке <code>media/</code> останутся на диске).</p>
            <button type="button" id="ed-btn-delete-entry" class="btn btn-danger-ghost btn-sm">🗑️ Удалить эту запись</button>
          </div>
        </details>
      `
      : '';

    container.innerHTML = `
      <div class="ed-page">
        <div class="ed-topbar">
          <div>
            <h2 class="ed-heading">${isEditing ? 'Редактирование записи' : 'Новая запись'}</h2>
            <p class="ed-sub">${isEditing ? 'Можно править текст, вставлять фото между абзацами («📍 В текст») и менять порядок вложений.' : 'Пиши как обычно, вставляй скриншоты по Ctrl+V прямо между абзацами, используй пунктики или Сценарную комнату.'}</p>
          </div>
          <div class="ed-topbar-actions">
            ${isEditing ? '<button type="button" id="ed-btn-new" class="btn btn-secondary btn-sm">+ Новая запись</button>' : ''}
            <button type="button" id="ed-btn-save" class="btn btn-primary">💾 Сохранить (Ctrl+S)</button>
          </div>
        </div>

        <div id="ed-slot-memory">${renderOnThisDayBannerHtml()}</div>
        <div class="ed-card">
          <div class="ed-meta-row">
            <input type="date" id="ed-date" class="input-control ed-date-input" value="${App.utils.escapeHtml(draft.date)}">
            <input type="text" id="ed-title" class="input-control ed-title-input" value="${App.utils.escapeHtml(draft.title)}" placeholder="Заголовок записи (необязательно)...">
            <div id="ed-word-count" class="ed-word-badge">${App.utils.formatNumber(wordCnt)} ${App.utils.pluralize(wordCnt, 'слово', 'слова', 'слов')}</div>
          </div>

          <div class="ed-toolbar">
            <div class="ed-undo-group">
              <button type="button" id="ed-btn-undo" class="btn btn-secondary btn-sm ed-icon-btn" title="Отменить (Ctrl + Z)">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11"/>
                </svg>
              </button>
              <button type="button" id="ed-btn-redo" class="btn btn-secondary btn-sm ed-icon-btn" title="Повторить (Ctrl + Y)">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
                  <path d="m15 14 5-5-5-5"/><path d="M20 9H9.5A5.5 5.5 0 0 0 4 14.5A5.5 5.5 0 0 0 9.5 20H13"/>
                </svg>
              </button>
            </div>

            <span class="ed-toolbar-sep"></span>

            <button type="button" id="ed-btn-point" class="btn btn-secondary btn-sm" title="Добавить следующий нумерованный пункт">
              📋 + Пунктик
            </button>
            <button type="button" id="ed-btn-personas" class="btn btn-secondary btn-sm ${draft.showPersonas ? 'ed-btn-active' : ''}" title="Вставка реплик субличностей">
              🎭 Сценарная комната
            </button>
            <button type="button" id="ed-btn-sign" class="btn btn-secondary btn-sm" title="Фирменная подпись в конец">
              🛋️ Давай валяйся
            </button>
          </div>

          <div id="ed-slot-personas">${renderPersonasBarHtml()}</div>

          <textarea
            id="ed-body"
            class="ed-textarea"
            placeholder="Ну что, мой старый друг, рассказывай..."
          >${App.utils.escapeHtml(draft.body)}</textarea>

          <div class="ed-section-lbl">Настроение и теги</div>
          <div id="ed-slot-tags">${renderTagsSectionHtml()}</div>

          <div id="ed-slot-media">${renderMediaSectionHtml()}</div>

          ${dangerZoneHtml}
        </div>
      </div>
    `;

    updateUndoRedoButtons();
    bindEditorEvents(container);
    bindGlobalEditorListenersOnce();
  }

  async function saveCurrentDraft() {
    const slashDate = toSlashDate(draft.date);
    const cleanTitle = draft.title.trim() || 'Без заголовка';
    const cleanBody = draft.body.trim();

    if (!cleanBody && cleanTitle === 'Без заголовка' && draft.media.length === 0) {
      App.showToast('Напиши хоть пару слов или прикрепи фото перед сохранением', 'error');
      return;
    }

    let id = draft.editingId;
    if (!id) {
      id = App.parser.makeEntryId(slashDate, cleanTitle, cleanBody);
      if (App.getEntryById(id)) {
        id = `${slashDate}::entry::${Date.now()}`;
      }
    }

    const entry = {
      id,
      date: slashDate,
      year: slashDate.slice(0, 4),
      title: cleanTitle,
      body: cleanBody,
      wordCount: App.parser.countWords((cleanTitle === 'Без заголовка' ? '' : cleanTitle) + ' ' + cleanBody),
      tags: [...draft.tags],
      media: draft.media.map((m) => ({ ...m }))
    };

    const wasEditing = Boolean(draft.editingId);
    await App.saveSingleEntry(entry);
    resetDraft();

    App.showToast(wasEditing ? 'Изменения сохранены' : 'Запись добавлена в дневник!', 'success');
    App.openEntry(entry.id);
  }

  function bindGlobalEditorListenersOnce() {
    if (globalListenersBound) return;
    globalListenersBound = true;
window.addEventListener('beforeunload', (e) => {
      const hasUnsaved = Boolean(
        (draft.title && draft.title.trim()) ||
        (draft.body && draft.body.trim()) ||
        (draft.media && draft.media.length > 0)
      );
      if (hasUnsaved) {
        saveAutosaveDraft();
        e.preventDefault();
        e.returnValue = '';
      }
    });

    window.addEventListener('paste', (e) => {
      if (App.state.activeTab !== 'editor') return;
      const items = e.clipboardData && e.clipboardData.items ? Array.from(e.clipboardData.items) : [];
      const imageBlobs = items
        .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
        .map((item) => item.getAsFile())
        .filter(Boolean);

      if (imageBlobs.length > 0) {
        e.preventDefault();
        attachClipboardImages(imageBlobs);
      }
    });

    window.addEventListener('keydown', (e) => {
      if (App.state.activeTab !== 'editor') return;
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;

      const key = e.key.toLowerCase();

      if (key === 's' || key === 'ы') {
        e.preventDefault();
        saveCurrentDraft();
        return;
      }

      if (key === 'z' || key === 'я') {
        e.preventDefault();
        if (e.shiftKey) performRedo();
        else performUndo();
        return;
      }

      if (key === 'y' || key === 'н') {
        e.preventDefault();
        performRedo();
      }
    });
  }

  function bindEditorEvents(container) {
    if (container.dataset.editorBound === '1') return;
    container.dataset.editorBound = '1';

    // Запоминаем позицию курсора в тексте, чтобы «📍 В текст» вставляла картинку ровно куда нужно
    const trackCursor = (e) => {
      if (e.target && e.target.id === 'ed-body') {
        draft.lastSelStart = e.target.selectionStart;
        draft.lastSelEnd = e.target.selectionEnd;
      }
    };
    container.addEventListener('keyup', trackCursor);
    container.addEventListener('mouseup', trackCursor);
    container.addEventListener('select', trackCursor);

container.addEventListener('input', (e) => {
      if (e.target.id === 'ed-date') {
        draft.date = e.target.value;
        pushSnapshotNow();
        const memSlot = container.querySelector('#ed-slot-memory');
        if (memSlot) memSlot.innerHTML = renderOnThisDayBannerHtml();
      } else if (e.target.id === 'ed-title') {
        draft.title = e.target.value;
        updateWordCounter();
        updateUndoRedoButtons();
        scheduleTextSnapshot();
      } else if (e.target.id === 'ed-body') {
        const prevInlineCount = getInlineMediaIndices(draft.body).size;
        draft.body = e.target.value;
        draft.lastSelStart = e.target.selectionStart;
        draft.lastSelEnd = e.target.selectionEnd;
        const expanded = handleSlashShortcuts(e.target);
        updateWordCounter();
        updateUndoRedoButtons();
        if (getInlineMediaIndices(draft.body).size !== prevInlineCount && draft.media.length > 0) {
          const slot = container.querySelector('#ed-slot-media');
          if (slot) slot.innerHTML = renderMediaSectionHtml();
        }
        if (!expanded) scheduleTextSnapshot();
      } else if (e.target.id === 'ed-media-prefix') {
        draft.mediaPrefix = e.target.value;
        try { localStorage.setItem(LS_MEDIA_PREFIX, normalizePrefix(e.target.value)); } catch (err) {}
      }
    });

    container.addEventListener('keydown', (e) => {
      if (e.target.id === 'ed-custom-tag' && e.key === 'Enter') {
        e.preventDefault();
        const tag = e.target.value.trim().replace(/^#+/, '').toLowerCase();
        if (tag) {
          const palette = getPresetTags();
          if (!palette.includes(tag)) {
            palette.push(tag);
            savePresetTags(palette);
          }
          if (!draft.tags.includes(tag)) {
            pushSnapshotNow();
            draft.tags.push(tag);
            pushSnapshotNow();
          }
          const slot = container.querySelector('#ed-slot-tags');
          if (slot) slot.innerHTML = renderTagsSectionHtml();
        } else {
          e.target.value = '';
        }
      }
    });

    container.addEventListener('click', async (e) => {
      const textarea = container.querySelector('#ed-body');
const archBanner = e.target.closest('#ed-btn-open-archive-day');
      if (archBanner) {
        const m = parseInt(archBanner.dataset.archMonth, 10);
        const d = parseInt(archBanner.dataset.archDay, 10);
        if (typeof App.openArchiveOnDate === 'function') {
          App.openArchiveOnDate(m, d);
        } else {
          App.switchTab('archive');
        }
        return;
      }
      if (e.target.closest('#ed-btn-undo')) { performUndo(); return; }
      if (e.target.closest('#ed-btn-redo')) { performRedo(); return; }
      if (e.target.closest('#ed-btn-save')) { saveCurrentDraft(); return; }

      if (e.target.closest('#ed-btn-new')) {
        resetDraft();
        renderEditorTab(container);
        return;
      }

      if (e.target.closest('#ed-btn-delete-entry')) {
        if (!draft.editingId) return;
        const entry = App.getEntryById(draft.editingId);
        if (!entry) return;
        const ok = window.confirm(
          `Точно удалить запись от ${App.utils.formatDateShort(entry.date)} («${entry.title}»)?`
        );
        if (!ok) return;
        await App.deleteEntry(entry.id);
        resetDraft();
        App.showToast('Запись удалена', 'success');
        App.switchTab('feed');
        return;
      }

      if (e.target.closest('#ed-btn-paste-clip')) {
        if (navigator.clipboard && typeof navigator.clipboard.read === 'function') {
          try {
            const clipItems = await navigator.clipboard.read();
            const blobs = [];
            for (const ci of clipItems) {
              const imgType = ci.types.find((t) => t.startsWith('image/'));
              if (imgType) blobs.push(await ci.getType(imgType));
            }
            if (blobs.length > 0) attachClipboardImages(blobs);
            else App.showToast('В буфере обмена сейчас нет картинки — сделай скриншот и нажми Ctrl + V', 'error');
            return;
          } catch (err) {}
        }
        App.showToast('Просто нажми Ctrl + V в любом месте редактора — скриншот вставится сам!', 'success');
        return;
      }

      if (e.target.closest('#ed-btn-point') && textarea) {
        insertNextNumberedPoint(textarea);
        return;
      }

      if (e.target.closest('#ed-btn-personas')) {
        draft.showPersonas = !draft.showPersonas;
        const btn = container.querySelector('#ed-btn-personas');
        if (btn) btn.classList.toggle('ed-btn-active', draft.showPersonas);
        const slot = container.querySelector('#ed-slot-personas');
        if (slot) slot.innerHTML = renderPersonasBarHtml();
        return;
      }

      if (e.target.closest('#ed-btn-sign') && textarea) {
        const prefix = textarea.value.trim().length > 0 ? '\n\n' : '';
        insertAtCursor(textarea, `${prefix}Давай валяйся.`);
        return;
      }

      // Удаление персонажа (×)
      const delPersBtn = e.target.closest('[data-del-persona]');
      if (delPersBtn) {
        const idx = parseInt(delPersBtn.dataset.delPersona, 10);
        const list = getPersonas();
        const removed = list[idx];
        if (removed) {
          list.splice(idx, 1);
          savePersonas(list);
          const slot = container.querySelector('#ed-slot-personas');
          if (slot) slot.innerHTML = renderPersonasBarHtml();
          App.showToast(`Персонаж «${removed.name}» удалён`, 'success');
        }
        return;
      }

      // Сброс персонажей к базовым
      if (e.target.closest('#ed-reset-personas')) {
        savePersonas([...DEFAULT_PERSONAS]);
        const slot = container.querySelector('#ed-slot-personas');
        if (slot) slot.innerHTML = renderPersonasBarHtml();
        App.showToast('Базовые персонажи восстановлены', 'success');
        return;
      }

      // Вставка реплики персонажа
      const persBtn = e.target.closest('[data-insert-persona]');
      if (persBtn && textarea) {
        const name = persBtn.dataset.insertPersona;
        const pos = textarea.selectionStart;
        const needNl = pos > 0 && textarea.value[pos - 1] !== '\n' ? '\n' : '';
        insertAtCursor(textarea, `${needNl}${name}: `);
        return;
      }

      // Новый персонаж
      if (e.target.closest('#ed-add-persona')) {
        const name = window.prompt('Имя нового персонажа (например: Критик):');
        if (!name || !name.trim()) return;
        const defaultCmd = name.trim().slice(0, 3).toLowerCase();
        const cmd = window.prompt('Короткая команда после слэша / (например: крит):', defaultCmd) || defaultCmd;
        const list = getPersonas();
        list.push({ name: name.trim(), cmd: cmd.trim().replace(/^\/+/, '') });
        savePersonas(list);
        const slot = container.querySelector('#ed-slot-personas');
        if (slot) slot.innerHTML = renderPersonasBarHtml();
        return;
      }

      // Удаление тега (×)
      const delTagBtn = e.target.closest('[data-del-tag]');
      if (delTagBtn) {
        const tag = delTagBtn.dataset.delTag;
        const palette = getPresetTags().filter((t) => t !== tag);
        savePresetTags(palette);
        if (draft.tags.includes(tag)) {
          pushSnapshotNow();
          draft.tags = draft.tags.filter((t) => t !== tag);
          pushSnapshotNow();
        }
        const slot = container.querySelector('#ed-slot-tags');
        if (slot) slot.innerHTML = renderTagsSectionHtml();
        return;
      }

      // Сброс тегов к базовым
      if (e.target.closest('#ed-reset-tags')) {
        const current = getPresetTags();
        const merged = Array.from(new Set([...DEFAULT_TAGS, ...current]));
        savePresetTags(merged);
        const slot = container.querySelector('#ed-slot-tags');
        if (slot) slot.innerHTML = renderTagsSectionHtml();
        App.showToast('Базовые теги восстановлены', 'success');
        return;
      }

      // Переключение тега на текущей записи
      const tagBtn = e.target.closest('[data-toggle-tag]');
      if (tagBtn) {
        pushSnapshotNow();
        const tag = tagBtn.dataset.toggleTag;
        const idx = draft.tags.indexOf(tag);
        if (idx === -1) draft.tags.push(tag);
        else draft.tags.splice(idx, 1);
        pushSnapshotNow();
        const slot = container.querySelector('#ed-slot-tags');
        if (slot) slot.innerHTML = renderTagsSectionHtml();
        return;
      }

      // Выбор файлов из media/
      if (e.target.closest('#ed-btn-add-media')) {
        const input = container.querySelector('#ed-media-input');
        if (input) input.click();
        return;
      }

      // Кнопка «📍 В текст» — вставка [[фото:N]] прямо на место курсора
      const insertMediaBtn = e.target.closest('[data-media-insert]');
      if (insertMediaBtn) {
        const idx = parseInt(insertMediaBtn.dataset.mediaInsert, 10);
        pushSnapshotNow();
        insertMediaMarkerIntoBody(idx);
        pushSnapshotNow();
        const slot = container.querySelector('#ed-slot-media');
        if (slot) slot.innerHTML = renderMediaSectionHtml();
        App.showToast(`Вставлено в текст как ${buildMediaMarker(idx)}`, 'success');
        return;
      }

      // Сдвиг порядка медиа (с автоматическим обновлением номеров [[фото:N]] в тексте!)
      const moveBtn = e.target.closest('[data-media-move]');
      if (moveBtn) {
        const [idxStr, dirStr] = moveBtn.dataset.mediaMove.split(':');
        const idx = parseInt(idxStr, 10);
        const target = idx + parseInt(dirStr, 10);
        if (target >= 0 && target < draft.media.length) {
          pushSnapshotNow();
          const tmp = draft.media[idx];
          draft.media[idx] = draft.media[target];
          draft.media[target] = tmp;

          draft.body = remapBodyRefsOnSwap(draft.body, idx, target);
          if (textarea) textarea.value = draft.body;

          pushSnapshotNow();
          const slot = container.querySelector('#ed-slot-media');
          if (slot) slot.innerHTML = renderMediaSectionHtml();
        }
        return;
      }

      // Удаление вложения (с очисткой/сдвигом номеров [[фото:N]] в тексте; всё откатывается через Ctrl+Z)
      const delMediaBtn = e.target.closest('[data-media-del]');
      if (delMediaBtn) {
        pushSnapshotNow();
        const idx = parseInt(delMediaBtn.dataset.mediaDel, 10);
        draft.media.splice(idx, 1);

        draft.body = remapBodyRefsOnDelete(draft.body, idx);
        if (textarea) textarea.value = draft.body;
        updateWordCounter();

        pushSnapshotNow();
        const slot = container.querySelector('#ed-slot-media');
        if (slot) slot.innerHTML = renderMediaSectionHtml();
      }
    });

    container.addEventListener('change', (e) => {
      if (e.target.id === 'ed-chk-auto-inline') {
        draft.autoInlinePaste = e.target.checked;
        try { localStorage.setItem(LS_AUTO_INLINE_PASTE, e.target.checked ? '1' : '0'); } catch (err) {}
        return;
      }

      if (e.target.id !== 'ed-media-input') return;
      const files = Array.from(e.target.files || []);
      if (files.length === 0) return;

      pushSnapshotNow();
      const prefix = normalizePrefix(draft.mediaPrefix);
      let added = 0;

      for (const file of files) {
        const isVideo = file.type.startsWith('video/') || /\.(mp4|webm|mov|mkv|ogg)$/i.test(file.name);
        const src = prefix + file.name;
        if (draft.media.some((m) => m.src === src)) continue;
        draft.media.push({
          type: isVideo ? 'video' : 'image',
          src,
          name: file.name
        });
        added++;
      }

      e.target.value = '';
      if (added > 0) {
        pushSnapshotNow();
        const slot = container.querySelector('#ed-slot-media');
        if (slot) slot.innerHTML = renderMediaSectionHtml();
        App.showToast(`Прикреплено файлов: ${added}. Жми «📍 В текст», чтобы вставить между абзацами.`, 'success');
      }
    });
  }

  // =========================================================================
  // CSS редактора
  // =========================================================================
  function injectEditorStylesOnce() {
    if (document.getElementById('editor-module-css')) return;
    const style = document.createElement('style');
    style.id = 'editor-module-css';
    style.textContent = `
      .ed-page {
        max-width: 920px;
        width: 100%;
        margin: 0 auto;
        padding: 24px 28px 64px;
        display: flex;
        flex-direction: column;
        gap: 18px;
      }

      .ed-topbar { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; }
      .ed-heading { margin: 0 0 3px; font-size: 20px; }
      .ed-sub { margin: 0; font-size: 13px; color: var(--text-secondary); }
      .ed-sub code { font-family: var(--font-mono); color: var(--accent); background: var(--bg-elevated); padding: 1px 5px; border-radius: 4px; }
      .ed-topbar-actions { display: flex; gap: 8px; }

      .ed-card {
        background: var(--bg-surface);
        border: 1px solid var(--border-subtle);
        border-radius: var(--radius-lg);
        padding: 20px 22px;
        display: flex;
        flex-direction: column;
        gap: 14px;
      }

      .ed-meta-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
      .ed-date-input { width: 155px; flex-shrink: 0; }
      .ed-title-input { flex: 1; min-width: 200px; font-weight: 600; font-size: 15px; }
      .ed-word-badge {
        padding: 7px 12px;
        border-radius: var(--radius-sm);
        background: var(--bg-elevated);
        border: 1px solid var(--border-subtle);
        font-size: 12.5px;
        color: var(--text-secondary);
        white-space: nowrap;
      }

      .ed-toolbar { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
      .ed-undo-group { display: inline-flex; gap: 4px; }
      .ed-icon-btn { padding: 6px 9px; display: inline-flex; align-items: center; justify-content: center; }
      .ed-toolbar-sep { width: 1px; height: 22px; background: var(--border-subtle); margin: 0 2px; }
      .ed-btn-active { background: var(--accent-soft) !important; border-color: var(--accent) !important; color: var(--accent) !important; }

      /* Персонажи (с кнопкой удаления ×) */
      .ed-personas-panel {
        padding: 12px 14px;
        border-radius: var(--radius-md);
        background: var(--bg-elevated);
        border: 1px solid var(--border-subtle);
        display: flex;
        flex-direction: column;
        gap: 10px;
      }

      .ed-personas-hint { font-size: 12.5px; color: var(--text-secondary); }
      .ed-personas-hint code { font-family: var(--font-mono); color: var(--accent); }
      .ed-personas-list { display: flex; flex-wrap: wrap; gap: 6px; }

      .ed-persona-pill {
        display: inline-flex;
        align-items: stretch;
        border-radius: var(--radius-sm);
        border: 1px solid var(--border-subtle);
        background: var(--bg-surface);
        overflow: hidden;
        transition: border-color 0.14s ease;
      }

      .ed-persona-pill:hover { border-color: var(--accent); }

      .ed-persona-btn {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 5px 9px;
        border: none;
        background: transparent;
        color: var(--text-primary);
        font-family: inherit;
        font-size: 12.5px;
        cursor: pointer;
      }

      .ed-persona-btn span { font-size: 11px; color: var(--text-muted); font-family: var(--font-mono); }
      .ed-persona-btn:hover { background: var(--bg-hover); }

      .ed-persona-del {
        border: none;
        border-left: 1px solid var(--border-subtle);
        background: transparent;
        color: var(--text-muted);
        padding: 0 7px;
        font-size: 14px;
        line-height: 1;
        cursor: pointer;
        transition: color 0.12s ease, background 0.12s ease;
      }

      .ed-persona-del:hover { color: var(--danger); background: var(--danger-soft); }

      .ed-persona-add,
      .ed-persona-reset {
        border: 1px dashed var(--border-strong);
        border-radius: var(--radius-sm);
        background: var(--bg-surface);
      }

      .ed-persona-add { color: var(--accent); }
      .ed-persona-reset { color: var(--text-secondary); }

      .ed-textarea {
        width: 100%;
        min-height: 320px;
        resize: vertical;
        padding: 14px 16px;
        border-radius: var(--radius-md);
        border: 1px solid var(--border-subtle);
        background: var(--bg-app);
        color: var(--text-primary);
        font-family: inherit;
        font-size: 15.5px;
        line-height: 1.7;
        outline: none;
        transition: border-color 0.15s ease;
      }

      .ed-textarea:focus { border-color: var(--accent); }
      .ed-section-lbl { font-size: 12.5px; font-weight: 600; color: var(--text-secondary); margin-top: 4px; }

      /* Теги (с кнопкой удаления ×) */
      .ed-tags-wrap { display: flex; flex-direction: column; gap: 10px; }
      .ed-chip-row { display: flex; flex-wrap: wrap; gap: 6px; }

      .ed-tag-pill {
        display: inline-flex;
        align-items: center;
        border-radius: 99px;
        border: 1px solid var(--border-subtle);
        background: var(--bg-elevated);
        overflow: hidden;
        transition: all 0.14s ease;
      }

      .ed-tag-pill:hover { border-color: var(--border-strong); }
      .ed-tag-pill.active { background: var(--accent-soft); border-color: var(--accent); }

      .ed-tag-main {
        border: none;
        background: transparent;
        color: var(--text-secondary);
        font-family: inherit;
        font-size: 12.5px;
        padding: 5px 8px 5px 11px;
        cursor: pointer;
      }

      .ed-tag-pill.active .ed-tag-main { color: var(--accent); font-weight: 500; }
      .ed-tag-main:hover { color: var(--text-primary); }

      .ed-tag-del {
        border: none;
        background: transparent;
        color: var(--text-muted);
        padding: 4px 8px 4px 2px;
        font-size: 14px;
        line-height: 1;
        cursor: pointer;
      }

      .ed-tag-del:hover { color: var(--danger); }

      .ed-custom-tag-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
      .ed-sm-input { max-width: 240px; padding: 7px 11px; font-size: 13px; }

      /* Блок медиафайлов */
      .ed-media-box {
        margin-top: 6px;
        padding: 16px;
        border-radius: var(--radius-md);
        background: var(--bg-elevated);
        border: 1px solid var(--border-subtle);
        display: flex;
        flex-direction: column;
        gap: 12px;
      }

      .ed-media-head { display: flex; align-items: flex-start; justify-content: space-between; flex-wrap: wrap; gap: 12px; }
      .ed-media-head h4 { margin: 0 0 4px; font-size: 14.5px; }
      .ed-media-controls { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
      .ed-prefix-input { width: 105px; padding: 6px 9px; font-family: var(--font-mono); font-size: 12.5px; }

      .ed-inline-paste-chk {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        font-size: 12.5px;
        color: var(--text-secondary);
        cursor: pointer;
        user-select: none;
      }

      .ed-inline-paste-chk input { accent-color: var(--accent); cursor: pointer; }

      .ed-media-empty {
        padding: 18px;
        text-align: center;
        border-radius: var(--radius-sm);
        border: 1px dashed var(--border-strong);
        color: var(--text-muted);
        font-size: 13px;
      }

      .ed-media-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(138px, 1fr)); gap: 10px; }

      .ed-media-card {
        background: var(--bg-surface);
        border: 1px solid var(--border-subtle);
        border-radius: var(--radius-sm);
        overflow: hidden;
        display: flex;
        flex-direction: column;
      }

      .ed-media-card.is-cover { border-color: rgba(var(--accent-rgb, 108, 158, 248), 0.45); }
      .ed-media-preview { position: relative; aspect-ratio: 1 / 1; background: var(--bg-app); overflow: hidden; }
      .ed-media-preview img,
      .ed-media-preview video { width: 100%; height: 100%; object-fit: cover; display: block; }

      .ed-media-broken {
        display: none;
        position: absolute;
        inset: 0;
        padding: 8px;
        background: var(--bg-app);
        color: var(--danger);
        font-size: 11px;
        text-align: center;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        word-break: break-all;
      }

      .ed-media-preview.is-broken img,
      .ed-media-preview.is-broken video { display: none; }
      .ed-media-preview.is-broken .ed-media-broken { display: flex; }

      .ed-m-order {
        position: absolute;
        top: 5px;
        left: 5px;
        font-size: 10.5px;
        font-weight: 700;
        padding: 1px 6px;
        border-radius: 99px;
        background: rgba(14, 17, 24, 0.78);
        color: #fff;
      }

      .ed-m-order.is-top3 {
        background: var(--accent);
        color: var(--accent-contrast, #0e121a);
      }

      .ed-m-clip-badge {
        position: absolute;
        top: 5px;
        right: 5px;
        font-size: 11px;
        padding: 1px 5px;
        border-radius: 5px;
        background: rgba(14, 17, 24, 0.78);
      }

      .ed-m-intext-badge {
        position: absolute;
        bottom: 5px;
        right: 5px;
        font-size: 10px;
        font-weight: 600;
        padding: 2px 6px;
        border-radius: 4px;
        background: var(--accent);
        color: var(--accent-contrast, #0e121a);
      }

      .ed-m-vid-badge {
        position: absolute;
        bottom: 5px;
        left: 5px;
        font-size: 10.5px;
        padding: 2px 6px;
        border-radius: 4px;
        background: rgba(0, 0, 0, 0.75);
        color: #fff;
      }

      .ed-media-name {
        padding: 6px 8px 4px;
        font-size: 11.5px;
        color: var(--text-secondary);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .ed-m-insert-btn {
        border: none;
        border-top: 1px solid var(--border-subtle);
        background: var(--accent-soft);
        color: var(--accent);
        font-family: inherit;
        font-size: 11.5px;
        font-weight: 600;
        padding: 6px 4px;
        cursor: pointer;
        transition: background 0.14s ease, color 0.14s ease;
      }

      .ed-m-insert-btn:hover {
        background: var(--accent);
        color: var(--accent-contrast, #0e121a);
      }

      .ed-media-btns { display: flex; border-top: 1px solid var(--border-subtle); }
      .ed-m-btn {
        flex: 1;
        border: none;
        background: transparent;
        color: var(--text-secondary);
        padding: 5px 0;
        cursor: pointer;
        font-size: 12px;
      }

      .ed-m-btn:hover:not(:disabled) { background: var(--bg-hover); color: var(--text-primary); }
      .ed-m-btn:disabled { opacity: 0.3; cursor: default; }
      .ed-m-btn.is-del:hover { background: var(--danger-soft); color: var(--danger); }

      .ed-danger-zone {
        margin-top: 10px;
        border-radius: var(--radius-md);
        border: 1px solid var(--border-subtle);
        background: rgba(224, 108, 117, 0.03);
      }

      .ed-danger-zone[open] { border-color: rgba(224, 108, 117, 0.4); }
      .ed-danger-zone summary { cursor: pointer; padding: 10px 14px; font-size: 13px; color: var(--text-muted); user-select: none; }
      .ed-danger-zone summary:hover { color: var(--danger); }
      .ed-danger-body { padding: 4px 14px 14px; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; }
.ed-memory-banner {
        width: 100%;
        display: flex;
        align-items: center;
        gap: 14px;
        padding: 13px 16px;
        border-radius: var(--radius-md);
        border: 1px solid rgba(var(--accent-rgb, 108, 158, 248), 0.5);
        background: var(--accent-soft);
        color: var(--text-primary);
        font-family: inherit;
        text-align: left;
        cursor: pointer;
        transition: transform 0.14s ease, border-color 0.14s ease, box-shadow 0.14s ease;
      }

      .ed-memory-banner:hover {
        border-color: var(--accent);
        transform: translateY(-1px);
        box-shadow: 0 6px 20px rgba(var(--accent-rgb, 108, 158, 248), 0.2);
      }

      .ed-memory-ico { font-size: 22px; flex-shrink: 0; }
      .ed-memory-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
      .ed-memory-text strong { font-size: 13.5px; color: var(--accent); }
      .ed-memory-text span { font-size: 13px; color: var(--text-secondary); }
      .ed-memory-cta { font-size: 12.5px; font-weight: 600; color: var(--accent); white-space: nowrap; flex-shrink: 0; }
      @media (max-width: 720px) {
        .ed-page { padding: 16px; }
        .ed-date-input { width: 100%; }
      }
    `;
    document.head.appendChild(style);
  }

  App.registerTab('editor', renderEditorTab);
  App.registerEditorOpener((entryId) => {
    loadEntryIntoDraft(entryId);
    App.switchTab('editor');
  });
})();