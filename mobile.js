(function () {
  'use strict';

  const MOBILE_BP = 820;
  const isMobile = () => window.innerWidth <= MOBILE_BP;

  // 1. Мобильные стили + стили меню экспорта + гарантированный скролл «Персонализации»
  const style = document.createElement('style');
  style.id = 'mydiary-mobile-styles';
  style.textContent = `
    .mob-reader-bar {
      display: none;
    }

    /* Всплывающее меню «Экспорт / Бэкап» (работает и на ПК, и на телефоне) */
    .mob-export-menu {
      position: fixed;
      z-index: 1200;
      min-width: 230px;
      padding: 6px;
      border-radius: 12px;
      background: var(--bg-panel, #0f172a);
      border: 1px solid var(--border, rgba(148, 163, 184, 0.25));
      box-shadow: 0 14px 36px rgba(0, 0, 0, 0.45);
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .mob-export-menu.hidden {
      display: none !important;
    }

    .mob-export-item {
      width: 100%;
      padding: 10px 12px;
      border: none;
      border-radius: 8px;
      background: transparent;
      color: var(--text-primary, #f1f5f9);
      font-family: inherit;
      text-align: left;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      gap: 2px;
      transition: background 0.15s ease;
    }

    .mob-export-item:hover {
      background: var(--accent-soft, rgba(56, 189, 248, 0.16));
    }

    .mob-export-item strong {
      font-size: 13.5px;
      color: var(--text-primary, #f1f5f9);
    }

    .mob-export-item span {
      font-size: 11.5px;
      color: var(--text-secondary, #94a3b8);
    }

    @media (max-width: 820px) {
      html, body {
        height: 100dvh !important;
        overflow: hidden;
        -webkit-tap-highlight-color: transparent;
      }

      .app-shell {
        height: 100dvh !important;
        display: flex;
        flex-direction: column;
      }

      /* Компактная шапка — MyDiary Local видно целиком */
      .topbar {
        height: 52px !important;
        min-height: 52px !important;
        padding: 0 10px !important;
        gap: 6px !important;
      }

      .topbar-brand {
        min-width: 0;
        flex: 1 1 auto;
        gap: 6px !important;
      }

      .topbar-brand h1 {
        font-size: 14.5px !important;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      #app-stats-summary,
      .th-greeting {
        display: none !important;
      }

      .topbar-actions {
        gap: 6px !important;
        flex-shrink: 0;
        display: flex;
        align-items: center;
      }

      /* Квадратные кнопки-иконки в шапке на телефоне */
      .topbar-actions .mob-icon-btn {
        width: 36px !important;
        height: 36px !important;
        min-width: 36px !important;
        padding: 0 !important;
        font-size: 0 !important;
        line-height: 1 !important;
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        position: relative;
      }

      .topbar-actions .mob-icon-btn > * {
        display: none !important;
      }

      .topbar-actions .mob-icon-btn::before {
        content: attr(data-mob-icon);
        font-size: 17px !important;
        line-height: 1 !important;
        display: block;
      }

      /* Тело приложения и нижняя панель навигации */
      .app-body {
        flex: 1;
        min-height: 0;
        flex-direction: column !important;
        position: relative;
      }

      .sidebar {
        position: fixed !important;
        left: 0 !important;
        right: 0 !important;
        bottom: 0 !important;
        top: auto !important;
        width: 100% !important;
        min-width: 0 !important;
        height: calc(60px + env(safe-area-inset-bottom, 0px)) !important;
        padding: 4px 6px env(safe-area-inset-bottom, 0px) !important;
        z-index: 850 !important;
        border-right: none !important;
        border-top: 1px solid var(--border, rgba(255,255,255,0.12)) !important;
        display: flex !important;
        align-items: center;
        justify-content: center;
      }

      .sidebar-footer {
        display: none !important;
      }

      .sidebar-nav {
        width: 100%;
        height: 52px;
        display: flex !important;
        flex-direction: row !important;
        align-items: center;
        justify-content: space-around;
        gap: 4px !important;
        padding: 0 !important;
      }

      .nav-btn {
        flex: 1;
        min-width: 0;
        height: 48px;
        padding: 4px 2px !important;
        display: flex !important;
        flex-direction: column !important;
        align-items: center !important;
        justify-content: center !important;
        gap: 3px !important;
        border-radius: 10px !important;
      }

      .nav-icon {
        font-size: 19px !important;
        line-height: 1 !important;
      }

      .nav-label {
        font-size: 10.5px !important;
        line-height: 1.1 !important;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        max-width: 100%;
      }

      /* Основная сцена с отступом под нижнее меню */
      .main-stage {
        flex: 1;
        min-height: 0;
        width: 100% !important;
        height: auto !important;
        padding-bottom: calc(60px + env(safe-area-inset-bottom, 0px)) !important;
        overflow: hidden;
      }

      .tab-panel {
        height: 100% !important;
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
      }

      /* ЛЕНТА: сначала список, по клику — запись на весь экран */
      #tab-feed {
        overflow: hidden !important;
      }

      .feed-layout {
        display: block !important;
        height: 100% !important;
        position: relative;
      }

      .feed-list-pane {
        width: 100% !important;
        max-width: none !important;
        min-width: 0 !important;
        height: 100% !important;
        border-right: none !important;
        display: flex !important;
        flex-direction: column;
      }

      .feed-reader-pane {
        display: none !important;
        width: 100% !important;
        height: 100% !important;
        padding: 10px 12px 24px !important;
        overflow-y: auto !important;
        -webkit-overflow-scrolling: touch;
      }

      #tab-feed.mob-reading .feed-list-pane {
        display: none !important;
      }

      #tab-feed.mob-reading .feed-reader-pane {
        display: block !important;
      }

      .mob-reader-bar {
        display: flex !important;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        position: sticky;
        top: 0;
        z-index: 20;
        margin: -10px -12px 12px;
        padding: 10px 12px;
        background: var(--bg-panel, rgba(15, 23, 42, 0.94));
        backdrop-filter: blur(10px);
        border-bottom: 1px solid var(--border, rgba(255,255,255,0.1));
      }

      .reader-article {
        padding: 16px 14px !important;
      }

      .reader-header {
        flex-direction: column !important;
        align-items: flex-start !important;
        gap: 10px !important;
      }

      .reader-nav {
        width: 100%;
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }

      .reader-title {
        font-size: 21px !important;
        line-height: 1.25 !important;
      }

      /* РЕДАКТОР */
      #tab-editor {
        padding: 12px 10px 28px !important;
      }

      .ed-topbar {
        flex-direction: column !important;
        align-items: stretch !important;
        gap: 10px !important;
      }

      .ed-topbar-actions {
        display: flex;
        gap: 8px;
      }

      .ed-topbar-actions .btn {
        flex: 1;
        justify-content: center;
      }

      .ed-card {
        padding: 12px !important;
      }

      .ed-meta-row {
        flex-wrap: wrap !important;
        gap: 8px !important;
      }

      .ed-date-input {
        flex: 1 1 135px !important;
      }

      .ed-title-input {
        flex: 1 1 100% !important;
        order: 3;
      }

      .ed-textarea,
      .input-control,
      .select-control {
        font-size: 16px !important;
      }

      .ed-textarea {
        min-height: 38vh !important;
      }

      .ed-toolbar {
        flex-wrap: wrap !important;
        gap: 6px !important;
      }

      .ed-memory-banner {
        flex-wrap: wrap !important;
        gap: 8px !important;
        padding: 11px 12px !important;
      }

      /* СТАТИСТИКА и АРХИВ */
      #tab-stats,
      #tab-archive {
        padding: 12px 10px 28px !important;
      }

      .st-two-col,
      .st-kpi-grid,
      .ar-two-col,
      .ar-grid {
        grid-template-columns: 1fr !important;
      }

      .st-card,
      .ar-card {
        padding: 14px 12px !important;
        overflow-x: auto;
      }

      /* ШТОРКА ПЕРСОНАЛИЗАЦИИ: 100% ширина, поверх нижнего меню и плавная прокрутка вверх-вниз */
      .th-drawer,
      #th-drawer,
      .th-modal {
        width: 100vw !important;
        max-width: 100vw !important;
        height: 100dvh !important;
        max-height: 100dvh !important;
        z-index: 960 !important;
        overflow-y: auto !important;
        -webkit-overflow-scrolling: touch !important;
        overscroll-behavior: contain;
      }

      .th-drawer [class*="body"],
      .th-drawer [class*="content"],
      .th-drawer [class*="main"],
      .th-drawer [class*="scroll"],
      #th-drawer [class*="body"],
      #th-drawer [class*="content"],
      #th-drawer [class*="main"],
      #th-drawer [class*="scroll"] {
        min-height: 0 !important;
        overflow-y: auto !important;
        -webkit-overflow-scrolling: touch !important;
        padding-bottom: 56px !important;
      }

      .th-drawer [class*="tabs"],
      #th-drawer [class*="tabs"] {
        overflow-x: auto !important;
        -webkit-overflow-scrolling: touch !important;
        flex-shrink: 0 !important;
      }

      /* Тосты выше нижнего меню */
      .toast-container {
        bottom: calc(70px + env(safe-area-inset-bottom, 0px)) !important;
        left: 10px !important;
        right: 10px !important;
      }
    }
  `;
  document.head.appendChild(style);

  // 2. Экспорт всех записей в читаемый .txt (формат MyDiary)
  function exportEntriesAsTxt() {
    const App = window.DiaryApp;
    const entries = (App && typeof App.getEntries === 'function')
      ? App.getEntries()
      : (App && App.state && Array.isArray(App.state.entries) ? App.state.entries : []);

    if (!entries || entries.length === 0) {
      if (App && App.showToast) App.showToast('Нет записей для экспорта в .txt', 'error');
      return;
    }

    const sorted = [...entries].sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
    const chunks = sorted.map((e) => {
      const dateStr = e.date || '';
      const titleStr = (e.title || 'Без заголовка').trim();
      const bodyStr = (e.body || e.text || '').trim();
      const tagsLine = Array.isArray(e.tags) && e.tags.length > 0
        ? `\n${e.tags.map((t) => (t.startsWith('#') ? t : `#${t}`)).join(' ')}`
        : '';
      return `${dateStr}\n${titleStr}${tagsLine}\n\n${bodyStr}`;
    });

    const content = chunks.join('\n\n========================================\n\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const today = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `MyDiary_export_${today}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    if (App && App.showToast) {
      App.showToast(`Экспортировано в .txt (${entries.length} зап.)`, 'success');
    }
  }

  // 3. Квадратные кнопки на мобильном + выпадающее меню «Экспорт (.txt / .json)»
  let bypassBackupClick = false;

  function setupTopbarIconsAndExport() {
    const actions = document.querySelector('.topbar-actions');
    if (!actions) return;

    const importBtn = document.getElementById('btn-import');
    if (importBtn && !importBtn.dataset.mobIcon) {
      importBtn.classList.add('mob-icon-btn');
      importBtn.dataset.mobIcon = '📥';
      importBtn.title = 'Импорт .txt / .json';
    }

    // Ищем кнопку Бэкапа, добавленную app.js
    const backupBtn = Array.from(actions.querySelectorAll('button')).find((b) => {
      if (b.id === 'btn-import' || b.id === 'btn-cloud-sync' || b.id === 'btn-clear-db') return false;
      const txt = (b.textContent || '').toLowerCase();
      const id = (b.id || '').toLowerCase();
      return txt.includes('бэкап') || txt.includes('экспорт') || id.includes('backup') || id.includes('export');
    });

    if (backupBtn && !backupBtn.dataset.mobExportBound) {
      backupBtn.dataset.mobExportBound = '1';
      backupBtn.classList.add('mob-icon-btn');
      backupBtn.dataset.mobIcon = '📤';
      backupBtn.title = 'Экспорт (.txt) и полный бэкап (.json)';
      if ((backupBtn.textContent || '').toLowerCase().includes('бэкап')) {
        backupBtn.textContent = '📤 Экспорт';
      }

      let menu = document.getElementById('mob-export-menu');
      if (!menu) {
        menu = document.createElement('div');
        menu.id = 'mob-export-menu';
        menu.className = 'mob-export-menu hidden';
        menu.innerHTML = `
          <button type="button" class="mob-export-item" data-exp="json">
            <strong>💾 Полный бэкап (.json)</strong>
            <span>Записи, скриншоты, теги, темы и ачивки</span>
          </button>
          <button type="button" class="mob-export-item" data-exp="txt">
            <strong>📄 Экспорт записей (.txt)</strong>
            <span>Обычный текст, откроется в любом Блокноте</span>
          </button>
        `;
        document.body.appendChild(menu);

        menu.addEventListener('click', (ev) => {
          const item = ev.target.closest('.mob-export-item');
          if (!item) return;
          menu.classList.add('hidden');
          if (item.dataset.exp === 'json') {
            bypassBackupClick = true;
            backupBtn.click();
            bypassBackupClick = false;
          } else if (item.dataset.exp === 'txt') {
            exportEntriesAsTxt();
          }
        });

        document.addEventListener('click', (ev) => {
          if (!menu.classList.contains('hidden') && !ev.target.closest('#mob-export-menu') && ev.target !== backupBtn && !backupBtn.contains(ev.target)) {
            menu.classList.add('hidden');
          }
        });
      }

      backupBtn.addEventListener('click', (ev) => {
        if (bypassBackupClick) return;
        ev.preventDefault();
        ev.stopImmediatePropagation();

        const isHidden = menu.classList.contains('hidden');
        if (!isHidden) {
          menu.classList.add('hidden');
          return;
        }
        menu.classList.remove('hidden');
        const rect = backupBtn.getBoundingClientRect();
        const menuW = menu.offsetWidth || 235;
        let left = rect.right - menuW;
        if (left < 10) left = 10;
        menu.style.top = `${Math.round(rect.bottom + 6)}px`;
        menu.style.left = `${Math.round(left)}px`;
      }, true);
    }
  }

  // 4. Логика Master-Detail для Ленты + кнопка «Назад»
  function initMobileFeed() {
    const tabFeed = document.getElementById('tab-feed');
    const readerPane = document.querySelector('.feed-reader-pane');
    const entryList = document.getElementById('entry-list');
    if (!tabFeed || !readerPane || !entryList) return;

    if (!document.getElementById('mob-btn-back')) {
      const bar = document.createElement('div');
      bar.className = 'mob-reader-bar';
      bar.innerHTML = `
        <button type="button" id="mob-btn-back" class="btn btn-secondary btn-sm">← К списку записей</button>
      `;
      readerPane.insertBefore(bar, readerPane.firstChild);
    }

    function openMobileReader() {
      if (!isMobile()) return;
      if (!tabFeed.classList.contains('mob-reading')) {
        tabFeed.classList.add('mob-reading');
        readerPane.scrollTop = 0;
        if (location.protocol !== 'file:') {
          try {
            if (!history.state || !history.state.mobReader) {
              history.pushState({ mobReader: true }, '');
            }
          } catch (e) {}
        }
      } else {
        readerPane.scrollTop = 0;
      }
    }

    function closeMobileReader(fromPopstate) {
      if (!tabFeed.classList.contains('mob-reading')) return;
      tabFeed.classList.remove('mob-reading');
      if (!fromPopstate && location.protocol !== 'file:') {
        try {
          if (history.state && history.state.mobReader) {
            history.back();
          }
        } catch (e) {}
      }
    }

    entryList.addEventListener('click', (e) => {
      if (!isMobile()) return;
      if (e.target.closest('.entry-card')) {
        setTimeout(openMobileReader, 20);
      }
    });

    document.addEventListener('click', (e) => {
      if (e.target.closest('#mob-btn-back')) {
        closeMobileReader(false);
      }
    });

    window.addEventListener('popstate', () => {
      if (tabFeed.classList.contains('mob-reading')) {
        closeMobileReader(true);
      }
    });

    let clickedNavFeed = false;
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('.nav-btn');
      if (!btn) return;
      if (btn.dataset.tab === 'feed') {
        clickedNavFeed = true;
        closeMobileReader(false);
        setTimeout(() => { clickedNavFeed = false; }, 150);
      } else {
        closeMobileReader(false);
      }
    }, true);

    if (window.DiaryApp && typeof window.DiaryApp.switchTab === 'function') {
      const origSwitch = window.DiaryApp.switchTab;
      window.DiaryApp.switchTab = function (tabName) {
        const res = origSwitch.apply(this, arguments);
        if (tabName === 'feed' && isMobile() && !clickedNavFeed) {
          setTimeout(() => {
            const readerContent = document.getElementById('reader-content');
            if (readerContent && !readerContent.classList.contains('hidden')) {
              openMobileReader();
            }
          }, 40);
        } else if (tabName !== 'feed') {
          tabFeed.classList.remove('mob-reading');
        }
        return res;
      };
    }
  }

  // 5. Регистрация Service Worker (на HTTPS / localhost)
  function registerPwaSw() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      });
    }
  }

  function boot() {
    initMobileFeed();
    setupTopbarIconsAndExport();
    setTimeout(setupTopbarIconsAndExport, 200);
    setTimeout(setupTopbarIconsAndExport, 700);
    registerPwaSw();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();