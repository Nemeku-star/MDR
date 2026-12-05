/**
 * MyDiary Local — Этап 5.2 (v2): Фоны разделов (GIF/видео), перестановка меню,
 * расширенный размер иконок (до 80px), замена эмодзи и полная связка с пресетами.
 */
(function () {
  'use strict';

  const LS_PLUS_CONFIG = 'MyDiary_themePlus_v1';
  const TABS_META = [
    { id: 'feed',    defaultLabel: 'Лента',         defaultIcon: '📖' },
    { id: 'stats',   defaultLabel: 'Статистика',    defaultIcon: '📊' },
    { id: 'archive', defaultLabel: 'Архив Старого', defaultIcon: '🗂️' },
    { id: 'editor',  defaultLabel: 'Новая запись',  defaultIcon: '✍️' }
  ];

  const ICON_SLOTS = [
    { id: 'nav_feed',       group: 'Боковое меню',  label: 'Вкладка «Лента»',         defaultEmoji: '📖' },
    { id: 'nav_stats',      group: 'Боковое меню',  label: 'Вкладка «Статистика»',    defaultEmoji: '📊' },
    { id: 'nav_archive',    group: 'Боковое меню',  label: 'Вкладка «Архив Старого»', defaultEmoji: '🗂️' },
    { id: 'nav_editor',     group: 'Боковое меню',  label: 'Вкладка «Новая запись»',  defaultEmoji: '✍️' },
    { id: 'brand_dot',      group: 'Верхняя панель', label: 'Точка / логотип слева',  defaultEmoji: '●' },
    { id: 'top_backup',     group: 'Верхняя панель', label: 'Кнопка «Бэкап»',         defaultEmoji: '💾' },
    { id: 'top_theme',      group: 'Верхняя панель', label: 'Кнопка персонализации',  defaultEmoji: '🎨' },
    { id: 'ar_otd',         group: 'Архив Старого',  label: 'Заголовок «В этот день»', defaultEmoji: '🕰️' },
    { id: 'ar_timeline',    group: 'Архив Старого',  label: 'Заголовок «Хронология»',  defaultEmoji: '🧵' },
    { id: 'ar_guns',        group: 'Архив Старого',  label: 'Заголовок «Ружья»',       defaultEmoji: '🔫' },
    { id: 'ed_point',       group: 'Редактор',       label: 'Кнопка «+ Пунктик»',      defaultEmoji: '📋' },
    { id: 'ed_personas',    group: 'Редактор',       label: 'Кнопка «Сценарная»',      defaultEmoji: '🎭' },
    { id: 'ed_sign',        group: 'Редактор',       label: 'Кнопка «Давай валяйся»',  defaultEmoji: '🛋️' }
  ];

  function makeDefaultBg(enabled = false) {
    return {
      enabled,
      type: 'theme',
      color: '#0b1024',
      gradColor1: '#0b1024',
      gradColor2: '#1b3b6f',
      gradAngle: 135,
      src: '',
      blur: 0,
      grayscale: 0,
      scale: 100,
      accentTint: 0,
      opacity: 100,
      vignette: 0,
      shade: 0
    };
  }

  function makeDefaultBackgroundsMap() {
    return {
      global: makeDefaultBg(true),
      feed: makeDefaultBg(false),
      stats: makeDefaultBg(false),
      archive: makeDefaultBg(false),
      editor: makeDefaultBg(false)
    };
  }

  function makeDefaultPlusConfig() {
    return {
      backgrounds: makeDefaultBackgroundsMap(),
      navOrder: ['feed', 'stats', 'archive', 'editor'],
      navLabels: {
        feed: '',
        stats: '',
        archive: '',
        editor: ''
      },
      iconSize: 20,          // 14..80 px
      icons: {},
      tabTitle: '',
      tabTitleWithSection: false,
      faviconMode: 'default',
      faviconValue: ''
    };
  }

  function normalizePlusConfig(raw) {
    const def = makeDefaultPlusConfig();
    if (!raw || typeof raw !== 'object') return def;

    const merged = Object.assign({}, def, raw);
    merged.backgrounds = {
      global: Object.assign(makeDefaultBg(true), raw.backgrounds && raw.backgrounds.global),
      feed: Object.assign(makeDefaultBg(false), raw.backgrounds && raw.backgrounds.feed),
      stats: Object.assign(makeDefaultBg(false), raw.backgrounds && raw.backgrounds.stats),
      archive: Object.assign(makeDefaultBg(false), raw.backgrounds && raw.backgrounds.archive),
      editor: Object.assign(makeDefaultBg(false), raw.backgrounds && raw.backgrounds.editor)
    };
    merged.navLabels = Object.assign({}, def.navLabels, raw.navLabels || {});
    merged.icons = Object.assign({}, raw.icons || {});

    const validIds = TABS_META.map((t) => t.id);
    const cleanedOrder = Array.isArray(raw.navOrder)
      ? raw.navOrder.filter((id) => validIds.includes(id))
      : [];
    validIds.forEach((id) => {
      if (!cleanedOrder.includes(id)) cleanedOrder.push(id);
    });
    merged.navOrder = cleanedOrder;

    return merged;
  }

  // =========================================================================
  // Хранение настроек
  // =========================================================================
  function lsRead(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function lsWrite(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
      return true;
    } catch (e) {
      return false;
    }
  }

  let plusCfg = normalizePlusConfig(lsRead(LS_PLUS_CONFIG, null));
  let saveTimer = null;
  let selectedBgScope = 'global';
  const pickedRandomByScope = {};

  function saveNow() {
    clearTimeout(saveTimer);
    if (!lsWrite(LS_PLUS_CONFIG, plusCfg)) {
      if (window.DiaryApp) {
        window.DiaryApp.showToast('Не хватило места в браузере — для тяжёлых GIF лучше класть их в папку media/', 'error');
      }
    }
  }

  function saveDebounced() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 200);
  }

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getActiveTabId() {
    if (window.DiaryApp && window.DiaryApp.state && window.DiaryApp.state.activeTab) {
      return window.DiaryApp.state.activeTab;
    }
    const active = document.querySelector('.tab-panel.active');
    return active ? active.id.replace('tab-', '') : 'feed';
  }

  // =========================================================================
  // 1. Движок фонов разделов
  // =========================================================================
  function ensureBgLayer() {
    let layer = document.getElementById('thp-bg-layer');
    if (!layer && document.body) {
      layer = document.createElement('div');
      layer.id = 'thp-bg-layer';
      layer.className = 'thp-bg-layer';
      layer.innerHTML = `
        <div class="thp-bg-media" id="thp-bg-media"></div>
        <div class="thp-bg-tint" id="thp-bg-tint"></div>
        <div class="thp-bg-vignette" id="thp-bg-vignette"></div>
        <div class="thp-bg-shade" id="thp-bg-shade"></div>
      `;
      document.body.prepend(layer);
    }
    return layer;
  }

  function resolveSourceFromMultiline(scopeKey, rawSrc, forceReroll = false) {
    const trimmed = (rawSrc || '').trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('data:')) return trimmed;

    const lines = trimmed
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (lines.length === 0) return '';
    if (lines.length === 1) return lines[0];

    const cacheKey = `${scopeKey}::${lines.join('|')}`;
    if (!forceReroll && pickedRandomByScope[cacheKey]) {
      return pickedRandomByScope[cacheKey];
    }
    const pick = lines[Math.floor(Math.random() * lines.length)];
    pickedRandomByScope[cacheKey] = pick;
    return pick;
  }

  let lastRenderedBgSignature = '';

  function applyBackgroundForCurrentTab(forceReroll = false) {
    const layer = ensureBgLayer();
    if (!layer) return;

    const tabId = getActiveTabId();
    const tabBg = plusCfg.backgrounds[tabId];
    const effectiveScope = (tabBg && tabBg.enabled) ? tabId : 'global';
    const bg = plusCfg.backgrounds[effectiveScope] || plusCfg.backgrounds.global;

    const mediaEl = document.getElementById('thp-bg-media');
    const tintEl = document.getElementById('thp-bg-tint');
    const vigEl = document.getElementById('thp-bg-vignette');
    const shadeEl = document.getElementById('thp-bg-shade');

    const scaleVal = (Number(bg.scale) || 100) / 100;
    const blurPx = Number(bg.blur) || 0;
    const grayPct = Number(bg.grayscale) || 0;
    const opVal = (Number(bg.opacity) ?? 100) / 100;

    mediaEl.style.opacity = String(opVal);
    mediaEl.style.filter = `blur(${blurPx}px) grayscale(${grayPct}%)`;
    mediaEl.style.transform = `scale(${scaleVal})`;

    const tintAlpha = ((Number(bg.accentTint) || 0) / 100) * 0.72;
    tintEl.style.background = 'var(--accent)';
    tintEl.style.opacity = String(tintAlpha);

    const vigAlpha = ((Number(bg.vignette) || 0) / 100) * 0.88;
    vigEl.style.background = vigAlpha > 0
      ? `radial-gradient(ellipse at center, transparent 32%, rgba(0, 0, 0, ${vigAlpha.toFixed(2)}) 100%)`
      : 'none';

    const shadeAlpha = (Number(bg.shade) || 0) / 100;
    shadeEl.style.background = `rgba(0, 0, 0, ${shadeAlpha.toFixed(2)})`;

    const chosenSrc = (bg.type === 'image' || bg.type === 'video')
      ? resolveSourceFromMultiline(effectiveScope, bg.src, forceReroll)
      : '';

    const signature = JSON.stringify({
      type: bg.type,
      color: bg.color,
      g1: bg.gradColor1,
      g2: bg.gradColor2,
      ga: bg.gradAngle,
      src: chosenSrc
    });

    if (signature === lastRenderedBgSignature) return;
    lastRenderedBgSignature = signature;

    mediaEl.innerHTML = '';
    mediaEl.style.background = 'transparent';
    mediaEl.style.backgroundImage = 'none';

    if (bg.type === 'theme') {
      mediaEl.style.background = 'var(--bg-app)';
    } else if (bg.type === 'accent') {
      mediaEl.style.background = 'var(--accent)';
    } else if (bg.type === 'color') {
      mediaEl.style.background = bg.color || 'var(--bg-app)';
    } else if (bg.type === 'gradient') {
      mediaEl.style.background = `linear-gradient(${bg.gradAngle || 135}deg, ${bg.gradColor1 || '#0b1024'}, ${bg.gradColor2 || '#1b3b6f'})`;
    } else if (bg.type === 'image') {
      if (chosenSrc) {
        const img = document.createElement('img');
        img.className = 'thp-bg-img';
        img.src = chosenSrc;
        img.alt = '';
        mediaEl.appendChild(img);
      } else {
        mediaEl.style.background = 'var(--bg-app)';
      }
    } else if (bg.type === 'video') {
      if (chosenSrc) {
        const vid = document.createElement('video');
        vid.className = 'thp-bg-video';
        vid.src = chosenSrc;
        vid.autoplay = true;
        vid.loop = true;
        vid.muted = true;
        vid.playsInline = true;
        mediaEl.appendChild(vid);
        vid.play().catch(() => {});
      } else {
        mediaEl.style.background = 'var(--bg-app)';
      }
    }
  }

  // =========================================================================
  // 2. Перестановка строк меню, названия вкладок и замена эмодзи
  // =========================================================================
  function buildIconInnerHtml(slotDef) {
    const custom = plusCfg.icons[slotDef.id];
    if (custom && custom.mode === 'image' && custom.value) {
      return `<img class="thp-ico-img" src="${esc(custom.value)}" alt="">`;
    }
    if (custom && custom.mode === 'emoji' && custom.value) {
      return `<span class="thp-ico-emoji">${esc(custom.value)}</span>`;
    }
    return null;
  }

  function applySidebarOrderAndLabels() {
    const nav = document.querySelector('.sidebar-nav');
    if (!nav) return;

    document.documentElement.style.setProperty('--thp-nav-ico-size', `${plusCfg.iconSize || 20}px`);

    plusCfg.navOrder.forEach((tabId) => {
      const btn = nav.querySelector(`.nav-btn[data-tab="${tabId}"]`);
      if (btn) nav.appendChild(btn);
    });

    TABS_META.forEach((meta) => {
      const btn = nav.querySelector(`.nav-btn[data-tab="${meta.id}"]`);
      if (!btn) return;

      const lbl = btn.querySelector('.nav-label');
      if (lbl) {
        lbl.textContent = (plusCfg.navLabels[meta.id] || '').trim() || meta.defaultLabel;
      }

      const ico = btn.querySelector('.nav-icon');
      if (ico) {
        const slotDef = ICON_SLOTS.find((s) => s.id === `nav_${meta.id}`);
        const customHtml = slotDef ? buildIconInnerHtml(slotDef) : null;
        if (customHtml) {
          ico.innerHTML = customHtml;
          ico.classList.add('has-thp-ico');
        } else {
          ico.textContent = meta.defaultIcon;
          ico.classList.remove('has-thp-ico');
        }
      }
    });
  }

  function stripLeadingEmojiFromElement(el) {
    const first = el.firstChild;
    if (!first || first.nodeType !== Node.TEXT_NODE) return;
    let rx = null;
    try {
      rx = new RegExp('^\\s*[\\p{Extended_Pictographic}\\u2600-\\u27BF\\uFE0F\\u200D]+\\s*', 'u');
    } catch (e) {
      rx = /^\s*[^\wа-яА-ЯёЁ\s+-]+\s*/;
    }
    first.nodeValue = first.nodeValue.replace(rx, '');
  }

  function applyInlineIconToElement(el, slotId, isPureIcon = false) {
    if (!el) return;
    const slotDef = ICON_SLOTS.find((s) => s.id === slotId);
    if (!slotDef) return;

    const customHtml = buildIconInnerHtml(slotDef);

    if (isPureIcon) {
      if (customHtml) el.innerHTML = customHtml;
      else el.textContent = slotDef.defaultEmoji;
      return;
    }

    if (slotId === 'brand_dot') {
      if (customHtml) {
        el.classList.add('thp-dot-replaced');
        el.innerHTML = customHtml;
      } else {
        el.classList.remove('thp-dot-replaced');
        el.innerHTML = '';
      }
      return;
    }

    let wrap = el.querySelector(':scope > .thp-inline-ico');
    if (!wrap) {
      if (!customHtml) return;
      stripLeadingEmojiFromElement(el);
      wrap = document.createElement('span');
      wrap.className = 'thp-inline-ico';
      el.prepend(wrap);
    }

    if (customHtml) wrap.innerHTML = customHtml;
    else wrap.textContent = slotDef.defaultEmoji;
  }

  function applyAllCustomIcons() {
    applySidebarOrderAndLabels();

    applyInlineIconToElement(document.querySelector('.brand-dot'), 'brand_dot');
    applyInlineIconToElement(document.getElementById('btn-backup-db'), 'top_backup');
    applyInlineIconToElement(document.getElementById('btn-open-theme'), 'top_theme', true);

    applyInlineIconToElement(document.querySelector('#ar-slot-otd .ar-card-head h3'), 'ar_otd');
    applyInlineIconToElement(document.querySelector('#ar-slot-timeline .ar-card-head h3'), 'ar_timeline');
    applyInlineIconToElement(document.querySelector('#ar-slot-guns .ar-card-head h3'), 'ar_guns');

    applyInlineIconToElement(document.getElementById('ed-btn-point'), 'ed_point');
    applyInlineIconToElement(document.getElementById('ed-btn-personas'), 'ed_personas');
    applyInlineIconToElement(document.getElementById('ed-btn-sign'), 'ed_sign');
  }

  // =========================================================================
  // 3. Название и иконка вкладки браузера
  // =========================================================================
  const ORIGINAL_DOC_TITLE = document.title || 'Мой Дневник — Локальный архив';

  function applyBrowserTabMeta() {
    const baseTitle = (plusCfg.tabTitle || '').trim() || ORIGINAL_DOC_TITLE;
    if (plusCfg.tabTitleWithSection) {
      const tabId = getActiveTabId();
      const meta = TABS_META.find((t) => t.id === tabId);
      const secName = (plusCfg.navLabels[tabId] || '').trim() || (meta ? meta.defaultLabel : '');
      document.title = secName ? `${secName} — ${baseTitle}` : baseTitle;
    } else {
      document.title = baseTitle;
    }

    let link = document.getElementById('thp-favicon');
    if (plusCfg.faviconMode === 'default' || !(plusCfg.faviconValue || '').trim()) {
      if (link) link.remove();
      return;
    }

    if (!link) {
      link = document.createElement('link');
      link.id = 'thp-favicon';
      link.rel = 'icon';
      document.head.appendChild(link);
    }

    if (plusCfg.faviconMode === 'emoji') {
      const em = plusCfg.faviconValue.trim();
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="88">${em}</text></svg>`;
      link.href = 'data:image/svg+xml,' + encodeURIComponent(svg);
    } else {
      link.href = plusCfg.faviconValue.trim();
    }
  }

  function applyEverythingPlus() {
    lastRenderedBgSignature = '';
    applyBackgroundForCurrentTab();
    applyAllCustomIcons();
    applyBrowserTabMeta();
  }

  function readFileAsDataUrl(file, maxBytes = 2 * 1024 * 1024) {
    return new Promise((resolve, reject) => {
      if (file.size > maxBytes) {
        reject(new Error('TOO_LARGE'));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('READ_ERR'));
      reader.readAsDataURL(file);
    });
  }

  // =========================================================================
  // 4. Разделы шторки персонализации
  // =========================================================================
  function thpSliderHtml({ id, label, min, max, step = 1, value, unit = '' }) {
    return `
      <div class="th-control-block">
        <div class="th-control-head">
          <label for="thp-sl-${id}">${label}</label>
          <div class="th-val-group">
            <span class="th-val-pill" id="thp-val-${id}">${value}${unit}</span>
            <button type="button" class="th-reset-btn" data-thp-bg-reset="${id}" title="Сбросить">↺</button>
          </div>
        </div>
        <input
          type="range"
          id="thp-sl-${id}"
          class="th-range"
          data-thp-bg-range="${id}"
          data-unit="${unit}"
          min="${min}"
          max="${max}"
          step="${step}"
          value="${value}"
        >
      </div>
    `;
  }

  // --- РАЗДЕЛ А: Фоны разделов ---
  function renderBackgroundsSection() {
    const scopes = [
      { id: 'global',  label: '🌐 Общий' },
      { id: 'feed',    label: 'Лента' },
      { id: 'stats',   label: 'Статистика' },
      { id: 'archive', label: 'Архив' },
      { id: 'editor',  label: 'Редактор' }
    ];

    const scopeTabsHtml = scopes.map((sc) => {
      const hasOwn = sc.id !== 'global' && plusCfg.backgrounds[sc.id] && plusCfg.backgrounds[sc.id].enabled;
      return `
        <button type="button" class="th-chip ${selectedBgScope === sc.id ? 'active' : ''}" data-thp-scope="${sc.id}">
          ${sc.label}${hasOwn ? ' •' : ''}
        </button>
      `;
    }).join('');

    const bg = plusCfg.backgrounds[selectedBgScope] || plusCfg.backgrounds.global;
    const isSectionScope = selectedBgScope !== 'global';

    const bgTypes = [
      { id: 'theme',    label: 'Цвет темы' },
      { id: 'accent',   label: 'Акцент' },
      { id: 'color',    label: 'Свой цвет' },
      { id: 'gradient', label: 'Градиент' },
      { id: 'image',    label: 'Картинка / GIF' },
      { id: 'video',    label: 'Видео' }
    ];

    const typeButtonsHtml = bgTypes.map((bt) => `
      <button type="button" class="th-seg-btn ${bg.type === bt.id ? 'active' : ''}" data-thp-bg-type="${bt.id}">
        ${bt.label}
      </button>
    `).join('');

    let typeSpecificHtml = '';

    if (bg.type === 'color') {
      typeSpecificHtml = `
        <div class="th-control-block">
          <div class="th-control-head"><label>Цвет фона</label></div>
          <div class="th-color-picker-row">
            <input type="color" class="th-color-swatch" id="thp-bg-color" value="${esc(bg.color)}">
            <input type="text" class="input-control th-hex-input" id="thp-bg-color-hex" value="${esc(bg.color)}" maxlength="7">
          </div>
        </div>
      `;
    } else if (bg.type === 'gradient') {
      typeSpecificHtml = `
        <div class="th-color-picker-row" style="margin-bottom:14px;">
          <input type="color" class="th-color-swatch" id="thp-bg-g1" value="${esc(bg.gradColor1)}" title="Цвет 1">
          <input type="color" class="th-color-swatch" id="thp-bg-g2" value="${esc(bg.gradColor2)}" title="Цвет 2">
          <span class="th-hint" style="margin:0;">Два цвета градиента</span>
        </div>
        ${thpSliderHtml({ id: 'gradAngle', label: 'Угол градиента', min: 0, max: 360, value: bg.gradAngle, unit: '°' })}
      `;
    } else if (bg.type === 'image' || bg.type === 'video') {
      const isVid = bg.type === 'video';
      const acceptAttr = isVid ? 'video/*' : 'image/*,.gif';
      typeSpecificHtml = `
        <div class="th-control-block">
          <div class="th-control-head">
            <label>${isVid ? 'Видео-фон (ссылка или файл из media/)' : 'Картинка или GIF (ссылка или файл из media/)'}</label>
            <button type="button" class="th-reset-btn" id="thp-bg-clear-src" title="Очистить">✕</button>
          </div>
          <textarea
            id="thp-bg-src"
            class="thp-src-area"
            placeholder="${isVid ? 'Например: media/rain.mp4 или https://...' : 'Например: media/bg.gif или https://...gif\n(можно несколько строк — при запуске выберется случайная!)'}"
            spellcheck="false"
          >${esc(bg.src)}</textarea>

          <div class="th-btn-row" style="margin-top:8px;">
            <input type="file" id="thp-bg-pick-media" accept="${acceptAttr}" hidden>
            <button type="button" class="btn btn-secondary btn-sm" id="thp-btn-pick-media" title="Выбрать файл, лежащий в папке media/ (без ограничения размера)">
              📁 Из папки media/
            </button>
            ${!isVid ? `
              <input type="file" id="thp-bg-embed-file" accept="image/*,.gif" hidden>
              <button type="button" class="btn btn-secondary btn-sm" id="thp-btn-embed-file" title="Встроить небольшую картинку/GIF до 2 МБ с любого места диска">
                📎 Встроить файл
              </button>
            ` : ''}
            <button type="button" class="btn btn-secondary btn-sm" id="thp-btn-reroll-bg" title="Если указано несколько строк — выбрать другую случайную">
              🎲 Другую
            </button>
          </div>
          <div class="th-hint">
            Совет: для больших GIF и видео скопируй файл в папку <code>media/</code> рядом с <code>index.html</code> и выбери через «📁 Из папки media/» — будет работать мгновенно и без интернета.
          </div>
        </div>
      `;
    }

    const slidersHtml = `
      <div class="th-divider"></div>
      <div class="th-group-title">Эффекты фона</div>
      ${thpSliderHtml({ id: 'blur', label: 'Размытие (Blur)', min: 0, max: 30, value: bg.blur, unit: 'px' })}
      ${thpSliderHtml({ id: 'grayscale', label: 'Чёрно-белый (Grayscale)', min: 0, max: 100, value: bg.grayscale, unit: '%' })}
      ${thpSliderHtml({ id: 'scale', label: 'Масштаб (Scale)', min: 100, max: 200, value: bg.scale, unit: '%' })}
      ${thpSliderHtml({ id: 'accentTint', label: 'Оттенок акцента (Accent)', min: 0, max: 100, value: bg.accentTint, unit: '%' })}
      ${thpSliderHtml({ id: 'opacity', label: 'Яркость / Прозрачность обоев', min: 0, max: 100, value: bg.opacity, unit: '%' })}
      ${thpSliderHtml({ id: 'vignette', label: 'Виньетка по краям', min: 0, max: 100, value: bg.vignette, unit: '%' })}
      ${thpSliderHtml({ id: 'shade', label: 'Затемнение поверх фона', min: 0, max: 90, value: bg.shade, unit: '%' })}
    `;

    return `
      <h2 class="th-sec-title">Фоны разделов</h2>
      <p class="th-sec-sub">Поставь один общий фон или настрой отдельный фон (включая GIF и видео) для каждого из 4 разделов. Чтобы фон просвечивал сквозь карточки, убавь прозрачность в «Рамках и Карточках».</p>

      <div class="th-chip-row">${scopeTabsHtml}</div>

      ${isSectionScope ? `
        <label class="th-check-row thp-own-bg-toggle">
          <input type="checkbox" id="thp-chk-own-bg" ${bg.enabled ? 'checked' : ''}>
          <span>Включить свой независимый фон для этого раздела</span>
        </label>
      ` : ''}

      <div class="${isSectionScope && !bg.enabled ? 'thp-disabled-zone' : ''}">
        <div class="th-group-title">Тип фона</div>
        <div class="th-seg-row" style="margin-bottom:14px;">${typeButtonsHtml}</div>
        ${typeSpecificHtml}
        ${bg.type !== 'theme' ? slidersHtml : ''}
      </div>
    `;
  }

  function bindBackgroundsSection(bodyEl) {
    const bg = plusCfg.backgrounds[selectedBgScope] || plusCfg.backgrounds.global;
    const rerender = () => window.DiaryTheme && window.DiaryTheme.rerenderDrawer();

    bodyEl.querySelectorAll('[data-thp-scope]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedBgScope = btn.dataset.thpScope;
        if (selectedBgScope !== 'global' && window.DiaryApp) {
          window.DiaryApp.switchTab(selectedBgScope);
        }
        rerender();
      });
    });

    const chkOwn = bodyEl.querySelector('#thp-chk-own-bg');
    if (chkOwn) {
      chkOwn.addEventListener('change', () => {
        bg.enabled = chkOwn.checked;
        saveNow();
        lastRenderedBgSignature = '';
        applyBackgroundForCurrentTab();
        rerender();
      });
    }

    bodyEl.querySelectorAll('[data-thp-bg-type]').forEach((btn) => {
      btn.addEventListener('click', () => {
        bg.type = btn.dataset.thpBgType;
        saveNow();
        lastRenderedBgSignature = '';
        applyBackgroundForCurrentTab();
        rerender();
      });
    });

    const colPick = bodyEl.querySelector('#thp-bg-color');
    const colHex = bodyEl.querySelector('#thp-bg-color-hex');
    if (colPick && colHex) {
      colPick.addEventListener('input', () => {
        bg.color = colPick.value;
        colHex.value = colPick.value;
        applyBackgroundForCurrentTab();
        saveDebounced();
      });
      colHex.addEventListener('input', () => {
        if (/^#[0-9a-f]{6}$/i.test(colHex.value.trim())) {
          bg.color = colHex.value.trim();
          colPick.value = bg.color;
          applyBackgroundForCurrentTab();
          saveDebounced();
        }
      });
    }

    const g1 = bodyEl.querySelector('#thp-bg-g1');
    const g2 = bodyEl.querySelector('#thp-bg-g2');
    if (g1) g1.addEventListener('input', () => { bg.gradColor1 = g1.value; applyBackgroundForCurrentTab(); saveDebounced(); });
    if (g2) g2.addEventListener('input', () => { bg.gradColor2 = g2.value; applyBackgroundForCurrentTab(); saveDebounced(); });

    const srcArea = bodyEl.querySelector('#thp-bg-src');
    if (srcArea) {
      srcArea.addEventListener('input', () => {
        bg.src = srcArea.value;
        applyBackgroundForCurrentTab();
        saveDebounced();
      });
    }

    const clearSrc = bodyEl.querySelector('#thp-bg-clear-src');
    if (clearSrc) {
      clearSrc.addEventListener('click', () => {
        bg.src = '';
        saveNow();
        applyBackgroundForCurrentTab();
        rerender();
      });
    }

    const btnPickMedia = bodyEl.querySelector('#thp-btn-pick-media');
    const inPickMedia = bodyEl.querySelector('#thp-bg-pick-media');
    if (btnPickMedia && inPickMedia) {
      btnPickMedia.addEventListener('click', () => inPickMedia.click());
      inPickMedia.addEventListener('change', () => {
        const f = inPickMedia.files && inPickMedia.files[0];
        if (!f) return;
        bg.src = `media/${f.name}`;
        saveNow();
        lastRenderedBgSignature = '';
        applyBackgroundForCurrentTab();
        rerender();
        if (window.DiaryApp) window.DiaryApp.showToast(`Фон установлен: media/${f.name}`, 'success');
      });
    }

    const btnEmbed = bodyEl.querySelector('#thp-btn-embed-file');
    const inEmbed = bodyEl.querySelector('#thp-bg-embed-file');
    if (btnEmbed && inEmbed) {
      btnEmbed.addEventListener('click', () => inEmbed.click());
      inEmbed.addEventListener('change', async () => {
        const f = inEmbed.files && inEmbed.files[0];
        if (!f) return;
        try {
          bg.src = await readFileAsDataUrl(f, 2.2 * 1024 * 1024);
          saveNow();
          lastRenderedBgSignature = '';
          applyBackgroundForCurrentTab();
          rerender();
          if (window.DiaryApp) window.DiaryApp.showToast('Фон встроен!', 'success');
        } catch (err) {
          if (window.DiaryApp) {
            window.DiaryApp.showToast('Файл больше 2 МБ — скопируй его в папку media/ и выбери через «📁 Из папки media/»', 'error');
          }
        }
      });
    }

    const btnReroll = bodyEl.querySelector('#thp-btn-reroll-bg');
    if (btnReroll) {
      btnReroll.addEventListener('click', () => {
        lastRenderedBgSignature = '';
        applyBackgroundForCurrentTab(true);
      });
    }

    bodyEl.querySelectorAll('[data-thp-bg-range]').forEach((sl) => {
      sl.addEventListener('input', () => {
        const prop = sl.dataset.thpBgRange;
        bg[prop] = Number(sl.value);
        const valEl = bodyEl.querySelector(`#thp-val-${prop}`);
        if (valEl) valEl.textContent = `${sl.value}${sl.dataset.unit || ''}`;
        applyBackgroundForCurrentTab();
        saveDebounced();
      });
    });

    bodyEl.querySelectorAll('[data-thp-bg-reset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const prop = btn.dataset.thpBgReset;
        const def = makeDefaultBg();
        bg[prop] = def[prop];
        saveNow();
        applyBackgroundForCurrentTab();
        rerender();
      });
    });
  }

  // --- РАЗДЕЛ Б: Меню и Иконки ---
  function renderMenuIconsSection() {
    const navRowsHtml = plusCfg.navOrder.map((tabId, idx) => {
      const meta = TABS_META.find((t) => t.id === tabId);
      const val = plusCfg.navLabels[tabId] || '';
      return `
        <div class="thp-nav-edit-row">
          <div class="thp-move-btns">
            <button type="button" class="th-reset-btn" data-thp-nav-move="${idx}:-1" ${idx === 0 ? 'disabled' : ''} title="Выше">↑</button>
            <button type="button" class="th-reset-btn" data-thp-nav-move="${idx}:1" ${idx === plusCfg.navOrder.length - 1 ? 'disabled' : ''} title="Ниже">↓</button>
          </div>
          <input
            type="text"
            class="input-control thp-nav-label-in"
            data-thp-nav-label="${tabId}"
            value="${esc(val)}"
            placeholder="${esc(meta.defaultLabel)}"
          >
        </div>
      `;
    }).join('');

    let lastGroup = '';
    const iconRowsHtml = ICON_SLOTS.map((slot) => {
      let groupHead = '';
      if (slot.group !== lastGroup) {
        lastGroup = slot.group;
        groupHead = `<div class="thp-ico-group-title">${esc(slot.group)}</div>`;
      }
      const cur = plusCfg.icons[slot.id] || null;
      const previewHtml = cur && cur.mode === 'image' && cur.value
        ? `<img src="${esc(cur.value)}" class="thp-ico-img" alt="">`
        : `<span>${esc(cur && cur.value ? cur.value : slot.defaultEmoji)}</span>`;

      const textVal = cur ? cur.value : '';

      return `
        ${groupHead}
        <div class="thp-ico-row">
          <div class="thp-ico-prev">${previewHtml}</div>
          <div class="thp-ico-info">
            <div class="thp-ico-lbl">${esc(slot.label)}</div>
            <div class="thp-ico-inputs">
              <input
                type="text"
                class="input-control thp-ico-in"
                data-thp-ico-input="${slot.id}"
                value="${esc(textVal && textVal.startsWith('data:') ? '[встроенный файл]' : textVal)}"
                placeholder="Эмодзи, URL или media/icon.gif"
              >
              <button type="button" class="btn btn-secondary btn-sm" data-thp-ico-media="${slot.id}" title="Выбрать картинку/GIF из папки media/">📁</button>
              <button type="button" class="btn btn-secondary btn-sm" data-thp-ico-embed="${slot.id}" title="Загрузить маленькую картинку/GIF с компьютера">📎</button>
              <button type="button" class="th-reset-btn" data-thp-ico-reset="${slot.id}" title="Вернуть стандартный эмодзи">↺</button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    return `
      <h2 class="th-sec-title">Меню и Иконки</h2>
      <p class="th-sec-sub">Меняй порядок строк бокового меню, переименовывай разделы и ставь свои картинки или маленькие гифки вместо любых эмодзи.</p>

      <div class="th-group-title">Порядок и названия разделов</div>
      <div class="thp-nav-edit-list">${navRowsHtml}</div>

      <div class="th-control-block" style="margin-top:14px;">
        <div class="th-control-head">
          <label for="thp-ico-size">Размер иконок бокового меню</label>
          <div class="th-val-group">
            <span class="th-val-pill" id="thp-val-iconSize">${plusCfg.iconSize}px</span>
            <button type="button" class="th-reset-btn" id="thp-ico-size-reset" title="Сбросить (20px)">↺</button>
          </div>
        </div>
        <input type="range" id="thp-ico-size" class="th-range" min="14" max="80" value="${plusCfg.iconSize}">
      </div>

      <div class="th-divider"></div>
      <div class="th-group-title">Замена эмодзи на картинки, GIF или символы</div>
      <p class="th-hint" style="margin-top:0;margin-bottom:12px;">Можно вписать другой эмодзи, ссылку на гифку, путь <code>media/cat.gif</code> через 📁 или загрузить напрямую через 📎.</p>

      <input type="file" id="thp-ico-file-media" accept="image/*,.gif" hidden>
      <input type="file" id="thp-ico-file-embed" accept="image/*,.gif" hidden>
      <div class="thp-ico-list">${iconRowsHtml}</div>
    `;
  }

  function bindMenuIconsSection(bodyEl) {
    const rerender = () => window.DiaryTheme && window.DiaryTheme.rerenderDrawer();

    bodyEl.querySelectorAll('[data-thp-nav-move]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [idxStr, dirStr] = btn.dataset.thpNavMove.split(':');
        const idx = parseInt(idxStr, 10);
        const target = idx + parseInt(dirStr, 10);
        if (target >= 0 && target < plusCfg.navOrder.length) {
          const tmp = plusCfg.navOrder[idx];
          plusCfg.navOrder[idx] = plusCfg.navOrder[target];
          plusCfg.navOrder[target] = tmp;
          saveNow();
          applySidebarOrderAndLabels();
          rerender();
        }
      });
    });

    bodyEl.querySelectorAll('[data-thp-nav-label]').forEach((inp) => {
      inp.addEventListener('input', () => {
        plusCfg.navLabels[inp.dataset.thpNavLabel] = inp.value;
        applySidebarOrderAndLabels();
        applyBrowserTabMeta();
        saveDebounced();
      });
    });

    const sizeSl = bodyEl.querySelector('#thp-ico-size');
    if (sizeSl) {
      sizeSl.addEventListener('input', () => {
        plusCfg.iconSize = Number(sizeSl.value);
        const pill = bodyEl.querySelector('#thp-val-iconSize');
        if (pill) pill.textContent = `${sizeSl.value}px`;
        applySidebarOrderAndLabels();
        saveDebounced();
      });
    }

    const sizeReset = bodyEl.querySelector('#thp-ico-size-reset');
    if (sizeReset) {
      sizeReset.addEventListener('click', () => {
        plusCfg.iconSize = 20;
        saveNow();
        applySidebarOrderAndLabels();
        rerender();
      });
    }

    bodyEl.querySelectorAll('[data-thp-ico-input]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const slotId = inp.dataset.thpIcoInput;
        const val = inp.value.trim();
        if (!val) {
          delete plusCfg.icons[slotId];
        } else if (val === '[встроенный файл]') {
          return;
        } else {
          const isImg = /^(https?:\/\/|media\/|data:image\/|\.{0,2}\/)/i.test(val) || /\.(png|jpe?g|gif|webp|svg|ico)$/i.test(val);
          plusCfg.icons[slotId] = { mode: isImg ? 'image' : 'emoji', value: val };
        }
        applyAllCustomIcons();
        saveDebounced();
      });
    });

    let pendingSlotId = null;
    const mediaPicker = bodyEl.querySelector('#thp-ico-file-media');
    const embedPicker = bodyEl.querySelector('#thp-ico-file-embed');

    bodyEl.querySelectorAll('[data-thp-ico-media]').forEach((btn) => {
      btn.addEventListener('click', () => {
        pendingSlotId = btn.dataset.thpIcoMedia;
        if (mediaPicker) mediaPicker.click();
      });
    });

    bodyEl.querySelectorAll('[data-thp-ico-embed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        pendingSlotId = btn.dataset.thpIcoEmbed;
        if (embedPicker) embedPicker.click();
      });
    });

    if (mediaPicker) {
      mediaPicker.addEventListener('change', () => {
        const f = mediaPicker.files && mediaPicker.files[0];
        if (!f || !pendingSlotId) return;
        plusCfg.icons[pendingSlotId] = { mode: 'image', value: `media/${f.name}` };
        mediaPicker.value = '';
        saveNow();
        applyAllCustomIcons();
        rerender();
      });
    }

    if (embedPicker) {
      embedPicker.addEventListener('change', async () => {
        const f = embedPicker.files && embedPicker.files[0];
        if (!f || !pendingSlotId) return;
        try {
          const dataUrl = await readFileAsDataUrl(f, 500 * 1024);
          plusCfg.icons[pendingSlotId] = { mode: 'image', value: dataUrl };
          saveNow();
          applyAllCustomIcons();
          rerender();
        } catch (err) {
          if (window.DiaryApp) {
            window.DiaryApp.showToast('Гифка больше 500 КБ — положи её в папку media/ и выбери через 📁', 'error');
          }
        }
        embedPicker.value = '';
      });
    }

    bodyEl.querySelectorAll('[data-thp-ico-reset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        delete plusCfg.icons[btn.dataset.thpIcoReset];
        saveNow();
        applyAllCustomIcons();
        rerender();
      });
    });
  }

  // --- РАЗДЕЛ В: Вкладка браузера ---
  function renderBrowserTabSection() {
    const fMode = plusCfg.faviconMode;
    const fVal = plusCfg.faviconValue || '';

    return `
      <h2 class="th-sec-title">Вкладка браузера</h2>
      <p class="th-sec-sub">Поменяй текст и значок вкладки наверху браузера — можно поставить хоть «Тараканий парламент» и любую картинку или эмодзи.</p>

      <div class="th-group-title">Название вкладки</div>
      <div class="th-input-reset-row">
        <input type="text" id="thp-tab-title" class="input-control" value="${esc(plusCfg.tabTitle)}" placeholder="Например: Тараканий парламент">
        <button type="button" class="th-reset-btn" id="thp-tab-title-reset" title="Сбросить">↺</button>
      </div>

      <label class="th-check-row" style="margin:10px 0 18px;">
        <input type="checkbox" id="thp-tab-with-sec" ${plusCfg.tabTitleWithSection ? 'checked' : ''}>
        <span>Добавлять название активного раздела перед заголовком</span>
      </label>

      <div class="th-divider"></div>

      <div class="th-group-title">Иконка вкладки (Favicon)</div>
      <div class="th-seg-row" style="margin-bottom:12px;">
        <button type="button" class="th-seg-btn ${fMode === 'default' ? 'active' : ''}" data-thp-fav-mode="default">Стандартная</button>
        <button type="button" class="th-seg-btn ${fMode === 'emoji' ? 'active' : ''}" data-thp-fav-mode="emoji">Эмодзи</button>
        <button type="button" class="th-seg-btn ${fMode === 'image' ? 'active' : ''}" data-thp-fav-mode="image">Картинка / GIF</button>
      </div>

      ${fMode === 'emoji' ? `
        <div class="th-input-reset-row">
          <input type="text" id="thp-fav-val" class="input-control" maxlength="8" value="${esc(fVal)}" placeholder="Например: 🪳 или 🐾 или 📓">
        </div>
      ` : ''}

      ${fMode === 'image' ? `
        <div class="th-input-reset-row">
          <input type="text" id="thp-fav-val" class="input-control" value="${esc(fVal.startsWith('data:') ? '[встроенный файл]' : fVal)}" placeholder="URL или media/icon.png">
          <input type="file" id="thp-fav-media" accept="image/*,.ico,.gif" hidden>
          <button type="button" class="btn btn-secondary btn-sm" id="thp-btn-fav-media" title="Из папки media/">📁</button>
          <input type="file" id="thp-fav-embed" accept="image/*,.ico,.gif" hidden>
          <button type="button" class="btn btn-secondary btn-sm" id="thp-btn-fav-embed" title="Встроить файл">📎</button>
        </div>
      ` : ''}

      <div class="th-divider"></div>
      <div class="th-group-title">Сброс фонов, иконок и вкладки</div>
      <button type="button" class="btn btn-danger-ghost btn-sm" id="thp-reset-all-plus">↺ Сбросить фоны, иконки и вкладку</button>
    `;
  }

  function bindBrowserTabSection(bodyEl) {
    const rerender = () => window.DiaryTheme && window.DiaryTheme.rerenderDrawer();

    const titleIn = bodyEl.querySelector('#thp-tab-title');
    if (titleIn) {
      titleIn.addEventListener('input', () => {
        plusCfg.tabTitle = titleIn.value;
        applyBrowserTabMeta();
        saveDebounced();
      });
    }

    const titleReset = bodyEl.querySelector('#thp-tab-title-reset');
    if (titleReset) {
      titleReset.addEventListener('click', () => {
        plusCfg.tabTitle = '';
        saveNow();
        applyBrowserTabMeta();
        rerender();
      });
    }

    const withSec = bodyEl.querySelector('#thp-tab-with-sec');
    if (withSec) {
      withSec.addEventListener('change', () => {
        plusCfg.tabTitleWithSection = withSec.checked;
        saveNow();
        applyBrowserTabMeta();
      });
    }

    bodyEl.querySelectorAll('[data-thp-fav-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        plusCfg.faviconMode = btn.dataset.thpFavMode;
        if (plusCfg.faviconMode === 'emoji' && (!plusCfg.faviconValue || plusCfg.faviconValue.length > 8)) {
          plusCfg.faviconValue = '📘';
        }
        saveNow();
        applyBrowserTabMeta();
        rerender();
      });
    });

    const favIn = bodyEl.querySelector('#thp-fav-val');
    if (favIn) {
      favIn.addEventListener('input', () => {
        if (favIn.value.trim() === '[встроенный файл]') return;
        plusCfg.faviconValue = favIn.value;
        applyBrowserTabMeta();
        saveDebounced();
      });
    }

    const btnFavMedia = bodyEl.querySelector('#thp-btn-fav-media');
    const inFavMedia = bodyEl.querySelector('#thp-fav-media');
    if (btnFavMedia && inFavMedia) {
      btnFavMedia.addEventListener('click', () => inFavMedia.click());
      inFavMedia.addEventListener('change', () => {
        const f = inFavMedia.files && inFavMedia.files[0];
        if (!f) return;
        plusCfg.faviconValue = `media/${f.name}`;
        saveNow();
        applyBrowserTabMeta();
        rerender();
      });
    }

    const btnFavEmbed = bodyEl.querySelector('#thp-btn-fav-embed');
    const inFavEmbed = bodyEl.querySelector('#thp-fav-embed');
    if (btnFavEmbed && inFavEmbed) {
      btnFavEmbed.addEventListener('click', () => inFavEmbed.click());
      inFavEmbed.addEventListener('change', async () => {
        const f = inFavEmbed.files && inFavEmbed.files[0];
        if (!f) return;
        try {
          plusCfg.faviconValue = await readFileAsDataUrl(f, 300 * 1024);
          saveNow();
          applyBrowserTabMeta();
          rerender();
        } catch (err) {
          if (window.DiaryApp) window.DiaryApp.showToast('Иконка слишком большая (>300 КБ) — выбери через 📁 из media/', 'error');
        }
      });
    }

    const resetPlus = bodyEl.querySelector('#thp-reset-all-plus');
    if (resetPlus) {
      resetPlus.addEventListener('click', () => {
        if (!window.confirm('Сбросить все фоны разделов, порядок меню, кастомные иконки и название вкладки?')) return;
        plusCfg = makeDefaultPlusConfig();
        saveNow();
        applyEverythingPlus();
        rerender();
      });
    }
  }

  // =========================================================================
  // 5. CSS: Фикс цветов графиков + слои фона + масштабирование любых иконок
  // =========================================================================
  function injectPlusStyles() {
    if (document.getElementById('theme-plus-css')) return;
    const style = document.createElement('style');
    style.id = 'theme-plus-css';
    style.textContent = `
      .st-mini-fill:not(.is-zero),
      .st-steam-row.is-unlocked .st-steam-prog-fill {
        background: var(--accent) !important;
      }

      .st-ach-total-fill {
        background: linear-gradient(
          90deg,
          color-mix(in srgb, var(--accent) 75%, #000000),
          var(--accent),
          color-mix(in srgb, var(--accent) 70%, #ffffff)
        ) !important;
      }

      .st-steam-row.is-unlocked .st-steam-icon,
      .st-steam-toast-icon {
        border-color: rgba(var(--accent-rgb, 108, 158, 248), 0.5) !important;
      }

      .st-steam-toast {
        background: linear-gradient(
          135deg,
          var(--bg-elevated-solid, #1d2636) 0%,
          var(--bg-surface-solid, #141923) 100%
        ) !important;
        box-shadow: 0 14px 36px rgba(0, 0, 0, 0.65), 0 0 24px rgba(var(--accent-rgb, 108, 158, 248), 0.3) !important;
      }

      .st-hm-cell.is-year-edge {
        box-shadow: -2px 0 0 0 rgba(var(--accent-rgb, 108, 158, 248), 0.45) !important;
      }

      .nav-btn.active,
      .entry-card.active,
      .ar-random-box,
      .ed-media-card.is-cover {
        border-color: rgba(var(--accent-rgb, 108, 158, 248), 0.45) !important;
      }

      /* Слои фоновых обоев */
      .app-shell {
        position: relative;
        z-index: 1;
        background: transparent !important;
      }

      .thp-bg-layer {
        position: fixed;
        inset: 0;
        z-index: 0;
        pointer-events: none;
        overflow: hidden;
      }

      .thp-bg-media,
      .thp-bg-tint,
      .thp-bg-vignette,
      .thp-bg-shade {
        position: absolute;
        inset: 0;
        transition: opacity 0.25s ease;
      }

      .thp-bg-media {
        transform-origin: center center;
        will-change: transform, filter;
      }

      .thp-bg-img,
      .thp-bg-video {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }

      /* Масштабирование иконок бокового меню (и эмодзи, и картинок/GIF до 80px) */
      .nav-icon {
        width: var(--thp-nav-ico-size, 20px) !important;
        height: var(--thp-nav-ico-size, 20px) !important;
        font-size: calc(var(--thp-nav-ico-size, 20px) * 0.82) !important;
        line-height: 1 !important;
        display: inline-flex !important;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }

      .thp-ico-img {
        width: 100%;
        height: 100%;
        object-fit: contain;
        border-radius: 4px;
        display: block;
      }

      .thp-inline-ico {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 1.25em;
        height: 1.25em;
        vertical-align: -0.22em;
        margin-right: 6px;
        flex-shrink: 0;
      }

      #btn-open-theme .thp-ico-img {
        width: 20px;
        height: 20px;
      }

      .brand-dot.thp-dot-replaced {
        width: 22px !important;
        height: 22px !important;
        background: transparent !important;
        box-shadow: none !important;
        border-radius: 4px !important;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }

      /* Контролы внутри шторки */
      .thp-own-bg-toggle {
        padding: 10px 12px;
        margin-bottom: 14px;
        border-radius: 8px;
        background: var(--bg-elevated-solid, #20242e);
        border: 1px solid var(--border-subtle);
      }

      .thp-disabled-zone {
        opacity: 0.42;
        pointer-events: none;
      }

      .thp-src-area {
        width: 100%;
        min-height: 76px;
        padding: 9px 11px;
        border-radius: 6px;
        border: 1px solid var(--border-subtle);
        background: var(--bg-app);
        color: var(--text-primary);
        font-family: var(--font-mono);
        font-size: 12px;
        line-height: 1.45;
        resize: vertical;
      }

      .thp-nav-edit-list { display: flex; flex-direction: column; gap: 8px; }
      .thp-nav-edit-row { display: flex; align-items: center; gap: 8px; }
      .thp-move-btns { display: flex; gap: 4px; flex-shrink: 0; }
      .thp-nav-label-in { flex: 1; padding: 7px 10px; font-size: 13px; }

      .thp-ico-group-title {
        font-size: 11.5px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        color: var(--accent);
        margin: 14px 0 6px;
      }

      .thp-ico-list { display: flex; flex-direction: column; gap: 8px; }

      .thp-ico-row {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 8px 10px;
        border-radius: 8px;
        background: var(--bg-elevated-solid, #20242e);
        border: 1px solid var(--border-subtle);
      }

      .thp-ico-prev {
        width: 34px;
        height: 34px;
        flex-shrink: 0;
        border-radius: 6px;
        background: var(--bg-app);
        border: 1px solid var(--border-subtle);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 18px;
        overflow: hidden;
      }

      .thp-ico-info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 5px; }
      .thp-ico-lbl { font-size: 12.5px; font-weight: 600; color: var(--text-primary); }
      .thp-ico-inputs { display: flex; align-items: center; gap: 5px; }
      .thp-ico-in { flex: 1; min-width: 0; padding: 5px 8px; font-size: 12px; }
    `;
    document.head.appendChild(style);
  }

  // =========================================================================
  // 6. Регистрация разделов и связка с пресетами/сохранёнными темами
  // =========================================================================
  injectPlusStyles();

  if (window.DiaryTheme) {
    if (typeof window.DiaryTheme.registerSection === 'function') {
      window.DiaryTheme.registerSection({
        id: 'backgrounds',
        label: 'Фоны разделов',
        order: 65,
        render: renderBackgroundsSection,
        bind: bindBackgroundsSection
      });

      window.DiaryTheme.registerSection({
        id: 'menu_icons',
        label: 'Меню и Иконки',
        order: 75,
        render: renderMenuIconsSection,
        bind: bindMenuIconsSection
      });

      window.DiaryTheme.registerSection({
        id: 'browser_tab',
        label: 'Вкладка браузера',
        order: 82,
        render: renderBrowserTabSection,
        bind: bindBrowserTabSection
      });
    }

    if (typeof window.DiaryTheme.registerExtension === 'function') {
      window.DiaryTheme.registerExtension({
        getState() {
          return JSON.parse(JSON.stringify(plusCfg));
        },
        applyState(nextState) {
          plusCfg = normalizePlusConfig(nextState);
          saveNow();
          applyEverythingPlus();
        },
        resetForPreset() {
          plusCfg.backgrounds = makeDefaultBackgroundsMap();
          saveNow();
          lastRenderedBgSignature = '';
          applyBackgroundForCurrentTab();
        },
        resetAll() {
          plusCfg = makeDefaultPlusConfig();
          saveNow();
          applyEverythingPlus();
        }
      });
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
      ensureBgLayer();
      applyBackgroundForCurrentTab();
      applyAllCustomIcons();
      applyBrowserTabMeta();

      if (window.DiaryApp && typeof window.DiaryApp.switchTab === 'function') {
        const origSwitch = window.DiaryApp.switchTab;
        window.DiaryApp.switchTab = function (tabName) {
          const res = origSwitch.apply(this, arguments);
          applyBackgroundForCurrentTab();
          applyBrowserTabMeta();
          requestAnimationFrame(applyAllCustomIcons);
          return res;
        };
      }

      const stage = document.querySelector('.main-stage');
      if (stage && window.MutationObserver) {
        let rafPending = false;
        const obs = new MutationObserver(() => {
          if (rafPending) return;
          rafPending = true;
          requestAnimationFrame(() => {
            rafPending = false;
            applyAllCustomIcons();
          });
        });
        obs.observe(stage, { childList: true, subtree: true });
      }
    }, 30);
  });
})();