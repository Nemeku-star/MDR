/**
 * MyDiary Local — Этап 5.1 (v2): Система персонализации в стиле nightTab (themes.js)
 *
 * Полное переключение пресетов и сохранённых тем (включая данные из themes_plus.js).
 */
(function () {
  'use strict';

  const LS_THEME_CONFIG = 'MyDiary_themeConfig_v1';
  const LS_SAVED_THEMES = 'MyDiary_savedThemes_v1';

  // =========================================================================
  // 1. Дефолтная конфигурация и готовые пресеты
  // =========================================================================
  const DEFAULT_CONFIG = {
    mode: 'dark',           // 'dark' | 'light'
    hue: 222,               // 0..360
    saturation: 22,         // 0..100
    contrastMin: 8,         // 3..35
    contrastMax: 58,        // 30..92

    accent: '#6c9ef8',
    randomAccentOnLoad: false,

    displayFont: '',        // Пусто = системный UI-шрифт
    displayWeight: 700,
    displayItalic: false,
    uiFont: '',
    uiWeight: 400,
    uiItalic: false,
    readerFontSize: 16,     // px
    readerMaxWidth: 740,    // px

    // Рамки и карточки
    frameStyle: 'default',  // default | square | double | dashed | pixel | neon | brackets | ornate
    radius: 12,             // 0..28 px
    borderWidth: 1,         // 0..4 px
    borderCustomColor: '',  // Пусто = авто по теме
    shadowSize: 18,         // 0..60
    cardOpacity: 96,        // 15..100 %
    cardBlur: 0,            // 0..24 px

    // Шапка и приветствие
    showGreeting: true,
    greetingName: 'Nemeku',
    greetingMode: 'ru',     // 'ru' | 'en' | 'custom'
    greetingCustomText: 'С возвращением, Nemeku',
    topbarHeight: 58,       // 44..84 px
    topbarOpacity: 96,      // 0..100 %
    topbarBlur: 8,          // 0..24 px
    topbarCustomBg: '',
    topbarFontSize: 16,     // 12..24 px

    // Боковое меню
    sidebarWidth: 210,      // 150..300 px
    sidebarOpacity: 96,     // 0..100 %
    sidebarBlur: 8,         // 0..24 px
    sidebarCustomBg: '',
    sidebarFontSize: 14,    // 11..20 px

    // Свой CSS
    customCss: ''
  };

  const PRESETS = [
    {
      id: 'classic',
      name: 'MyDiary Classic',
      preview: ['#111318', '#1d222d', '#6c9ef8'],
      patch: { mode: 'dark', hue: 222, saturation: 22, contrastMin: 8, contrastMax: 58, accent: '#6c9ef8', frameStyle: 'default', radius: 12, displayFont: '', uiFont: '' }
    },
    {
      id: 'nighttab_mint',
      name: 'NightTab Mint',
      preview: ['#09102b', '#142254', '#82e3e6'],
      patch: { mode: 'dark', hue: 228, saturation: 71, contrastMin: 10, contrastMax: 60, accent: '#82e3e6', frameStyle: 'default', radius: 8, displayFont: 'Press Start 2P', displayWeight: 400, uiFont: 'Tektur', uiWeight: 500 }
    },
    {
      id: 'obsidian',
      name: 'Obsidian',
      preview: ['#0d0f12', '#1b1f26', '#22e6d6'],
      patch: { mode: 'dark', hue: 210, saturation: 12, contrastMin: 6, contrastMax: 52, accent: '#22e6d6', frameStyle: 'square', radius: 0, displayFont: 'Montserrat', uiFont: 'Inter' }
    },
    {
      id: 'nord',
      name: 'Nord',
      preview: ['#1e2430', '#2e3646', '#88c0d0'],
      patch: { mode: 'dark', hue: 220, saturation: 20, contrastMin: 14, contrastMax: 62, accent: '#88c0d0', frameStyle: 'default', radius: 10, displayFont: 'Rubik', uiFont: 'Inter' }
    },
    {
      id: 'outrun',
      name: 'Outrun Neon',
      preview: ['#120b29', '#251754', '#ff2ec4'],
      patch: { mode: 'dark', hue: 256, saturation: 68, contrastMin: 9, contrastMax: 60, accent: '#ff2ec4', frameStyle: 'neon', radius: 10, displayFont: 'Tektur', uiFont: 'Rubik' }
    },
    {
      id: 'cyber_mint',
      name: 'Cyber Brackets',
      preview: ['#0b1a1c', '#153438', '#3ef2a4'],
      patch: { mode: 'dark', hue: 184, saturation: 48, contrastMin: 8, contrastMax: 56, accent: '#3ef2a4', frameStyle: 'brackets', radius: 4, displayFont: 'JetBrains Mono', uiFont: 'Inter' }
    },
    {
      id: 'pixel_retro',
      name: 'Retro 8-Bit',
      preview: ['#110d24', '#221a45', '#6dff7b'],
      patch: { mode: 'dark', hue: 252, saturation: 50, contrastMin: 9, contrastMax: 58, accent: '#6dff7b', frameStyle: 'pixel', radius: 0, displayFont: 'Press Start 2P', displayWeight: 400, uiFont: 'JetBrains Mono' }
    },
    {
      id: 'crimson',
      name: 'Crimson',
      preview: ['#1a0c10', '#33151d', '#ff4d6d'],
      patch: { mode: 'dark', hue: 346, saturation: 45, contrastMin: 8, contrastMax: 56, accent: '#ff4d6d', frameStyle: 'ornate', radius: 12, displayFont: 'Playfair Display', uiFont: 'Inter' }
    },
    {
      id: 'amber',
      name: 'Warm Dusk',
      preview: ['#1a140e', '#302418', '#f59e0b'],
      patch: { mode: 'dark', hue: 30, saturation: 34, contrastMin: 9, contrastMax: 58, accent: '#f59e0b', frameStyle: 'double', radius: 10, displayFont: 'Comfortaa', uiFont: 'Rubik' }
    },
    {
      id: 'sakura',
      name: 'Sakura Night',
      preview: ['#1c1121', '#311d3a', '#f472b6'],
      patch: { mode: 'dark', hue: 292, saturation: 35, contrastMin: 10, contrastMax: 60, accent: '#f472b6', frameStyle: 'default', radius: 16, displayFont: 'Comfortaa', uiFont: 'Rubik' }
    },
    {
      id: 'snow',
      name: 'Snow Light',
      preview: ['#eef2f7', '#ffffff', '#2563eb'],
      patch: { mode: 'light', hue: 215, saturation: 28, contrastMin: 8, contrastMax: 64, accent: '#2563eb', frameStyle: 'default', radius: 12, displayFont: 'Montserrat', uiFont: 'Inter' }
    },
    {
      id: 'paper',
      name: 'Warm Paper',
      preview: ['#f4efe6', '#fcfaf5', '#c26d3a'],
      patch: { mode: 'light', hue: 35, saturation: 36, contrastMin: 10, contrastMax: 66, accent: '#c26d3a', frameStyle: 'double', radius: 6, displayFont: 'Playfair Display', uiFont: 'Inter' }
    }
  ];

  const FRAME_STYLES = [
    { id: 'default',  name: 'Стандарт',      desc: 'Ровная линия' },
    { id: 'square',   name: 'Квадрат',       desc: 'Строгие углы 90°' },
    { id: 'double',   name: 'Двойной борт',  desc: 'Классическая рама' },
    { id: 'dashed',   name: 'Пунктир',       desc: 'Штриховой край' },
    { id: 'pixel',    name: 'Пиксель 8-bit', desc: 'Ретро-ступенька' },
    { id: 'neon',     name: 'Неон',          desc: 'Свечение акцентом' },
    { id: 'brackets', name: 'Кибер-уголки',  desc: 'Скобки по углам' },
    { id: 'ornate',   name: 'Узорный край',  desc: 'Внутренний кант' }
  ];

  const ACCENT_PALETTE = [
    '#ffffff', '#ffd1d1', '#ffe5b4', '#fff7b2', '#d4f7b2', '#b8f5c8', '#b2f2ef', '#b8dcff', '#c9c4ff', '#e5c2ff', '#ffc4eb', '#ffd1e3',
    '#d1d5db', '#ff8585', '#ffb366', '#ffe45e', '#a3e65c', '#5ce68a', '#82e3e6', '#6c9ef8', '#8b80ff', '#c070ff', '#ff70d9', '#ff7aa8',
    '#9ca3af', '#ff3b3b', '#ff8000', '#ffd000', '#6ce000', '#00d957', '#00d4d4', '#2b7fff', '#635bff', '#9d3bff', '#ff2ec4', '#ff2e74',
    '#6b7280', '#c81e1e', '#cc5c00', '#cca000', '#4ba300', '#00993d', '#009696', '#1d5bbf', '#443cc7', '#7322cc', '#c21892', '#c41852',
    '#374151', '#7f1d1d', '#7c360d', '#7a5f00', '#2d6100', '#065f30', '#0e5a5c', '#163b7a', '#2c2580', '#4a1585', '#78105b', '#7a1036'
  ];

  const FONT_SUGGESTIONS = [
    { label: 'Системный', value: '' },
    { label: 'Press Start 2P', value: 'Press Start 2P' },
    { label: 'Tektur', value: 'Tektur' },
    { label: 'Inter', value: 'Inter' },
    { label: 'Rubik', value: 'Rubik' },
    { label: 'Montserrat', value: 'Montserrat' },
    { label: 'Comfortaa', value: 'Comfortaa' },
    { label: 'JetBrains Mono', value: 'JetBrains Mono' },
    { label: 'Playfair Display', value: 'Playfair Display' },
    { label: 'Caveat', value: 'Caveat' }
  ];

  // =========================================================================
  // 2. Хранение настроек и расширения (для themes_plus.js)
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

  let config = Object.assign({}, DEFAULT_CONFIG, lsRead(LS_THEME_CONFIG, {}));
  let plusExtension = null; // Заполняется из themes_plus.js

  if (config.randomAccentOnLoad) {
    const vivid = ACCENT_PALETTE.slice(13, 36);
    config.accent = vivid[Math.floor(Math.random() * vivid.length)];
  }

  let saveTimer = null;
  function saveConfigDebounced() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => lsWrite(LS_THEME_CONFIG, config), 180);
  }

  function saveConfigNow() {
    clearTimeout(saveTimer);
    lsWrite(LS_THEME_CONFIG, config);
  }

  // Цветовая математика
  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    s = Math.max(0, Math.min(100, s)) / 100;
    l = Math.max(0, Math.min(100, l)) / 100;

    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;
    let r = 0, g = 0, b = 0;

    if (h < 60)      { r = c; g = x; b = 0; }
    else if (h < 120){ r = x; g = c; b = 0; }
    else if (h < 180){ r = 0; g = c; b = x; }
    else if (h < 240){ r = 0; g = x; b = c; }
    else if (h < 300){ r = x; g = 0; b = c; }
    else             { r = c; g = 0; b = x; }

    return {
      r: Math.round((r + m) * 255),
      g: Math.round((g + m) * 255),
      b: Math.round((b + m) * 255)
    };
  }

  function rgbStr(rgb) {
    return `${rgb.r}, ${rgb.g}, ${rgb.b}`;
  }

  function rgbToHex({ r, g, b }) {
    const to2 = (n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
    return `#${to2(r)}${to2(g)}${to2(b)}`;
  }

  function hexToRgb(hex) {
    let clean = String(hex || '#6c9ef8').replace('#', '').trim();
    if (clean.length === 3) {
      clean = clean.split('').map((c) => c + c).join('');
    }
    if (!/^[0-9a-f]{6}$/i.test(clean)) return { r: 108, g: 158, b: 248 };
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16)
    };
  }

  function adjustHex(hex, amount) {
    const { r, g, b } = hexToRgb(hex);
    return rgbToHex({
      r: Math.max(0, Math.min(255, r + amount)),
      g: Math.max(0, Math.min(255, g + amount)),
      b: Math.max(0, Math.min(255, b + amount))
    });
  }

  function getContrastColor(hex) {
    const { r, g, b } = hexToRgb(hex);
    const yiq = (r * 299 + g * 587 + b * 114) / 1000;
    return yiq >= 150 ? '#0d111a' : '#f5f8fc';
  }

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // =========================================================================
  // 3. Применение темы на всё приложение в реальном времени
  // =========================================================================
  function loadGoogleFonts() {
    const fonts = [];
    if (config.displayFont && config.displayFont.trim()) fonts.push(config.displayFont.trim());
    if (config.uiFont && config.uiFont.trim()) fonts.push(config.uiFont.trim());

    const unique = Array.from(new Set(fonts));
    let link = document.getElementById('th-google-fonts');

    if (unique.length === 0) {
      if (link) link.remove();
      return;
    }

    const families = unique
      .map((f) => `family=${encodeURIComponent(f).replace(/%20/g, '+')}:ital,wght@0,300;0,400;0,500;0,600;0,700;1,400;1,700`)
      .join('&');
    const href = `https://fonts.googleapis.com/css2?${families}&display=swap`;

    if (!link) {
      link = document.createElement('link');
      link.id = 'th-google-fonts';
      link.rel = 'stylesheet';
      document.head.appendChild(link);
    }
    if (link.href !== href) link.href = href;
  }

  function buildGreetingText() {
    if (config.greetingMode === 'custom') {
      return config.greetingCustomText || '';
    }
    const h = new Date().getHours();
    const name = (config.greetingName || '').trim();
    const suffix = name ? `, ${name}` : '';

    if (config.greetingMode === 'en') {
      if (h < 5) return `Good night${suffix}`;
      if (h < 12) return `Good morning${suffix}`;
      if (h < 18) return `Good afternoon${suffix}`;
      return `Good evening${suffix}`;
    }

    if (h < 5) return `Доброй ночи${suffix}`;
    if (h < 12) return `Доброе утро${suffix}`;
    if (h < 18) return `Добрый день${suffix}`;
    return `Добрый вечер${suffix}`;
  }

  function updateGreetingDom() {
    const el = document.getElementById('th-greeting');
    if (!el) return;
    if (!config.showGreeting) {
      el.classList.add('hidden');
      return;
    }
    el.classList.remove('hidden');
    el.textContent = buildGreetingText();
  }

  function applyTheme() {
    injectCoreThemeStyles();
    loadGoogleFonts();

    const root = document.documentElement;
    const isLight = config.mode === 'light';
    const hue = Number(config.hue) || 0;
    const sat = Number(config.saturation) || 0;
    const cMin = Math.min(Number(config.contrastMin), Number(config.contrastMax) - 6);
    const cMax = Math.max(Number(config.contrastMax), cMin + 6);
    const span = cMax - cMin;

    let appRgb, surfRgb, elevRgb, hoverRgb, actRgb, bSubRgb, bStrRgb;
    let txtPri, txtSec, txtMut;

    if (!isLight) {
      const lBase = Math.max(3, Math.min(26, cMin));
      appRgb   = hslToRgb(hue, sat, lBase);
      surfRgb  = hslToRgb(hue, sat, Math.min(40, lBase + span * 0.13));
      elevRgb  = hslToRgb(hue, sat, Math.min(46, lBase + span * 0.22));
      hoverRgb = hslToRgb(hue, sat, Math.min(52, lBase + span * 0.30));
      actRgb   = hslToRgb(hue, sat, Math.min(58, lBase + span * 0.38));
      bSubRgb  = hslToRgb(hue, Math.min(sat + 6, 85), Math.min(62, lBase + span * 0.32));
      bStrRgb  = hslToRgb(hue, Math.min(sat + 10, 90), Math.min(72, lBase + span * 0.48));

      const txtSat = Math.min(sat, 28);
      txtPri = rgbToHex(hslToRgb(hue, Math.min(txtSat, 18), Math.max(84, Math.min(97, 68 + cMax * 0.42))));
      txtSec = rgbToHex(hslToRgb(hue, txtSat, Math.max(60, Math.min(78, 48 + cMax * 0.38))));
      txtMut = rgbToHex(hslToRgb(hue, txtSat, Math.max(44, Math.min(62, 34 + cMax * 0.32))));
    } else {
      const lBase = Math.max(82, Math.min(96, 98 - cMin * 0.45));
      appRgb   = hslToRgb(hue, Math.min(sat, 50), lBase);
      surfRgb  = hslToRgb(hue, Math.min(sat, 35), Math.min(100, lBase + 4));
      elevRgb  = hslToRgb(hue, Math.min(sat, 42), Math.max(76, lBase - 4));
      hoverRgb = hslToRgb(hue, Math.min(sat, 46), Math.max(70, lBase - 9));
      actRgb   = hslToRgb(hue, Math.min(sat, 50), Math.max(66, lBase - 13));
      bSubRgb  = hslToRgb(hue, Math.min(sat, 40), Math.max(60, lBase - 14));
      bStrRgb  = hslToRgb(hue, Math.min(sat, 45), Math.max(48, lBase - 26));

      const txtSat = Math.min(sat, 35);
      txtPri = rgbToHex(hslToRgb(hue, txtSat, Math.max(8, Math.min(20, 26 - cMax * 0.2))));
      txtSec = rgbToHex(hslToRgb(hue, txtSat, Math.max(30, Math.min(46, 52 - cMax * 0.22))));
      txtMut = rgbToHex(hslToRgb(hue, txtSat, Math.max(44, Math.min(60, 62 - cMax * 0.16))));
    }

    const accentHex = config.accent || '#6c9ef8';
    const accentRgb = hexToRgb(accentHex);
    const accentHover = adjustHex(accentHex, isLight ? -18 : 22);
    const accentContrast = getContrastColor(accentHex);

    const cardAlpha = (Number(config.cardOpacity) / 100).toFixed(2);
    const topAlpha = (Number(config.topbarOpacity) / 100).toFixed(2);
    const sideAlpha = (Number(config.sidebarOpacity) / 100).toFixed(2);

    const topRgb = config.topbarCustomBg ? hexToRgb(config.topbarCustomBg) : surfRgb;
    const sideRgb = config.sidebarCustomBg ? hexToRgb(config.sidebarCustomBg) : surfRgb;

    root.style.setProperty('--bg-app', rgbToHex(appRgb));
    root.style.setProperty('--bg-app-rgb', rgbStr(appRgb));
    root.style.setProperty('--bg-surface-solid', rgbToHex(surfRgb));
    root.style.setProperty('--bg-elevated-solid', rgbToHex(elevRgb));

    root.style.setProperty('--bg-surface', `rgba(${rgbStr(surfRgb)}, ${cardAlpha})`);
    root.style.setProperty('--bg-elevated', `rgba(${rgbStr(elevRgb)}, ${Math.min(1, Number(cardAlpha) + 0.04).toFixed(2)})`);
    root.style.setProperty('--bg-hover', `rgba(${rgbStr(hoverRgb)}, ${Math.min(1, Number(cardAlpha) + 0.08).toFixed(2)})`);
    root.style.setProperty('--bg-active', `rgba(${rgbStr(actRgb)}, ${Math.min(1, Number(cardAlpha) + 0.1).toFixed(2)})`);

    root.style.setProperty('--border-subtle', rgbToHex(bSubRgb));
    root.style.setProperty('--border-strong', rgbToHex(bStrRgb));
    root.style.setProperty('--text-primary', txtPri);
    root.style.setProperty('--text-secondary', txtSec);
    root.style.setProperty('--text-muted', txtMut);

    root.style.setProperty('--accent', accentHex);
    root.style.setProperty('--accent-rgb', rgbStr(accentRgb));
    root.style.setProperty('--accent-hover', accentHover);
    root.style.setProperty('--accent-soft', `rgba(${rgbStr(accentRgb)}, ${isLight ? '0.16' : '0.15'})`);
    root.style.setProperty('--accent-contrast', accentContrast);

    const isSquare = config.frameStyle === 'square' || config.frameStyle === 'pixel';
    const rLg = isSquare ? 0 : Number(config.radius);
    const rMd = isSquare ? 0 : Math.max(0, Math.round(rLg * 0.78));
    const rSm = isSquare ? 0 : Math.max(0, Math.round(rLg * 0.5));

    root.style.setProperty('--radius-lg', `${rLg}px`);
    root.style.setProperty('--radius-md', `${rMd}px`);
    root.style.setProperty('--radius-sm', `${rSm}px`);

    root.style.setProperty('--th-frame-bw', `${config.borderWidth}px`);
    root.style.setProperty('--th-frame-border', config.borderCustomColor || rgbToHex(bSubRgb));
    root.style.setProperty('--th-card-blur', `${config.cardBlur}px`);

    const sh = Number(config.shadowSize);
    const shAlpha = isLight ? 0.12 : 0.42;
    root.style.setProperty(
      '--th-card-shadow',
      sh > 0 ? `0 ${Math.round(sh * 0.35)}px ${sh}px rgba(0, 0, 0, ${shAlpha})` : 'none'
    );

    root.style.setProperty('--topbar-height', `${config.topbarHeight}px`);
    root.style.setProperty('--th-topbar-bg', `rgba(${rgbStr(topRgb)}, ${topAlpha})`);
    root.style.setProperty('--th-topbar-blur', `${config.topbarBlur}px`);
    root.style.setProperty('--th-topbar-fs', `${config.topbarFontSize}px`);

    root.style.setProperty('--sidebar-width', `${config.sidebarWidth}px`);
    root.style.setProperty('--th-sidebar-bg', `rgba(${rgbStr(sideRgb)}, ${sideAlpha})`);
    root.style.setProperty('--th-sidebar-blur', `${config.sidebarBlur}px`);
    root.style.setProperty('--th-sidebar-fs', `${config.sidebarFontSize}px`);

    const fallbackUi = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif';
    const uiStack = config.uiFont ? `"${config.uiFont}", ${fallbackUi}` : fallbackUi;
    const dispStack = config.displayFont ? `"${config.displayFont}", ${uiStack}` : uiStack;

    root.style.setProperty('--font-ui', uiStack);
    root.style.setProperty('--font-ui-weight', String(config.uiWeight));
    root.style.setProperty('--font-ui-style', config.uiItalic ? 'italic' : 'normal');

    root.style.setProperty('--font-display', dispStack);
    root.style.setProperty('--font-display-weight', String(config.displayWeight));
    root.style.setProperty('--font-display-style', config.displayItalic ? 'italic' : 'normal');

    root.style.setProperty('--th-reader-fs', `${config.readerFontSize}px`);
    root.style.setProperty('--th-reader-width', `${config.readerMaxWidth}px`);

    root.dataset.themeMode = config.mode;
    root.dataset.frameStyle = config.frameStyle;

    let customStyleEl = document.getElementById('th-user-custom-css');
    if (!customStyleEl) {
      customStyleEl = document.createElement('style');
      customStyleEl.id = 'th-user-custom-css';
      document.head.appendChild(customStyleEl);
    }
    customStyleEl.textContent = config.customCss || '';

    updateGreetingDom();
    updateShadeStripLive();
  }

  function updateShadeStripLive() {
    const strip = document.getElementById('th-shade-strip');
    if (!strip) return;
    const hue = Number(config.hue);
    const sat = Number(config.saturation);
    const cMin = Math.min(Number(config.contrastMin), Number(config.contrastMax) - 6);
    const cMax = Math.max(Number(config.contrastMax), cMin + 6);
    const steps = 14;
    let html = '';
    for (let i = 0; i < steps; i++) {
      const l = cMin + ((cMax - cMin) * i) / (steps - 1);
      const col = rgbToHex(hslToRgb(hue, sat, l));
      html += `<span class="th-shade-cell" style="background:${col}"></span>`;
    }
    strip.innerHTML = html;
  }

  // =========================================================================
  // 4. Реестр разделов шторки
  // =========================================================================
  let activeSectionId = 'presets';
  const extraSections = [];

  function getAllSections() {
    const core = [
      { id: 'presets', label: 'Пресеты', order: 10 },
      { id: 'saved',   label: 'Сохранённые', order: 20 },
      { id: 'color',   label: 'Стиль и Цвет', order: 30 },
      { id: 'accent',  label: 'Акцент', order: 40 },
      { id: 'font',    label: 'Шрифты', order: 50 },
      { id: 'frames',  label: 'Рамки и Карточки', order: 60 },
      { id: 'panels',  label: 'Панели и Шапка', order: 70 },
      { id: 'css',     label: 'Свой CSS', order: 95 }
    ];
    return [...core, ...extraSections].sort((a, b) => (a.order || 50) - (b.order || 50));
  }

  // =========================================================================
  // 5. Рендер разделов шторки
  // =========================================================================
  function sliderRowHtml({ id, label, min, max, step = 1, value, unit = '', resetKey, hint = '' }) {
    return `
      <div class="th-control-block">
        <div class="th-control-head">
          <label for="th-in-${id}">${label}</label>
          <div class="th-val-group">
            <span class="th-val-pill" id="th-val-${id}">${value}${unit}</span>
            <button type="button" class="th-reset-btn" data-reset="${resetKey}" title="Сбросить">↺</button>
          </div>
        </div>
        <input
          type="range"
          id="th-in-${id}"
          class="th-range"
          data-key="${resetKey}"
          data-unit="${unit}"
          min="${min}"
          max="${max}"
          step="${step}"
          value="${value}"
        >
        ${hint ? `<div class="th-hint">${hint}</div>` : ''}
      </div>
    `;
  }

  function renderPresetsSection() {
    const cards = PRESETS.map((p) => `
      <button type="button" class="th-preset-card" data-apply-preset="${p.id}">
        <div class="th-preset-swatch" style="background: linear-gradient(135deg, ${p.preview[0]} 0%, ${p.preview[1]} 100%);">
          <span class="th-preset-name" style="color:${getContrastColor(p.preview[0])}">${esc(p.name)}</span>
          <span class="th-preset-corner" style="background:${p.preview[2]}"></span>
        </div>
      </button>
    `).join('');

    return `
      <h2 class="th-sec-title">Пресеты тем</h2>
      <p class="th-sec-sub">Применение пресета полностью переключает цвета, акцент, шрифты, рамки, прозрачность, свой CSS и фоны разделов на выбранный стиль.</p>
      <div class="th-preset-grid">${cards}</div>
    `;
  }

  function renderSavedSection() {
    const saved = lsRead(LS_SAVED_THEMES, []);

    const cards = saved.length === 0
      ? '<div class="th-empty">Пока нет сохранённых тем. Настрой внешний вид под себя и нажми «Сохранить текущую».</div>'
      : `<div class="th-preset-grid">${saved.map((item, idx) => `
          <div class="th-saved-wrap">
            <button type="button" class="th-preset-card" data-load-saved="${idx}">
              <div class="th-preset-swatch" style="background: linear-gradient(135deg, ${item.preview[0]} 0%, ${item.preview[1]} 100%);">
                <span class="th-preset-name" style="color:${getContrastColor(item.preview[0])}">${esc(item.name)}</span>
                <span class="th-preset-corner" style="background:${item.preview[2]}"></span>
              </div>
            </button>
            <button type="button" class="th-saved-del" data-del-saved="${idx}" title="Удалить сохранённую тему">✕</button>
          </div>
        `).join('')}</div>`;

    return `
      <h2 class="th-sec-title">Сохранённые темы</h2>
      <p class="th-sec-sub">Сохраняет всё целиком: цвета, шрифты, рамки, фоны всех разделов, порядок меню, кастомные иконки, вкладку и свой CSS.</p>

      <div class="th-btn-row" style="margin-bottom:16px;">
        <button type="button" class="btn btn-primary btn-sm" id="th-btn-save-current">💾 Сохранить текущую тему</button>
      </div>

      ${cards}

      <div class="th-divider"></div>
      <h3 class="th-group-title">Бэкап и сброс оформления</h3>
      <div class="th-btn-row">
        <button type="button" class="btn btn-secondary btn-sm" id="th-btn-export">📤 Экспорт темы (.json)</button>
        <input type="file" id="th-import-file" accept=".json" hidden>
        <button type="button" class="btn btn-secondary btn-sm" id="th-btn-import">📥 Импорт темы</button>
        <button type="button" class="btn btn-danger-ghost btn-sm" id="th-btn-reset-all">↺ Сбросить всё</button>
      </div>
    `;
  }

  function renderColorSection() {
    return `
      <h2 class="th-sec-title">Стиль и Цвет</h2>

      <div class="th-group-title">Режим оформления</div>
      <div class="th-seg-row">
        <button type="button" class="th-seg-btn ${config.mode === 'dark' ? 'active' : ''}" data-set-mode="dark">🌙 Тёмная тема</button>
        <button type="button" class="th-seg-btn ${config.mode === 'light' ? 'active' : ''}" data-set-mode="light">☀️ Светлая тема</button>
      </div>

      <div class="th-divider"></div>
      <div class="th-group-title">Палитра поверхностей</div>
      <div id="th-shade-strip" class="th-shade-strip"></div>
      <p class="th-hint" style="margin-bottom:16px;">Левые оттенки идут на фон и панели, правые — на рамки, кнопки и текст.</p>

      <div class="th-hue-wrap">
        ${sliderRowHtml({ id: 'hue', label: 'Основной тон (Hue)', min: 0, max: 360, value: config.hue, unit: '°', resetKey: 'hue' })}
      </div>
      ${sliderRowHtml({ id: 'saturation', label: 'Насыщенность (Saturation)', min: 0, max: 100, value: config.saturation, unit: '%', resetKey: 'saturation' })}
      ${sliderRowHtml({ id: 'contrastMin', label: 'Глубина фона (Min)', min: 3, max: 30, value: config.contrastMin, resetKey: 'contrastMin', hint: 'Чем меньше — тем глубже и темнее базовый фон.' })}
      ${sliderRowHtml({ id: 'contrastMax', label: 'Контраст элементов (Max)', min: 32, max: 90, value: config.contrastMax, resetKey: 'contrastMax', hint: 'Сдвинь ближе к Min для мягкого приглушённого вида, дальше — для чёткого контраста.' })}
    `;
  }

  function renderAccentSection() {
    const dots = ACCENT_PALETTE.map((hex) => {
      const active = config.accent.toLowerCase() === hex.toLowerCase();
      return `<button type="button" class="th-accent-dot ${active ? 'active' : ''}" data-pick-accent="${hex}" style="background:${hex}" title="${hex}"></button>`;
    }).join('');

    return `
      <h2 class="th-sec-title">Акцентный цвет</h2>
      <p class="th-sec-sub">Красит кнопки, активные вкладки, даты, графики и подсветку рамок.</p>

      <div class="th-accent-grid">${dots}</div>

      <div class="th-color-picker-row">
        <input type="color" id="th-accent-picker" class="th-color-swatch" value="${esc(config.accent)}">
        <input type="text" id="th-accent-hex" class="input-control th-hex-input" value="${esc(config.accent)}" maxlength="7">
        <button type="button" class="btn btn-secondary btn-sm" id="th-btn-rand-accent" title="Случайный цвет">🎲 Случайный</button>
        <button type="button" class="th-reset-btn" data-reset="accent" title="Сбросить">↺</button>
      </div>

      <label class="th-check-row">
        <input type="checkbox" id="th-chk-rand-accent" ${config.randomAccentOnLoad ? 'checked' : ''}>
        <span>Случайный цвет акцента при каждом открытии дневника</span>
      </label>
    `;
  }

  function renderFontSection() {
    const makeChips = (targetKey, currentVal) => FONT_SUGGESTIONS.map((f) => {
      const active = (currentVal || '').toLowerCase() === f.value.toLowerCase();
      return `<button type="button" class="th-chip ${active ? 'active' : ''}" data-set-font="${targetKey}:${esc(f.value)}">${esc(f.label)}</button>`;
    }).join('');

    return `
      <h2 class="th-sec-title">Шрифты и чтение</h2>
      <p class="th-sec-sub">Можно выбрать готовый вариант или вписать любое название шрифта с Google Fonts (например, <code>Press Start 2P</code> или <code>Tektur</code>).</p>

      <div class="th-group-title">Шрифт заголовков и приветствия (Display)</div>
      <div class="th-input-reset-row">
        <input type="text" id="th-in-displayFont" class="input-control" data-text-key="displayFont" value="${esc(config.displayFont)}" placeholder="Например: Press Start 2P, Tektur, Rubik...">
        <button type="button" class="th-reset-btn" data-reset="displayFont" title="Сбросить">↺</button>
      </div>
      <div class="th-chip-row">${makeChips('displayFont', config.displayFont)}</div>

      ${sliderRowHtml({ id: 'displayWeight', label: 'Толщина заголовков', min: 100, max: 900, step: 100, value: config.displayWeight, resetKey: 'displayWeight' })}
      <div class="th-seg-row" style="margin-bottom:14px;">
        <button type="button" class="th-seg-btn ${!config.displayItalic ? 'active' : ''}" data-set-bool="displayItalic:0">Обычный</button>
        <button type="button" class="th-seg-btn ${config.displayItalic ? 'active' : ''}" data-set-bool="displayItalic:1">Курсив</button>
      </div>

      <div class="th-divider"></div>

      <div class="th-group-title">Шрифт интерфейса и записей (UI)</div>
      <div class="th-input-reset-row">
        <input type="text" id="th-in-uiFont" class="input-control" data-text-key="uiFont" value="${esc(config.uiFont)}" placeholder="Например: Tektur, Inter, Comfortaa...">
        <button type="button" class="th-reset-btn" data-reset="uiFont" title="Сбросить">↺</button>
      </div>
      <div class="th-chip-row">${makeChips('uiFont', config.uiFont)}</div>

      ${sliderRowHtml({ id: 'uiWeight', label: 'Толщина текста', min: 100, max: 900, step: 100, value: config.uiWeight, resetKey: 'uiWeight' })}
      <div class="th-seg-row" style="margin-bottom:14px;">
        <button type="button" class="th-seg-btn ${!config.uiItalic ? 'active' : ''}" data-set-bool="uiItalic:0">Обычный</button>
        <button type="button" class="th-seg-btn ${config.uiItalic ? 'active' : ''}" data-set-bool="uiItalic:1">Курсив</button>
      </div>

      <div class="th-divider"></div>

      <div class="th-group-title">Комфорт чтения в Ленте</div>
      ${sliderRowHtml({ id: 'readerFontSize', label: 'Размер текста записи', min: 13, max: 22, value: config.readerFontSize, unit: 'px', resetKey: 'readerFontSize' })}
      ${sliderRowHtml({ id: 'readerMaxWidth', label: 'Ширина колонки текста', min: 560, max: 1040, step: 20, value: config.readerMaxWidth, unit: 'px', resetKey: 'readerMaxWidth' })}
    `;
  }

  function renderFramesSection() {
    const styleCards = FRAME_STYLES.map((st) => `
      <button type="button" class="th-frame-pick ${config.frameStyle === st.id ? 'active' : ''}" data-set-frame="${st.id}">
        <span class="th-frame-demo is-demo-${st.id}"></span>
        <strong>${st.name}</strong>
        <small>${st.desc}</small>
      </button>
    `).join('');

    return `
      <h2 class="th-sec-title">Рамки и Карточки</h2>
      <p class="th-sec-sub">Меняй форму карточек от строгих квадратов и 8-битных пикселей до неона и кибер-уголков.</p>

      <div class="th-group-title">Стиль рамок</div>
      <div class="th-frame-grid">${styleCards}</div>

      <div class="th-divider"></div>

      ${sliderRowHtml({ id: 'radius', label: 'Скругление углов (Radius)', min: 0, max: 28, value: config.radius, unit: 'px', resetKey: 'radius' })}
      ${sliderRowHtml({ id: 'borderWidth', label: 'Толщина рамки', min: 0, max: 4, value: config.borderWidth, unit: 'px', resetKey: 'borderWidth' })}
      ${sliderRowHtml({ id: 'shadowSize', label: 'Размер тени (Shadow)', min: 0, max: 60, value: config.shadowSize, unit: 'px', resetKey: 'shadowSize' })}
      ${sliderRowHtml({ id: 'cardOpacity', label: 'Прозрачность карточек', min: 15, max: 100, value: config.cardOpacity, unit: '%', resetKey: 'cardOpacity', hint: 'Уменьшай, чтобы сквозь карточки просвечивал фон.' })}
      ${sliderRowHtml({ id: 'cardBlur', label: 'Размытие под карточками (Стекло)', min: 0, max: 24, value: config.cardBlur, unit: 'px', resetKey: 'cardBlur' })}

      <div class="th-control-block">
        <div class="th-control-head">
          <label>Свой цвет рамок (пусто = авто)</label>
          <button type="button" class="th-reset-btn" data-reset="borderCustomColor" title="Вернуть авто-цвет">↺</button>
        </div>
        <div class="th-color-picker-row">
          <input type="color" class="th-color-swatch" data-color-key="borderCustomColor" value="${esc(config.borderCustomColor || config.accent)}">
          <input type="text" class="input-control th-hex-input" data-color-text="borderCustomColor" value="${esc(config.borderCustomColor)}" placeholder="Авто по теме">
        </div>
      </div>
    `;
  }

  function renderPanelsSection() {
    return `
      <h2 class="th-sec-title">Панели и Приветствие</h2>

      <div class="th-group-title">Приветствие в шапке</div>
      <label class="th-check-row" style="margin-bottom:10px;">
        <input type="checkbox" id="th-chk-greeting" ${config.showGreeting ? 'checked' : ''}>
        <span>Показывать приветствие в верхней панели</span>
      </label>

      <div class="th-seg-row" style="margin-bottom:10px;">
        <button type="button" class="th-seg-btn ${config.greetingMode === 'ru' ? 'active' : ''}" data-set-greet="ru">Добрый вечер</button>
        <button type="button" class="th-seg-btn ${config.greetingMode === 'en' ? 'active' : ''}" data-set-greet="en">Good evening</button>
        <button type="button" class="th-seg-btn ${config.greetingMode === 'custom' ? 'active' : ''}" data-set-greet="custom">Свой текст</button>
      </div>

      ${config.greetingMode === 'custom'
        ? `<div class="th-input-reset-row" style="margin-bottom:14px;">
             <input type="text" class="input-control" data-text-key="greetingCustomText" value="${esc(config.greetingCustomText)}" placeholder="Любая фраза в шапке...">
           </div>`
        : `<div class="th-input-reset-row" style="margin-bottom:14px;">
             <input type="text" class="input-control" data-text-key="greetingName" value="${esc(config.greetingName)}" placeholder="Твоё имя / ник (например, Nemeku)">
           </div>`
      }

      <div class="th-divider"></div>

      <div class="th-group-title">Верхняя панель</div>
      ${sliderRowHtml({ id: 'topbarHeight', label: 'Высота шапки', min: 44, max: 84, value: config.topbarHeight, unit: 'px', resetKey: 'topbarHeight' })}
      ${sliderRowHtml({ id: 'topbarOpacity', label: 'Прозрачность шапки', min: 0, max: 100, value: config.topbarOpacity, unit: '%', resetKey: 'topbarOpacity' })}
      ${sliderRowHtml({ id: 'topbarBlur', label: 'Размытие шапки', min: 0, max: 24, value: config.topbarBlur, unit: 'px', resetKey: 'topbarBlur' })}
      ${sliderRowHtml({ id: 'topbarFontSize', label: 'Размер шрифта шапки', min: 12, max: 24, value: config.topbarFontSize, unit: 'px', resetKey: 'topbarFontSize' })}
      <div class="th-control-block">
        <div class="th-control-head">
          <label>Свой цвет шапки (пусто = авто)</label>
          <button type="button" class="th-reset-btn" data-reset="topbarCustomBg" title="Вернуть авто">↺</button>
        </div>
        <div class="th-color-picker-row">
          <input type="color" class="th-color-swatch" data-color-key="topbarCustomBg" value="${esc(config.topbarCustomBg || '#181b22')}">
          <input type="text" class="input-control th-hex-input" data-color-text="topbarCustomBg" value="${esc(config.topbarCustomBg)}" placeholder="Авто по теме">
        </div>
      </div>

      <div class="th-divider"></div>

      <div class="th-group-title">Боковое меню</div>
      ${sliderRowHtml({ id: 'sidebarWidth', label: 'Ширина боковой панели', min: 150, max: 300, step: 4, value: config.sidebarWidth, unit: 'px', resetKey: 'sidebarWidth' })}
      ${sliderRowHtml({ id: 'sidebarOpacity', label: 'Прозрачность боковой панели', min: 0, max: 100, value: config.sidebarOpacity, unit: '%', resetKey: 'sidebarOpacity' })}
      ${sliderRowHtml({ id: 'sidebarBlur', label: 'Размытие боковой панели', min: 0, max: 24, value: config.sidebarBlur, unit: 'px', resetKey: 'sidebarBlur' })}
      ${sliderRowHtml({ id: 'sidebarFontSize', label: 'Размер шрифта пунктов меню', min: 11, max: 20, value: config.sidebarFontSize, unit: 'px', resetKey: 'sidebarFontSize' })}
      <div class="th-control-block">
        <div class="th-control-head">
          <label>Свой цвет боковой панели (пусто = авто)</label>
          <button type="button" class="th-reset-btn" data-reset="sidebarCustomBg" title="Вернуть авто">↺</button>
        </div>
        <div class="th-color-picker-row">
          <input type="color" class="th-color-swatch" data-color-key="sidebarCustomBg" value="${esc(config.sidebarCustomBg || '#181b22')}">
          <input type="text" class="input-control th-hex-input" data-color-text="sidebarCustomBg" value="${esc(config.sidebarCustomBg)}" placeholder="Авто по теме">
        </div>
      </div>
    `;
  }

  function renderCssSection() {
    return `
      <h2 class="th-sec-title">Свой CSS</h2>
      <p class="th-sec-sub">Полная свобода: любые CSS-правила применяются мгновенно поверх всей темы.</p>
      <textarea
        id="th-in-customCss"
        class="th-css-area"
        placeholder="/* Например:&#10;.topbar-brand h1 { letter-spacing: 2px; }&#10;*/"
        spellcheck="false"
      >${esc(config.customCss)}</textarea>
      <div class="th-btn-row" style="margin-top:10px;">
        <button type="button" class="btn btn-danger-ghost btn-sm" data-reset="customCss">Очистить CSS</button>
      </div>
    `;
  }

  // =========================================================================
  // 6. Выдвижная шторка и события
  // =========================================================================
  function renderDrawerContent() {
    const drawer = document.getElementById('th-drawer');
    if (!drawer) return;

    const navEl = drawer.querySelector('#th-drawer-nav');
    const bodyEl = drawer.querySelector('#th-drawer-body');
    const sections = getAllSections();

    navEl.innerHTML = sections.map((s) => `
      <button type="button" class="th-nav-item ${s.id === activeSectionId ? 'active' : ''}" data-th-sec="${s.id}">
        ${esc(s.label)}
      </button>
    `).join('');

    const customSec = extraSections.find((s) => s.id === activeSectionId);
    if (customSec && typeof customSec.render === 'function') {
      bodyEl.innerHTML = customSec.render(config);
      if (typeof customSec.bind === 'function') customSec.bind(bodyEl, config);
    } else if (activeSectionId === 'presets') bodyEl.innerHTML = renderPresetsSection();
    else if (activeSectionId === 'saved') bodyEl.innerHTML = renderSavedSection();
    else if (activeSectionId === 'color') { bodyEl.innerHTML = renderColorSection(); updateShadeStripLive(); }
    else if (activeSectionId === 'accent') bodyEl.innerHTML = renderAccentSection();
    else if (activeSectionId === 'font') bodyEl.innerHTML = renderFontSection();
    else if (activeSectionId === 'frames') bodyEl.innerHTML = renderFramesSection();
    else if (activeSectionId === 'panels') bodyEl.innerHTML = renderPanelsSection();
    else if (activeSectionId === 'css') bodyEl.innerHTML = renderCssSection();
  }

  function openDrawer() {
    const backdrop = document.getElementById('th-drawer-backdrop');
    if (!backdrop) return;
    renderDrawerContent();
    backdrop.classList.remove('hidden');
    requestAnimationFrame(() => backdrop.classList.add('is-open'));
  }

  function closeDrawer() {
    const backdrop = document.getElementById('th-drawer-backdrop');
    if (!backdrop) return;
    backdrop.classList.remove('is-open');
    setTimeout(() => backdrop.classList.add('hidden'), 220);
  }

  function mountUi() {
    const topbar = document.querySelector('.topbar');
    const actions = document.querySelector('.topbar-actions');
    if (topbar && actions && !document.getElementById('th-greeting')) {
      const greet = document.createElement('div');
      greet.id = 'th-greeting';
      greet.className = 'th-greeting';
      topbar.insertBefore(greet, actions);
      updateGreetingDom();
    }

    if (actions && !document.getElementById('btn-open-theme')) {
      const btn = document.createElement('button');
      btn.id = 'btn-open-theme';
      btn.type = 'button';
      btn.className = 'btn btn-secondary th-trigger-btn';
      btn.title = 'Персонализация интерфейса';
      btn.textContent = '🎨';
      actions.appendChild(btn);
      btn.addEventListener('click', openDrawer);
    }

    if (!document.getElementById('th-drawer-backdrop')) {
      const backdrop = document.createElement('div');
      backdrop.id = 'th-drawer-backdrop';
      backdrop.className = 'th-backdrop hidden';
      backdrop.innerHTML = `
        <div id="th-drawer" class="th-drawer" role="dialog" aria-label="Персонализация">
          <div class="th-drawer-sidebar">
            <div class="th-drawer-brand">Персонализация</div>
            <div id="th-drawer-nav" class="th-drawer-nav"></div>
          </div>
          <div class="th-drawer-main">
            <button type="button" id="th-drawer-close" class="th-drawer-close" title="Закрыть (Esc)">✕</button>
            <div id="th-drawer-body" class="th-drawer-body"></div>
          </div>
        </div>
      `;
      document.body.appendChild(backdrop);
      bindDrawerEvents(backdrop);
    }
  }

  function bindDrawerEvents(backdrop) {
    const drawer = backdrop.querySelector('#th-drawer');

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeDrawer();
    });

    drawer.querySelector('#th-drawer-close').addEventListener('click', closeDrawer);

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !backdrop.classList.contains('hidden')) {
        closeDrawer();
      }
    });

    drawer.addEventListener('click', (e) => {
      const navBtn = e.target.closest('[data-th-sec]');
      if (navBtn) {
        activeSectionId = navBtn.dataset.thSec;
        renderDrawerContent();
        return;
      }

      // Применить готовый пресет: сбрасываем все старые правки оформления + фоны на пресет
      const presetBtn = e.target.closest('[data-apply-preset]');
      if (presetBtn) {
        const p = PRESETS.find((x) => x.id === presetBtn.dataset.applyPreset);
        if (p) {
          const keepIdentity = {
            showGreeting: config.showGreeting,
            greetingName: config.greetingName,
            greetingMode: config.greetingMode,
            greetingCustomText: config.greetingCustomText
          };
          config = Object.assign({}, DEFAULT_CONFIG, keepIdentity, p.patch);
          saveConfigNow();
          applyTheme();
          if (plusExtension && typeof plusExtension.resetForPreset === 'function') {
            plusExtension.resetForPreset();
          }
          if (window.DiaryApp) window.DiaryApp.showToast(`Пресет «${p.name}» полностью применён`, 'success');
        }
        return;
      }

      // Сохранить текущую тему целиком (включая фоны, меню, иконки и вкладку из themes_plus.js)
      if (e.target.closest('#th-btn-save-current')) {
        const name = window.prompt('Название для твоей темы (например, МОЯ ТЕМИЩА):');
        if (!name || !name.trim()) return;
        const saved = lsRead(LS_SAVED_THEMES, []);
        const rootSt = getComputedStyle(document.documentElement);
        const plusSnapshot = plusExtension && typeof plusExtension.getState === 'function'
          ? plusExtension.getState()
          : null;

        saved.push({
          name: name.trim(),
          preview: [
            rootSt.getPropertyValue('--bg-app').trim() || '#111318',
            rootSt.getPropertyValue('--bg-elevated-solid').trim() || '#20242e',
            config.accent
          ],
          config: Object.assign({}, config),
          plusConfig: plusSnapshot
        });

        if (!lsWrite(LS_SAVED_THEMES, saved)) {
          if (window.DiaryApp) {
            window.DiaryApp.showToast('Не хватило места — встроенные гифки лучше хранить в папке media/', 'error');
          }
          return;
        }
        renderDrawerContent();
        if (window.DiaryApp) window.DiaryApp.showToast(`Тема «${name.trim()}» полностью сохранена`, 'success');
        return;
      }

      // Загрузить сохранённую тему целиком
      const loadSavedBtn = e.target.closest('[data-load-saved]');
      if (loadSavedBtn) {
        const saved = lsRead(LS_SAVED_THEMES, []);
        const item = saved[parseInt(loadSavedBtn.dataset.loadSaved, 10)];
        if (item && item.config) {
          config = Object.assign({}, DEFAULT_CONFIG, item.config);
          saveConfigNow();
          applyTheme();
          if (plusExtension) {
            if (item.plusConfig && typeof plusExtension.applyState === 'function') {
              plusExtension.applyState(item.plusConfig);
            } else if (typeof plusExtension.resetForPreset === 'function') {
              plusExtension.resetForPreset();
            }
          }
          if (window.DiaryApp) window.DiaryApp.showToast(`Загружена «${item.name}»`, 'success');
        }
        return;
      }

      // Удалить сохранённую тему
      const delSavedBtn = e.target.closest('[data-del-saved]');
      if (delSavedBtn) {
        e.stopPropagation();
        const saved = lsRead(LS_SAVED_THEMES, []);
        saved.splice(parseInt(delSavedBtn.dataset.delSaved, 10), 1);
        lsWrite(LS_SAVED_THEMES, saved);
        renderDrawerContent();
        return;
      }

      // Экспорт полной темы (.json)
      if (e.target.closest('#th-btn-export')) {
        const bundle = {
          __myDiaryThemeBundle: true,
          version: 2,
          config: Object.assign({}, config),
          plusConfig: plusExtension && typeof plusExtension.getState === 'function'
            ? plusExtension.getState()
            : null
        };
        const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'MyDiary_theme.json';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        return;
      }

      // Импорт темы
      if (e.target.closest('#th-btn-import')) {
        const fi = drawer.querySelector('#th-import-file');
        if (fi) fi.click();
        return;
      }

      // Сбросить вообще все настройки (themes.js + themes_plus.js)
      if (e.target.closest('#th-btn-reset-all')) {
        if (!window.confirm('Сбросить вообще все настройки оформления, фоны, иконки и вкладку к стандартному виду?')) return;
        config = Object.assign({}, DEFAULT_CONFIG);
        saveConfigNow();
        applyTheme();
        if (plusExtension && typeof plusExtension.resetAll === 'function') {
          plusExtension.resetAll();
        }
        renderDrawerContent();
        return;
      }

      const modeBtn = e.target.closest('[data-set-mode]');
      if (modeBtn) {
        config.mode = modeBtn.dataset.setMode;
        saveConfigNow();
        applyTheme();
        renderDrawerContent();
        return;
      }

      const dotBtn = e.target.closest('[data-pick-accent]');
      if (dotBtn) {
        config.accent = dotBtn.dataset.pickAccent;
        saveConfigNow();
        applyTheme();
        renderDrawerContent();
        return;
      }

      if (e.target.closest('#th-btn-rand-accent')) {
        const vivid = ACCENT_PALETTE.slice(13, 36);
        config.accent = vivid[Math.floor(Math.random() * vivid.length)];
        saveConfigNow();
        applyTheme();
        renderDrawerContent();
        return;
      }

      const fontBtn = e.target.closest('[data-set-font]');
      if (fontBtn) {
        const sep = fontBtn.dataset.setFont.indexOf(':');
        const key = fontBtn.dataset.setFont.slice(0, sep);
        const val = fontBtn.dataset.setFont.slice(sep + 1);
        config[key] = val;
        saveConfigNow();
        applyTheme();
        renderDrawerContent();
        return;
      }

      const boolBtn = e.target.closest('[data-set-bool]');
      if (boolBtn) {
        const [key, val] = boolBtn.dataset.setBool.split(':');
        config[key] = val === '1';
        saveConfigNow();
        applyTheme();
        renderDrawerContent();
        return;
      }

      const frameBtn = e.target.closest('[data-set-frame]');
      if (frameBtn) {
        config.frameStyle = frameBtn.dataset.setFrame;
        saveConfigNow();
        applyTheme();
        renderDrawerContent();
        return;
      }

      const greetBtn = e.target.closest('[data-set-greet]');
      if (greetBtn) {
        config.greetingMode = greetBtn.dataset.setGreet;
        saveConfigNow();
        applyTheme();
        renderDrawerContent();
        return;
      }

      const resetBtn = e.target.closest('[data-reset]');
      if (resetBtn) {
        const key = resetBtn.dataset.reset;
        if (key in DEFAULT_CONFIG) {
          config[key] = DEFAULT_CONFIG[key];
          saveConfigNow();
          applyTheme();
          renderDrawerContent();
        }
      }
    });

    drawer.addEventListener('input', (e) => {
      const t = e.target;

      if (t.matches('input.th-range[data-key]')) {
        const key = t.dataset.key;
        const unit = t.dataset.unit || '';
        config[key] = Number(t.value);
        const valEl = drawer.querySelector(`#th-val-${key}`);
        if (valEl) valEl.textContent = `${t.value}${unit}`;
        applyTheme();
        saveConfigDebounced();
        return;
      }

      if (t.id === 'th-accent-picker') {
        config.accent = t.value;
        const hexIn = drawer.querySelector('#th-accent-hex');
        if (hexIn) hexIn.value = t.value;
        applyTheme();
        saveConfigDebounced();
        return;
      }

      if (t.id === 'th-accent-hex') {
        const v = t.value.trim();
        if (/^#[0-9a-f]{6}$/i.test(v)) {
          config.accent = v;
          const pk = drawer.querySelector('#th-accent-picker');
          if (pk) pk.value = v;
          applyTheme();
          saveConfigDebounced();
        }
        return;
      }

      if (t.dataset.colorKey) {
        const key = t.dataset.colorKey;
        config[key] = t.value;
        const txt = drawer.querySelector(`[data-color-text="${key}"]`);
        if (txt) txt.value = t.value;
        applyTheme();
        saveConfigDebounced();
        return;
      }

      if (t.dataset.colorText) {
        const key = t.dataset.colorText;
        const v = t.value.trim();
        if (v === '' || /^#[0-9a-f]{6}$/i.test(v)) {
          config[key] = v;
          if (v) {
            const pk = drawer.querySelector(`[data-color-key="${key}"]`);
            if (pk) pk.value = v;
          }
          applyTheme();
          saveConfigDebounced();
        }
        return;
      }

      if (t.dataset.textKey) {
        config[t.dataset.textKey] = t.value;
        applyTheme();
        saveConfigDebounced();
        return;
      }

      if (t.id === 'th-in-customCss') {
        config.customCss = t.value;
        applyTheme();
        saveConfigDebounced();
      }
    });

    drawer.addEventListener('change', async (e) => {
      const t = e.target;

      if (t.id === 'th-chk-rand-accent') {
        config.randomAccentOnLoad = t.checked;
        saveConfigNow();
      } else if (t.id === 'th-chk-greeting') {
        config.showGreeting = t.checked;
        saveConfigNow();
        applyTheme();
      } else if (t.id === 'th-import-file') {
        const file = t.files && t.files[0];
        if (!file) return;
        try {
          const imported = JSON.parse(await file.text());
          if (imported && imported.__myDiaryThemeBundle && imported.config) {
            config = Object.assign({}, DEFAULT_CONFIG, imported.config);
            saveConfigNow();
            applyTheme();
            if (plusExtension && imported.plusConfig && typeof plusExtension.applyState === 'function') {
              plusExtension.applyState(imported.plusConfig);
            }
          } else {
            config = Object.assign({}, DEFAULT_CONFIG, imported);
            saveConfigNow();
            applyTheme();
            if (plusExtension && typeof plusExtension.resetForPreset === 'function') {
              plusExtension.resetForPreset();
            }
          }
          renderDrawerContent();
          if (window.DiaryApp) window.DiaryApp.showToast('Тема успешно импортирована!', 'success');
        } catch (err) {
          if (window.DiaryApp) window.DiaryApp.showToast('Неверный формат файла темы', 'error');
        }
        t.value = '';
      }
    });
  }

  // =========================================================================
  // 7. CSS интеграция
  // =========================================================================
  function injectCoreThemeStyles() {
    if (document.getElementById('theme-engine-css')) return;
    const style = document.createElement('style');
    style.id = 'theme-engine-css';
    style.textContent = `
      html, body {
        font-family: var(--font-ui);
        font-weight: var(--font-ui-weight, 400);
        font-style: var(--font-ui-style, normal);
      }

      .topbar-brand h1,
      .th-greeting,
      .reader-title,
      .st-card-head h3,
      .ar-card-head h3,
      .ed-heading,
      .placeholder-card h2,
      .empty-state h2,
      .st-kpi-value {
        font-family: var(--font-display, var(--font-ui));
        font-weight: var(--font-display-weight, 700);
        font-style: var(--font-display-style, normal);
      }

      .btn-primary,
      .ar-tl-year-pill,
      .ed-m-order {
        color: var(--accent-contrast, #0e121a) !important;
      }

      .topbar {
        background: var(--th-topbar-bg, var(--bg-surface)) !important;
        backdrop-filter: blur(var(--th-topbar-blur, 0px));
        -webkit-backdrop-filter: blur(var(--th-topbar-blur, 0px));
        z-index: 20;
      }

      .topbar-brand h1 {
        font-size: var(--th-topbar-fs, 16px) !important;
      }

      .th-greeting {
        font-size: var(--th-topbar-fs, 16px);
        color: var(--text-primary);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        padding: 0 12px;
        opacity: 0.94;
      }

      .th-trigger-btn {
        font-size: 16px;
        padding: 6px 11px;
      }

      .sidebar {
        background: var(--th-sidebar-bg, var(--bg-surface)) !important;
        backdrop-filter: blur(var(--th-sidebar-blur, 0px));
        -webkit-backdrop-filter: blur(var(--th-sidebar-blur, 0px));
        z-index: 15;
      }

      .nav-btn {
        font-size: var(--th-sidebar-fs, 14px) !important;
      }

      .feed-list-pane {
        background: var(--bg-surface) !important;
        backdrop-filter: blur(var(--th-card-blur, 0px));
      }

      .feed-reader-pane {
        background: transparent !important;
      }

      .reader-article {
        max-width: var(--th-reader-width, 740px) !important;
        padding: 26px 30px;
        border-radius: var(--radius-lg);
        background: var(--bg-surface);
        border: var(--th-frame-bw, 1px) solid var(--th-frame-border, var(--border-subtle));
        box-shadow: var(--th-card-shadow, none);
        backdrop-filter: blur(var(--th-card-blur, 0px));
      }

      .reader-body {
        font-size: var(--th-reader-fs, 16px) !important;
        color: var(--text-primary) !important;
      }

      .st-card,
      .st-kpi,
      .ar-card,
      .ed-card,
      .placeholder-card {
        border-width: var(--th-frame-bw, 1px) !important;
        border-color: var(--th-frame-border, var(--border-subtle)) !important;
        box-shadow: var(--th-card-shadow, none);
        backdrop-filter: blur(var(--th-card-blur, 0px));
        -webkit-backdrop-filter: blur(var(--th-card-blur, 0px));
      }

      /* 8 стилей рамок */
      html[data-frame-style="square"] .st-card,
      html[data-frame-style="square"] .st-kpi,
      html[data-frame-style="square"] .ar-card,
      html[data-frame-style="square"] .ed-card,
      html[data-frame-style="square"] .placeholder-card,
      html[data-frame-style="square"] .reader-article,
      html[data-frame-style="square"] .btn,
      html[data-frame-style="square"] .input-control,
      html[data-frame-style="square"] .select-control,
      html[data-frame-style="square"] .entry-card {
        border-radius: 0 !important;
      }

      html[data-frame-style="double"] .st-card,
      html[data-frame-style="double"] .st-kpi,
      html[data-frame-style="double"] .ar-card,
      html[data-frame-style="double"] .ed-card,
      html[data-frame-style="double"] .placeholder-card,
      html[data-frame-style="double"] .reader-article {
        border-style: double !important;
        border-width: max(4px, var(--th-frame-bw, 1px)) !important;
      }

      html[data-frame-style="dashed"] .st-card,
      html[data-frame-style="dashed"] .st-kpi,
      html[data-frame-style="dashed"] .ar-card,
      html[data-frame-style="dashed"] .ed-card,
      html[data-frame-style="dashed"] .placeholder-card,
      html[data-frame-style="dashed"] .reader-article {
        border-style: dashed !important;
        border-width: max(2px, var(--th-frame-bw, 1px)) !important;
      }

      html[data-frame-style="pixel"] .st-card,
      html[data-frame-style="pixel"] .st-kpi,
      html[data-frame-style="pixel"] .ar-card,
      html[data-frame-style="pixel"] .ed-card,
      html[data-frame-style="pixel"] .placeholder-card,
      html[data-frame-style="pixel"] .reader-article {
        border-radius: 0 !important;
        border: 2px solid var(--th-frame-border, var(--border-strong)) !important;
        box-shadow:
          4px 4px 0 0 var(--accent),
          inset -2px -2px 0 0 rgba(0, 0, 0, 0.35),
          inset 2px 2px 0 0 rgba(255, 255, 255, 0.1) !important;
      }

      html[data-frame-style="neon"] .st-card,
      html[data-frame-style="neon"] .st-kpi,
      html[data-frame-style="neon"] .ar-card,
      html[data-frame-style="neon"] .ed-card,
      html[data-frame-style="neon"] .placeholder-card,
      html[data-frame-style="neon"] .reader-article {
        border-color: var(--accent) !important;
        box-shadow:
          0 0 16px rgba(var(--accent-rgb), 0.36),
          inset 0 0 12px rgba(var(--accent-rgb), 0.12) !important;
      }

      html[data-frame-style="brackets"] .st-card,
      html[data-frame-style="brackets"] .st-kpi,
      html[data-frame-style="brackets"] .ar-card,
      html[data-frame-style="brackets"] .ed-card,
      html[data-frame-style="brackets"] .placeholder-card,
      html[data-frame-style="brackets"] .reader-article {
        background-image:
          linear-gradient(to right, var(--accent) 16px, transparent 16px),
          linear-gradient(to bottom, var(--accent) 16px, transparent 16px),
          linear-gradient(to left, var(--accent) 16px, transparent 16px),
          linear-gradient(to bottom, var(--accent) 16px, transparent 16px),
          linear-gradient(to right, var(--accent) 16px, transparent 16px),
          linear-gradient(to top, var(--accent) 16px, transparent 16px),
          linear-gradient(to left, var(--accent) 16px, transparent 16px),
          linear-gradient(to top, var(--accent) 16px, transparent 16px) !important;
        background-position:
          0 0, 0 0,
          100% 0, 100% 0,
          0 100%, 0 100%,
          100% 100%, 100% 100% !important;
        background-size: 16px 2px, 2px 16px !important;
        background-repeat: no-repeat !important;
      }

      html[data-frame-style="ornate"] .st-card,
      html[data-frame-style="ornate"] .st-kpi,
      html[data-frame-style="ornate"] .ar-card,
      html[data-frame-style="ornate"] .ed-card,
      html[data-frame-style="ornate"] .placeholder-card,
      html[data-frame-style="ornate"] .reader-article {
        border: 2px solid var(--th-frame-border, var(--border-strong)) !important;
        outline: 1px solid rgba(var(--accent-rgb), 0.55) !important;
        outline-offset: -6px !important;
      }

      /* Выдвижная шторка */
      .th-backdrop {
        position: fixed;
        inset: 0;
        z-index: 2500;
        background: rgba(0, 0, 0, 0.16);
        display: flex;
        justify-content: flex-end;
        opacity: 0;
        transition: opacity 0.2s ease;
      }

      .th-backdrop.is-open { opacity: 1; }

      .th-drawer {
        width: 650px;
        max-width: 96vw;
        height: 100%;
        display: flex;
        background: var(--bg-surface-solid, #181b22);
        color: var(--text-primary);
        border-left: 1px solid var(--border-strong);
        box-shadow: -16px 0 48px rgba(0, 0, 0, 0.55);
        transform: translateX(36px);
        transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
      }

      .th-backdrop.is-open .th-drawer { transform: translateX(0); }

      .th-drawer-sidebar {
        width: 168px;
        flex-shrink: 0;
        background: var(--bg-app);
        border-right: 1px solid var(--border-subtle);
        display: flex;
        flex-direction: column;
      }

      .th-drawer-brand {
        padding: 16px 14px;
        font-size: 13.5px;
        font-weight: 700;
        background: var(--accent);
        color: var(--accent-contrast, #0e121a);
        letter-spacing: 0.3px;
      }

      .th-drawer-nav {
        padding: 8px 0;
        display: flex;
        flex-direction: column;
        overflow-y: auto;
      }

      .th-nav-item {
        width: 100%;
        text-align: left;
        padding: 10px 15px;
        border: none;
        border-left: 3px solid transparent;
        background: transparent;
        color: var(--text-secondary);
        font-family: inherit;
        font-size: 13.5px;
        font-weight: 500;
        cursor: pointer;
        transition: background 0.12s ease, color 0.12s ease;
      }

      .th-nav-item:hover {
        background: var(--bg-elevated-solid, #20242e);
        color: var(--text-primary);
      }

      .th-nav-item.active {
        background: var(--accent-soft);
        color: var(--accent);
        border-left-color: var(--accent);
      }

      .th-drawer-main {
        flex: 1;
        min-width: 0;
        position: relative;
        display: flex;
        flex-direction: column;
      }

      .th-drawer-close {
        position: absolute;
        top: 14px;
        right: 16px;
        z-index: 5;
        width: 34px;
        height: 34px;
        border-radius: 50%;
        border: 1px solid var(--border-subtle);
        background: var(--bg-elevated-solid, #20242e);
        color: var(--text-primary);
        cursor: pointer;
        font-size: 15px;
      }

      .th-drawer-close:hover { border-color: var(--accent); color: var(--accent); }

      .th-drawer-body {
        flex: 1;
        overflow-y: auto;
        padding: 24px 26px 48px;
      }

      .th-sec-title {
        margin: 0 0 6px;
        font-size: 20px;
        font-family: var(--font-display, var(--font-ui));
        padding-right: 36px;
      }

      .th-sec-sub { margin: 0 0 18px; font-size: 13px; color: var(--text-secondary); line-height: 1.45; }
      .th-sec-sub code { font-family: var(--font-mono); color: var(--accent); }
      .th-group-title { font-size: 13px; font-weight: 700; color: var(--text-primary); margin: 0 0 10px; }
      .th-divider { height: 1px; background: var(--border-subtle); margin: 18px 0; }
      .th-hint { font-size: 12px; color: var(--text-muted); margin-top: 5px; line-height: 1.4; }
      .th-empty { padding: 20px; border-radius: 8px; border: 1px dashed var(--border-strong); text-align: center; font-size: 13px; color: var(--text-muted); }

      .th-preset-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(126px, 1fr));
        gap: 10px;
      }

      .th-saved-wrap { position: relative; }

      .th-preset-card {
        width: 100%;
        padding: 0;
        border: 1px solid var(--border-subtle);
        border-radius: 8px;
        overflow: hidden;
        background: transparent;
        cursor: pointer;
        transition: transform 0.14s ease, border-color 0.14s ease;
      }

      .th-preset-card:hover { transform: translateY(-2px); border-color: var(--accent); }

      .th-preset-swatch {
        position: relative;
        height: 64px;
        padding: 8px 10px;
        display: flex;
        align-items: flex-start;
        overflow: hidden;
      }

      .th-preset-name {
        font-size: 11.5px;
        font-weight: 600;
        text-align: left;
        position: relative;
        z-index: 2;
      }

      .th-preset-corner {
        position: absolute;
        right: -8px;
        bottom: -8px;
        width: 30px;
        height: 30px;
        border-radius: 10px 0 0 0;
      }

      .th-saved-del {
        position: absolute;
        top: 4px;
        right: 4px;
        width: 22px;
        height: 22px;
        border-radius: 50%;
        border: none;
        background: rgba(0, 0, 0, 0.65);
        color: #fff;
        font-size: 11px;
        cursor: pointer;
        z-index: 3;
      }

      .th-saved-del:hover { background: var(--danger); }

      .th-control-block { margin-bottom: 15px; }
      .th-control-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 6px;
        font-size: 13px;
        color: var(--text-secondary);
      }

      .th-val-group { display: flex; align-items: center; gap: 6px; }
      .th-val-pill {
        min-width: 48px;
        text-align: center;
        padding: 2px 8px;
        border-radius: 5px;
        background: var(--bg-app);
        border: 1px solid var(--border-subtle);
        font-size: 12px;
        color: var(--text-primary);
        font-variant-numeric: tabular-nums;
      }

      .th-reset-btn {
        width: 28px;
        height: 28px;
        border-radius: 6px;
        border: 1px solid var(--border-subtle);
        background: var(--bg-elevated-solid, #20242e);
        color: var(--text-secondary);
        cursor: pointer;
        font-size: 14px;
        flex-shrink: 0;
      }

      .th-reset-btn:hover { color: var(--accent); border-color: var(--accent); }

      .th-range {
        width: 100%;
        accent-color: var(--accent);
        cursor: pointer;
      }

      .th-hue-wrap .th-range {
        -webkit-appearance: none;
        appearance: none;
        height: 10px;
        border-radius: 99px;
        background: linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00);
      }

      .th-hue-wrap .th-range::-webkit-slider-thumb {
        -webkit-appearance: none;
        width: 18px;
        height: 18px;
        border-radius: 50%;
        background: #fff;
        border: 2px solid #111;
        cursor: pointer;
      }

      .th-shade-strip {
        display: flex;
        height: 28px;
        border-radius: 8px;
        overflow: hidden;
        border: 1px solid var(--border-strong);
      }

      .th-shade-cell { flex: 1; }

      .th-accent-grid {
        display: grid;
        grid-template-columns: repeat(12, 1fr);
        gap: 7px;
        margin-bottom: 16px;
      }

      .th-accent-dot {
        aspect-ratio: 1 / 1;
        border-radius: 50%;
        border: 2px solid transparent;
        cursor: pointer;
        transition: transform 0.12s ease, border-color 0.12s ease;
      }

      .th-accent-dot:hover { transform: scale(1.18); }
      .th-accent-dot.active { border-color: #fff; box-shadow: 0 0 0 2px var(--bg-app); transform: scale(1.15); }

      .th-color-picker-row {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-bottom: 12px;
      }

      .th-color-swatch {
        width: 48px;
        height: 36px;
        border: 1px solid var(--border-strong);
        border-radius: 6px;
        background: transparent;
        cursor: pointer;
        padding: 2px;
      }

      .th-hex-input { width: 128px; font-family: var(--font-mono); }

      .th-check-row {
        display: flex;
        align-items: center;
        gap: 9px;
        font-size: 13.5px;
        color: var(--text-primary);
        cursor: pointer;
        user-select: none;
      }

      .th-check-row input { width: 16px; height: 16px; accent-color: var(--accent); cursor: pointer; }

      .th-seg-row { display: flex; gap: 6px; flex-wrap: wrap; }
      .th-seg-btn {
        flex: 1;
        min-width: 96px;
        padding: 8px 10px;
        border-radius: 6px;
        border: 1px solid var(--border-subtle);
        background: var(--bg-elevated-solid, #20242e);
        color: var(--text-secondary);
        font-family: inherit;
        font-size: 13px;
        cursor: pointer;
      }

      .th-seg-btn.active {
        background: var(--accent-soft);
        border-color: var(--accent);
        color: var(--accent);
        font-weight: 600;
      }

      .th-input-reset-row { display: flex; gap: 8px; align-items: center; margin-bottom: 8px; }
      .th-chip-row { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 14px; }
      .th-chip {
        padding: 4px 10px;
        border-radius: 99px;
        border: 1px solid var(--border-subtle);
        background: var(--bg-elevated-solid, #20242e);
        color: var(--text-secondary);
        font-family: inherit;
        font-size: 12px;
        cursor: pointer;
      }

      .th-chip.active { background: var(--accent-soft); border-color: var(--accent); color: var(--accent); }
      .th-btn-row { display: flex; flex-wrap: wrap; gap: 8px; }

      .th-frame-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(112px, 1fr));
        gap: 8px;
      }

      .th-frame-pick {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 5px;
        padding: 10px 8px;
        border-radius: 8px;
        border: 1px solid var(--border-subtle);
        background: var(--bg-elevated-solid, #20242e);
        color: var(--text-primary);
        font-family: inherit;
        cursor: pointer;
        text-align: center;
      }

      .th-frame-pick strong { font-size: 12px; }
      .th-frame-pick small { font-size: 10.5px; color: var(--text-muted); }
      .th-frame-pick.active { border-color: var(--accent); background: var(--accent-soft); }

      .th-frame-demo {
        width: 44px;
        height: 26px;
        background: var(--bg-app);
        border: 1.5px solid var(--text-secondary);
        border-radius: 6px;
      }

      .is-demo-square   { border-radius: 0; }
      .is-demo-double   { border-style: double; border-width: 4px; }
      .is-demo-dashed   { border-style: dashed; border-width: 2px; }
      .is-demo-pixel    { border-radius: 0; border: 2px solid var(--text-primary); box-shadow: 3px 3px 0 var(--accent); }
      .is-demo-neon     { border-color: var(--accent); box-shadow: 0 0 10px var(--accent); }
      .is-demo-brackets { border: 1px solid transparent; background: linear-gradient(to right, var(--accent) 8px, transparent 8px) 0 0 / 8px 2px no-repeat, linear-gradient(to bottom, var(--accent) 8px, transparent 8px) 0 0 / 2px 8px no-repeat, linear-gradient(to left, var(--accent) 8px, transparent 8px) 100% 100% / 8px 2px no-repeat, linear-gradient(to top, var(--accent) 8px, transparent 8px) 100% 100% / 2px 8px no-repeat, var(--bg-app); }
      .is-demo-ornate   { outline: 1px solid var(--accent); outline-offset: -4px; }

      .th-css-area {
        width: 100%;
        min-height: 260px;
        padding: 12px;
        border-radius: 8px;
        border: 1px solid var(--border-subtle);
        background: var(--bg-app);
        color: var(--text-primary);
        font-family: var(--font-mono);
        font-size: 12.5px;
        line-height: 1.5;
        resize: vertical;
      }

      @media (max-width: 720px) {
        .th-greeting { display: none; }
        .th-drawer { flex-direction: column; }
        .th-drawer-sidebar { width: 100%; border-right: none; border-bottom: 1px solid var(--border-subtle); }
        .th-drawer-nav { flex-direction: row; overflow-x: auto; padding: 6px; gap: 4px; }
        .th-nav-item { width: auto; white-space: nowrap; border-left: none; border-bottom: 2px solid transparent; padding: 7px 12px; }
        .th-nav-item.active { border-bottom-color: var(--accent); }
      }
    `;
    document.head.appendChild(style);
  }

  // =========================================================================
  // 8. Публичное API window.DiaryTheme
  // =========================================================================
  window.DiaryTheme = {
    getConfig: () => config,
    updateConfig(patch) {
      Object.assign(config, patch);
      saveConfigNow();
      applyTheme();
    },
    applyAll: applyTheme,
    rerenderDrawer: renderDrawerContent,
    registerSection(def) {
      if (!extraSections.some((s) => s.id === def.id)) {
        extraSections.push(def);
      }
    },
    registerExtension(ext) {
      plusExtension = ext;
    }
  };

  applyTheme();

  document.addEventListener('DOMContentLoaded', () => {
    setTimeout(mountUi, 0);
  });
})();