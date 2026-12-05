/**
 * MyDiary Local — Этап 3.2: Ядро, 2-строчное превью записей и вставка медиа прямо между абзацами
 */
(function () {
  'use strict';

  const DB_NAME = 'MyDiaryLocalDB';
  const DB_VERSION = 1;
  const STORE_NAME = 'entries';
  const LS_FALLBACK_KEY = 'MyDiaryLocalDB_fallback';

  const LS_CUSTOM_ACH = 'MyDiary_achCustomizations_v1';
  const LS_INTERACTIVE_ACH = 'MyDiary_achInteractive_v1';

  const MONTHS_RU = [
    'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
    'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'
  ];

  const INLINE_MEDIA_SPLIT_RX = /(\[\[(?:фото|видео|медиа):\s*\d+\]\])/gi;
  const INLINE_MEDIA_ONE_RX = /^\[\[(?:фото|видео|медиа):\s*(\d+)\]\]$/i;

  // =========================================================================
  // Глобальный объект приложения
  // =========================================================================
  const DiaryApp = {
    state: {
      entries: [],
      filteredEntries: [],
      activeEntryId: null,
      activeTab: 'feed',
      searchQuery: '',
      selectedYear: 'all'
    },

    tabRenderers: {},
    dataListeners: [],
    openInEditorHandler: null,

    dom: {},
    dbInstance: null,
    useLocalStorageFallback: false,

    lightbox: {
      images: [],
      index: 0
    }
  };

  // =========================================================================
  // 1. Хранилище (IndexedDB + резервный fallback на localStorage)
  // =========================================================================
  const Storage = {
    open() {
      return new Promise((resolve) => {
        if (!window.indexedDB) {
          DiaryApp.useLocalStorageFallback = true;
          resolve(null);
          return;
        }

        try {
          const request = window.indexedDB.open(DB_NAME, DB_VERSION);

          request.onupgradeneeded = (event) => {
            const db = event.target.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
              const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
              store.createIndex('date', 'date', { unique: false });
              store.createIndex('year', 'year', { unique: false });
            }
          };

          request.onsuccess = (event) => {
            DiaryApp.dbInstance = event.target.result;
            resolve(DiaryApp.dbInstance);
          };

          request.onerror = () => {
            DiaryApp.useLocalStorageFallback = true;
            resolve(null);
          };
        } catch (err) {
          DiaryApp.useLocalStorageFallback = true;
          resolve(null);
        }
      });
    },

    getAll() {
      if (DiaryApp.useLocalStorageFallback || !DiaryApp.dbInstance) {
        try {
          const raw = localStorage.getItem(LS_FALLBACK_KEY);
          return Promise.resolve(raw ? JSON.parse(raw) : []);
        } catch (err) {
          return Promise.resolve([]);
        }
      }

      return new Promise((resolve, reject) => {
        const tx = DiaryApp.dbInstance.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
    },

    saveMany(entries) {
      if (DiaryApp.useLocalStorageFallback || !DiaryApp.dbInstance) {
        try {
          localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(DiaryApp.state.entries));
          return Promise.resolve();
        } catch (err) {
          return Promise.reject(err);
        }
      }

      return new Promise((resolve, reject) => {
        const tx = DiaryApp.dbInstance.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        entries.forEach((entry) => store.put(entry));
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    },

    deleteOne(id) {
      if (DiaryApp.useLocalStorageFallback || !DiaryApp.dbInstance) {
        try {
          localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(DiaryApp.state.entries));
          return Promise.resolve();
        } catch (err) {
          return Promise.reject(err);
        }
      }

      return new Promise((resolve, reject) => {
        const tx = DiaryApp.dbInstance.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    },

    clear() {
      if (DiaryApp.useLocalStorageFallback || !DiaryApp.dbInstance) {
        localStorage.removeItem(LS_FALLBACK_KEY);
        return Promise.resolve();
      }

      return new Promise((resolve, reject) => {
        const tx = DiaryApp.dbInstance.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }
  };

  // =========================================================================
  // 2. Парсер формата MyDiary (.txt UTF-8)
  // =========================================================================
  const Parser = {
    DATE_REGEX: /^(\d{4})\/(\d{2})\/(\d{2})$/,

    stripInlineMediaTags(text) {
      if (!text) return '';
      return String(text).replace(/\[\[(?:фото|видео|медиа):\s*\d+\]\]/gi, ' ');
    },

    countWords(text) {
      const clean = this.stripInlineMediaTags(text);
      if (!clean) return 0;
      const matches = clean.match(/[a-zA-Zа-яА-ЯёЁ0-9]+/g);
      return matches ? matches.length : 0;
    },

    makeEntryId(date, title, body) {
      const normTitle = title.trim().toLowerCase().replace(/\s+/g, ' ');
      if (normTitle && normTitle !== 'без заголовка') {
        return `${date}::${normTitle}`;
      }
      const bodySnippet = this.stripInlineMediaTags(body || '').trim().toLowerCase().slice(0, 40).replace(/\s+/g, ' ');
      return `${date}::untitled::${bodySnippet}`;
    },

    parseFileText(rawText) {
      if (!rawText) return [];

      const normalized = rawText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
      const blocks = normalized.split(/^\s*-{20,}\s*$/m);
      const parsed = [];

      for (const rawBlock of blocks) {
        const block = rawBlock.trim();
        if (!block) continue;

        const lines = block.split('\n');

        let dateLineIdx = -1;
        let dateStr = '';
        for (let i = 0; i < lines.length; i++) {
          const candidate = lines[i].trim();
          if (!candidate) continue;
          if (this.DATE_REGEX.test(candidate)) {
            dateLineIdx = i;
            dateStr = candidate;
          }
          break;
        }

        if (dateLineIdx === -1) continue;

        const contentLines = lines.slice(dateLineIdx + 1);
        while (contentLines.length > 0) {
          const last = contentLines[contentLines.length - 1].trim();
          if (last === '' || /^Powered by MyDiary\.{0,3}$/i.test(last)) {
            contentLines.pop();
          } else {
            break;
          }
        }

        while (contentLines.length > 0 && contentLines[0].trim() === '') {
          contentLines.shift();
        }

        let title = 'Без заголовка';
        let body = '';

        if (contentLines.length > 0) {
          const firstLine = contentLines[0].trim();
          if (firstLine.length > 130) {
            body = contentLines.join('\n').trim();
          } else {
            title = firstLine;
            body = contentLines.slice(1).join('\n').trim();
          }
        }

        body = body.replace(/\n*\s*Powered by MyDiary\.{0,3}\s*$/i, '').trim();

        const year = dateStr.slice(0, 4);
        const wordCount = this.countWords(
          (title === 'Без заголовка' ? '' : title) + ' ' + body
        );
        const id = this.makeEntryId(dateStr, title, body);

        parsed.push({
          id,
          date: dateStr,
          year,
          title,
          body,
          wordCount,
          tags: [],
          media: []
        });
      }

      return parsed;
    }
  };

  // =========================================================================
  // 3. Вспомогательные функции форматирования и рендера
  // =========================================================================
  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function formatNumber(num) {
    return Number(num || 0).toLocaleString('ru-RU');
  }

  function pluralize(count, one, few, many) {
    const mod10 = count % 10;
    const mod100 = count % 100;
    if (mod10 === 1 && mod100 !== 11) return one;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
    return many;
  }

  function formatDateShort(dateStr) {
    const [y, m, d] = dateStr.split('/');
    return `${d}.${m}.${y}`;
  }

  function formatDateLong(dateStr) {
    const [y, m, d] = dateStr.split('/');
    const monthName = MONTHS_RU[parseInt(m, 10) - 1] || m;
    return `${parseInt(d, 10)} ${monthName} ${y}`;
  }

  function normalizeEntry(e) {
    return {
      id: e.id,
      date: e.date,
      year: e.year || (e.date ? e.date.slice(0, 4) : '2026'),
      title: e.title || 'Без заголовка',
      body: e.body || '',
      wordCount: typeof e.wordCount === 'number'
        ? e.wordCount
        : Parser.countWords((e.title === 'Без заголовка' ? '' : e.title) + ' ' + (e.body || '')),
      tags: Array.isArray(e.tags) ? e.tags : [],
      media: Array.isArray(e.media) ? e.media : []
    };
  }

  function getMediaDisplayName(m) {
    if (m.name) return m.name;
    if (m.src && m.src.startsWith('data:')) return 'Скриншот';
    return m.src || 'Вложение';
  }

  function highlightPlainText(text, query) {
    const safe = escapeHtml(text);
    if (!query) return safe;
    const regex = new RegExp(`(${escapeRegExp(escapeHtml(query))})`, 'gi');
    return safe.replace(regex, '<mark class="search-highlight">$1</mark>');
  }

  function formatLineWithLinksAndHighlight(line, query, isDialogueMode) {
    let speakerPrefix = '';
    let restLine = line;

    if (isDialogueMode) {
      const m = line.match(/^(\s*(?:\*\*)?[А-ЯЁA-Z][а-яёa-zА-ЯЁA-Z0-9\s-]{1,22}(?:\*\*)?:)(\s+.*)$/);
      if (m) {
        const cleanSpeaker = m[1].replace(/\*\*/g, '');
        speakerPrefix = `<span class="dialogue-speaker">${highlightPlainText(cleanSpeaker, query)}</span>`;
        restLine = m[2];
      }
    }

    const urlRegex = /(https?:\/\/[^\s<>"']+)/gi;
    const parts = restLine.split(urlRegex);

    const formattedRest = parts.map((part) => {
      if (/^https?:\/\//i.test(part)) {
        const safeHref = escapeHtml(part);
        const highlightedLabel = highlightPlainText(part, query);
        return `<a href="${safeHref}" target="_blank" rel="noopener noreferrer">${highlightedLabel}</a>`;
      }
      return highlightPlainText(part, query);
    }).join('');

    return speakerPrefix + formattedRest;
  }

  function renderInlineMediaFigureHtml(mediaList, idx, imgLightboxMap, usedMediaIndices) {
    const m = mediaList && mediaList[idx];
    if (!m) {
      return `<div class="rm-inline-missing">[Вложение #${idx + 1} не найдено]</div>`;
    }

    usedMediaIndices.add(idx);
    const safeSrc = escapeHtml(m.src);
    const safeName = escapeHtml(getMediaDisplayName(m));
    const shortPath = m.src && m.src.startsWith('data:') ? 'встроенный скриншот' : safeSrc;

    if (m.type === 'video') {
      return `
        <figure class="rm-inline-figure rm-inline-video">
          <video src="${safeSrc}" controls preload="metadata" class="rm-inline-vid-el"></video>
          <figcaption class="rm-inline-cap">🎬 ${safeName}</figcaption>
        </figure>
      `;
    }

    const lbIdx = imgLightboxMap.get(idx);
    return `
      <figure class="rm-inline-figure rm-inline-img" data-lightbox-idx="${lbIdx}" title="Нажми, чтобы открыть на весь экран">
        <img src="${safeSrc}" alt="${safeName}" loading="lazy" class="rm-inline-img-el" onerror="this.parentElement.classList.add('is-broken')">
        <div class="rm-broken-msg">Не найден файл<br><code>${shortPath}</code></div>
      </figure>
    `;
  }

  function renderBodyHtml(body, query, mediaList, imgLightboxMap, usedMediaIndices) {
    if (!body) {
      return '<p class="reader-empty-body">Текст записи отсутствует (только заголовок или вложения).</p>';
    }

    const plainForDialogue = Parser.stripInlineMediaTags(body);
    const dialogueMatches = plainForDialogue.match(/^\s*(?:\*\*)?[А-ЯЁA-Z][а-яёa-zА-ЯЁA-Z0-9\s-]{1,22}(?:\*\*)?:\s+\S+/gm);
    const isDialogueMode = Boolean(dialogueMatches && dialogueMatches.length >= 4);

    const chunks = body.split(INLINE_MEDIA_SPLIT_RX);
    const htmlParts = [];

    for (const chunk of chunks) {
      if (!chunk) continue;

      const mediaMatch = chunk.match(INLINE_MEDIA_ONE_RX);
      if (mediaMatch) {
        const idx = parseInt(mediaMatch[1], 10) - 1;
        htmlParts.push(renderInlineMediaFigureHtml(mediaList, idx, imgLightboxMap, usedMediaIndices));
        continue;
      }

      const trimmedChunk = chunk.replace(/^\n+|\n+$/g, '');
      if (!trimmedChunk) continue;

      const paragraphs = trimmedChunk.split(/\n{2,}/);
      for (const para of paragraphs) {
        const cleanPara = para.replace(/^\n+|\n+$/g, '');
        if (!cleanPara) continue;
        const linesHtml = cleanPara
          .split('\n')
          .map((line) => formatLineWithLinksAndHighlight(line, query, isDialogueMode))
          .join('<br>');
        htmlParts.push(`<p>${linesHtml}</p>`);
      }
    }

    if (htmlParts.length === 0) {
      return '<p class="reader-empty-body">Текст записи отсутствует (только заголовок или вложения).</p>';
    }

    return htmlParts.join('');
  }

  // =========================================================================
  // 4. Работа с данными (импорт .txt и .json, экспорт бэкапа, фильтрация)
  // =========================================================================
  function sortEntriesDesc(entries) {
    return entries.sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return a.title.localeCompare(b.title, 'ru');
    });
  }

  async function importFiles(fileList) {
    const allFiles = Array.from(fileList);
    const txtFiles = allFiles.filter((f) => f.name.toLowerCase().endsWith('.txt'));
    const jsonFiles = allFiles.filter((f) => f.name.toLowerCase().endsWith('.json'));

    if (txtFiles.length === 0 && jsonFiles.length === 0) {
      DiaryApp.showToast('Выбери .txt из MyDiary или .json бэкап', 'error');
      return;
    }

    let addedCount = 0;
    let updatedCount = 0;
    let skippedDuplicates = 0;
    const toSave = [];
    const byId = new Map(DiaryApp.state.entries.map((e) => [e.id, e]));

    try {
      for (const jf of jsonFiles) {
        const raw = await jf.text();
        const data = JSON.parse(raw);
        const list = Array.isArray(data) ? data : (Array.isArray(data.entries) ? data.entries : []);

        for (const item of list) {
          if (!item || !item.id || !item.date) continue;
          const norm = normalizeEntry(item);
          if (byId.has(norm.id)) {
            byId.set(norm.id, norm);
            toSave.push(norm);
            updatedCount++;
          } else {
            byId.set(norm.id, norm);
            toSave.push(norm);
            addedCount++;
          }
        }

if (data && typeof data === 'object') {
          if (data.appSettings && typeof data.appSettings === 'object') {
            let restoredSettings = 0;
            Object.entries(data.appSettings).forEach(([k, v]) => {
              if (k.startsWith('MyDiary_') && typeof v === 'string') {
                try {
                  localStorage.setItem(k, v);
                  restoredSettings++;
                } catch (e) {}
              }
            });
            if (restoredSettings > 0) {
              setTimeout(() => {
                DiaryApp.showToast('Теги, персонажи, галочки и темы восстановлены (нажми F5 для обновления вида)', 'success');
              }, 600);
            }
          } else {
            if (data.customAchievements) {
              try { localStorage.setItem(LS_CUSTOM_ACH, JSON.stringify(data.customAchievements)); } catch (e) {}
            }
            if (data.interactiveAchievements) {
              try { localStorage.setItem(LS_INTERACTIVE_ACH, JSON.stringify(data.interactiveAchievements)); } catch (e) {}
            }
          }
        }
      }

      for (const tf of txtFiles) {
        const text = await tf.text();
        const parsed = Parser.parseFileText(text);
        for (const entry of parsed) {
          if (byId.has(entry.id)) {
            skippedDuplicates++;
          } else {
            byId.set(entry.id, entry);
            toSave.push(entry);
            addedCount++;
          }
        }
      }

      if (toSave.length === 0 && skippedDuplicates === 0) {
        DiaryApp.showToast('В файле не найдено подходящих записей', 'error');
        return;
      }

      if (toSave.length > 0) {
        DiaryApp.state.entries = sortEntriesDesc(Array.from(byId.values()));
        await Storage.saveMany(toSave);
      }

      refreshAllUI();

      const parts = [];
      if (addedCount > 0) parts.push(`добавлено: ${addedCount}`);
      if (updatedCount > 0) parts.push(`обновлено из бэкапа: ${updatedCount}`);
      if (skippedDuplicates > 0) parts.push(`дубликатов пропущено: ${skippedDuplicates}`);
      DiaryApp.showToast('Импорт завершён (' + (parts.join(', ') || 'без изменений') + ')', 'success');
    } catch (err) {
      console.error('Ошибка импорта:', err);
      DiaryApp.showToast('Не удалось прочитать файл. Проверь формат и кодировку UTF-8.', 'error');
    }
  }

function exportBackupJson() {
    if (DiaryApp.state.entries.length === 0) {
      DiaryApp.showToast('Пока нечего сохранять в бэкап', 'error');
      return;
    }

    let customAchievements = null;
    let interactiveAchievements = null;
    const appSettings = {};
    try {
      const ca = localStorage.getItem(LS_CUSTOM_ACH);
      if (ca) customAchievements = JSON.parse(ca);
      const ia = localStorage.getItem(LS_INTERACTIVE_ACH);
      if (ia) interactiveAchievements = JSON.parse(ia);

      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('MyDiary_')) {
          appSettings[k] = localStorage.getItem(k);
        }
      }
    } catch (e) {}

    const payload = {
      app: 'MyDiaryLocal',
      version: 4,
      exportedAt: new Date().toISOString(),
      entries: DiaryApp.state.entries,
      customAchievements,
      interactiveAchievements,
      appSettings
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const now = new Date();
    const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    const a = document.createElement('a');
    a.href = url;
    a.download = `MyDiary_backup_${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    DiaryApp.showToast(`Бэкап скачан (${DiaryApp.state.entries.length} зап.)`, 'success');
  }

  function applyFilters() {
    const query = DiaryApp.state.searchQuery.trim().toLowerCase();
    const year = DiaryApp.state.selectedYear;

    DiaryApp.state.filteredEntries = DiaryApp.state.entries.filter((entry) => {
      if (year !== 'all' && entry.year !== year) return false;
      if (!query) return true;
      const tagsStr = (entry.tags || []).join(' ').toLowerCase();
      const cleanBody = Parser.stripInlineMediaTags(entry.body || '').toLowerCase();
      return (
        entry.title.toLowerCase().includes(query) ||
        cleanBody.includes(query) ||
        entry.date.includes(query) ||
        tagsStr.includes(query)
      );
    });

    const stillVisible = DiaryApp.state.filteredEntries.some(
      (e) => e.id === DiaryApp.state.activeEntryId
    );
    if (!stillVisible) {
      DiaryApp.state.activeEntryId =
        DiaryApp.state.filteredEntries.length > 0 ? DiaryApp.state.filteredEntries[0].id : null;
    }
  }

  // =========================================================================
  // 5. Рендер интерфейса (список с 2 строками превью + читалка с inline-медиа)
  // =========================================================================
  function renderTopStats() {
    const totalEntries = DiaryApp.state.entries.length;
    const totalWords = DiaryApp.state.entries.reduce((sum, e) => sum + e.wordCount, 0);

    const entriesWord = pluralize(totalEntries, 'запись', 'записи', 'записей');
    const wordsWord = pluralize(totalWords, 'слово', 'слова', 'слов');

    DiaryApp.dom.statsSummary.textContent =
      `${formatNumber(totalEntries)} ${entriesWord} · ${formatNumber(totalWords)} ${wordsWord}`;
  }

  function renderYearOptions() {
    const select = DiaryApp.dom.yearFilter;
    const years = Array.from(new Set(DiaryApp.state.entries.map((e) => e.year))).sort((a, b) =>
      b.localeCompare(a)
    );

    const prevValue = DiaryApp.state.selectedYear;
    select.innerHTML = '<option value="all">Все годы</option>';

    years.forEach((y) => {
      const opt = document.createElement('option');
      opt.value = y;
      opt.textContent = y;
      select.appendChild(opt);
    });

    if (years.includes(prevValue)) {
      select.value = prevValue;
    } else {
      DiaryApp.state.selectedYear = 'all';
      select.value = 'all';
    }
  }

  function buildCardPreviewHtml(body, query) {
    const clean = Parser.stripInlineMediaTags(body || '').replace(/\s+/g, ' ').trim();
    if (!clean) return '';

    let excerpt = clean;
    if (query) {
      const idx = clean.toLowerCase().indexOf(query.toLowerCase());
      if (idx > 85) {
        let start = Math.max(0, idx - 32);
        const space = clean.indexOf(' ', start);
        if (space !== -1 && space < idx) start = space + 1;
        excerpt = '…' + clean.slice(start, start + 190);
      } else {
        excerpt = clean.slice(0, 190);
      }
    } else {
      excerpt = clean.slice(0, 190);
    }

    return `<div class="entry-card-preview">${highlightPlainText(excerpt, query)}</div>`;
  }

  function renderCardThumbsHtml(mediaList) {
    if (!mediaList || mediaList.length === 0) return '';

    const shown = mediaList.slice(0, 3);
    const extraCount = mediaList.length - 3;

    const itemsHtml = shown.map((m, idx) => {
      const safeSrc = escapeHtml(m.src);
      const safeTitle = escapeHtml(getMediaDisplayName(m));
      const isLastWithMore = idx === 2 && extraCount > 0;
      const moreOverlay = isLastWithMore ? `<span class="card-thumb-more">+${extraCount}</span>` : '';

      if (m.type === 'video') {
        return `
          <div class="card-thumb is-video" title="${safeTitle}">
            <video src="${safeSrc}" muted preload="metadata" onerror="this.parentElement.classList.add('is-broken')"></video>
            <span class="card-thumb-play">▶</span>
            ${moreOverlay}
          </div>
        `;
      }

      return `
        <div class="card-thumb" title="${safeTitle}">
          <img src="${safeSrc}" alt="" loading="lazy" onerror="this.parentElement.classList.add('is-broken')">
          ${moreOverlay}
        </div>
      `;
    }).join('');

    return `<div class="entry-card-thumbs">${itemsHtml}</div>`;
  }

  function renderEntryList() {
    const listEl = DiaryApp.dom.entryList;
    const items = DiaryApp.state.filteredEntries;
    const query = DiaryApp.state.searchQuery.trim();

    DiaryApp.dom.listCounter.textContent = `Показано: ${formatNumber(items.length)}`;
    listEl.innerHTML = '';

    if (DiaryApp.state.entries.length === 0) {
      listEl.innerHTML = '<div class="list-empty-msg">База пуста. Загрузи .txt из MyDiary или создай запись.</div>';
      return;
    }

    if (items.length === 0) {
      listEl.innerHTML = '<div class="list-empty-msg">По твоему запросу ничего не нашлось.</div>';
      return;
    }

    const fragment = document.createDocumentFragment();

    items.forEach((entry) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'entry-card' + (entry.id === DiaryApp.state.activeEntryId ? ' active' : '');
      btn.dataset.id = entry.id;

      const wordsLabel = `${formatNumber(entry.wordCount)} ${pluralize(entry.wordCount, 'слово', 'слова', 'слов')}`;
      const tagsHtml = entry.tags && entry.tags.length > 0
        ? `<div class="entry-card-tags">${entry.tags.slice(0, 3).map((t) => `<span class="mini-tag">#${escapeHtml(t)}</span>`).join('')}</div>`
        : '';

      btn.innerHTML = `
        <div class="entry-card-top">
          <span class="entry-card-date">${formatDateShort(entry.date)}</span>
          <span class="entry-card-words">${wordsLabel}</span>
        </div>
        <div class="entry-card-title">${highlightPlainText(entry.title, query)}</div>
        ${buildCardPreviewHtml(entry.body, query)}
        ${tagsHtml}
        ${renderCardThumbsHtml(entry.media)}
      `;

      fragment.appendChild(btn);
    });

    listEl.appendChild(fragment);
  }

  function renderReaderMediaHtml(mediaList, usedMediaIndices, imgLightboxMap) {
    if (!mediaList || mediaList.length === 0) return '';

    const remaining = [];
    mediaList.forEach((m, idx) => {
      if (!usedMediaIndices.has(idx)) remaining.push({ m, idx });
    });

    if (remaining.length === 0) return '';

    const cards = remaining.map(({ m, idx }) => {
      const safeSrc = escapeHtml(m.src);
      const safeName = escapeHtml(getMediaDisplayName(m));
      const shortPath = m.src && m.src.startsWith('data:') ? 'встроенный скриншот' : safeSrc;

      if (m.type === 'video') {
        return `
          <div class="rm-item rm-video-item">
            <video src="${safeSrc}" controls preload="metadata" class="rm-video"></video>
            <div class="rm-caption">🎬 ${safeName}</div>
          </div>
        `;
      }

      const lbIdx = imgLightboxMap.get(idx);
      return `
        <div class="rm-item rm-img-item" data-lightbox-idx="${lbIdx}" title="Нажми, чтобы открыть на весь экран">
          <img src="${safeSrc}" alt="${safeName}" loading="lazy" class="rm-img" onerror="this.parentElement.classList.add('is-broken')">
          <div class="rm-broken-msg">Не найден файл<br><code>${shortPath}</code></div>
        </div>
      `;
    }).join('');

    const titleText = usedMediaIndices.size > 0
      ? `Остальные вложения (${remaining.length})`
      : `Вложения (${remaining.length})`;

    return `
      <div class="rm-section">
        <div class="rm-section-title">${titleText}</div>
        <div class="rm-grid">${cards}</div>
      </div>
    `;
  }

  function renderReader() {
    const items = DiaryApp.state.filteredEntries;
    const activeIdx = items.findIndex((e) => e.id === DiaryApp.state.activeEntryId);

    if (activeIdx === -1) {
      DiaryApp.dom.readerEmpty.classList.remove('hidden');
      DiaryApp.dom.readerContent.classList.add('hidden');
      return;
    }

    const entry = items[activeIdx];
    const query = DiaryApp.state.searchQuery.trim();
    const mediaList = entry.media || [];

    // Карта соответствия индекса вложения -> индексу в Lightbox (для всех фото записи)
    const imgLightboxMap = new Map();
    const lightboxImages = [];
    mediaList.forEach((m, idx) => {
      if (m.type !== 'video') {
        imgLightboxMap.set(idx, lightboxImages.length);
        lightboxImages.push(m);
      }
    });
    DiaryApp.lightbox.images = lightboxImages;

    const usedMediaIndices = new Set();

    DiaryApp.dom.readerEmpty.classList.add('hidden');
    DiaryApp.dom.readerContent.classList.remove('hidden');

    DiaryApp.dom.readerDate.textContent = formatDateLong(entry.date);
    DiaryApp.dom.readerWords.textContent =
      `${formatNumber(entry.wordCount)} ${pluralize(entry.wordCount, 'слово', 'слова', 'слов')}`;
    DiaryApp.dom.readerTitle.innerHTML = highlightPlainText(entry.title, query);

    if (entry.tags && entry.tags.length > 0) {
      DiaryApp.dom.readerTags.innerHTML = entry.tags
        .map((t) => `<span class="reader-tag">#${escapeHtml(t)}</span>`)
        .join('');
      DiaryApp.dom.readerTags.classList.remove('hidden');
    } else {
      DiaryApp.dom.readerTags.innerHTML = '';
      DiaryApp.dom.readerTags.classList.add('hidden');
    }

    DiaryApp.dom.readerBody.innerHTML = renderBodyHtml(
      entry.body,
      query,
      mediaList,
      imgLightboxMap,
      usedMediaIndices
    );
    DiaryApp.dom.readerMedia.innerHTML = renderReaderMediaHtml(
      mediaList,
      usedMediaIndices,
      imgLightboxMap
    );

    DiaryApp.dom.btnPrev.disabled = activeIdx <= 0;
    DiaryApp.dom.btnNext.disabled = activeIdx >= items.length - 1;
    DiaryApp.dom.readerPane.scrollTop = 0;
  }

  // =========================================================================
  // Полноэкранный просмотрщик фото (Lightbox)
  // =========================================================================
  function openLightbox(index) {
    const imgs = DiaryApp.lightbox.images;
    if (!imgs || imgs.length === 0) return;
    DiaryApp.lightbox.index = Math.max(0, Math.min(index, imgs.length - 1));
    updateLightboxView();
    DiaryApp.dom.lightbox.classList.remove('hidden');
  }

  function closeLightbox() {
    DiaryApp.dom.lightbox.classList.add('hidden');
  }

  function updateLightboxView() {
    const imgs = DiaryApp.lightbox.images;
    const idx = DiaryApp.lightbox.index;
    const current = imgs[idx];
    if (!current) return;

    DiaryApp.dom.lbImg.src = current.src;
    DiaryApp.dom.lbCaption.textContent = `${idx + 1} / ${imgs.length} — ${getMediaDisplayName(current)}`;
    DiaryApp.dom.lbPrev.style.visibility = imgs.length > 1 ? 'visible' : 'hidden';
    DiaryApp.dom.lbNext.style.visibility = imgs.length > 1 ? 'visible' : 'hidden';
  }

  function refreshAllUI() {
    renderTopStats();
    renderYearOptions();
    applyFilters();
    renderEntryList();
    renderReader();

    notifyDataListeners();
    renderActiveCustomTab();
  }

  function renderActiveCustomTab() {
    const tab = DiaryApp.state.activeTab;
    const renderer = DiaryApp.tabRenderers[tab];
    if (typeof renderer === 'function') {
      const panel = document.getElementById(`tab-${tab}`);
      if (panel) {
        renderer(panel, DiaryApp.state.entries);
      }
    }
  }

  function notifyDataListeners() {
    DiaryApp.dataListeners.forEach((cb) => {
      try {
        cb(DiaryApp.state.entries);
      } catch (err) {
        console.error('Ошибка в слушателе модуля:', err);
      }
    });
  }

  // =========================================================================
  // 6. Публичные методы window.DiaryApp
  // =========================================================================
  DiaryApp.registerTab = function (tabName, renderFn) {
    DiaryApp.tabRenderers[tabName] = renderFn;
    if (DiaryApp.state.activeTab === tabName) {
      renderActiveCustomTab();
    }
  };

  DiaryApp.registerEditorOpener = function (fn) {
    DiaryApp.openInEditorHandler = fn;
  };

  DiaryApp.onDataChange = function (callback) {
    if (typeof callback === 'function') {
      DiaryApp.dataListeners.push(callback);
    }
  };

  DiaryApp.getEntries = function () {
    return DiaryApp.state.entries;
  };

  DiaryApp.getEntryById = function (entryId) {
    return DiaryApp.state.entries.find((e) => e.id === entryId) || null;
  };

  DiaryApp.switchTab = function (tabName) {
    DiaryApp.state.activeTab = tabName;

    DiaryApp.dom.navButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });

    DiaryApp.dom.tabPanels.forEach((panel) => {
      panel.classList.toggle('active', panel.id === `tab-${tabName}`);
    });

    renderActiveCustomTab();
  };

  DiaryApp.openEntry = function (entryId) {
    const exists = DiaryApp.state.entries.some((e) => e.id === entryId);
    if (!exists) return;

    DiaryApp.switchTab('feed');

    if (!DiaryApp.state.filteredEntries.some((e) => e.id === entryId)) {
      DiaryApp.state.searchQuery = '';
      DiaryApp.state.selectedYear = 'all';
      DiaryApp.dom.searchInput.value = '';
      DiaryApp.dom.yearFilter.value = 'all';
      DiaryApp.dom.btnClearSearch.classList.add('hidden');
      applyFilters();
    }

    DiaryApp.state.activeEntryId = entryId;
    renderEntryList();
    renderReader();

    const activeCard = DiaryApp.dom.entryList.querySelector('.entry-card.active');
    if (activeCard) {
      activeCard.scrollIntoView({ block: 'nearest' });
    }
  };

  DiaryApp.saveSingleEntry = async function (rawEntry) {
    const entry = normalizeEntry(rawEntry);
    const idx = DiaryApp.state.entries.findIndex((e) => e.id === entry.id);
    if (idx !== -1) {
      DiaryApp.state.entries[idx] = entry;
    } else {
      DiaryApp.state.entries.push(entry);
    }
    DiaryApp.state.entries = sortEntriesDesc(DiaryApp.state.entries);
    await Storage.saveMany([entry]);
    refreshAllUI();
  };

  DiaryApp.deleteEntry = async function (entryId) {
    const idx = DiaryApp.state.entries.findIndex((e) => e.id === entryId);
    if (idx === -1) return;

    DiaryApp.state.entries.splice(idx, 1);
    await Storage.deleteOne(entryId);
    refreshAllUI();
  };

  DiaryApp.exportBackup = exportBackupJson;

  DiaryApp.showToast = function (message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    DiaryApp.dom.toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.25s ease';
      setTimeout(() => toast.remove(), 260);
    }, 3400);
  };

  DiaryApp.parser = Parser;
  DiaryApp.utils = {
    escapeHtml,
    formatNumber,
    pluralize,
    formatDateShort,
    formatDateLong
  };

  // =========================================================================
  // 7. Достройка DOM и стили
  // =========================================================================
  function enhanceDomForStage3() {
    const fileInput = document.getElementById('file-input');
    if (fileInput) fileInput.setAttribute('accept', '.txt,.json');

    const importBtn = document.getElementById('btn-import');
    if (importBtn) importBtn.textContent = 'Импорт .txt / .json';

    const actions = document.querySelector('.topbar-actions');
    const clearBtn = document.getElementById('btn-clear-db');
    if (actions && !document.getElementById('btn-backup-db')) {
      const backupBtn = document.createElement('button');
      backupBtn.id = 'btn-backup-db';
      backupBtn.type = 'button';
      backupBtn.className = 'btn btn-secondary';
      backupBtn.title = 'Скачать полную копию базы (.json) с медиа, скриншотами, тегами и ачивками';
      backupBtn.textContent = '💾 Бэкап';
      actions.appendChild(backupBtn);
    }

    const sidebarFooter = document.querySelector('.sidebar-footer');
    if (clearBtn && sidebarFooter && !document.getElementById('sidebar-danger-drawer')) {
      const drawer = document.createElement('details');
      drawer.id = 'sidebar-danger-drawer';
      drawer.className = 'danger-drawer';
      drawer.innerHTML = `<summary class="danger-drawer-summary">⚠️ Опасная зона</summary>`;

      const body = document.createElement('div');
      body.className = 'danger-drawer-body';
      clearBtn.classList.add('btn-sm', 'danger-full-btn');
      clearBtn.textContent = '🗑️ Очистить всю базу';
      body.appendChild(clearBtn);

      drawer.appendChild(body);
      sidebarFooter.appendChild(drawer);
    }

    const readerNav = document.querySelector('.reader-nav');
    if (readerNav && !document.getElementById('btn-edit-entry')) {
      const editBtn = document.createElement('button');
      editBtn.id = 'btn-edit-entry';
      editBtn.type = 'button';
      editBtn.className = 'btn btn-secondary btn-sm';
      editBtn.textContent = '✏️ Редактировать';
      readerNav.prepend(editBtn);
    }

    const readerTitle = document.getElementById('reader-title');
    if (readerTitle && !document.getElementById('reader-tags')) {
      const tagsDiv = document.createElement('div');
      tagsDiv.id = 'reader-tags';
      tagsDiv.className = 'reader-tags hidden';
      readerTitle.insertAdjacentElement('afterend', tagsDiv);
    }

    const readerBody = document.getElementById('reader-body');
    if (readerBody && !document.getElementById('reader-media')) {
      const mediaDiv = document.createElement('div');
      mediaDiv.id = 'reader-media';
      readerBody.insertAdjacentElement('afterend', mediaDiv);
    }

    if (!document.getElementById('app-lightbox')) {
      const lb = document.createElement('div');
      lb.id = 'app-lightbox';
      lb.className = 'lb-backdrop hidden';
      lb.innerHTML = `
        <button type="button" id="lb-close" class="lb-close" title="Закрыть (Esc)">✕</button>
        <button type="button" id="lb-prev" class="lb-arrow lb-prev" title="Предыдущее">◀</button>
        <div class="lb-stage">
          <img id="lb-img" class="lb-img" src="" alt="">
          <div id="lb-caption" class="lb-caption"></div>
        </div>
        <button type="button" id="lb-next" class="lb-arrow lb-next" title="Следующее">▶</button>
      `;
      document.body.appendChild(lb);
    }
  }

  function injectStage3CoreStyles() {
    if (document.getElementById('app-stage3-css')) return;
    const style = document.createElement('style');
    style.id = 'app-stage3-css';
    style.textContent = `
      .sidebar-footer { display: flex; flex-direction: column; gap: 10px; }

      .danger-drawer {
        border-radius: var(--radius-sm);
        border: 1px solid transparent;
        transition: border-color 0.15s ease, background 0.15s ease;
      }

      .danger-drawer[open] {
        border-color: rgba(224, 108, 117, 0.35);
        background: rgba(224, 108, 117, 0.05);
      }

      .danger-drawer-summary {
        list-style: none;
        cursor: pointer;
        padding: 7px 10px;
        font-size: 12px;
        color: var(--text-muted);
        border-radius: var(--radius-sm);
        user-select: none;
        transition: color 0.15s ease;
      }

      .danger-drawer-summary::-webkit-details-marker { display: none; }
      .danger-drawer-summary:hover { color: var(--danger); }
      .danger-drawer-body { padding: 0 8px 8px; }
      .danger-full-btn { width: 100%; }

      /* Первые 2 строчки текста под заголовком в списке */
      .entry-card-preview {
        margin-top: 4px;
        font-size: 12.5px;
        line-height: 1.42;
        color: var(--text-secondary);
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
        word-break: break-word;
      }

      .entry-card-tags {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
        margin-top: 6px;
      }

      .mini-tag {
        font-size: 11px;
        color: var(--text-secondary);
        background: var(--bg-surface);
        border: 1px solid var(--border-subtle);
        padding: 1px 6px;
        border-radius: 99px;
      }

      .entry-card-thumbs {
        display: flex;
        gap: 6px;
        margin-top: 8px;
      }

      .card-thumb {
        position: relative;
        width: 58px;
        height: 58px;
        border-radius: 6px;
        overflow: hidden;
        background: var(--bg-app);
        border: 1px solid var(--border-subtle);
        flex-shrink: 0;
      }

      .card-thumb img,
      .card-thumb video { width: 100%; height: 100%; object-fit: cover; display: block; }

      .card-thumb.is-broken::after {
        content: '🖼️?';
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        background: var(--bg-elevated);
        font-size: 15px;
      }

      .card-thumb-play {
        position: absolute;
        left: 5px;
        bottom: 4px;
        font-size: 10px;
        line-height: 1;
        padding: 2px 4px;
        border-radius: 4px;
        background: rgba(0, 0, 0, 0.72);
        color: #fff;
      }

      .card-thumb-more {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(12, 15, 22, 0.72);
        color: #fff;
        font-size: 14px;
        font-weight: 700;
      }

      /* Теги и подсветка диалогов */
      .reader-tags { display: flex; flex-wrap: wrap; gap: 6px; margin: -10px 0 20px; }
      .reader-tag {
        font-size: 12.5px;
        color: var(--accent);
        background: var(--accent-soft);
        padding: 3px 10px;
        border-radius: 99px;
      }
      .dialogue-speaker { font-weight: 700; color: var(--accent); }

      /* Встроенные картинки и видео прямо между абзацами */
      .rm-inline-figure {
        margin: 18px 0;
        border-radius: var(--radius-md);
        overflow: hidden;
        border: 1px solid var(--border-subtle);
        background: var(--bg-elevated);
        max-width: 100%;
        display: block;
      }

      .rm-inline-img {
        width: fit-content;
        max-width: 100%;
        cursor: zoom-in;
        transition: border-color 0.15s ease, transform 0.15s ease;
      }

      .rm-inline-img:hover {
        border-color: var(--accent);
      }

      .rm-inline-img-el {
        display: block;
        max-width: 100%;
        max-height: 480px;
        width: auto;
        height: auto;
        object-fit: contain;
      }

      .rm-inline-img.is-broken {
        width: 220px;
        height: 120px;
        position: relative;
      }

      .rm-inline-img.is-broken .rm-inline-img-el { display: none; }
      .rm-inline-img.is-broken .rm-broken-msg { display: flex; }

      .rm-inline-vid-el {
        width: 100%;
        max-height: 440px;
        background: #000;
        display: block;
      }

      .rm-inline-cap {
        padding: 7px 12px;
        font-size: 12px;
        color: var(--text-secondary);
      }

      .rm-inline-missing {
        margin: 12px 0;
        padding: 8px 12px;
        border-radius: var(--radius-sm);
        border: 1px dashed var(--border-strong);
        color: var(--text-muted);
        font-size: 12.5px;
      }

      /* Галерея оставшихся вложений внизу */
      .rm-section { margin-top: 32px; padding-top: 20px; border-top: 1px solid var(--border-subtle); }
      .rm-section-title {
        font-size: 13px;
        font-weight: 600;
        color: var(--text-secondary);
        margin-bottom: 12px;
        text-transform: uppercase;
        letter-spacing: 0.6px;
      }

      .rm-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 12px; }
      .rm-item {
        position: relative;
        border-radius: var(--radius-md);
        overflow: hidden;
        background: var(--bg-surface);
        border: 1px solid var(--border-subtle);
      }

      .rm-img-item { aspect-ratio: 4 / 3; cursor: zoom-in; transition: border-color 0.15s ease, transform 0.15s ease; }
      .rm-img-item:hover { border-color: var(--accent); transform: translateY(-2px); }
      .rm-img { width: 100%; height: 100%; object-fit: cover; display: block; }

      .rm-broken-msg {
        display: none;
        position: absolute;
        inset: 0;
        padding: 12px;
        background: var(--bg-elevated);
        color: var(--text-muted);
        font-size: 12px;
        text-align: center;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 6px;
      }

      .rm-img-item.is-broken .rm-img { display: none; }
      .rm-img-item.is-broken .rm-broken-msg { display: flex; }

      .rm-video-item { grid-column: span 2; display: flex; flex-direction: column; }
      .rm-video { width: 100%; max-height: 360px; background: #000; display: block; }
      .rm-caption { padding: 8px 10px; font-size: 12px; color: var(--text-secondary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

      @media (max-width: 720px) { .rm-video-item { grid-column: span 1; } }

      /* Полноэкранный Lightbox */
      .lb-backdrop {
        position: fixed;
        inset: 0;
        z-index: 3000;
        background: rgba(6, 8, 12, 0.92);
        backdrop-filter: blur(6px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 24px 64px;
      }

      .lb-stage { max-width: 100%; max-height: 100%; display: flex; flex-direction: column; align-items: center; gap: 12px; }
      .lb-img { max-width: calc(100vw - 140px); max-height: calc(100vh - 110px); border-radius: 8px; box-shadow: 0 20px 60px rgba(0, 0, 0, 0.7); object-fit: contain; }
      .lb-caption { color: var(--text-secondary); font-size: 13px; }

      .lb-close,
      .lb-arrow {
        position: fixed;
        border: 1px solid var(--border-strong);
        background: rgba(24, 27, 34, 0.85);
        color: var(--text-primary);
        cursor: pointer;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: background 0.15s ease, border-color 0.15s ease;
      }

      .lb-close:hover,
      .lb-arrow:hover { background: var(--bg-hover); border-color: var(--accent); }
      .lb-close { top: 20px; right: 22px; width: 42px; height: 42px; font-size: 18px; }
      .lb-arrow { top: 50%; transform: translateY(-50%); width: 46px; height: 46px; font-size: 18px; }
      .lb-prev { left: 18px; }
      .lb-next { right: 18px; }
    `;
    document.head.appendChild(style);
  }

  function cacheDom() {
    DiaryApp.dom = {
      statsSummary: document.getElementById('app-stats-summary'),
      fileInput: document.getElementById('file-input'),
      btnImport: document.getElementById('btn-import'),
      btnBackup: document.getElementById('btn-backup-db'),
      btnClearDb: document.getElementById('btn-clear-db'),
      dangerDrawer: document.getElementById('sidebar-danger-drawer'),
      navButtons: Array.from(document.querySelectorAll('.nav-btn')),
      tabPanels: Array.from(document.querySelectorAll('.tab-panel')),
      searchInput: document.getElementById('search-input'),
      btnClearSearch: document.getElementById('btn-clear-search'),
      yearFilter: document.getElementById('year-filter'),
      listCounter: document.getElementById('list-counter'),
      entryList: document.getElementById('entry-list'),
      readerPane: document.querySelector('.feed-reader-pane'),
      readerEmpty: document.getElementById('reader-empty'),
      readerContent: document.getElementById('reader-content'),
      readerDate: document.getElementById('reader-date'),
      readerWords: document.getElementById('reader-words'),
      readerTitle: document.getElementById('reader-title'),
      readerTags: document.getElementById('reader-tags'),
      readerBody: document.getElementById('reader-body'),
      readerMedia: document.getElementById('reader-media'),
      btnEdit: document.getElementById('btn-edit-entry'),
      btnPrev: document.getElementById('btn-prev-entry'),
      btnNext: document.getElementById('btn-next-entry'),
      dropOverlay: document.getElementById('drop-overlay'),
      toastContainer: document.getElementById('toast-container'),
      lightbox: document.getElementById('app-lightbox'),
      lbImg: document.getElementById('lb-img'),
      lbCaption: document.getElementById('lb-caption'),
      lbClose: document.getElementById('lb-close'),
      lbPrev: document.getElementById('lb-prev'),
      lbNext: document.getElementById('lb-next')
    };
  }

  function bindEvents() {
    const dom = DiaryApp.dom;

    dom.navButtons.forEach((btn) => {
      btn.addEventListener('click', () => DiaryApp.switchTab(btn.dataset.tab));
    });

    dom.btnImport.addEventListener('click', () => dom.fileInput.click());
    dom.fileInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files.length > 0) {
        importFiles(e.target.files);
        e.target.value = '';
      }
    });

    if (dom.btnBackup) {
      dom.btnBackup.addEventListener('click', exportBackupJson);
    }

    if (dom.btnClearDb) {
      dom.btnClearDb.addEventListener('click', async () => {
        if (DiaryApp.state.entries.length === 0) {
          DiaryApp.showToast('База уже пуста', 'success');
          return;
        }
        const answer = window.prompt(
          `ВНИМАНИЕ! Будут удалены ВСЕ записи (${DiaryApp.state.entries.length} шт.) из памяти браузера.\n` +
          `Советуем сначала нажать «💾 Бэкап».\n\n` +
          `Чтобы подтвердить, введи слово УДАЛИТЬ:`
        );
        if (!answer || answer.trim().toUpperCase() !== 'УДАЛИТЬ') {
          DiaryApp.showToast('Очистка отменена — база в безопасности', 'success');
          return;
        }

        await Storage.clear();
        DiaryApp.state.entries = [];
        DiaryApp.state.activeEntryId = null;
        if (dom.dangerDrawer) dom.dangerDrawer.open = false;
        refreshAllUI();
        DiaryApp.showToast('База очищена', 'success');
      });
    }

    dom.searchInput.addEventListener('input', (e) => {
      DiaryApp.state.searchQuery = e.target.value;
      dom.btnClearSearch.classList.toggle('hidden', !e.target.value);
      applyFilters();
      renderEntryList();
      renderReader();
    });

    dom.btnClearSearch.addEventListener('click', () => {
      DiaryApp.state.searchQuery = '';
      dom.searchInput.value = '';
      dom.btnClearSearch.classList.add('hidden');
      applyFilters();
      renderEntryList();
      renderReader();
      dom.searchInput.focus();
    });

    dom.yearFilter.addEventListener('change', (e) => {
      DiaryApp.state.selectedYear = e.target.value;
      applyFilters();
      renderEntryList();
      renderReader();
    });

    dom.entryList.addEventListener('click', (e) => {
      const card = e.target.closest('.entry-card');
      if (!card) return;
      DiaryApp.state.activeEntryId = card.dataset.id;
      renderEntryList();
      renderReader();
    });

    if (dom.btnEdit) {
      dom.btnEdit.addEventListener('click', () => {
        if (!DiaryApp.state.activeEntryId) return;
        if (typeof DiaryApp.openInEditorHandler === 'function') {
          DiaryApp.openInEditorHandler(DiaryApp.state.activeEntryId);
        } else {
          DiaryApp.showToast('Сначала подключи editor.js в index.html', 'error');
        }
      });
    }

    // Клик по любому фото (и встроенному в текст, и в нижней галерее) -> Lightbox
    dom.readerContent.addEventListener('click', (e) => {
      const trigger = e.target.closest('[data-lightbox-idx]');
      if (!trigger || trigger.classList.contains('is-broken')) return;
      openLightbox(parseInt(trigger.dataset.lightboxIdx, 10));
    });

    dom.lbClose.addEventListener('click', closeLightbox);
    dom.lightbox.addEventListener('click', (e) => {
      if (e.target === dom.lightbox) closeLightbox();
    });
    dom.lbPrev.addEventListener('click', () => {
      const len = DiaryApp.lightbox.images.length;
      DiaryApp.lightbox.index = (DiaryApp.lightbox.index - 1 + len) % len;
      updateLightboxView();
    });
    dom.lbNext.addEventListener('click', () => {
      const len = DiaryApp.lightbox.images.length;
      DiaryApp.lightbox.index = (DiaryApp.lightbox.index + 1) % len;
      updateLightboxView();
    });

    window.addEventListener('keydown', (e) => {
      if (dom.lightbox.classList.contains('hidden')) return;
      if (e.key === 'Escape') closeLightbox();
      else if (e.key === 'ArrowLeft') dom.lbPrev.click();
      else if (e.key === 'ArrowRight') dom.lbNext.click();
    });

    dom.btnPrev.addEventListener('click', () => {
      const idx = DiaryApp.state.filteredEntries.findIndex(
        (e) => e.id === DiaryApp.state.activeEntryId
      );
      if (idx > 0) {
        DiaryApp.state.activeEntryId = DiaryApp.state.filteredEntries[idx - 1].id;
        renderEntryList();
        renderReader();
        const activeCard = dom.entryList.querySelector('.entry-card.active');
        if (activeCard) activeCard.scrollIntoView({ block: 'nearest' });
      }
    });

    dom.btnNext.addEventListener('click', () => {
      const idx = DiaryApp.state.filteredEntries.findIndex(
        (e) => e.id === DiaryApp.state.activeEntryId
      );
      if (idx !== -1 && idx < DiaryApp.state.filteredEntries.length - 1) {
        DiaryApp.state.activeEntryId = DiaryApp.state.filteredEntries[idx + 1].id;
        renderEntryList();
        renderReader();
        const activeCard = dom.entryList.querySelector('.entry-card.active');
        if (activeCard) activeCard.scrollIntoView({ block: 'nearest' });
      }
    });

   let dragCounter = 0;

    function isFileDrag(e) {
      if (!e.dataTransfer || !e.dataTransfer.types) return false;
      return Array.from(e.dataTransfer.types).includes('Files');
    }

    window.addEventListener('dragenter', (e) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      dragCounter++;
      dom.dropOverlay.classList.remove('hidden');
    });

    window.addEventListener('dragover', (e) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
    });

    window.addEventListener('dragleave', (e) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      dragCounter--;
      if (dragCounter <= 0) {
        dragCounter = 0;
        dom.dropOverlay.classList.add('hidden');
      }
    });

    window.addEventListener('drop', (e) => {
      if (!isFileDrag(e)) {
        dragCounter = 0;
        dom.dropOverlay.classList.add('hidden');
        return;
      }
      e.preventDefault();
      dragCounter = 0;
      dom.dropOverlay.classList.add('hidden');
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        importFiles(e.dataTransfer.files);
      }
    });

    window.addEventListener('dragend', () => {
      dragCounter = 0;
      dom.dropOverlay.classList.add('hidden');
    });
  }

  async function init() {
    injectStage3CoreStyles();
    enhanceDomForStage3();
    cacheDom();
    bindEvents();

    await Storage.open();
    const saved = await Storage.getAll();
    DiaryApp.state.entries = sortEntriesDesc(saved.map(normalizeEntry));
    refreshAllUI();
  }

  window.DiaryApp = DiaryApp;
  document.addEventListener('DOMContentLoaded', init);
})();