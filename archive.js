/**
 * MyDiary Local — Этап 4.1: «Архив Старого» (archive.js)
 *
 * Исправлен поиск по темам: слова ищутся строго с начала слова,
 * а слова в кавычках ("сон", "сны") — строго целиком.
 */
(function () {
  'use strict';

  if (!window.DiaryApp) {
    console.error('archive.js должен подключаться ПОСЛЕ app.js');
    return;
  }

  const App = window.DiaryApp;
  const LS_SAVED_TOPICS = 'MyDiary_archiveTopics_v1';
  const LS_RESOLVED_GUNS = 'MyDiary_archiveResolvedGuns_v1';

  const MONTHS_GEN = [
    'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
    'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'
  ];

  const DEFAULT_TOPICS = [
    { label: 'Питер / Общага', query: 'питер, петербург, спб, общаг' },
    { label: 'Химия', query: 'хими' },
    { label: 'Физика', query: 'физик' },
    { label: 'Кошак / Экзюша', query: 'кошак, экзюш, экзуш, экзотерм' },
    { label: 'Дорога и поезда', query: 'поезд, вокзал, вагон, боковушк' },
    { label: 'Сны', query: '"сон", "сна", "сну", "сном", "сне", "сны", "снов", "снам", "снами", "снах", приснил, снилс, снилас, снилос, снилис, снитс, снятс' },
    { label: 'Учёба и экзамены', query: '"егэ", сесси, экзамен, коллоквиум, зачёт, зачет' }
  ];

  // =========================================================================
  // Локальное состояние вкладки
  // =========================================================================
  const now = new Date();
  const uiState = {
    month: now.getMonth() + 1,
    day: now.getDate(),
    randomEntryId: null,
    topicQuery: DEFAULT_TOPICS[0].query,
    gunsFilter: 'active', // 'active' | 'all' | 'resolved'
    gunsLimit: 20
  };

  let cachedEntries = [];
  let cachedAsc = [];

  // =========================================================================
  // Работа с localStorage
  // =========================================================================
  function lsReadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function lsWriteJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (e) {}
  }

  function getCustomTopics() {
    return lsReadJson(LS_SAVED_TOPICS, []);
  }

  function getResolvedGuns() {
    return new Set(lsReadJson(LS_RESOLVED_GUNS, []));
  }

  function toggleResolvedGun(gunKey) {
    const set = getResolvedGuns();
    if (set.has(gunKey)) set.delete(gunKey);
    else set.add(gunKey);
    lsWriteJson(LS_RESOLVED_GUNS, Array.from(set));
  }

  // =========================================================================
  // Вспомогательные функции дат и текста
  // =========================================================================
  function parseDateParts(dateStr) {
    const [y, m, d] = dateStr.split('/').map((n) => parseInt(n, 10));
    return { y, m, d };
  }

  function toUtcMs(dateStr) {
    const { y, m, d } = parseDateParts(dateStr);
    return Date.UTC(y, m - 1, d);
  }

  function daysBetween(dateStrA, dateStrB) {
    return Math.round((toUtcMs(dateStrB) - toUtcMs(dateStrA)) / 86400000);
  }

  function calendarDayDistance(m1, d1, m2, d2) {
    const refA = Date.UTC(2024, m1 - 1, d1);
    const refB = Date.UTC(2024, m2 - 1, d2);
    const raw = Math.abs(Math.round((refB - refA) / 86400000));
    return Math.min(raw, 366 - raw);
  }

  function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function getEntryFullText(entry) {
    const titlePart = entry.title && entry.title !== 'Без заголовка' ? entry.title : '';
    return titlePart + '\n' + (entry.body || '');
  }

  /**
   * Строит умный RegExp для поиска тем:
   * - слово без кавычек -> ищет с начала слова (хими -> химия, химию, но не алхимия)
   * - "слово" в кавычках -> ищет строго целиком ("сны" -> только сны, без «интересные»)
   */
  function buildTopicRegex(rawQuery) {
    const terms = (rawQuery || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (terms.length === 0) return null;

    const parts = [];
    for (const term of terms) {
      const exact = term.match(/^["«](.+)["»]$/);
      if (exact) {
        const inner = exact[1].trim();
        if (inner) {
          parts.push(`(?<![а-яёa-z0-9])${escapeRegExp(inner)}(?![а-яёa-z0-9])`);
        }
      } else {
        parts.push(`(?<![а-яёa-z0-9])${escapeRegExp(term)}`);
      }
    }

    if (parts.length === 0) return null;
    return new RegExp(parts.join('|'), 'gi');
  }

  function makeSnippet(text, regex, radius = 95) {
    const clean = (text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return '';

    regex.lastIndex = 0;
    const match = regex.exec(clean);
    if (!match) {
      const cut = clean.slice(0, radius * 2);
      return App.utils.escapeHtml(cut) + (clean.length > radius * 2 ? '…' : '');
    }

    let start = Math.max(0, match.index - radius);
    if (start > 0) {
      const spaceIdx = clean.indexOf(' ', start);
      if (spaceIdx !== -1 && spaceIdx < match.index) {
        start = spaceIdx + 1;
      }
    }

    let end = Math.min(clean.length, match.index + match[0].length + radius);
    if (end < clean.length) {
      const lastSpace = clean.lastIndexOf(' ', end);
      if (lastSpace > match.index + match[0].length) {
        end = lastSpace;
      }
    }

    const slice = clean.slice(start, end);
    const prefix = start > 0 ? '…' : '';
    const suffix = end < clean.length ? '…' : '';

    const flags = regex.flags.includes('g') ? regex.flags : regex.flags + 'g';
    const localRx = new RegExp(regex.source, flags);
    let out = '';
    let lastIdx = 0;
    let m;
    while ((m = localRx.exec(slice)) !== null) {
      if (m[0].length === 0) {
        localRx.lastIndex++;
        continue;
      }
      out += App.utils.escapeHtml(slice.slice(lastIdx, m.index));
      out += `<mark class="search-highlight">${App.utils.escapeHtml(m[0])}</mark>`;
      lastIdx = m.index + m[0].length;
    }
    out += App.utils.escapeHtml(slice.slice(lastIdx));

    return prefix + out + suffix;
  }

  function renderMiniThumb(entry) {
    if (!entry.media || entry.media.length === 0) return '';
    const first = entry.media[0];
    const safeSrc = App.utils.escapeHtml(first.src);
    if (first.type === 'video') {
      return `
        <div class="ar-thumb is-video">
          <video src="${safeSrc}" muted preload="metadata"></video>
          <span class="ar-thumb-play">▶</span>
        </div>
      `;
    }
    return `
      <div class="ar-thumb">
        <img src="${safeSrc}" alt="" loading="lazy" onerror="this.parentElement.style.display='none'">
      </div>
    `;
  }

  function getYearsAgoLabel(entryYear) {
    const curYear = new Date().getFullYear();
    const diff = curYear - parseInt(entryYear, 10);
    if (diff <= 0) return 'Этот год';
    return `${diff} ${App.utils.pluralize(diff, 'год', 'года', 'лет')} назад`;
  }

  // =========================================================================
  // 1. МАШИНА ВРЕМЕНИ («В этот день» + «Случайная запись»)
  // =========================================================================
  function renderOnThisDayHtml() {
    const m = uiState.month;
    const d = uiState.day;
    const targetMd = `${String(m).padStart(2, '0')}/${String(d).padStart(2, '0')}`;

    const exact = cachedEntries.filter((e) => e.date.slice(5) === targetMd);
    let nearby = [];
    if (exact.length === 0) {
      nearby = cachedEntries
        .map((e) => {
          const p = parseDateParts(e.date);
          return { entry: e, dist: calendarDayDistance(m, d, p.m, p.d) };
        })
        .filter((x) => x.dist > 0 && x.dist <= 5)
        .sort((a, b) => a.dist - b.dist || b.entry.date.localeCompare(a.entry.date))
        .slice(0, 6);
    }

    const monthOpts = MONTHS_GEN.map((name, idx) =>
      `<option value="${idx + 1}" ${idx + 1 === m ? 'selected' : ''}>${name}</option>`
    ).join('');

    const daysInMonth = new Date(2024, m, 0).getDate();
    const safeDay = Math.min(d, daysInMonth);
    uiState.day = safeDay;

    let dayOpts = '';
    for (let i = 1; i <= daysInMonth; i++) {
      dayOpts += `<option value="${i}" ${i === safeDay ? 'selected' : ''}>${i}</option>`;
    }

    let listHtml = '';
    if (exact.length > 0) {
      listHtml = `
        <div class="ar-otd-grid">
          ${exact.map((e) => renderMemoryCardHtml(e, getYearsAgoLabel(e.year))).join('')}
        </div>
      `;
    } else if (nearby.length > 0) {
      listHtml = `
        <div class="ar-nearby-note">
          Ровно ${safeDay} ${MONTHS_GEN[m - 1]} записей не было, но вот что происходило рядом (±5 дней):
        </div>
        <div class="ar-otd-grid">
          ${nearby.map(({ entry, dist }) =>
            renderMemoryCardHtml(entry, `${dist} ${App.utils.pluralize(dist, 'день', 'дня', 'дней')} рядом`)
          ).join('')}
        </div>
      `;
    } else {
      listHtml = `
        <div class="ar-empty-box">
          Вокруг ${safeDay} ${MONTHS_GEN[m - 1]} в архиве пока тихо — выбери другую дату или крутани случайную запись.
        </div>
      `;
    }

    let randomHtml = '';
    if (uiState.randomEntryId) {
      const randEntry = App.getEntryById(uiState.randomEntryId);
      if (randEntry) {
        randomHtml = `
          <div class="ar-random-box">
            <div class="ar-random-head">
              <span>🎲 Случайное воспоминание из архива</span>
              <button type="button" class="ar-link-muted" id="ar-close-random">Скрыть</button>
            </div>
            ${renderMemoryCardHtml(randEntry, getYearsAgoLabel(randEntry.year), true)}
          </div>
        `;
      }
    }

    return `
      <div class="ar-card">
        <div class="ar-card-head">
          <div>
            <h3>🕰️ В этот день: ${safeDay} ${MONTHS_GEN[m - 1]}</h3>
            <p class="ar-sub">Машина времени по твоим годам. Можно переключить на любую дату или вытянуть случайный день.</p>
          </div>
          <div class="ar-otd-controls">
            <select id="ar-day-select" class="select-control ar-sm-select" aria-label="День">${dayOpts}</select>
            <select id="ar-month-select" class="select-control ar-sm-select" aria-label="Месяц">${monthOpts}</select>
            <button type="button" id="ar-btn-today" class="btn btn-secondary btn-sm">Сегодня</button>
            <button type="button" id="ar-btn-random" class="btn btn-primary btn-sm">🎲 Случайная</button>
          </div>
        </div>
        ${randomHtml}
        ${listHtml}
      </div>
    `;
  }

  function renderMemoryCardHtml(entry, badgeText, isWide = false) {
    const preview = (entry.body || '').replace(/\s+/g, ' ').trim();
    const snippet = preview.length > 220 ? preview.slice(0, 220) + '…' : preview;
    const wordsLabel = `${App.utils.formatNumber(entry.wordCount)} ${App.utils.pluralize(entry.wordCount, 'слово', 'слова', 'слов')}`;

    return `
      <div class="ar-mem-card ${isWide ? 'is-wide' : ''}" data-open-entry="${App.utils.escapeHtml(entry.id)}">
        <div class="ar-mem-body">
          <div class="ar-mem-top">
            <span class="ar-mem-date">${App.utils.formatDateLong(entry.date)}</span>
            <span class="ar-badge">${App.utils.escapeHtml(badgeText)}</span>
            <span class="ar-mem-words">${wordsLabel}</span>
          </div>
          <div class="ar-mem-title">${App.utils.escapeHtml(entry.title)}</div>
          <p class="ar-mem-snippet">${App.utils.escapeHtml(snippet || 'Только заголовок или вложения.')}</p>
        </div>
        ${renderMiniThumb(entry)}
      </div>
    `;
  }

  // =========================================================================
  // 2. ХРОНОЛОГИЯ ЛЮДЕЙ И ТЕМ (Таймлайн упоминаний)
  // =========================================================================
  function renderTimelineHtml() {
    const customTopics = getCustomTopics();
    const allTopics = [...DEFAULT_TOPICS, ...customTopics];

    const chipsHtml = allTopics.map((t, idx) => {
      const isCustom = idx >= DEFAULT_TOPICS.length;
      const customIdx = idx - DEFAULT_TOPICS.length;
      const active = uiState.topicQuery.trim().toLowerCase() === t.query.trim().toLowerCase();
      return `
        <span class="ar-topic-pill ${active ? 'active' : ''}">
          <button type="button" class="ar-topic-btn" data-topic-query="${App.utils.escapeHtml(t.query)}">
            ${App.utils.escapeHtml(t.label)}
          </button>
          ${isCustom ? `<button type="button" class="ar-topic-del" data-del-topic="${customIdx}" title="Удалить сохранённую тему">×</button>` : ''}
        </span>
      `;
    }).join('');

    const raw = uiState.topicQuery.trim();
    const regex = buildTopicRegex(raw);

    let resultHtml = '<div class="ar-empty-box">Введи имя человека, место или тему (несколько форм через запятую; в "кавычках" — точное слово).</div>';

    if (regex) {
      const matches = [];
      let totalMentions = 0;
      const byYear = new Map();

      for (const e of cachedEntries) {
        const full = getEntryFullText(e);
        const found = full.match(regex);
        if (found && found.length > 0) {
          totalMentions += found.length;
          matches.push({ entry: e, count: found.length });
          byYear.set(e.year, (byYear.get(e.year) || 0) + 1);
        }
      }

      if (matches.length === 0) {
        resultHtml = `<div class="ar-empty-box">По запросу «${App.utils.escapeHtml(raw)}» пока ничего не нашлось.</div>`;
      } else {
        const first = matches[matches.length - 1].entry;
        const last = matches[0].entry;
        let peakYear = '';
        let peakVal = 0;
        byYear.forEach((cnt, y) => {
          if (cnt > peakVal) { peakVal = cnt; peakYear = y; }
        });

        const groups = [];
        let curYear = null;
        for (const item of matches) {
          if (item.entry.year !== curYear) {
            curYear = item.entry.year;
            groups.push({ year: curYear, items: [] });
          }
          groups[groups.length - 1].items.push(item);
        }

        const groupsHtml = groups.map((g) => `
          <div class="ar-tl-year-group">
            <div class="ar-tl-year-head">
              <span class="ar-tl-year-pill">${g.year}</span>
              <span class="ar-tl-year-cnt">${g.items.length} ${App.utils.pluralize(g.items.length, 'запись', 'записи', 'записей')}</span>
            </div>
            <div class="ar-tl-items">
              ${g.items.map(({ entry, count }) => {
                const snippetHtml = makeSnippet(entry.body || entry.title, regex, 90);
                return `
                  <div class="ar-tl-item" data-open-entry="${App.utils.escapeHtml(entry.id)}">
                    <div class="ar-tl-dot"></div>
                    <div class="ar-tl-content">
                      <div class="ar-tl-top">
                        <span class="ar-mem-date">${App.utils.formatDateShort(entry.date)}</span>
                        <span class="ar-tl-title">${App.utils.escapeHtml(entry.title)}</span>
                        <span class="ar-tl-hits">${count}×</span>
                      </div>
                      <p class="ar-mem-snippet">${snippetHtml}</p>
                    </div>
                    ${renderMiniThumb(entry)}
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        `).join('');

        resultHtml = `
          <div class="ar-tl-summary">
            <span>Найдено в <strong>${matches.length}</strong> ${App.utils.pluralize(matches.length, 'записи', 'записях', 'записях')} (${App.utils.formatNumber(totalMentions)} упом.)</span>
            <span>Первое: <strong>${App.utils.formatDateShort(first.date)}</strong></span>
            <span>Последнее: <strong>${App.utils.formatDateShort(last.date)}</strong></span>
            <span>Пик: <strong>${peakYear}</strong> (${peakVal} зап.)</span>
          </div>
          <div class="ar-tl-scroll">${groupsHtml}</div>
        `;
      }
    }

    return `
      <div class="ar-card">
        <div class="ar-card-head">
          <div>
            <h3>🧵 Хронология людей и тем</h3>
            <p class="ar-sub">Поиск идёт с начала слова (а в <code>"кавычках"</code> — строго слово целиком). Синонимы пиши через запятую.</p>
          </div>
          <button type="button" id="ar-btn-save-topic" class="btn btn-secondary btn-sm" title="Сохранить текущий запрос как кнопку">
            + Закрепить тему
          </button>
        </div>

        <div class="ar-topic-controls">
          <input
            type="text"
            id="ar-topic-input"
            class="input-control"
            value="${App.utils.escapeHtml(uiState.topicQuery)}"
            placeholder="Например: Лёва, Лев или &quot;сон&quot;, приснилось..."
            autocomplete="off"
          >
          <div class="ar-chip-row">${chipsHtml}</div>
        </div>

        <div id="ar-timeline-output">${resultHtml}</div>
      </div>
    `;
  }

  // =========================================================================
  // 3. «НЕВЫСТРЕЛИВШИЕ РУЖЬЯ» (Забытые обещания и крючки)
  // =========================================================================
  const GUN_PATTERNS = [
    {
      label: 'Обещал рассказать позже',
      rx: /(?:расскажу|напишу|опишу|объясню|допишу|поделюсь)\s+(?:завтра|потом|позже|в\s+следующий\s+раз|как-?нибудь|на\s+днях|в\s+(?:понедельник|вторник|среду|четверг|пятницу|субботу|воскресенье))/i
    },
    {
      label: 'Отложено на завтра / потом',
      rx: /(?:потом|позже|завтра)\s+(?:расскажу|напишу|допишу|вс[её]\s+объясню|длинн[а-яё]+|вернусь)/i
    },
    {
      label: 'Обещание вернуться',
      rx: /(?:вернусь|зайду|увидимся|до\s+связи)\s+(?:завтра|в\s+(?:понедельник|вторник|среду|четверг|пятницу|субботу|воскресенье)|через\s+\d|позже)/i
    },
    {
      label: 'Прощание «до завтра»',
      rx: /(?<![а-яё])до\s+завтра(?![а-яё])/i
    },
    {
      label: 'Зарубка на будущее',
      rx: /(?:надо\s+не\s+забыть|не\s+забыть\s+бы|проверим\s+через|посмотрим\s+через|интересно,?\s+что\s+будет\s+через)/i
    }
  ];

  function scanUnfiredGuns() {
    const guns = [];

    for (let i = 0; i < cachedAsc.length; i++) {
      const entry = cachedAsc[i];
      const text = entry.body || '';
      if (!text) continue;

      let matched = null;
      for (const pat of GUN_PATTERNS) {
        const m = pat.rx.exec(text);
        if (m) {
          matched = { label: pat.label, rx: pat.rx, phrase: m[0] };
          break;
        }
      }

      if (!matched) continue;

      const nextEntry = i + 1 < cachedAsc.length ? cachedAsc[i + 1] : null;
      const gapDays = nextEntry ? daysBetween(entry.date, nextEntry.date) : null;

      guns.push({
        key: entry.id,
        entry,
        nextEntry,
        gapDays,
        label: matched.label,
        rx: matched.rx
      });
    }

    return guns.reverse();
  }

  function renderGunsHtml() {
    const allGuns = scanUnfiredGuns();
    const resolvedSet = getResolvedGuns();

    const activeCount = allGuns.filter((g) => !resolvedSet.has(g.key)).length;
    const resolvedCount = allGuns.length - activeCount;

    const filtered = allGuns.filter((g) => {
      const isRes = resolvedSet.has(g.key);
      if (uiState.gunsFilter === 'active') return !isRes;
      if (uiState.gunsFilter === 'resolved') return isRes;
      return true;
    });

    const visible = filtered.slice(0, uiState.gunsLimit);

    let listHtml = '';
    if (allGuns.length === 0) {
      listHtml = '<div class="ar-empty-box">В дневнике не нашлось фраз вроде «расскажу позже» или «вернусь в среду».</div>';
    } else if (visible.length === 0) {
      listHtml = '<div class="ar-empty-box">В этом фильтре пусто — все «ружья» разобраны!</div>';
    } else {
      listHtml = `
        <div class="ar-guns-list">
          ${visible.map((g) => {
            const isResolved = resolvedSet.has(g.key);
            const snippetHtml = makeSnippet(g.entry.body, g.rx, 85);

            let gapBadge = '<span class="ar-gap-badge is-last">Последняя запись</span>';
            if (g.gapDays !== null) {
              if (g.gapDays <= 2) {
                gapBadge = `<span class="ar-gap-badge is-fast">След. через ${g.gapDays} дн.</span>`;
              } else if (g.gapDays >= 7) {
                gapBadge = `<span class="ar-gap-badge is-slow">Пропал на ${g.gapDays} дн.</span>`;
              } else {
                gapBadge = `<span class="ar-gap-badge">Через ${g.gapDays} дн.</span>`;
              }
            }

            return `
              <div class="ar-gun-row ${isResolved ? 'is-resolved' : ''}">
                <div class="ar-gun-main">
                  <div class="ar-gun-top">
                    <span class="ar-mem-date">${App.utils.formatDateShort(g.entry.date)}</span>
                    <span class="ar-gun-type">${App.utils.escapeHtml(g.label)}</span>
                    ${gapBadge}
                  </div>
                  <div class="ar-gun-title">${App.utils.escapeHtml(g.entry.title)}</div>
                  <p class="ar-mem-snippet">${snippetHtml}</p>
                </div>

                <div class="ar-gun-actions">
                  <button type="button" class="btn btn-secondary btn-sm" data-open-entry="${App.utils.escapeHtml(g.entry.id)}">
                    Открыть
                  </button>
                  ${g.nextEntry ? `
                    <button
                      type="button"
                      class="btn btn-secondary btn-sm"
                      data-open-entry="${App.utils.escapeHtml(g.nextEntry.id)}"
                      title="Перейти к следующей записи (${App.utils.formatDateShort(g.nextEntry.date)}) и проверить, выполнил ли обещание"
                    >
                      Что было дальше →
                    </button>
                  ` : ''}
                  <button
                    type="button"
                    class="btn btn-secondary btn-sm ar-gun-check ${isResolved ? 'is-checked' : ''}"
                    data-toggle-gun="${App.utils.escapeHtml(g.key)}"
                    title="${isResolved ? 'Вернуть в активные' : 'Отметить как проверенное / закрытое'}"
                  >
                    ${isResolved ? '✓ Закрыто' : '✓'}
                  </button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
        ${filtered.length > uiState.gunsLimit ? `
          <div class="ar-more-wrap">
            <button type="button" id="ar-guns-more" class="btn btn-secondary btn-sm">
              Показать ещё (осталось ${filtered.length - uiState.gunsLimit})
            </button>
          </div>
        ` : ''}
      `;
    }

    return `
      <div class="ar-card">
        <div class="ar-card-head">
          <div>
            <h3>🔫 Невыстрелившие ружья</h3>
            <p class="ar-sub">Места, где ты обещал «рассказать позже», «вернуться завтра» или что-то не забыть. Проверь, чем закончилось!</p>
          </div>
          <div class="st-seg">
            <button type="button" class="st-seg-btn ${uiState.gunsFilter === 'active' ? 'active' : ''}" data-guns-filter="active">Активные (${activeCount})</button>
            <button type="button" class="st-seg-btn ${uiState.gunsFilter === 'resolved' ? 'active' : ''}" data-guns-filter="resolved">Закрытые (${resolvedCount})</button>
            <button type="button" class="st-seg-btn ${uiState.gunsFilter === 'all' ? 'active' : ''}" data-guns-filter="all">Все (${allGuns.length})</button>
          </div>
        </div>
        ${listHtml}
      </div>
    `;
  }

  // =========================================================================
  // Главный рендер вкладки «Архив Старого»
  // =========================================================================
  function renderArchiveTab(container, entries) {
    injectArchiveStylesOnce();

    if (!entries || entries.length === 0) {
      container.innerHTML = `
        <div class="placeholder-card">
          <div class="empty-icon">🗂️</div>
          <h2>Архив Старого пока пуст</h2>
          <p>Загрузи <code>.txt</code> из MyDiary или создай первую запись — и машина времени заработает.</p>
        </div>
      `;
      return;
    }

    cachedEntries = entries;
    cachedAsc = [...entries].sort((a, b) => a.date.localeCompare(b.date));

    container.innerHTML = `
      <div class="ar-page">
        <div id="ar-slot-otd">${renderOnThisDayHtml()}</div>
        <div id="ar-slot-timeline">${renderTimelineHtml()}</div>
        <div id="ar-slot-guns">${renderGunsHtml()}</div>
      </div>
    `;

    bindArchiveEvents(container);
  }

  function bindArchiveEvents(container) {
    if (container.dataset.archiveBound === '1') return;
    container.dataset.archiveBound = '1';

    container.addEventListener('click', (e) => {
      if (cachedEntries.length === 0) return;

      const delTopic = e.target.closest('[data-del-topic]');
      if (delTopic) {
        const idx = parseInt(delTopic.dataset.delTopic, 10);
        const list = getCustomTopics();
        list.splice(idx, 1);
        lsWriteJson(LS_SAVED_TOPICS, list);
        const slot = container.querySelector('#ar-slot-timeline');
        if (slot) slot.innerHTML = renderTimelineHtml();
        return;
      }

      const openBtn = e.target.closest('[data-open-entry]');
      if (openBtn && openBtn.dataset.openEntry) {
        App.openEntry(openBtn.dataset.openEntry);
        return;
      }

      if (e.target.closest('#ar-btn-today')) {
        const d = new Date();
        uiState.month = d.getMonth() + 1;
        uiState.day = d.getDate();
        const slot = container.querySelector('#ar-slot-otd');
        if (slot) slot.innerHTML = renderOnThisDayHtml();
        return;
      }

      if (e.target.closest('#ar-btn-random')) {
        const pool = cachedEntries.length > 1
          ? cachedEntries.filter((x) => x.id !== uiState.randomEntryId)
          : cachedEntries;
        const pick = pool[Math.floor(Math.random() * pool.length)];
        uiState.randomEntryId = pick ? pick.id : null;
        const slot = container.querySelector('#ar-slot-otd');
        if (slot) slot.innerHTML = renderOnThisDayHtml();
        return;
      }

      if (e.target.closest('#ar-close-random')) {
        uiState.randomEntryId = null;
        const slot = container.querySelector('#ar-slot-otd');
        if (slot) slot.innerHTML = renderOnThisDayHtml();
        return;
      }

      const topicBtn = e.target.closest('[data-topic-query]');
      if (topicBtn) {
        uiState.topicQuery = topicBtn.dataset.topicQuery;
        const slot = container.querySelector('#ar-slot-timeline');
        if (slot) slot.innerHTML = renderTimelineHtml();
        return;
      }

      if (e.target.closest('#ar-btn-save-topic')) {
        const q = uiState.topicQuery.trim();
        if (!q) {
          App.showToast('Сначала введи слово или имя в поле ниже', 'error');
          return;
        }
        const label = window.prompt('Как назвать эту кнопку темы?', q.split(',')[0].replace(/["«»]/g, '').trim());
        if (!label || !label.trim()) return;
        const list = getCustomTopics();
        list.push({ label: label.trim(), query: q });
        lsWriteJson(LS_SAVED_TOPICS, list);
        const slot = container.querySelector('#ar-slot-timeline');
        if (slot) slot.innerHTML = renderTimelineHtml();
        App.showToast(`Тема «${label.trim()}» закреплена`, 'success');
        return;
      }

      const gunFilterBtn = e.target.closest('[data-guns-filter]');
      if (gunFilterBtn) {
        uiState.gunsFilter = gunFilterBtn.dataset.gunsFilter;
        uiState.gunsLimit = 20;
        const slot = container.querySelector('#ar-slot-guns');
        if (slot) slot.innerHTML = renderGunsHtml();
        return;
      }

      const toggleGunBtn = e.target.closest('[data-toggle-gun]');
      if (toggleGunBtn) {
        toggleResolvedGun(toggleGunBtn.dataset.toggleGun);
        const slot = container.querySelector('#ar-slot-guns');
        if (slot) slot.innerHTML = renderGunsHtml();
        return;
      }

      if (e.target.closest('#ar-guns-more')) {
        uiState.gunsLimit += 25;
        const slot = container.querySelector('#ar-slot-guns');
        if (slot) slot.innerHTML = renderGunsHtml();
      }
    });

    container.addEventListener('change', (e) => {
      if (e.target.id === 'ar-day-select') {
        uiState.day = parseInt(e.target.value, 10);
        const slot = container.querySelector('#ar-slot-otd');
        if (slot) slot.innerHTML = renderOnThisDayHtml();
      } else if (e.target.id === 'ar-month-select') {
        uiState.month = parseInt(e.target.value, 10);
        const slot = container.querySelector('#ar-slot-otd');
        if (slot) slot.innerHTML = renderOnThisDayHtml();
      }
    });

    container.addEventListener('input', (e) => {
      if (e.target.id !== 'ar-topic-input') return;
      uiState.topicQuery = e.target.value;

      const temp = document.createElement('div');
      temp.innerHTML = renderTimelineHtml();
      const newOut = temp.querySelector('#ar-timeline-output');
      const oldOut = container.querySelector('#ar-timeline-output');
      if (newOut && oldOut) oldOut.innerHTML = newOut.innerHTML;

      container.querySelectorAll('.ar-topic-pill').forEach((pill) => {
        const btn = pill.querySelector('.ar-topic-btn');
        if (btn) {
          pill.classList.toggle(
            'active',
            btn.dataset.topicQuery.trim().toLowerCase() === uiState.topicQuery.trim().toLowerCase()
          );
        }
      });
    });
  }

  // =========================================================================
  // CSS модуля
  // =========================================================================
  function injectArchiveStylesOnce() {
    if (document.getElementById('archive-module-css')) return;
    const style = document.createElement('style');
    style.id = 'archive-module-css';
    style.textContent = `
      .ar-page {
        max-width: 1100px;
        width: 100%;
        margin: 0 auto;
        padding: 24px 28px 72px;
        display: flex;
        flex-direction: column;
        gap: 20px;
      }

      .ar-card {
        background: var(--bg-surface);
        border: 1px solid var(--border-subtle);
        border-radius: var(--radius-lg);
        padding: 20px 22px;
      }

      .ar-card-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 12px;
        margin-bottom: 16px;
      }

      .ar-card-head h3 { margin: 0 0 3px; font-size: 17px; font-weight: 600; }
      .ar-sub { margin: 0; font-size: 13px; color: var(--text-secondary); }
      .ar-sub code { font-family: var(--font-mono); color: var(--accent); background: var(--bg-elevated); padding: 1px 5px; border-radius: 4px; }

      .ar-empty-box {
        padding: 22px 16px;
        text-align: center;
        border-radius: var(--radius-md);
        border: 1px dashed var(--border-strong);
        color: var(--text-muted);
        font-size: 13.5px;
      }

      .ar-otd-controls { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
      .ar-sm-select { width: auto; padding: 6px 10px; font-size: 13px; }
      .ar-nearby-note { font-size: 13px; color: var(--text-secondary); margin-bottom: 12px; }

      .ar-otd-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
        gap: 12px;
      }

      .ar-random-box {
        margin-bottom: 16px;
        padding: 12px;
        border-radius: var(--radius-md);
        background: var(--accent-soft);
        border: 1px solid rgba(108, 158, 248, 0.35);
      }

      .ar-random-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 10px;
        font-size: 13px;
        font-weight: 600;
        color: var(--accent);
      }

      .ar-link-muted {
        border: none;
        background: transparent;
        color: var(--text-secondary);
        font-family: inherit;
        font-size: 12px;
        cursor: pointer;
      }

      .ar-link-muted:hover { color: var(--text-primary); }

      .ar-mem-card {
        display: flex;
        gap: 12px;
        padding: 14px;
        border-radius: var(--radius-md);
        background: var(--bg-elevated);
        border: 1px solid var(--border-subtle);
        cursor: pointer;
        transition: border-color 0.15s ease, transform 0.14s ease;
      }

      .ar-mem-card:hover { border-color: var(--accent); transform: translateY(-1px); }

      .ar-mem-body {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 5px;
      }

      .ar-mem-top { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
      .ar-mem-date { font-size: 12.5px; font-weight: 600; color: var(--accent); font-variant-numeric: tabular-nums; }
      .ar-badge { font-size: 11px; padding: 1px 7px; border-radius: 99px; background: var(--accent-soft); color: var(--accent); }
      .ar-mem-words { font-size: 11.5px; color: var(--text-muted); margin-left: auto; }
      .ar-mem-title { font-size: 14.5px; font-weight: 600; color: var(--text-primary); }
      .ar-mem-snippet { margin: 0; font-size: 13px; line-height: 1.5; color: var(--text-secondary); word-break: break-word; }

      .ar-thumb {
        position: relative;
        width: 68px;
        height: 68px;
        border-radius: 7px;
        overflow: hidden;
        flex-shrink: 0;
        background: var(--bg-app);
        border: 1px solid var(--border-subtle);
        align-self: center;
      }

      .ar-thumb img,
      .ar-thumb video { width: 100%; height: 100%; object-fit: cover; display: block; }

      .ar-thumb-play {
        position: absolute;
        left: 5px;
        bottom: 4px;
        font-size: 10px;
        padding: 2px 4px;
        border-radius: 4px;
        background: rgba(0, 0, 0, 0.72);
        color: #fff;
      }

      .ar-topic-controls { display: flex; flex-direction: column; gap: 10px; margin-bottom: 16px; }
      .ar-chip-row { display: flex; flex-wrap: wrap; gap: 6px; }

      .ar-topic-pill {
        display: inline-flex;
        align-items: center;
        border-radius: 99px;
        border: 1px solid var(--border-subtle);
        background: var(--bg-elevated);
        overflow: hidden;
        transition: border-color 0.14s ease, background 0.14s ease;
      }

      .ar-topic-pill:hover { border-color: var(--border-strong); }
      .ar-topic-pill.active { background: var(--accent-soft); border-color: var(--accent); }

      .ar-topic-btn {
        border: none;
        background: transparent;
        color: var(--text-secondary);
        font-family: inherit;
        font-size: 12.5px;
        padding: 5px 11px;
        cursor: pointer;
      }

      .ar-topic-pill.active .ar-topic-btn { color: var(--accent); }
      .ar-topic-btn:hover { color: var(--text-primary); }

      .ar-topic-del {
        border: none;
        background: transparent;
        color: var(--text-muted);
        padding: 4px 8px 4px 2px;
        font-size: 14px;
        line-height: 1;
        cursor: pointer;
      }

      .ar-topic-del:hover { color: var(--danger); }

      .ar-tl-summary {
        display: flex;
        flex-wrap: wrap;
        gap: 16px;
        padding: 10px 14px;
        border-radius: var(--radius-sm);
        background: var(--bg-elevated);
        border: 1px solid var(--border-subtle);
        font-size: 13px;
        color: var(--text-secondary);
        margin-bottom: 16px;
      }

      .ar-tl-summary strong { color: var(--text-primary); }

      .ar-tl-scroll {
        max-height: 480px;
        overflow-y: auto;
        padding-right: 6px;
        display: flex;
        flex-direction: column;
        gap: 18px;
      }

      .ar-tl-year-head { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; }
      .ar-tl-year-pill { font-size: 13px; font-weight: 700; padding: 2px 10px; border-radius: 99px; background: var(--accent); color: #0e121a; }
      .ar-tl-year-cnt { font-size: 12px; color: var(--text-muted); }

      .ar-tl-items {
        position: relative;
        margin-left: 12px;
        padding-left: 18px;
        border-left: 2px solid var(--border-subtle);
        display: flex;
        flex-direction: column;
        gap: 10px;
      }

      .ar-tl-item {
        position: relative;
        display: flex;
        gap: 12px;
        padding: 11px 14px;
        border-radius: var(--radius-sm);
        background: var(--bg-elevated);
        border: 1px solid var(--border-subtle);
        cursor: pointer;
        transition: border-color 0.14s ease, background 0.14s ease;
      }

      .ar-tl-item:hover { border-color: var(--accent); background: var(--bg-hover); }

      .ar-tl-dot {
        position: absolute;
        left: -24px;
        top: 16px;
        width: 10px;
        height: 10px;
        border-radius: 50%;
        background: var(--accent);
        border: 2px solid var(--bg-surface);
      }

      .ar-tl-content { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
      .ar-tl-top { display: flex; align-items: center; gap: 8px; }
      .ar-tl-title { font-size: 13.5px; font-weight: 600; color: var(--text-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .ar-tl-hits { margin-left: auto; font-size: 11.5px; color: var(--accent); background: var(--accent-soft); padding: 1px 7px; border-radius: 99px; flex-shrink: 0; }

      .ar-guns-list { display: flex; flex-direction: column; gap: 10px; }

      .ar-gun-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        padding: 14px 16px;
        border-radius: var(--radius-md);
        background: var(--bg-elevated);
        border: 1px solid var(--border-subtle);
        transition: border-color 0.14s ease;
      }

      .ar-gun-row:hover { border-color: var(--border-strong); }
      .ar-gun-row.is-resolved { opacity: 0.58; }

      .ar-gun-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
      .ar-gun-top { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
      .ar-gun-type { font-size: 11.5px; color: var(--text-secondary); background: var(--bg-surface); border: 1px solid var(--border-subtle); padding: 1px 8px; border-radius: 99px; }
      .ar-gap-badge { font-size: 11.5px; padding: 1px 8px; border-radius: 99px; background: var(--bg-surface); color: var(--text-muted); }
      .ar-gap-badge.is-fast { background: rgba(126, 198, 153, 0.15); color: var(--success); }
      .ar-gap-badge.is-slow { background: var(--danger-soft); color: var(--danger); }
      .ar-gun-title { font-size: 14px; font-weight: 600; color: var(--text-primary); }
      .ar-gun-actions { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
      .ar-gun-check.is-checked { border-color: var(--success); color: var(--success); }
      .ar-more-wrap { margin-top: 14px; text-align: center; }

      @media (max-width: 820px) {
        .ar-page { padding: 16px; }
        .ar-gun-row { flex-direction: column; align-items: stretch; }
        .ar-gun-actions { justify-content: flex-end; flex-wrap: wrap; }
      }
    `;
    document.head.appendChild(style);
  }

App.openArchiveOnDate = function (month, day) {
    uiState.month = parseInt(month, 10) || (new Date().getMonth() + 1);
    uiState.day = parseInt(day, 10) || (new Date().getDate());
    App.switchTab('archive');
    const panel = document.getElementById('tab-archive');
    if (panel) panel.scrollTop = 0;
  };

  App.registerTab('archive', renderArchiveTab);
})();