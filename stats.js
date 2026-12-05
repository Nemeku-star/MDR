/**
 * MyDiary Local — Этап 2 (v2): Статистика, сплошная тепловая карта и Steam-достижения
 *
 * Подключается в index.html ПОСЛЕ app.js обычным тегом <script src="stats.js"></script>.
 * Хранит кастомные иконки/названия ачивок и статус интерактивных наград в localStorage.
 */
(function () {
  'use strict';

  if (!window.DiaryApp) {
    console.error('stats.js должен подключаться ПОСЛЕ app.js');
    return;
  }

  const App = window.DiaryApp;
  const MONTHS_SHORT = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];
  const MONTHS_GEN = ['янв.', 'февр.', 'мар.', 'апр.', 'мая', 'июн.', 'июл.', 'авг.', 'сент.', 'окт.', 'нояб.', 'дек.'];
  const DAYS_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

  const LS_CUSTOM_ACH = 'MyDiary_achCustomizations_v1';
  const LS_SEEN_ACH = 'MyDiary_achSeenUnlocked_v1';
  const LS_INTERACTIVE_ACH = 'MyDiary_achInteractive_v1';

  // =========================================================================
  // Состояние интерфейса вкладки Статистика
  // =========================================================================
  const uiState = {
    chartMetric: 'words',     // 'entries' | 'words' | 'avg'
    heatmapMode: 'all',       // 'all' | конкретный год ('2026' и т.д.)
    trackerQuery: 'качто',
    achStatusFilter: 'all',   // 'all' | 'unlocked' | 'locked'
    achCatFilter: 'all'       // 'all' | 'scale' | 'time' | 'style' | 'lore' | 'app'
  };

  let cachedCtx = null;
  let activeContainer = null;

  // =========================================================================
  // Безопасная работа с localStorage
  // =========================================================================
  function lsReadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
      return fallback;
    }
  }

  function lsWriteJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      console.warn('Не удалось сохранить в localStorage:', err);
      return false;
    }
  }

  function getCustomizations() {
    return lsReadJson(LS_CUSTOM_ACH, {});
  }

  function getInteractiveState() {
    return lsReadJson(LS_INTERACTIVE_ACH, {});
  }

  function getSeenUnlocked() {
    return lsReadJson(LS_SEEN_ACH, null); // null = первый запуск, инициализируем тихо
  }

  function saveSeenUnlocked(idList) {
    lsWriteJson(LS_SEEN_ACH, Array.from(new Set(idList)));
  }

  // =========================================================================
  // Вспомогательные функции для дат и русского текста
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

  function getWeekdayMon0(dateStr) {
    const day = new Date(toUtcMs(dateStr)).getUTCDay();
    return (day + 6) % 7;
  }

  function formatSteamDate(dateStr) {
    if (!dateStr) return '';
    const { y, m, d } = parseDateParts(dateStr);
    return `${d} ${MONTHS_GEN[m - 1] || m} ${y} г.`;
  }

  function getTodayDateStr() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}/${m}/${d}`;
  }

  function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function makeRuWordRegex(pattern) {
    return new RegExp('(?:^|[^а-яёa-z0-9])(?:' + pattern + ')(?=$|[^а-яёa-z0-9])', 'gi');
  }

  function makeRuStemRegex(pattern) {
    return new RegExp('(?:^|[^а-яёa-z0-9])(?:' + pattern + ')', 'gi');
  }

  function countMatches(text, regex) {
    if (!text) return 0;
    const m = text.match(regex);
    return m ? m.length : 0;
  }

  function getEntryFullText(entry) {
    const titlePart = entry.title && entry.title !== 'Без заголовка' ? entry.title : '';
    return titlePart + '\n' + (entry.body || '');
  }

  const SWEAR_REGEX = makeRuStemRegex(
    'ху[йяеёию]|наху[йяеё]|поху[йяеё]|пизд|' +
    'еб(?:а[лтн]|ё[тшм]|ут|уч|н[уиё]|л[аиоу])|ёб(?:ан|ну|т)|' +
    '(?:за|на|вы|у|съ|объ|въ|подъ|разъ|пере|до|от|при|про|долбо)[её]б|' +
    'бля(?:т|д|$|[^а-яё])|пид[оа]р|г[ао]ндон|муда[кч]|мудил|сучк'
  );

  // =========================================================================
  // Звук и очередь Steam-уведомлений о получении достижения
  // =========================================================================
  const popupQueue = [];
  let isPopupShowing = false;

  function playAchievementChime() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;

      const notes = [523.25, 659.25, 783.99]; // C5 -> E5 -> G5 мягкий аккорд
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.085);

        gain.gain.setValueAtTime(0.0001, now + idx * 0.085);
        gain.gain.exponentialRampToValueAtTime(0.065, now + idx * 0.085 + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.085 + 0.45);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.085);
        osc.stop(now + idx * 0.085 + 0.5);
      });

      setTimeout(() => {
        if (ctx.state !== 'closed') ctx.close();
      }, 1200);
    } catch (err) {
      // Браузер может блокировать звук до первого клика — просто игнорируем
    }
  }

  function ensurePopupRoot() {
    let root = document.getElementById('st-steam-popup-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'st-steam-popup-root';
      root.className = 'st-steam-popup-root';
      document.body.appendChild(root);
    }
    return root;
  }

  function queueAchievementPopup(item) {
    popupQueue.push(item);
    processPopupQueue();
  }

  function processPopupQueue() {
    if (isPopupShowing || popupQueue.length === 0) return;
    isPopupShowing = true;

    injectStylesOnce();
    const root = ensurePopupRoot();
    const item = popupQueue.shift();
    const custom = getCustomizations()[item.id] || {};
    const title = custom.title || item.title;
    const iconHtml = custom.image
      ? `<img src="${custom.image}" alt="" class="st-ach-img">`
      : `<span class="st-ach-emoji">${item.icon}</span>`;

    const el = document.createElement('div');
    el.className = 'st-steam-toast';
    el.innerHTML = `
      <div class="st-steam-toast-sheen"></div>
      <div class="st-steam-toast-icon">${iconHtml}</div>
      <div class="st-steam-toast-body">
        <div class="st-steam-toast-kicker">ДОСТИЖЕНИЕ ПОЛУЧЕНО</div>
        <div class="st-steam-toast-title">${App.utils.escapeHtml(title)}</div>
        <div class="st-steam-toast-desc">${App.utils.escapeHtml(item.desc)}</div>
      </div>
    `;

    root.appendChild(el);
    playAchievementChime();

    // Плавный въезд
    requestAnimationFrame(() => {
      el.classList.add('is-visible');
    });

    let closed = false;
    const closeNow = () => {
      if (closed) return;
      closed = true;
      el.classList.remove('is-visible');
      el.classList.add('is-leaving');
      setTimeout(() => {
        el.remove();
        isPopupShowing = false;
        processPopupQueue();
      }, 360);
    };

    el.addEventListener('click', () => {
      if (item.entryId) App.openEntry(item.entryId);
      closeNow();
    });

    setTimeout(closeNow, 4800);
  }

  // =========================================================================
  // БАЗА ДОСТИЖЕНИЙ (52 шт. — легко расширять новыми объектами в конце)
  // =========================================================================
  const ACHIEVEMENT_CATEGORIES = {
    all: 'Все',
    scale: 'Объём и масштаб',
    time: 'Время и серии',
    style: 'Стиль и эмоции',
    lore: 'Личный лор',
    app: 'Приложение'
  };

  const ACHIEVEMENTS = [
    // ---------- 1. ОБЪЁМ И МАСШТАБ ----------
    {
      id: 'short_lazy',
      category: 'scale',
      icon: '🦥',
      title: 'Краткость — сестра лени',
      desc: 'Написать запись короче 15 слов.',
      check(ctx) {
        const hit = ctx.asc.find((e) => e.wordCount < 15);
        return {
          unlocked: Boolean(hit),
          current: hit ? 1 : 0,
          target: 1,
          progressText: hit ? `Минимум: ${Math.min(...ctx.asc.map((e) => e.wordCount))} сл.` : '0 / 1',
          entryId: hit ? hit.id : null,
          date: hit ? hit.date : null
        };
      }
    },
    {
      id: 'monster_entry',
      category: 'scale',
      icon: '🦖',
      title: 'Монстр-запись',
      desc: 'Выдать больше 1 500 слов за один присест (3 000+ — Легенда).',
      check(ctx) {
        const best = ctx.longestEntry;
        const maxW = best ? best.wordCount : 0;
        const unlocked = maxW >= 1500;
        const tier = maxW >= 3000 ? 'Легенда' : unlocked ? 'Золото' : null;
        const nextTarget = unlocked && maxW < 3000 ? 3000 : 1500;
        return {
          unlocked,
          tier,
          current: Math.min(maxW, nextTarget),
          target: nextTarget,
          progressText: `${App.utils.formatNumber(maxW)} / ${App.utils.formatNumber(nextTarget)} сл.`,
          entryId: unlocked && best ? best.id : null,
          date: unlocked && best ? best.date : null
        };
      }
    },
    {
      id: 'five_thousand_entry',
      category: 'scale',
      icon: '🐉',
      title: 'Пятитысячник',
      desc: 'Написать одну титаническую запись объёмом 5 000+ слов.',
      check(ctx) {
        const best = ctx.longestEntry;
        const maxW = best ? best.wordCount : 0;
        const hit = ctx.asc.find((e) => e.wordCount >= 5000);
        return {
          unlocked: Boolean(hit),
          current: Math.min(maxW, 5000),
          target: 5000,
          progressText: `${App.utils.formatNumber(maxW)} / 5 000 сл.`,
          entryId: hit ? hit.id : null,
          date: hit ? hit.date : null
        };
      }
    },
    {
      id: 'emotional_swing',
      category: 'scale',
      icon: '🎢',
      title: 'Эмоциональные качели',
      desc: 'Две соседние записи с контрастом: одна > 1 000 слов, соседняя < 30 слов.',
      check(ctx) {
        let hit = null;
        for (let i = 1; i < ctx.asc.length; i++) {
          const prev = ctx.asc[i - 1].wordCount;
          const curr = ctx.asc[i].wordCount;
          if ((prev > 1000 && curr < 30) || (prev < 30 && curr > 1000)) {
            hit = ctx.asc[i];
            break;
          }
        }
        return {
          unlocked: Boolean(hit),
          current: hit ? 1 : 0,
          target: 1,
          progressText: hit ? 'Контраст найден' : '0 / 1',
          entryId: hit ? hit.id : null,
          date: hit ? hit.date : null
        };
      }
    },
    {
      id: 'book_on_shelf',
      category: 'scale',
      icon: '📚',
      title: 'Книга на полке',
      desc: 'Набрать суммарно 50 000 слов во всём дневнике (объём повести).',
      check(ctx) {
        const total = ctx.totalWords;
        let unlockEntry = null;
        let acc = 0;
        for (const e of ctx.asc) {
          acc += e.wordCount;
          if (acc >= 50000) { unlockEntry = e; break; }
        }
        return {
          unlocked: total >= 50000,
          current: Math.min(total, 50000),
          target: 50000,
          progressText: `${App.utils.formatNumber(total)} / 50 000 сл.`,
          entryId: unlockEntry ? unlockEntry.id : null,
          date: unlockEntry ? unlockEntry.date : null
        };
      }
    },
    {
      id: 'thick_novel',
      category: 'scale',
      icon: '📖',
      title: 'Толстый роман',
      desc: 'Перешагнуть отметку в 100 000 слов за всю историю дневника.',
      check(ctx) {
        const total = ctx.totalWords;
        let unlockEntry = null;
        let acc = 0;
        for (const e of ctx.asc) {
          acc += e.wordCount;
          if (acc >= 100000) { unlockEntry = e; break; }
        }
        return {
          unlocked: total >= 100000,
          current: Math.min(total, 100000),
          target: 100000,
          progressText: `${App.utils.formatNumber(total)} / 100 000 сл.`,
          entryId: unlockEntry ? unlockEntry.id : null,
          date: unlockEntry ? unlockEntry.date : null
        };
      }
    },
    {
      id: 'war_and_peace',
      category: 'scale',
      icon: '👑',
      title: 'Война и мир',
      desc: 'Набрать 250 000 слов — объём настоящей многотомной эпопеи.',
      check(ctx) {
        const total = ctx.totalWords;
        let unlockEntry = null;
        let acc = 0;
        for (const e of ctx.asc) {
          acc += e.wordCount;
          if (acc >= 250000) { unlockEntry = e; break; }
        }
        return {
          unlocked: total >= 250000,
          current: Math.min(total, 250000),
          target: 250000,
          progressText: `${App.utils.formatNumber(total)} / 250 000 сл.`,
          entryId: unlockEntry ? unlockEntry.id : null,
          date: unlockEntry ? unlockEntry.date : null
        };
      }
    },
    {
      id: 'chronicler',
      category: 'scale',
      icon: '🏛️',
      title: 'Хронист',
      desc: 'Накопить 50 / 100 / 250 / 500 записей в архиве.',
      check(ctx) {
        const count = ctx.asc.length;
        const tiers = [
          { n: 50, name: 'Бронза' },
          { n: 100, name: 'Серебро' },
          { n: 250, name: 'Золото' },
          { n: 500, name: 'Легенда' }
        ];
        let tier = null;
        let nextTarget = 50;
        for (const t of tiers) {
          if (count >= t.n) tier = t.name;
          else { nextTarget = t.n; break; }
        }
        if (count >= 500) nextTarget = 500;
        const unlockEntry = count >= 50 ? ctx.asc[49] : null;
        return {
          unlocked: count >= 50,
          tier,
          current: Math.min(count, nextTarget),
          target: nextTarget,
          progressText: `${count} / ${nextTarget} зап.`,
          entryId: unlockEntry ? unlockEntry.id : null,
          date: unlockEntry ? unlockEntry.date : null
        };
      }
    },
    {
      id: 'club_300',
      category: 'scale',
      icon: '🛡️',
      title: 'Клуб 300',
      desc: 'Накопить ровно 300 записей в дневнике.',
      check(ctx) {
        const count = ctx.asc.length;
        const hit = count >= 300 ? ctx.asc[299] : null;
        return {
          unlocked: count >= 300,
          current: Math.min(count, 300),
          target: 300,
          progressText: `${count} / 300 зап.`,
          entryId: hit ? hit.id : null,
          date: hit ? hit.date : null
        };
      }
    },
    {
      id: 'golden_average',
      category: 'scale',
      icon: '⚖️',
      title: 'Золотой стандарт',
      desc: 'Довести среднюю длину записи за всё время до 500+ слов.',
      check(ctx) {
        const avg = ctx.avgWords;
        return {
          unlocked: avg >= 500 && ctx.totalEntries >= 10,
          current: Math.min(avg, 500),
          target: 500,
          progressText: `Сейчас: ${avg} / 500 сл.`,
          entryId: null,
          date: avg >= 500 ? ctx.asc[ctx.asc.length - 1].date : null
        };
      }
    },
    {
      id: 'marathon_month',
      category: 'scale',
      icon: '🏃',
      title: 'Марафонский месяц',
      desc: 'Написать 15 000+ слов за один календарный месяц.',
      check(ctx) {
        let bestM = null;
        for (const m of ctx.monthly) {
          if (!bestM || m.words > bestM.words) bestM = m;
        }
        const maxW = bestM ? bestM.words : 0;
        const unlocked = maxW >= 15000;
        const hit = unlocked ? ctx.asc.find((e) => e.date.startsWith(bestM.key)) : null;
        return {
          unlocked,
          current: Math.min(maxW, 15000),
          target: 15000,
          progressText: `Рекорд: ${App.utils.formatNumber(maxW)} / 15 000 сл.`,
          entryId: hit ? hit.id : null,
          date: hit ? hit.date : null
        };
      }
    },

    // ---------- 2. ВРЕМЯ, СЕРИИ И ПРОГУЛЫ ----------
    {
      id: 'iron_streak',
      category: 'time',
      icon: '🔥',
      title: 'Железный стрик',
      desc: 'Писать в дневник 7 календарных дней подряд без пропусков.',
      check(ctx) {
        const best = ctx.maxStreak;
        const hit = ctx.streakMilestones[7] || null;
        return {
          unlocked: best >= 7,
          current: Math.min(best, 7),
          target: 7,
          progressText: `Рекорд: ${best} / 7 дн.`,
          entryId: hit ? hit.id : null,
          date: hit ? hit.date : null
        };
      }
    },
    {
      id: 'two_weeks_steel',
      category: 'time',
      icon: '⚔️',
      title: 'Две недели стали',
      desc: 'Продержать стрик 14 календарных дней подряд без единого пропуска.',
      check(ctx) {
        const best = ctx.maxStreak;
        const hit = ctx.streakMilestones[14] || null;
        return {
          unlocked: best >= 14,
          current: Math.min(best, 14),
          target: 14,
          progressText: `Рекорд: ${best} / 14 дн.`,
          entryId: hit ? hit.id : null,
          date: hit ? hit.date : null
        };
      }
    },
    {
      id: 'month_unstoppable',
      category: 'time',
      icon: '☄️',
      title: 'Месяц без тормозов',
      desc: 'Писать в дневник 30 дней подряд. Испытание для настоящих титанов.',
      check(ctx) {
        const best = ctx.maxStreak;
        const hit = ctx.streakMilestones[30] || null;
        return {
          unlocked: best >= 30,
          current: Math.min(best, 30),
          target: 30,
          progressText: `Рекорд: ${best} / 30 дн.`,
          entryId: hit ? hit.id : null,
          date: hit ? hit.date : null
        };
      }
    },
    {
      id: 'resurrected',
      category: 'time',
      icon: '🧟',
      title: 'Воскресший',
      desc: 'Пропасть больше чем на 21 день, а потом всё-таки вернуться.',
      check(ctx) {
        let maxGap = 0;
        let hit = null;
        for (let i = 1; i < ctx.asc.length; i++) {
          const gap = daysBetween(ctx.asc[i - 1].date, ctx.asc[i].date);
          if (gap > maxGap) maxGap = gap;
          if (gap > 21 && !hit) hit = ctx.asc[i];
        }
        return {
          unlocked: Boolean(hit),
          current: Math.min(maxGap, 22),
          target: 22,
          progressText: `Макс. пауза: ${maxGap} дн.`,
          entryId: hit ? hit.id : null,
          date: hit ? hit.date : null
        };
      }
    },
    {
      id: 'groundhog_day',
      category: 'time',
      icon: '🔁',
      title: 'День сурка',
      desc: 'Оставить две или больше записей за одну и ту же дату.',
      check(ctx) {
        const seen = new Map();
        let hit = null;
        for (const e of ctx.asc) {
          if (seen.has(e.date)) { hit = e; break; }
          seen.set(e.date, e);
        }
        return {
          unlocked: Boolean(hit),
          current: hit ? 1 : 0,
          target: 1,
          progressText: hit ? 'Повтор даты найден' : '0 / 1',
          entryId: hit ? hit.id : null,
          date: hit ? hit.date : null
        };
      }
    },
    {
      id: 'full_calendar',
      category: 'time',
      icon: '🗓️',
      title: 'Полный календарь',
      desc: 'Отметиться записями во всех 12 месяцах года за всё время.',
      check(ctx) {
        const months = new Set();
        let unlockEntry = null;
        for (const e of ctx.asc) {
          months.add(e.date.slice(5, 7));
          if (months.size === 12 && !unlockEntry) unlockEntry = e;
        }
        return {
          unlocked: months.size === 12,
          current: months.size,
          target: 12,
          progressText: `${months.size} / 12 мес.`,
          entryId: unlockEntry ? unlockEntry.id : null,
          date: unlockEntry ? unlockEntry.date : null
        };
      }
    },
    {
      id: 'time_loop',
      category: 'time',
      icon: '⏳',
      title: 'Хроно-петля',
      desc: 'Написать записи в один и тот же календарный день с разницей в год+.',
      check(ctx) {
        const byMonthDay = new Map();
        let hit = null;
        for (const e of ctx.asc) {
          const md = e.date.slice(5);
          if (byMonthDay.has(md) && byMonthDay.get(md) !== e.year) {
            hit = e;
            break;
          }
          if (!byMonthDay.has(md)) byMonthDay.set(md, e.year);
        }
        return {
          unlocked: Boolean(hit),
          current: hit ? 1 : 0,
          target: 1,
          progressText: hit ? `Совпало: ${hit.date.slice(8)}.${hit.date.slice(5, 7)}` : '0 / 1',
          entryId: hit ? hit.id : null,
          date: hit ? hit.date : null
        };
      }
    },
    {
      id: 'triple_spiral',
      category: 'time',
      icon: '🌀',
      title: 'Трёхлетняя спираль',
      desc: 'Попасть записями в один и тот же день календаря сразу в 3 разных годах.',
      check(ctx) {
        const byMd = new Map();
        let bestCount = 0;
        let hit = null;
        for (const e of ctx.asc) {
          const md = e.date.slice(5);
          if (!byMd.has(md)) byMd.set(md, new Set());
          const set = byMd.get(md);
          set.add(e.year);
          if (set.size > bestCount) bestCount = set.size;
          if (set.size >= 3 && !hit) hit = e;
        }
        return {
          unlocked: Boolean(hit),
          current: Math.min(bestCount, 3),
          target: 3,
          progressText: `Макс. совпадений: ${bestCount} / 3 года`,
          entryId: hit ? hit.id : null,
          date: hit ? hit.date : null
        };
      }
    },
    {
      id: 'month_shockworker',
      category: 'time',
      icon: '⚡',
      title: 'Ударник месяца',
      desc: 'Написать 25 или больше записей за один календарный месяц.',
      check(ctx) {
        let bestM = null;
        for (const m of ctx.monthly) {
          if (!bestM || m.entries > bestM.entries) bestM = m;
        }
        const maxE = bestM ? bestM.entries : 0;
        const unlocked = maxE >= 25;
        const hit = unlocked ? ctx.asc.find((e) => e.date.startsWith(bestM.key)) : null;
        return {
          unlocked,
          current: Math.min(maxE, 25),
          target: 25,
          progressText: `Рекорд: ${maxE} / 25 зап.`,
          entryId: hit ? hit.id : null,
          date: hit ? hit.date : null
        };
      }
    },
    {
      id: 'across_eras',
      category: 'time',
      icon: '🌌',
      title: 'Сквозь эпохи',
      desc: 'Вести дневник на протяжении 4 разных календарных лет.',
      check(ctx) {
        const count = ctx.years.length;
        let hit = null;
        if (count >= 4) {
          const seen = new Set();
          for (const e of ctx.asc) {
            seen.add(e.year);
            if (seen.size === 4) { hit = e; break; }
          }
        }
        return {
          unlocked: count >= 4,
          current: Math.min(count, 4),
          target: 4,
          progressText: `${count} / 4 лет`,
          entryId: hit ? hit.id : null,
          date: hit ? hit.date : null
        };
      }
    },
    {
      id: 'new_year',
      category: 'time',
      icon: '🎄',
      title: 'Новогодний выпуск',
      desc: 'Сделать запись 31 декабря или 1 января.',
      check(ctx) {
        const hit = ctx.asc.find((e) => e.date.endsWith('/12/31') || e.date.endsWith('/01/01'));
        return {
          unlocked: Boolean(hit),
          current: hit ? 1 : 0,
          target: 1,
          progressText: hit ? 'С Новым годом!' : '0 / 1',
          entryId: hit ? hit.id : null,
          date: hit ? hit.date : null
        };
      }
    },
    {
      id: 'birthday',
      category: 'time',
      icon: '🎂',
      title: 'С днём старения',
      desc: 'Написать запись ровно в свой день рождения (6 мая).',
      check(ctx) {
        const hit = ctx.asc.find((e) => e.date.endsWith('/05/06'));
        return {
          unlocked: Boolean(hit),
          current: hit ? 1 : 0,
          target: 1,
          progressText: hit ? '6 мая зафиксировано' : '0 / 1',
          entryId: hit ? hit.id : null,
          date: hit ? hit.date : null
        };
      }
    },
    {
      id: 'friday_13',
      category: 'time',
      icon: '🐈‍⬛',
      title: 'Пятница, 13-е',
      desc: 'Оставить запись в мистическую пятницу 13-го числа.',
      check(ctx) {
        const hit = ctx.asc.find((e) => e.date.endsWith('/13') && getWeekdayMon0(e.date) === 4);
        return {
          unlocked: Boolean(hit),
          current: hit ? 1 : 0,
          target: 1,
          progressText: hit ? 'Невезение отменено' : '0 / 1',
          entryId: hit ? hit.id : null,
          date: hit ? hit.date : null
        };
      }
    },
    {
      id: 'leap_ghost',
      category: 'time',
      icon: '👻',
      title: 'Високосный призрак',
      desc: 'Сделать запись 29 февраля — шанс выпадает раз в 4 года.',
      check(ctx) {
        const hit = ctx.asc.find((e) => e.date.endsWith('/02/29'));
        return {
          unlocked: Boolean(hit),
          current: hit ? 1 : 0,
          target: 1,
          progressText: hit ? 'Поймал редкий день!' : 'Ближайший: 2028',
          entryId: hit ? hit.id : null,
          date: hit ? hit.date : null
        };
      }
    },

    // ---------- 3. СТИЛЬ И ЭМОЦИИ ----------
    {
      id: 'caps_scream',
      category: 'style',
      icon: '📢',
      title: 'АААААААА!',
      desc: 'Написать больше 5 слов подряд КАПСОМ (или 15%+ текста заглавными).',
      check(ctx) {
        let hit = null;
        for (const e of ctx.asc) {
          const text = getEntryFullText(e);
          const words = text.match(/[а-яёa-zА-ЯЁA-Z]+/g) || [];
          let run = 0;
          let maxRun = 0;
          for (const w of words) {
            if (w.length >= 2 && w === w.toUpperCase() && /[А-ЯЁA-Z]/.test(w)) {
              run++;
              if (run > maxRun) maxRun = run;
            } else {
              run = 0;
            }
          }
          const letters = text.match(/[а-яёa-zА-ЯЁA-Z]/g) || [];
          const upper = text.match(/[А-ЯЁA-Z]/g) || [];
          const ratio = letters.length >= 30 ? upper.length / letters.length : 0;
          if (maxRun >= 5 || ratio >= 0.15) { hit = e; break; }
        }
        return {
          unlocked: Boolean(hit),
          current: hit ? 1 : 0,
          target: 1,
          progressText: hit ? 'Крик души засчитан' : '0 / 1',
          entryId: hit ? hit.id : null,
          date: hit ? hit.date : null
        };
      }
    },
    {
      id: 'bracket_architect',
      category: 'style',
      icon: '🏗️',
      title: 'Архитектор скобок',
      desc: 'Использовать вложенные скобки внутри скобок (...(...)).',
      check(ctx) {
        let hit = null;
        let maxDepthGlobal = 0;
        for (const e of ctx.asc) {
          const text = getEntryFullText(e);
          let depth = 0;
          let entryMax = 0;
          for (let i = 0; i < text.length; i++) {
            const ch = text[i];
            if (ch === '(') {
              depth++;
              if (depth > entryMax) entryMax = depth;
            } else if (ch === ')') {
              depth = Math.max(0, depth - 1);
            }
          }
          if (entryMax > maxDepthGlobal) maxDepthGlobal = entryMax;
          if (entryMax >= 2 && !hit) hit = e;
        }
        return {
          unlocked: Boolean(hit),
          current: Math.min(maxDepthGlobal, 2),
          target: 2,
          progressText: `Макс. глубина: ${maxDepthGlobal}`,
          entryId: hit ? hit.id : null,
          date: hit ? hit.date : null
        };
      }
    },
    {
      id: 'list_master',
      category: 'style',
      icon: '📋',
      title: 'Мастер пунктиков',
      desc: 'Использовать нумерованный список (1., 2., 3.) минимум в 5 записях.',
      check(ctx) {
        let count = 0;
        let unlockEntry = null;
        for (const e of ctx.asc) {
          const text = e.body || '';
          if (/^\s*1\.\s+/m.test(text) && /^\s*2\.\s+/m.test(text) && /^\s*3\.\s+/m.test(text)) {
            count++;
            if (count === 5) unlockEntry = e;
          }
        }
        return {
          unlocked: count >= 5,
          current: Math.min(count, 5),
          target: 5,
          progressText: `${count} / 5 зап.`,
          entryId: unlockEntry ? unlockEntry.id : null,
          date: unlockEntry ? unlockEntry.date : null
        };
      }
    },
    {
      id: 'philosopher_mode',
      category: 'style',
      icon: '🤔',
      title: 'Режим философа',
      desc: 'Поставить больше 15 вопросительных знаков в одной записи.',
      check(ctx) {
        let maxQ = 0;
        let hit = null;
        for (const e of ctx.asc) {
          const q = (getEntryFullText(e).match(/\?/g) || []).length;
          if (q > maxQ) maxQ = q;
          if (q > 15 && !hit) hit = e;
        }
        return {
          unlocked: Boolean(hit),
          current: Math.min(maxQ, 16),
          target: 16,
          progressText: `Рекорд: ${maxQ} / 16 «?»`,
          entryId: hit ? hit.id : null,
          date: hit ? hit.date : null
        };
      }
    },
    {
      id: 'no_swear_streak',
      category: 'style',
      icon: '🎩',
      title: 'Интеллигент',
      desc: 'Выдержать 10 записей подряд вообще без крепких слов.',
      check(ctx) {
        return {
          unlocked: ctx.maxCleanStreak >= 10,
          current: Math.min(ctx.maxCleanStreak, 10),
          target: 10,
          progressText: `Серия: ${ctx.maxCleanStreak} / 10 зап.`,
          entryId: ctx.clean10Entry ? ctx.clean10Entry.id : null,
          date: ctx.clean10Entry ? ctx.clean10Entry.date : null
        };
      }
    },
    {
      id: 'high_society',
      category: 'style',
      icon: '🧐',
      title: 'Высший свет',
      desc: 'Выдержать 30 записей подряд в абсолютной культурной чистоте.',
      check(ctx) {
        return {
          unlocked: ctx.maxCleanStreak >= 30,
          current: Math.min(ctx.maxCleanStreak, 30),
          target: 30,
          progressText: `Серия: ${ctx.maxCleanStreak} / 30 зап.`,
          entryId: ctx.clean30Entry ? ctx.clean30Entry.id : null,
          date: ctx.clean30Entry ? ctx.clean30Entry.date : null
        };
      }
    },
    {
      id: 'boiled_over',
      category: 'style',
      icon: '🤬',
      title: 'Накипело',
      desc: 'Выпустить пар: больше 5 крепких слов в одной записи.',
      check(ctx) {
        let maxS = 0;
        let hit = null;
        for (const e of ctx.asc) {
          const swears = countMatches(getEntryFullText(e), SWEAR_REGEX);
          if (swears > maxS) maxS = swears;
          if (swears > 5 && !hit) hit = e;
        }
        return {
          unlocked: Boolean(hit),
          current: Math.min(maxS, 6),
          target: 6,
          progressText: `Рекорд: ${maxS} / 6`,
          entryId: hit ? hit.id : null,
          date: hit ? hit.date : null
        };
      }
    },
    {
      id: 'archivist',
      category: 'style',
      icon: '🔗',
      title: 'Архивариус',
      desc: 'Сохранить в записях дневника минимум 3 внешние ссылки (http/https).',
      check(ctx) {
        let links = 0;
        let unlockEntry = null;
        for (const e of ctx.asc) {
          const m = getEntryFullText(e).match(/https?:\/\/[^\s<>"']+/gi);
          if (m && m.length > 0) {
            links += m.length;
            if (links >= 3 && !unlockEntry) unlockEntry = e;
          }
        }
        return {
          unlocked: links >= 3,
          current: Math.min(links, 3),
          target: 3,
          progressText: `${links} / 3 ссылок`,
          entryId: unlockEntry ? unlockEntry.id : null,
          date: unlockEntry ? unlockEntry.date : null
        };
      }
    },
    {
      id: 'emoji_bomb',
      category: 'style',
      icon: '🤯',
      title: 'Эмодзи-бомба',
      desc: 'Вставить больше 20 смайликов или эмодзи в одну запись.',
      check(ctx) {
        let maxE = 0;
        let hit = null;
        let emojiRx = null;
        try { emojiRx = new RegExp('\\p{Extended_Pictographic}', 'gu'); } catch (e) { emojiRx = null; }
        for (const e of ctx.asc) {
          const cnt = emojiRx ? (getEntryFullText(e).match(emojiRx) || []).length : 0;
          if (cnt > maxE) maxE = cnt;
          if (cnt >= 20 && !hit) hit = e;
        }
        return {
          unlocked: Boolean(hit),
          current: Math.min(maxE, 20),
          target: 20,
          progressText: `Рекорд: ${maxE} / 20`,
          entryId: hit ? hit.id : null,
          date: hit ? hit.date : null
        };
      }
    },
    {
      id: 'ellipsis_master',
      category: 'style',
      icon: '💬',
      title: 'Троеточие судьбы',
      desc: 'Поставить многоточие (...) больше 25 раз в одной записи.',
      check(ctx) {
        let maxEll = 0;
        let hit = null;
        for (const e of ctx.asc) {
          const cnt = (getEntryFullText(e).match(/\.{3,}|…/g) || []).length;
          if (cnt > maxEll) maxEll = cnt;
          if (cnt >= 25 && !hit) hit = e;
        }
        return {
          unlocked: Boolean(hit),
          current: Math.min(maxEll, 25),
          target: 25,
          progressText: `Рекорд: ${maxEll} / 25`,
          entryId: hit ? hit.id : null,
          date: hit ? hit.date : null
        };
      }
    },
    {
      id: 'polyglot',
      category: 'style',
      icon: '🇬🇧',
      title: 'Полиглот',
      desc: 'Употребить минимум 20 латинских/английских слов в одной записи (без ссылок).',
      check(ctx) {
        let maxEn = 0;
        let hit = null;
        for (const e of ctx.asc) {
          const noLinks = getEntryFullText(e).replace(/https?:\/\/[^\s]+/gi, '');
          const enWords = (noLinks.match(/\b[a-zA-Z]{2,}\b/g) || []).length;
          if (enWords > maxEn) maxEn = enWords;
          if (enWords >= 20 && !hit) hit = e;
        }
        return {
          unlocked: Boolean(hit),
          current: Math.min(maxEn, 20),
          target: 20,
          progressText: `Рекорд: ${maxEn} / 20 слов`,
          entryId: hit ? hit.id : null,
          date: hit ? hit.date : null
        };
      }
    },
    {
      id: 'rich_vocab',
      category: 'style',
      icon: '🖋️',
      title: 'Богатый лексикон',
      desc: 'Использовать 10 000 уникальных словоформ за всю историю дневника.',
      check(ctx) {
        const u = ctx.uniqueWordsCount;
        return {
          unlocked: u >= 10000,
          current: Math.min(u, 10000),
          target: 10000,
          progressText: `${App.utils.formatNumber(u)} / 10 000`,
          entryId: ctx.vocab10kEntry ? ctx.vocab10kEntry.id : null,
          date: ctx.vocab10kEntry ? ctx.vocab10kEntry.date : null
        };
      }
    },
    {
      id: 'dictionary_god',
      category: 'style',
      icon: '📜',
      title: 'Толковый словарь',
      desc: 'Довести словарный запас дневника до 20 000 уникальных словоформ.',
      check(ctx) {
        const u = ctx.uniqueWordsCount;
        return {
          unlocked: u >= 20000,
          current: Math.min(u, 20000),
          target: 20000,
          progressText: `${App.utils.formatNumber(u)} / 20 000`,
          entryId: ctx.vocab20kEntry ? ctx.vocab20kEntry.id : null,
          date: ctx.vocab20kEntry ? ctx.vocab20kEntry.date : null
        };
      }
    },

    // ---------- 4. ЛИЧНЫЙ ЛОР И ПАСХАЛКИ ----------
    {
      id: 'purge_kachto',
      category: 'lore',
      icon: '✨',
      secret: true,
      title: 'Искоренение скверны',
      desc: 'Написать «качто» 10+ раз в прошлом, а затем выдать 20+ записей подряд без единого «качто».',
      check(ctx) {
        const rx = makeRuWordRegex('качто');
        let totalKachto = 0;
        let cleanStreakAfter10 = 0;
        let maxCleanAfter10 = 0;
        let unlockEntry = null;

        for (const e of ctx.asc) {
          const hits = countMatches(getEntryFullText(e), rx);
          totalKachto += hits;
          if (totalKachto >= 10) {
            if (hits === 0) {
              cleanStreakAfter10++;
              if (cleanStreakAfter10 > maxCleanAfter10) maxCleanAfter10 = cleanStreakAfter10;
              if (cleanStreakAfter10 === 20 && !unlockEntry) unlockEntry = e;
            } else {
              cleanStreakAfter10 = 0;
            }
          }
        }

        const unlocked = maxCleanAfter10 >= 20;
        return {
          unlocked,
          current: totalKachto < 10 ? 0 : Math.min(maxCleanAfter10, 20),
          target: 20,
          progressText: unlocked
            ? `Чистая серия: ${maxCleanAfter10} зап.`
            : totalKachto < 10
              ? `Упоминаний: ${totalKachto} / 10`
              : `Без «качто»: ${maxCleanAfter10} / 20`,
          entryId: unlockEntry ? unlockEntry.id : null,
          date: unlockEntry ? unlockEntry.date : null
        };
      }
    },
    {
      id: 'official_brand',
      category: 'lore',
      icon: '🛋️',
      title: 'Официальный бренд',
      desc: 'Украсить словом «валяйся» минимум 10 разных записей.',
      check(ctx) {
        const rx = makeRuStemRegex('валяйс');
        let count = 0;
        let unlockEntry = null;
        for (const e of ctx.asc) {
          if (rx.test(getEntryFullText(e))) {
            rx.lastIndex = 0;
            count++;
            if (count === 10) unlockEntry = e;
          }
        }
        return {
          unlocked: count >= 10,
          current: Math.min(count, 10),
          target: 10,
          progressText: `${count} / 10 зап.`,
          entryId: unlockEntry ? unlockEntry.id : null,
          date: unlockEntry ? unlockEntry.date : null
        };
      }
    },
    {
      id: 'train_wheels',
      category: 'lore',
      icon: '🚆',
      title: 'Стук колёс',
      desc: 'Написать минимум 5 записей в дороге (поезд, вокзал, вагон, боковушка).',
      check(ctx) {
        const rx = makeRuStemRegex('поезд|вокзал|вагон|боковушк|пер?рон');
        let count = 0;
        let unlockEntry = null;
        for (const e of ctx.asc) {
          if (rx.test(getEntryFullText(e))) {
            rx.lastIndex = 0;
            count++;
            if (count === 5) unlockEntry = e;
          }
        }
        return {
          unlocked: count >= 5,
          current: Math.min(count, 5),
          target: 5,
          progressText: `${count} / 5 зап.`,
          entryId: unlockEntry ? unlockEntry.id : null,
          date: unlockEntry ? unlockEntry.date : null
        };
      }
    },
    {
      id: 'dream_catcher',
      category: 'lore',
      icon: '🌙',
      title: 'Ловец снов',
      desc: 'Пересказать свои сны минимум в 5 разных записях.',
      check(ctx) {
        const rx = makeRuWordRegex('сон|сна|сну|сном|сне|сны|снов|снился|снилась|снилось|снились|снится|снятся|приснился|приснилась|приснилось|приснились');
        let count = 0;
        let unlockEntry = null;
        for (const e of ctx.asc) {
          if (rx.test(getEntryFullText(e))) {
            rx.lastIndex = 0;
            count++;
            if (count === 5) unlockEntry = e;
          }
        }
        return {
          unlocked: count >= 5,
          current: Math.min(count, 5),
          target: 5,
          progressText: `${count} / 5 зап.`,
          entryId: unlockEntry ? unlockEntry.id : null,
          date: unlockEntry ? unlockEntry.date : null
        };
      }
    },
    {
      id: 'cat_chronicle',
      category: 'lore',
      icon: '🐾',
      title: 'Хвостатая летопись',
      desc: 'Упомянуть Кошака или Экзюшу/Экзотерму минимум в 10 записях.',
      check(ctx) {
        const rx = makeRuStemRegex('кошак|экзюш|экзуш|экз[её]н|экзотерм');
        let count = 0;
        let unlockEntry = null;
        for (const e of ctx.asc) {
          if (rx.test(getEntryFullText(e))) {
            rx.lastIndex = 0;
            count++;
            if (count === 10) unlockEntry = e;
          }
        }
        return {
          unlocked: count >= 10,
          current: Math.min(count, 10),
          target: 10,
          progressText: `${count} / 10 зап.`,
          entryId: unlockEntry ? unlockEntry.id : null,
          date: unlockEntry ? unlockEntry.date : null
        };
      }
    },
    {
      id: 'three_days_wait',
      category: 'lore',
      icon: '⌛',
      title: 'Обещанного три дня ждут',
      desc: 'Написать «расскажу завтра/потом» или «до завтра», а вернуться только через 5+ дней.',
      check(ctx) {
        const promiseRx = /расскажу\s+(?:завтра|потом|позже)|потом\s+расскажу|до\s+завтра|завтра\s+(?:вс[её]\s+объясню|длинн|расскажу)|позже\s+вернусь/i;
        let hit = null;
        let hitGap = 0;
        for (let i = 0; i < ctx.asc.length - 1; i++) {
          if (promiseRx.test(getEntryFullText(ctx.asc[i]))) {
            const gap = daysBetween(ctx.asc[i].date, ctx.asc[i + 1].date);
            if (gap >= 5) { hit = ctx.asc[i]; hitGap = gap; break; }
          }
        }
        return {
          unlocked: Boolean(hit),
          current: hit ? 1 : 0,
          target: 1,
          progressText: hit ? `Пауза составила ${hitGap} дн.` : '0 / 1',
          entryId: hit ? hit.id : null,
          date: hit ? hit.date : null
        };
      }
    },
    {
      id: 'writers_room',
      category: 'lore',
      icon: '🎭',
      title: 'Сценарная комната',
      desc: 'Написать запись в формате диалога или пьесы с репликами персонажей.',
      check(ctx) {
        const lineRx = /^\s*(?:\*\*)?[А-ЯЁA-Z][а-яёa-zА-ЯЁA-Z0-9\s-]{1,24}(?:\*\*)?:\s+\S+/gm;
        let hit = null;
        for (const e of ctx.asc) {
          const matches = (e.body || '').match(lineRx);
          if (matches && matches.length >= 5) { hit = e; break; }
        }
        return {
          unlocked: Boolean(hit),
          current: hit ? 1 : 0,
          target: 1,
          progressText: hit ? 'Сценарий обнаружен' : '0 / 1',
          entryId: hit ? hit.id : null,
          date: hit ? hit.date : null
        };
      }
    },
    {
      id: 'season_renewed',
      category: 'lore',
      icon: '🎬',
      title: 'Сезон продлён',
      desc: 'Написать 5 разных спецвыпусков в формате «Сценарной комнаты».',
      check(ctx) {
        const lineRx = /^\s*(?:\*\*)?[А-ЯЁA-Z][а-яёa-zА-ЯЁA-Z0-9\s-]{1,24}(?:\*\*)?:\s+\S+/gm;
        let count = 0;
        let unlockEntry = null;
        for (const e of ctx.asc) {
          const matches = (e.body || '').match(lineRx);
          if (matches && matches.length >= 5) {
            count++;
            if (count === 5) unlockEntry = e;
          }
        }
        return {
          unlocked: count >= 5,
          current: Math.min(count, 5),
          target: 5,
          progressText: `${count} / 5 выпусков`,
          entryId: unlockEntry ? unlockEntry.id : null,
          date: unlockEntry ? unlockEntry.date : null
        };
      }
    },
    {
      id: 'spb_chronicles',
      category: 'lore',
      icon: '🌉',
      title: 'Петербургская хроника',
      desc: 'Упомянуть Питер, Петербург, СПб или общагу в 25 разных записях.',
      check(ctx) {
        const rx = makeRuStemRegex('питер|петербург|спб|общаг|общежит');
        let count = 0;
        let unlockEntry = null;
        for (const e of ctx.asc) {
          if (rx.test(getEntryFullText(e))) {
            rx.lastIndex = 0;
            count++;
            if (count === 25) unlockEntry = e;
          }
        }
        return {
          unlocked: count >= 25,
          current: Math.min(count, 25),
          target: 25,
          progressText: `${count} / 25 зап.`,
          entryId: unlockEntry ? unlockEntry.id : null,
          date: unlockEntry ? unlockEntry.date : null
        };
      }
    },
    {
      id: 'session_closed',
      category: 'lore',
      icon: '🎓',
      title: 'Сессия закрыта!',
      desc: 'Написать запись про закрытую или сданную сессию.',
      check(ctx) {
        const rx = /(?:закрыл|сдал|пережил|прош[её]л)[^.\n]{0,30}сесси|сесси[^.\n]{0,30}(?:закрыт|сдана|позади|вс[её])/i;
        const hit = ctx.asc.find((e) => rx.test(getEntryFullText(e)));
        return {
          unlocked: Boolean(hit),
          current: hit ? 1 : 0,
          target: 1,
          progressText: hit ? 'Босс повержен!' : 'Ждём победы над сессией',
          entryId: hit ? hit.id : null,
          date: hit ? hit.date : null
        };
      }
    },
    {
      id: 'hello_2027',
      category: 'lore',
      icon: '🚀',
      title: 'Здравствуй, 2027!',
      desc: 'Открыть новую главу — сделать первую запись в 2027 году.',
      check(ctx) {
        const hit = ctx.asc.find((e) => e.year >= '2027');
        return {
          unlocked: Boolean(hit),
          current: hit ? 1 : 0,
          target: 1,
          progressText: hit ? 'Добро пожаловать в 2027!' : 'Скоро...',
          entryId: hit ? hit.id : null,
          date: hit ? hit.date : null
        };
      }
    },

    // ---------- 5. ПРИЛОЖЕНИЕ (интерактивные — можно проверить анимацию прямо сейчас!) ----------
    {
      id: 'app_customizer',
      category: 'app',
      icon: '🎨',
      title: 'Художник-оформитель',
      desc: 'Изменить иконку на свою картинку или переименовать любую ачивку (кнопка ✏️).',
      check(ctx) {
        const info = ctx.interactive.app_customizer;
        return {
          unlocked: Boolean(info),
          current: info ? 1 : 0,
          target: 1,
          progressText: info ? 'Стиль обновлён!' : '0 / 1 — жми ✏️ на любой ачивке',
          entryId: null,
          date: info ? info.date : null
        };
      }
    },
    {
      id: 'app_word_hunter',
      category: 'app',
      icon: '🔎',
      title: 'Исследователь слов',
      desc: 'Проверить в трекере слов любое своё слово (не из готовых кнопок) и нажать Enter.',
      check(ctx) {
        const info = ctx.interactive.app_word_hunter;
        return {
          unlocked: Boolean(info),
          current: info ? 1 : 0,
          target: 1,
          progressText: info ? 'Слово проверено' : '0 / 1 — вбей слово в трекере выше',
          entryId: null,
          date: info ? info.date : null
        };
      }
    },
    {
      id: 'app_time_traveler',
      category: 'app',
      icon: '🗺️',
      title: 'Путешественник во времени',
      desc: 'Перейти к любой записи кликом прямо по клетке тепловой карты.',
      check(ctx) {
        const info = ctx.interactive.app_time_traveler;
        return {
          unlocked: Boolean(info),
          current: info ? 1 : 0,
          target: 1,
          progressText: info ? 'Прыжок совершён' : '0 / 1 — кликни на цветной квадрат',
          entryId: null,
          date: info ? info.date : null
        };
      }
    },
    {
      id: 'app_perfectionist',
      category: 'app',
      icon: '🏆',
      secret: true,
      title: 'Охотник за платиной',
      desc: 'Открыть минимум 35 достижений из списка.',
      check(ctx) {
        // Считается отдельно вторым проходом после остальных ачивок
        const unlocked = ctx.otherUnlockedCount >= 35;
        return {
          unlocked,
          current: Math.min(ctx.otherUnlockedCount, 35),
          target: 35,
          progressText: `${ctx.otherUnlockedCount} / 35 ачивок`,
          entryId: null,
          date: unlocked ? getTodayDateStr() : null
        };
      }
    }
  ];

  // =========================================================================
  // Разблокировка интерактивных ачивок с немедленной анимацией
  // =========================================================================
  function triggerInteractiveAchievement(id) {
    const state = getInteractiveState();
    if (state[id]) return; // Уже получена

    state[id] = { date: getTodayDateStr() };
    lsWriteJson(LS_INTERACTIVE_ACH, state);

    if (cachedCtx) {
      cachedCtx.interactive = state;
      evaluateAchievements(cachedCtx, true);

      // Обновляем только блок ачивок, не сбивая фокус и скролл
      if (activeContainer) {
        const slot = activeContainer.querySelector('#st-slot-achievements');
        if (slot) slot.innerHTML = renderAchievementsHtml(cachedCtx);
      }
    }
  }

  // =========================================================================
  // Сбор аналитики и проверка новых ачивок
  // =========================================================================
  function evaluateAchievements(ctx, allowPopups) {
    ctx.otherUnlockedCount = 0;
    const results = [];

    for (const def of ACHIEVEMENTS) {
      if (def.id === 'app_perfectionist') continue;
      const res = def.check(ctx);
      if (res.unlocked) ctx.otherUnlockedCount++;
      results.push({ def, res });
    }

    const perfDef = ACHIEVEMENTS.find((d) => d.id === 'app_perfectionist');
    if (perfDef) {
      results.push({ def: perfDef, res: perfDef.check(ctx) });
    }

    ctx.achievements = results;

    // Проверка на свежеоткрытые ачивки для Steam-анимации
    const currentlyUnlocked = results.filter((x) => x.res.unlocked);
    const seen = getSeenUnlocked();

    if (seen === null) {
      // Первый запуск этой версии — тихо фиксируем базу, чтобы не заспамить 25 окнами
      saveSeenUnlocked(currentlyUnlocked.map((x) => x.def.id));
    } else {
      const seenSet = new Set(seen);
      const newlyUnlocked = currentlyUnlocked.filter((x) => !seenSet.has(x.def.id));

      if (newlyUnlocked.length > 0) {
        newlyUnlocked.forEach((x) => seenSet.add(x.def.id));
        saveSeenUnlocked(Array.from(seenSet));

        if (allowPopups) {
          newlyUnlocked.forEach(({ def, res }) => {
            queueAchievementPopup({
              id: def.id,
              icon: def.icon,
              title: def.title,
              desc: def.desc,
              entryId: res.entryId
            });
          });
        }
      }
    }
  }

  function computeAnalytics(entries, allowPopups) {
    const asc = [...entries].sort((a, b) => a.date.localeCompare(b.date));
    const totalEntries = asc.length;
    const totalWords = asc.reduce((s, e) => s + e.wordCount, 0);
    const avgWords = totalEntries ? Math.round(totalWords / totalEntries) : 0;

    let longestEntry = null;
    for (const e of asc) {
      if (!longestEntry || e.wordCount > longestEntry.wordCount) longestEntry = e;
    }

    const spanDays = totalEntries > 1
      ? daysBetween(asc[0].date, asc[asc.length - 1].date) + 1
      : totalEntries;

    // Стрики (7, 14, 30 дней)
    const uniqueDates = [];
    const dateToEntry = new Map();
    for (const e of asc) {
      if (!dateToEntry.has(e.date)) {
        uniqueDates.push(e.date);
        dateToEntry.set(e.date, e);
      }
    }

    let maxStreak = uniqueDates.length ? 1 : 0;
    let curStreak = uniqueDates.length ? 1 : 0;
    const streakMilestones = {};

    for (let i = 1; i < uniqueDates.length; i++) {
      if (daysBetween(uniqueDates[i - 1], uniqueDates[i]) === 1) {
        curStreak++;
        if (curStreak > maxStreak) maxStreak = curStreak;
        if ((curStreak === 7 || curStreak === 14 || curStreak === 30) && !streakMilestones[curStreak]) {
          streakMilestones[curStreak] = dateToEntry.get(uniqueDates[i]);
        }
      } else {
        curStreak = 1;
      }
    }

    // Культурная серия (без мата) и уникальные слова
    let cleanRun = 0;
    let maxCleanStreak = 0;
    let clean10Entry = null;
    let clean30Entry = null;
    const vocab = new Set();
    let vocab10kEntry = null;
    let vocab20kEntry = null;

    for (const e of asc) {
      const full = getEntryFullText(e);
      if (countMatches(full, SWEAR_REGEX) === 0) {
        cleanRun++;
        if (cleanRun > maxCleanStreak) maxCleanStreak = cleanRun;
        if (cleanRun === 10 && !clean10Entry) clean10Entry = e;
        if (cleanRun === 30 && !clean30Entry) clean30Entry = e;
      } else {
        cleanRun = 0;
      }

      const words = full.toLowerCase().match(/[а-яёa-z]{2,}/g);
      if (words) {
        for (let i = 0; i < words.length; i++) vocab.add(words[i]);
        if (vocab.size >= 10000 && !vocab10kEntry) vocab10kEntry = e;
        if (vocab.size >= 20000 && !vocab20kEntry) vocab20kEntry = e;
      }
    }

    // Помесячная разбивка
    const monthMap = new Map();
    for (const e of asc) {
      const key = e.date.slice(0, 7);
      if (!monthMap.has(key)) monthMap.set(key, { key, entries: 0, words: 0 });
      const bucket = monthMap.get(key);
      bucket.entries++;
      bucket.words += e.wordCount;
    }

    const monthly = [];
    if (asc.length > 0) {
      const start = parseDateParts(asc[0].date);
      const end = parseDateParts(asc[asc.length - 1].date);
      let y = start.y;
      let m = start.m;
      while (y < end.y || (y === end.y && m <= end.m)) {
        const key = `${y}/${String(m).padStart(2, '0')}`;
        const data = monthMap.get(key) || { key, entries: 0, words: 0 };
        monthly.push({
          key,
          year: String(y),
          month: m,
          label: `${MONTHS_SHORT[m - 1]} ${String(y).slice(2)}`,
          entries: data.entries,
          words: data.words,
          avg: data.entries ? Math.round(data.words / data.entries) : 0
        });
        m++;
        if (m > 12) { m = 1; y++; }
      }
    }

    const weekdays = [0, 0, 0, 0, 0, 0, 0];
    for (const e of asc) weekdays[getWeekdayMon0(e.date)]++;

    const years = Array.from(new Set(asc.map((e) => e.year))).sort((a, b) => b.localeCompare(a));

    const ctx = {
      asc,
      totalEntries,
      totalWords,
      avgWords,
      longestEntry,
      spanDays,
      maxStreak,
      streakMilestones,
      maxCleanStreak,
      clean10Entry,
      clean30Entry,
      uniqueWordsCount: vocab.size,
      vocab10kEntry,
      vocab20kEntry,
      monthly,
      weekdays,
      years,
      interactive: getInteractiveState()
    };

    evaluateAchievements(ctx, allowPopups);
    return ctx;
  }

  // =========================================================================
  // Трекер слов
  // =========================================================================
  const TRACKER_PRESETS = ['качто', 'валяйся', 'химия', 'физика', 'Питер', 'универ'];

  function analyzeTrackedWord(ctx, rawQuery) {
    const clean = (rawQuery || '').trim();
    if (!clean) return null;

    const terms = clean.split(',').map((t) => t.trim()).filter(Boolean);
    if (terms.length === 0) return null;

    const regex = new RegExp(terms.map(escapeRegExp).join('|'), 'gi');
    let totalHits = 0;
    const matchedEntries = [];
    const byMonth = new Map();

    for (const e of ctx.asc) {
      const count = countMatches(getEntryFullText(e), regex);
      if (count > 0) {
        totalHits += count;
        matchedEntries.push({ entry: e, count });
        const mKey = e.date.slice(0, 7);
        byMonth.set(mKey, (byMonth.get(mKey) || 0) + count);
      }
    }

    return {
      query: clean,
      totalHits,
      entriesCount: matchedEntries.length,
      percentEntries: ctx.totalEntries ? Math.round((matchedEntries.length / ctx.totalEntries) * 100) : 0,
      first: matchedEntries[0] || null,
      last: matchedEntries[matchedEntries.length - 1] || null,
      topEntry: matchedEntries.reduce((best, cur) => (!best || cur.count > best.count ? cur : best), null),
      series: ctx.monthly.map((m) => ({ label: m.label, key: m.key, hits: byMonth.get(m.key) || 0 }))
    };
  }

  // =========================================================================
  // Рендеринг графиков и сплошной тепловой карты
  // =========================================================================
  function renderMonthlyChartHtml(ctx) {
    const metric = uiState.chartMetric;
    const values = ctx.monthly.map((m) => m[metric]);
    const maxVal = Math.max(1, ...values);

    const barsHtml = ctx.monthly.map((m) => {
      const val = m[metric];
      const pct = val > 0 ? Math.max(4, Math.round((val / maxVal) * 100)) : 0;
      const unit = metric === 'entries'
        ? App.utils.pluralize(val, 'запись', 'записи', 'записей')
        : 'сл.';
      const tip = `${MONTHS_SHORT[m.month - 1]} ${m.year}: ${App.utils.formatNumber(val)} ${unit}`;

      return `
        <div class="st-bar-col" title="${App.utils.escapeHtml(tip)}">
          <div class="st-bar-val">${val > 0 ? App.utils.formatNumber(val) : ''}</div>
          <div class="st-bar-track">
            <div class="st-bar-fill ${val === 0 ? 'is-zero' : ''}" style="height:${pct}%"></div>
          </div>
          <div class="st-bar-label">${m.label}</div>
        </div>
      `;
    }).join('');

    return `
      <div class="st-card">
        <div class="st-card-head">
          <div>
            <h3>Динамика по месяцам</h3>
            <p class="st-sub">Наведи на столбец, чтобы увидеть точное значение</p>
          </div>
          <div class="st-seg">
            <button type="button" class="st-seg-btn ${metric === 'entries' ? 'active' : ''}" data-metric="entries">Записи</button>
            <button type="button" class="st-seg-btn ${metric === 'words' ? 'active' : ''}" data-metric="words">Слова</button>
            <button type="button" class="st-seg-btn ${metric === 'avg' ? 'active' : ''}" data-metric="avg">Средняя</button>
          </div>
        </div>
        <div class="st-bar-scroll">
          <div class="st-bar-chart">${barsHtml}</div>
        </div>
      </div>
    `;
  }

  function renderHeatmapAndWeekdaysHtml(ctx) {
    const yearsAsc = [...ctx.years].sort((a, b) => a.localeCompare(b));
    const isAllMode = uiState.heatmapMode === 'all' || !ctx.years.includes(uiState.heatmapMode);
    if (isAllMode) uiState.heatmapMode = 'all';

    const startYear = isAllMode ? parseInt(yearsAsc[0], 10) : parseInt(uiState.heatmapMode, 10);
    const endYear = isAllMode ? parseInt(yearsAsc[yearsAsc.length - 1], 10) : parseInt(uiState.heatmapMode, 10);

    // Карта записей по датам
    const dayMap = new Map();
    for (const e of ctx.asc) {
      const yNum = parseInt(e.year, 10);
      if (yNum < startYear || yNum > endYear) continue;
      if (!dayMap.has(e.date)) {
        dayMap.set(e.date, { words: 0, count: 0, firstId: e.id, title: e.title });
      }
      const d = dayMap.get(e.date);
      d.words += e.wordCount;
      d.count++;
    }

    const startDate = new Date(Date.UTC(startYear, 0, 1));
    const endDate = new Date(Date.UTC(endYear, 11, 31));
    const startOffset = (startDate.getUTCDay() + 6) % 7;

    const cells = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push('<div class="st-hm-cell is-pad"></div>');
    }

    const monthMarkers = new Map(); // colIdx -> label
    const yearMarkers = new Map();  // colIdx -> yearStr
    let dayIndex = 0;
    let shownEntries = 0;
    let shownWords = 0;

    for (let cur = new Date(startDate.getTime()); cur <= endDate; cur.setUTCDate(cur.getUTCDate() + 1)) {
      const y = cur.getUTCFullYear();
      const m = cur.getUTCMonth() + 1;
      const d = cur.getUTCDate();
      const colIdx = Math.floor((startOffset + dayIndex) / 7);

      if (d === 1) {
        if (!monthMarkers.has(colIdx)) monthMarkers.set(colIdx, MONTHS_SHORT[m - 1]);
        if (m === 1) yearMarkers.set(colIdx, String(y));
      }

      const key = `${y}/${String(m).padStart(2, '0')}/${String(d).padStart(2, '0')}`;
      const info = dayMap.get(key);
      let lvl = 0;
      let tip = `${String(d).padStart(2, '0')}.${String(m).padStart(2, '0')}.${y} — записей нет`;
      let dataAttr = '';
      const isYearBoundary = isAllMode && m === 1 && d <= 7 && y > startYear && dayIndex >= 7;

      if (info) {
        shownEntries += info.count;
        shownWords += info.words;
        if (info.words >= 1200) lvl = 4;
        else if (info.words >= 500) lvl = 3;
        else if (info.words >= 150) lvl = 2;
        else lvl = 1;

        tip = `${String(d).padStart(2, '0')}.${String(m).padStart(2, '0')}.${y} · ${info.count} зап. · ${App.utils.formatNumber(info.words)} сл. — ${info.title}`;
        dataAttr = `data-hm-entry="${App.utils.escapeHtml(info.firstId)}"`;
      }

      cells.push(
        `<div class="st-hm-cell lvl-${lvl} ${info ? 'is-clickable' : ''} ${isYearBoundary ? 'is-year-edge' : ''}" ${dataAttr} title="${App.utils.escapeHtml(tip)}"></div>`
      );
      dayIndex++;
    }

    const totalCols = Math.ceil((startOffset + dayIndex) / 7);
    const yearHeaderCells = [];
    const monthHeaderCells = [];

    for (let c = 0; c < totalCols; c++) {
      const yLbl = yearMarkers.get(c);
      const mLbl = monthMarkers.get(c);
      yearHeaderCells.push(
        yLbl
          ? `<div class="st-hm-year-tag" data-hm-year-anchor="${yLbl}">${yLbl}</div>`
          : `<div class="st-hm-empty-lbl"></div>`
      );
      monthHeaderCells.push(
        mLbl
          ? `<div class="st-hm-month-lbl">${mLbl}</div>`
          : `<div class="st-hm-empty-lbl"></div>`
      );
    }

    // Быстрые кнопки: Все годы + переход к конкретному году
    const jumpChips = isAllMode
      ? yearsAsc.map((y) => `<button type="button" class="st-chip" data-hm-jump="${y}">→ ${y}</button>`).join('')
      : '';

    const modeOptions = `<option value="all" ${isAllMode ? 'selected' : ''}>Все годы (${yearsAsc[0]}–${yearsAsc[yearsAsc.length - 1]})</option>` +
      ctx.years.map((y) => `<option value="${y}" ${y === uiState.heatmapMode ? 'selected' : ''}>Только ${y}</option>`).join('');

  // Дни недели (за выбранный год или за всё время)
    const activeWeekdays = isAllMode
      ? ctx.weekdays
      : ctx.asc.reduce((acc, e) => {
          if (e.year === uiState.heatmapMode) acc[getWeekdayMon0(e.date)]++;
          return acc;
        }, [0, 0, 0, 0, 0, 0, 0]);
    const wdSubtitle = isAllMode
      ? 'Когда ты пишешь чаще всего (все годы)'
      : `Активность по дням недели за ${uiState.heatmapMode} год`;
    const maxWd = Math.max(1, ...activeWeekdays);
    const wdHtml = activeWeekdays.map((cnt, idx) => {
      const pct = Math.round((cnt / maxWd) * 100);
      return `
        <div class="st-wd-row">
          <span class="st-wd-name">${DAYS_SHORT[idx]}</span>
          <div class="st-wd-track"><div class="st-wd-fill" style="width:${pct}%"></div></div>
          <span class="st-wd-val">${cnt}</span>
        </div>
      `;
    }).join('');

    const periodText = isAllMode
      ? `За всё время (${yearsAsc[0]}–${yearsAsc[yearsAsc.length - 1]}): ${shownEntries} зап. · ${App.utils.formatNumber(shownWords)} слов. Тяни мышкой влево-вправо.`
      : `За ${uiState.heatmapMode} год: ${shownEntries} зап. · ${App.utils.formatNumber(shownWords)} слов.`;

    return `
      <div class="st-two-col">
        <div class="st-card st-card-wide">
          <div class="st-card-head">
            <div>
              <h3>Тепловая карта активности</h3>
              <p class="st-sub">${periodText}</p>
            </div>
            <div class="st-hm-actions">
              <div class="st-hm-arrows">
                <button type="button" class="btn btn-secondary btn-sm" data-hm-scroll="-380" title="Пролистать левее">◀</button>
                <button type="button" class="btn btn-secondary btn-sm" data-hm-scroll="380" title="Пролистать правее">▶</button>
              </div>
              <select id="st-hm-mode" class="select-control st-year-select" aria-label="Режим тепловой карты">
                ${modeOptions}
              </select>
            </div>
          </div>

          ${jumpChips ? `<div class="st-chip-row" style="margin-bottom: 12px;"><span class="st-sub" style="align-self:center;margin-right:4px;">Прыжок к году:</span>${jumpChips}</div>` : ''}

          <div class="st-hm-outer">
            <div class="st-hm-days-sticky">
              <div class="st-hm-days-spacer"></div>
              <div class="st-hm-days">
                <span>Пн</span><span></span><span>Ср</span><span></span><span>Пт</span><span></span><span>Вс</span>
              </div>
            </div>
            <div id="st-hm-scroll" class="st-hm-scroll">
              <div class="st-hm-timeline" style="--hm-cols: ${totalCols};">
                <div class="st-hm-year-row">${yearHeaderCells.join('')}</div>
                <div class="st-hm-month-row">${monthHeaderCells.join('')}</div>
                <div class="st-hm-grid">${cells.join('')}</div>
              </div>
            </div>
          </div>

          <div class="st-hm-legend">
            <span>Меньше</span>
            <span class="st-hm-cell lvl-0"></span>
            <span class="st-hm-cell lvl-1"></span>
            <span class="st-hm-cell lvl-2"></span>
            <span class="st-hm-cell lvl-3"></span>
            <span class="st-hm-cell lvl-4"></span>
            <span>Больше слов</span>
          </div>
        </div>

        <div class="st-card">
          <div class="st-card-head">
            <div>
              <h3>Дни недели</h3>
              <p class="st-sub">${wdSubtitle}</p>
            </div>
          </div>
          <div class="st-wd-list">${wdHtml}</div>
        </div>
      </div>
    `;
  }

  function initHeatmapScrollBehavior(container) {
    const scroller = container.querySelector('#st-hm-scroll');
    if (!scroller) return;

    // В режиме всех лет прокручиваем сразу к самому свежему краю справа
    if (uiState.heatmapMode === 'all') {
      scroller.scrollLeft = scroller.scrollWidth;
    }

    // Drag-to-scroll (перетаскивание карты зажатой левой кнопкой мыши)
    let isDown = false;
    let startX = 0;
    let startScroll = 0;
    let moved = false;

    scroller.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      isDown = true;
      moved = false;
      startX = e.pageX - scroller.offsetLeft;
      startScroll = scroller.scrollLeft;
      scroller.classList.add('is-dragging');
    });

    const stopDrag = () => {
      if (!isDown) return;
      isDown = false;
      scroller.classList.remove('is-dragging');
      if (moved) {
        scroller.dataset.justDragged = '1';
        setTimeout(() => { scroller.dataset.justDragged = '0'; }, 80);
      }
    };

    scroller.addEventListener('mouseleave', stopDrag);
    window.addEventListener('mouseup', stopDrag);

    scroller.addEventListener('mousemove', (e) => {
      if (!isDown) return;
      const x = e.pageX - scroller.offsetLeft;
      const walk = x - startX;
      if (Math.abs(walk) > 5) moved = true;
      if (moved) {
        e.preventDefault();
        scroller.scrollLeft = startScroll - walk;
      }
    });
  }

  function renderWordTrackerHtml(ctx) {
    const result = analyzeTrackedWord(ctx, uiState.trackerQuery);

    const chipsHtml = TRACKER_PRESETS.map((word) => {
      const active = uiState.trackerQuery.trim().toLowerCase() === word.toLowerCase();
      return `<button type="button" class="st-chip ${active ? 'active' : ''}" data-track-word="${word}">${word}</button>`;
    }).join('');

    let bodyHtml = '<div class="st-sub">Введи любое слово или несколько слов через запятую.</div>';

    if (result) {
      const maxHits = Math.max(1, ...result.series.map((s) => s.hits));
      const miniBars = result.series.map((s) => {
        const pct = s.hits > 0 ? Math.max(8, Math.round((s.hits / maxHits) * 100)) : 0;
        return `
          <div class="st-mini-col" title="${s.label}: ${s.hits}">
            <div class="st-mini-track">
              <div class="st-mini-fill ${s.hits === 0 ? 'is-zero' : ''}" style="height:${pct}%"></div>
            </div>
            <span class="st-mini-lbl">${s.label.split(' ')[0]}</span>
          </div>
        `;
      }).join('');

      const jumpLinks = result.totalHits > 0
        ? `
          <div class="st-tracker-jumps">
            <button type="button" class="st-link-btn" data-open-entry="${App.utils.escapeHtml(result.first.entry.id)}">
              Первое: ${App.utils.formatDateShort(result.first.entry.date)}
            </button>
            <button type="button" class="st-link-btn" data-open-entry="${App.utils.escapeHtml(result.last.entry.id)}">
              Последнее: ${App.utils.formatDateShort(result.last.entry.date)}
            </button>
            <button type="button" class="st-link-btn" data-open-entry="${App.utils.escapeHtml(result.topEntry.entry.id)}">
              Максимум (${result.topEntry.count}×): ${App.utils.formatDateShort(result.topEntry.entry.date)}
            </button>
          </div>
        `
        : '';

      bodyHtml = `
        <div class="st-tracker-metrics">
          <div class="st-tm-item">
            <span class="st-tm-num">${App.utils.formatNumber(result.totalHits)}</span>
            <span class="st-tm-lbl">всего упоминаний</span>
          </div>
          <div class="st-tm-item">
            <span class="st-tm-num">${result.entriesCount}</span>
            <span class="st-tm-lbl">записей (${result.percentEntries}%)</span>
          </div>
        </div>
        ${jumpLinks}
        <div class="st-mini-scroll">
          <div class="st-mini-chart">${miniBars}</div>
        </div>
      `;
    }

    return `
      <div class="st-card">
        <div class="st-card-head">
          <div>
            <h3>Трекер слов</h3>
            <p class="st-sub">Отслеживай, как слова появлялись и исчезали (можно через запятую; Enter фиксирует поиск)</p>
          </div>
        </div>

        <div class="st-tracker-controls">
          <input
            type="text"
            id="st-tracker-input"
            class="input-control"
            value="${App.utils.escapeHtml(uiState.trackerQuery)}"
            placeholder="Например: качто или физика, математика"
            autocomplete="off"
          >
          <div class="st-chip-row">${chipsHtml}</div>
        </div>

        <div id="st-tracker-output">${bodyHtml}</div>
      </div>
    `;
  }

  // =========================================================================
  // Рендеринг списка достижений в стиле Steam (строки + 64x64 иконки)
  // =========================================================================
  function renderAchievementsHtml(ctx) {
    const customs = getCustomizations();
    const total = ctx.achievements.length;
    const unlockedCount = ctx.achievements.filter((a) => a.res.unlocked).length;
    const pctTotal = total ? Math.round((unlockedCount / total) * 100) : 0;

    // Фильтруем и сортируем (в режиме "Все" — сначала открытые по дате, потом закрытые)
    const visible = ctx.achievements
      .filter(({ def, res }) => {
        if (uiState.achStatusFilter === 'unlocked' && !res.unlocked) return false;
        if (uiState.achStatusFilter === 'locked' && res.unlocked) return false;
        if (uiState.achCatFilter !== 'all' && def.category !== uiState.achCatFilter) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.res.unlocked !== b.res.unlocked) return a.res.unlocked ? -1 : 1;
        if (a.res.unlocked && b.res.unlocked) {
          return (b.res.date || '').localeCompare(a.res.date || '');
        }
        // Среди закрытых выше те, у которых выше процент прогресса
        const pctA = a.res.target ? a.res.current / a.res.target : 0;
        const pctB = b.res.target ? b.res.current / b.res.target : 0;
        return pctB - pctA;
      });

    const catPills = Object.entries(ACHIEVEMENT_CATEGORIES).map(([key, label]) => `
      <button type="button" class="st-chip ${uiState.achCatFilter === key ? 'active' : ''}" data-ach-cat="${key}">
        ${label}
      </button>
    `).join('');

    const rowsHtml = visible.length === 0
      ? '<div class="st-sub" style="padding: 20px 0;">Нет достижений под выбранный фильтр.</div>'
      : visible.map(({ def, res }) => {
          const isSecretLocked = def.secret && !res.unlocked;
          const custom = customs[def.id] || {};
          const displayTitle = isSecretLocked
            ? 'Секретное достижение'
            : (custom.title || def.title);
          const pct = res.target > 0 ? Math.min(100, Math.round((res.current / res.target) * 100)) : 0;
          const clickable = res.unlocked && res.entryId;

          let iconInner = `<span class="st-ach-emoji">${isSecretLocked ? '🔒' : def.icon}</span>`;
          if (!isSecretLocked && custom.image) {
            iconInner = `<img src="${custom.image}" alt="" class="st-ach-img">`;
          } else if (!isSecretLocked && custom.emoji) {
            iconInner = `<span class="st-ach-emoji">${App.utils.escapeHtml(custom.emoji)}</span>`;
          }

          const rightMeta = res.unlocked
            ? `
              <div class="st-steam-right">
                <div class="st-steam-date">${res.date ? 'Получено ' + formatSteamDate(res.date) : 'Получено'}</div>
                ${clickable ? '<div class="st-steam-jump">Открыть запись →</div>' : ''}
              </div>
            `
            : `
              <div class="st-steam-right">
                <div class="st-steam-locked-lbl">${isSecretLocked ? 'Секрет' : 'Не получено'}</div>
              </div>
            `;

          return `
            <div
              class="st-steam-row ${res.unlocked ? 'is-unlocked' : 'is-locked'} ${clickable ? 'is-clickable' : ''}"
              ${clickable ? `data-open-entry="${App.utils.escapeHtml(res.entryId)}"` : ''}
            >
              <div class="st-steam-icon">${iconInner}</div>

              <div class="st-steam-center">
                <div class="st-steam-title-line">
                  <span class="st-steam-title">${App.utils.escapeHtml(displayTitle)}</span>
                  ${res.tier ? `<span class="st-ach-tier">${App.utils.escapeHtml(res.tier)}</span>` : ''}
                  ${def.secret && res.unlocked ? '<span class="st-ach-secret-badge">Секрет</span>' : ''}
                </div>
                <p class="st-steam-desc">${isSecretLocked ? 'Условие откроется, когда ты выполнишь его.' : App.utils.escapeHtml(def.desc)}</p>

                ${!isSecretLocked ? `
                  <div class="st-steam-prog">
                    <div class="st-steam-prog-bar">
                      <div class="st-steam-prog-fill" style="width:${pct}%"></div>
                    </div>
                    <span class="st-steam-prog-txt">${App.utils.escapeHtml(res.progressText)}</span>
                  </div>
                ` : ''}
              </div>

              ${rightMeta}

              ${!isSecretLocked ? `
                <button
                  type="button"
                  class="st-steam-edit-btn"
                  data-edit-ach="${App.utils.escapeHtml(def.id)}"
                  title="Изменить название или иконку"
                >✏️</button>
              ` : ''}
            </div>
          `;
        }).join('');

    return `
      <div class="st-card">
        <div class="st-card-head">
          <div>
            <h3>Достижения дневника</h3>
            <p class="st-sub">Открыто ${unlockedCount} из ${total} (${pctTotal}%). Нажми ✏️ на любой строке, чтобы поставить свою картинку или название.</p>
          </div>
          <div class="st-ach-head-right">
            <button type="button" class="btn btn-secondary btn-sm" id="st-btn-test-popup" title="Посмотреть анимацию получения достижения">
              🔔 Тест анимации
            </button>
            <div class="st-seg">
              <button type="button" class="st-seg-btn ${uiState.achStatusFilter === 'all' ? 'active' : ''}" data-ach-status="all">Все (${total})</button>
              <button type="button" class="st-seg-btn ${uiState.achStatusFilter === 'unlocked' ? 'active' : ''}" data-ach-status="unlocked">Открытые (${unlockedCount})</button>
              <button type="button" class="st-seg-btn ${uiState.achStatusFilter === 'locked' ? 'active' : ''}" data-ach-status="locked">Закрытые (${total - unlockedCount})</button>
            </div>
          </div>
        </div>

        <div class="st-ach-total-bar">
          <div class="st-ach-total-fill" style="width:${pctTotal}%"></div>
        </div>

        <div class="st-chip-row" style="margin-bottom: 16px;">${catPills}</div>
        <div class="st-steam-list">${rowsHtml}</div>
      </div>
    `;
  }

  // =========================================================================
  // Модалка редактирования иконки (картинка / эмодзи) и названия ачивки
  // =========================================================================
  function resizeImageToSquareDataUrl(file, size = 128) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx2d = canvas.getContext('2d');

          // Квадратная обрезка по центру (cover)
          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;

          ctx2d.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          try {
            const webp = canvas.toDataURL('image/webp', 0.86);
            resolve(webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.86));
          } catch (e) {
            resolve(canvas.toDataURL('image/jpeg', 0.86));
          }
        };
        img.onerror = reject;
        img.src = reader.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  function openEditAchievementModal(achId) {
    const def = ACHIEVEMENTS.find((a) => a.id === achId);
    if (!def) return;

    const customs = getCustomizations();
    const cur = customs[achId] || {};
    let pendingImage = cur.image || null;

    const existing = document.getElementById('st-ach-modal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'st-ach-modal';
    modal.className = 'st-modal-backdrop';
    modal.innerHTML = `
      <div class="st-modal-box" role="dialog" aria-modal="true">
        <div class="st-modal-head">
          <h3>Настройка достижения</h3>
          <button type="button" class="st-modal-close" aria-label="Закрыть">✕</button>
        </div>

        <div class="st-modal-preview">
          <div id="st-modal-icon-box" class="st-steam-icon">
            ${pendingImage
              ? `<img src="${pendingImage}" class="st-ach-img" alt="">`
              : `<span class="st-ach-emoji">${App.utils.escapeHtml(cur.emoji || def.icon)}</span>`}
          </div>
          <div class="st-modal-preview-info">
            <div class="st-sub">Иконка 64×64 (как в Steam)</div>
            <div class="st-modal-img-btns">
              <input type="file" id="st-modal-file" accept="image/*" hidden>
              <button type="button" id="st-modal-upload" class="btn btn-secondary btn-sm">Выбрать картинку</button>
              <button type="button" id="st-modal-clear-img" class="btn btn-danger-ghost btn-sm">Убрать фото</button>
            </div>
          </div>
        </div>

        <label class="st-modal-field">
          <span>Своё название (оставь пустым для стандартного)</span>
          <input type="text" id="st-modal-title" class="input-control" value="${App.utils.escapeHtml(cur.title || '')}" placeholder="${App.utils.escapeHtml(def.title)}">
        </label>

        <label class="st-modal-field">
          <span>Или свой эмодзи (если без картинки)</span>
          <input type="text" id="st-modal-emoji" class="input-control" maxlength="8" value="${App.utils.escapeHtml(cur.emoji || '')}" placeholder="${def.icon}">
        </label>

        <div class="st-modal-foot">
          <button type="button" id="st-modal-reset" class="btn btn-danger-ghost btn-sm">Сбросить всё</button>
          <div style="display:flex; gap:8px;">
            <button type="button" id="st-modal-cancel" class="btn btn-secondary btn-sm">Отмена</button>
            <button type="button" id="st-modal-save" class="btn btn-primary btn-sm">Сохранить</button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    const iconBox = modal.querySelector('#st-modal-icon-box');
    const fileInput = modal.querySelector('#st-modal-file');
    const titleInput = modal.querySelector('#st-modal-title');
    const emojiInput = modal.querySelector('#st-modal-emoji');

    const updatePreview = () => {
      if (pendingImage) {
        iconBox.innerHTML = `<img src="${pendingImage}" class="st-ach-img" alt="">`;
      } else {
        iconBox.innerHTML = `<span class="st-ach-emoji">${App.utils.escapeHtml(emojiInput.value.trim() || def.icon)}</span>`;
      }
    };

    const closeModal = () => modal.remove();

    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal();
    });
    modal.querySelector('.st-modal-close').addEventListener('click', closeModal);
    modal.querySelector('#st-modal-cancel').addEventListener('click', closeModal);

    modal.querySelector('#st-modal-upload').addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      try {
        pendingImage = await resizeImageToSquareDataUrl(f, 128);
        updatePreview();
      } catch (err) {
        App.showToast('Не удалось загрузить картинку', 'error');
      }
    });

    modal.querySelector('#st-modal-clear-img').addEventListener('click', () => {
      pendingImage = null;
      updatePreview();
    });

    emojiInput.addEventListener('input', () => {
      if (!pendingImage) updatePreview();
    });

    modal.querySelector('#st-modal-reset').addEventListener('click', () => {
      const all = getCustomizations();
      delete all[achId];
      lsWriteJson(LS_CUSTOM_ACH, all);
      closeModal();
      if (activeContainer && cachedCtx) {
        const slot = activeContainer.querySelector('#st-slot-achievements');
        if (slot) slot.innerHTML = renderAchievementsHtml(cachedCtx);
      }
      App.showToast('Достижение сброшено к стандартному виду', 'success');
    });

    modal.querySelector('#st-modal-save').addEventListener('click', () => {
      const all = getCustomizations();
      const newTitle = titleInput.value.trim();
      const newEmoji = emojiInput.value.trim();

      if (!newTitle && !newEmoji && !pendingImage) {
        delete all[achId];
      } else {
        all[achId] = {
          title: newTitle || undefined,
          emoji: newEmoji || undefined,
          image: pendingImage || undefined
        };
      }

      const saved = lsWriteJson(LS_CUSTOM_ACH, all);
      if (!saved) {
        App.showToast('Не хватило места в памяти браузера для картинки', 'error');
        return;
      }

      closeModal();
      if (activeContainer && cachedCtx) {
        const slot = activeContainer.querySelector('#st-slot-achievements');
        if (slot) slot.innerHTML = renderAchievementsHtml(cachedCtx);
      }

      // Выдаём интерактивную ачивку «Художник-оформитель»!
      triggerInteractiveAchievement('app_customizer');
    });
  }

  // =========================================================================
  // Главная отрисовка вкладки «Статистика»
  // =========================================================================
  function renderStatsTab(container, entries) {
    injectStylesOnce();
    activeContainer = container;

    if (!entries || entries.length === 0) {
      container.innerHTML = `
        <div class="placeholder-card">
          <div class="empty-icon">📊</div>
          <h2>Нет данных для статистики</h2>
          <p>Сначала импортируй <code>.txt</code> файл из MyDiary с помощью кнопки сверху.</p>
        </div>
      `;
      return;
    }

    cachedCtx = computeAnalytics(entries, true);
    const ctx = cachedCtx;

    const longestLabel = ctx.longestEntry
      ? `${App.utils.formatNumber(ctx.longestEntry.wordCount)} сл.`
      : '0';

    container.innerHTML = `
      <div class="st-page">
        <div class="st-kpi-grid">
          <div class="st-kpi">
            <span class="st-kpi-label">Всего записей</span>
            <span class="st-kpi-value">${App.utils.formatNumber(ctx.totalEntries)}</span>
            <span class="st-kpi-hint">за ${App.utils.formatNumber(ctx.spanDays)} дн. истории</span>
          </div>
          <div class="st-kpi">
            <span class="st-kpi-label">Всего слов</span>
            <span class="st-kpi-value">${App.utils.formatNumber(ctx.totalWords)}</span>
            <span class="st-kpi-hint">≈ ${Math.max(1, Math.round(ctx.totalWords / 250))} книжных стр.</span>
          </div>
          <div class="st-kpi">
            <span class="st-kpi-label">Средняя запись</span>
            <span class="st-kpi-value">${App.utils.formatNumber(ctx.avgWords)}</span>
            <span class="st-kpi-hint">${App.utils.formatNumber(ctx.uniqueWordsCount)} уник. слов</span>
          </div>
          <div class="st-kpi is-clickable" data-open-entry="${ctx.longestEntry ? App.utils.escapeHtml(ctx.longestEntry.id) : ''}" title="Открыть самую длинную запись">
            <span class="st-kpi-label">Рекорд объёма</span>
            <span class="st-kpi-value">${longestLabel}</span>
            <span class="st-kpi-hint">${ctx.longestEntry ? App.utils.formatDateShort(ctx.longestEntry.date) + ' →' : ''}</span>
          </div>
          <div class="st-kpi">
            <span class="st-kpi-label">Макс. стрик</span>
            <span class="st-kpi-value">${ctx.maxStreak} ${App.utils.pluralize(ctx.maxStreak, 'день', 'дня', 'дней')}</span>
            <span class="st-kpi-hint">без единого пропуска</span>
          </div>
        </div>

        <div id="st-slot-monthly">${renderMonthlyChartHtml(ctx)}</div>
        <div id="st-slot-heatmap">${renderHeatmapAndWeekdaysHtml(ctx)}</div>
        <div id="st-slot-tracker">${renderWordTrackerHtml(ctx)}</div>
        <div id="st-slot-achievements">${renderAchievementsHtml(ctx)}</div>
      </div>
    `;

    initHeatmapScrollBehavior(container);
    bindStatsEvents(container);
  }

  function bindStatsEvents(container) {
    if (container.dataset.statsBound === '1') return;
    container.dataset.statsBound = '1';

    container.addEventListener('click', (e) => {
      if (!cachedCtx) return;

      // 1. Кнопка редактирования ачивки (не должна открывать запись)
      const editBtn = e.target.closest('[data-edit-ach]');
      if (editBtn) {
        e.stopPropagation();
        openEditAchievementModal(editBtn.dataset.editAch);
        return;
      }

      // 2. Тест Steam-анимации
      if (e.target.closest('#st-btn-test-popup')) {
        queueAchievementPopup({
          id: '__preview__',
          icon: '✨',
          title: 'Тест анимации пройден!',
          desc: 'Именно так в правом нижнем углу будут появляться новые достижения.',
          entryId: null
        });
        return;
      }

      // 3. Клик по клетке тепловой карты
      const hmCell = e.target.closest('[data-hm-entry]');
      if (hmCell) {
        const scroller = container.querySelector('#st-hm-scroll');
        if (scroller && scroller.dataset.justDragged === '1') return;
        triggerInteractiveAchievement('app_time_traveler');
        App.openEntry(hmCell.dataset.hmEntry);
        return;
      }

      // 4. Кнопки прокрутки тепловой карты ◀ ▶
      const scrollBtn = e.target.closest('[data-hm-scroll]');
      if (scrollBtn) {
        const scroller = container.querySelector('#st-hm-scroll');
        if (scroller) {
          scroller.scrollBy({ left: parseInt(scrollBtn.dataset.hmScroll, 10), behavior: 'smooth' });
        }
        return;
      }

      // 5. Прыжок к конкретному году на сплошной тепловой карте
      const jumpYearBtn = e.target.closest('[data-hm-jump]');
      if (jumpYearBtn) {
        const scroller = container.querySelector('#st-hm-scroll');
        const anchor = container.querySelector(`[data-hm-year-anchor="${jumpYearBtn.dataset.hmJump}"]`);
        if (scroller && anchor) {
          scroller.scrollTo({ left: Math.max(0, anchor.offsetLeft - 12), behavior: 'smooth' });
        }
        return;
      }

      // 6. Обычный переход к записи
      const openBtn = e.target.closest('[data-open-entry]');
      if (openBtn && openBtn.dataset.openEntry) {
        App.openEntry(openBtn.dataset.openEntry);
        return;
      }

      // 7. Метрика графика по месяцам
      const metricBtn = e.target.closest('[data-metric]');
      if (metricBtn) {
        uiState.chartMetric = metricBtn.dataset.metric;
        const slot = container.querySelector('#st-slot-monthly');
        if (slot) slot.innerHTML = renderMonthlyChartHtml(cachedCtx);
        return;
      }

      // 8. Пресеты трекера слов
      const chipWord = e.target.closest('[data-track-word]');
      if (chipWord) {
        uiState.trackerQuery = chipWord.dataset.trackWord;
        const slot = container.querySelector('#st-slot-tracker');
        if (slot) slot.innerHTML = renderWordTrackerHtml(cachedCtx);
        return;
      }

      // 9. Фильтры ачивок
      const statusBtn = e.target.closest('[data-ach-status]');
      if (statusBtn) {
        uiState.achStatusFilter = statusBtn.dataset.achStatus;
        const slot = container.querySelector('#st-slot-achievements');
        if (slot) slot.innerHTML = renderAchievementsHtml(cachedCtx);
        return;
      }

      const catBtn = e.target.closest('[data-ach-cat]');
      if (catBtn) {
        uiState.achCatFilter = catBtn.dataset.achCat;
        const slot = container.querySelector('#st-slot-achievements');
        if (slot) slot.innerHTML = renderAchievementsHtml(cachedCtx);
        return;
      }
    });

    // Смена режима тепловой карты (Все годы / конкретный год)
    container.addEventListener('change', (e) => {
      if (!cachedCtx) return;
      if (e.target.id === 'st-hm-mode') {
        uiState.heatmapMode = e.target.value;
        const slot = container.querySelector('#st-slot-heatmap');
        if (slot) {
          slot.innerHTML = renderHeatmapAndWeekdaysHtml(cachedCtx);
          initHeatmapScrollBehavior(container);
        }
      }
    });

    // Живой ввод в трекере слов
    container.addEventListener('input', (e) => {
      if (!cachedCtx) return;
      if (e.target.id === 'st-tracker-input') {
        uiState.trackerQuery = e.target.value;
        const temp = document.createElement('div');
        temp.innerHTML = renderWordTrackerHtml(cachedCtx);
        const newOut = temp.querySelector('#st-tracker-output');
        const oldOut = container.querySelector('#st-tracker-output');
        if (newOut && oldOut) oldOut.innerHTML = newOut.innerHTML;

        container.querySelectorAll('[data-track-word]').forEach((btn) => {
          btn.classList.toggle(
            'active',
            btn.dataset.trackWord.toLowerCase() === uiState.trackerQuery.trim().toLowerCase()
          );
        });
      }
    });

    // Нажатие Enter в трекере слов -> проверка интерактивной ачивки «Исследователь слов»
    container.addEventListener('keydown', (e) => {
      if (e.target.id === 'st-tracker-input' && e.key === 'Enter') {
        const val = e.target.value.trim().toLowerCase();
        const isPreset = TRACKER_PRESETS.some((p) => p.toLowerCase() === val);
        if (val.length >= 2 && !isPreset) {
          triggerInteractiveAchievement('app_word_hunter');
        }
      }
    });
  }

  // Слушаем импорт новых файлов, чтобы выдавать Steam-ачивки даже со вкладки «Лента»
  App.onDataChange((entries) => {
    if (entries && entries.length > 0) {
      computeAnalytics(entries, true);
    }
  });

  // =========================================================================
  // CSS модуля (использует переменные из style.css)
  // =========================================================================
  function injectStylesOnce() {
    if (document.getElementById('stats-module-css')) return;
    const style = document.createElement('style');
    style.id = 'stats-module-css';
    style.textContent = `
      .st-page {
        max-width: 1140px;
        width: 100%;
        margin: 0 auto;
        padding: 24px 28px 72px;
        display: flex;
        flex-direction: column;
        gap: 20px;
      }

      /* KPI карточки */
      .st-kpi-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(175px, 1fr));
        gap: 12px;
      }

      .st-kpi {
        background: var(--bg-surface);
        border: 1px solid var(--border-subtle);
        border-radius: var(--radius-md);
        padding: 16px 18px;
        display: flex;
        flex-direction: column;
        gap: 4px;
        transition: border-color 0.15s ease, transform 0.15s ease;
      }

      .st-kpi.is-clickable { cursor: pointer; }
      .st-kpi.is-clickable:hover { border-color: var(--accent); transform: translateY(-1px); }
      .st-kpi-label { font-size: 12.5px; color: var(--text-secondary); }
      .st-kpi-value { font-size: 24px; font-weight: 700; color: var(--text-primary); font-variant-numeric: tabular-nums; }
      .st-kpi-hint { font-size: 12px; color: var(--text-muted); }

      /* Общие карточки */
      .st-card {
        background: var(--bg-surface);
        border: 1px solid var(--border-subtle);
        border-radius: var(--radius-lg);
        padding: 20px 22px;
      }

      .st-card-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 12px;
        margin-bottom: 16px;
      }

      .st-card-head h3 { margin: 0 0 3px; font-size: 17px; font-weight: 600; }
      .st-sub { margin: 0; font-size: 13px; color: var(--text-secondary); }

      /* Сегментированные кнопки */
      .st-seg {
        display: inline-flex;
        padding: 3px;
        border-radius: var(--radius-sm);
        background: var(--bg-app);
        border: 1px solid var(--border-subtle);
        gap: 2px;
      }

      .st-seg-btn {
        border: none;
        background: transparent;
        color: var(--text-secondary);
        font-family: inherit;
        font-size: 12.5px;
        font-weight: 500;
        padding: 6px 11px;
        border-radius: 4px;
        cursor: pointer;
        transition: background 0.15s ease, color 0.15s ease;
      }

      .st-seg-btn:hover { color: var(--text-primary); }
      .st-seg-btn.active { background: var(--accent-soft); color: var(--accent); }

      /* График по месяцам */
      .st-bar-scroll { overflow-x: auto; padding-bottom: 6px; }
      .st-bar-chart { display: flex; align-items: flex-end; gap: 8px; min-height: 195px; padding-top: 20px; }
      .st-bar-col { flex: 1 0 38px; max-width: 58px; display: flex; flex-direction: column; align-items: center; gap: 6px; }
      .st-bar-val { font-size: 10.5px; color: var(--text-muted); height: 14px; white-space: nowrap; }
      .st-bar-track {
        width: 100%; height: 135px; display: flex; align-items: flex-end; justify-content: center;
        background: rgba(255, 255, 255, 0.02); border-radius: 5px; padding: 0 4px;
      }
      .st-bar-fill { width: 100%; border-radius: 4px 4px 2px 2px; background: var(--accent); opacity: 0.85; transition: opacity 0.15s ease, height 0.25s ease; }
      .st-bar-col:hover .st-bar-fill { opacity: 1; }
      .st-bar-fill.is-zero { height: 2px !important; background: var(--border-subtle); }
      .st-bar-label { font-size: 11px; color: var(--text-secondary); white-space: nowrap; }

      /* Тепловая карта (сплошная по всем годам) + Дни недели */
      .st-two-col { display: grid; grid-template-columns: minmax(0, 2.3fr) minmax(240px, 1fr); gap: 20px; }
      .st-hm-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
      .st-hm-arrows { display: flex; gap: 4px; }
      .st-year-select { width: auto; min-width: 120px; padding: 6px 10px; }

      .st-hm-outer {
        display: flex;
        align-items: flex-start;
        gap: 6px;
        min-width: 0;
      }

      .st-hm-days-sticky {
        flex-shrink: 0;
        display: flex;
        flex-direction: column;
      }

      .st-hm-days-spacer {
        height: 40px; /* Высота строк годов + месяцев */
      }

      .st-hm-days {
        display: grid;
        grid-template-rows: repeat(7, 13px);
        gap: 3px;
        font-size: 10.5px;
        color: var(--text-muted);
        line-height: 13px;
        padding-right: 4px;
      }

      .st-hm-scroll {
        flex: 1;
        min-width: 0;
        overflow-x: auto;
        padding-bottom: 8px;
        cursor: grab;
        user-select: none;
      }

      .st-hm-scroll.is-dragging {
        cursor: grabbing;
      }

      .st-hm-timeline {
        display: inline-flex;
        flex-direction: column;
      }

      .st-hm-year-row,
      .st-hm-month-row {
        display: grid;
        grid-template-columns: repeat(var(--hm-cols), 13px);
        gap: 3px;
        overflow: visible;
      }

      .st-hm-year-row {
        height: 20px;
        align-items: center;
      }

      .st-hm-month-row {
        height: 18px;
        margin-bottom: 2px;
        align-items: center;
      }

      .st-hm-year-tag {
        font-size: 11.5px;
        font-weight: 700;
        color: var(--accent);
        white-space: nowrap;
        overflow: visible;
      }

      .st-hm-month-lbl {
        font-size: 10.5px;
        color: var(--text-muted);
        white-space: nowrap;
        overflow: visible;
      }

      .st-hm-grid {
        display: grid;
        grid-template-rows: repeat(7, 13px);
        grid-auto-flow: column;
        grid-auto-columns: 13px;
        gap: 3px;
      }

      .st-hm-cell {
        width: 13px;
        height: 13px;
        border-radius: 3px;
        background: var(--bg-elevated);
      }

      .st-hm-cell.is-pad { background: transparent; }
      .st-hm-cell.is-clickable { cursor: pointer; }
      .st-hm-cell.is-clickable:hover { outline: 1px solid var(--text-primary); }
      .st-hm-cell.is-year-edge { box-shadow: -2px 0 0 0 rgba(108, 158, 248, 0.35); }

      .st-hm-cell.lvl-1 { background: color-mix(in srgb, var(--accent) 30%, var(--bg-elevated)); }
      .st-hm-cell.lvl-2 { background: color-mix(in srgb, var(--accent) 55%, var(--bg-elevated)); }
      .st-hm-cell.lvl-3 { background: color-mix(in srgb, var(--accent) 80%, var(--bg-elevated)); }
      .st-hm-cell.lvl-4 { background: var(--accent); }

      .st-hm-legend {
        margin-top: 8px;
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 5px;
        font-size: 11.5px;
        color: var(--text-muted);
      }

      /* Дни недели */
      .st-wd-list { display: flex; flex-direction: column; gap: 11px; }
      .st-wd-row { display: grid; grid-template-columns: 26px 1fr 34px; align-items: center; gap: 10px; font-size: 13px; }
      .st-wd-name { color: var(--text-secondary); }
      .st-wd-val { text-align: right; color: var(--text-muted); font-variant-numeric: tabular-nums; }
      .st-wd-track { height: 8px; border-radius: 99px; background: var(--bg-elevated); overflow: hidden; }
      .st-wd-fill { height: 100%; border-radius: 99px; background: var(--accent); }

      /* Трекер слов */
      .st-tracker-controls { display: flex; flex-direction: column; gap: 10px; margin-bottom: 16px; }
      .st-chip-row { display: flex; flex-wrap: wrap; gap: 6px; }
      .st-chip {
        padding: 5px 11px; border-radius: 99px; border: 1px solid var(--border-subtle);
        background: var(--bg-elevated); color: var(--text-secondary);
        font-family: inherit; font-size: 12.5px; cursor: pointer; transition: all 0.15s ease;
      }
      .st-chip:hover { color: var(--text-primary); border-color: var(--border-strong); }
      .st-chip.active { background: var(--accent-soft); border-color: var(--accent); color: var(--accent); }

      .st-tracker-metrics { display: flex; gap: 24px; margin-bottom: 12px; }
      .st-tm-item { display: flex; align-items: baseline; gap: 8px; }
      .st-tm-num { font-size: 22px; font-weight: 700; color: var(--accent); }
      .st-tm-lbl { font-size: 13px; color: var(--text-secondary); }
      .st-tracker-jumps { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
      .st-link-btn {
        padding: 5px 10px; border-radius: var(--radius-sm); border: 1px solid var(--border-subtle);
        background: var(--bg-app); color: var(--text-primary); font-family: inherit; font-size: 12.5px; cursor: pointer;
      }
      .st-link-btn:hover { border-color: var(--accent); color: var(--accent); }

      .st-mini-scroll { overflow-x: auto; padding-bottom: 4px; }
      .st-mini-chart { display: flex; align-items: flex-end; gap: 5px; height: 82px; }
      .st-mini-col { flex: 1 0 24px; max-width: 38px; display: flex; flex-direction: column; align-items: center; gap: 4px; }
      .st-mini-track { width: 100%; height: 58px; display: flex; align-items: flex-end; }
      .st-mini-fill { width: 100%; border-radius: 3px 3px 1px 1px; background: var(--success); }
      .st-mini-fill.is-zero { height: 2px !important; background: var(--border-subtle); }
      .st-mini-lbl { font-size: 10px; color: var(--text-muted); }

      /* Достижения в стиле Steam (список в строчку) */
      .st-ach-head-right { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }

      .st-ach-total-bar {
        height: 7px; border-radius: 99px; background: var(--bg-elevated); overflow: hidden; margin-bottom: 14px;
      }
      .st-ach-total-fill {
        height: 100%; background: linear-gradient(90deg, var(--accent), var(--success));
        border-radius: 99px; transition: width 0.3s ease;
      }

      .st-steam-list {
        display: flex;
        flex-direction: column;
        border-top: 1px solid var(--border-subtle);
      }

      .st-steam-row {
        display: flex;
        align-items: center;
        gap: 16px;
        padding: 13px 12px;
        border-bottom: 1px solid var(--border-subtle);
        transition: background 0.14s ease;
        position: relative;
      }

      .st-steam-row:hover {
        background: rgba(255, 255, 255, 0.03);
      }

      .st-steam-row.is-clickable {
        cursor: pointer;
      }

      .st-steam-row.is-locked {
        opacity: 0.62;
      }

      .st-steam-icon {
        width: 64px;
        height: 64px;
        flex-shrink: 0;
        border-radius: 6px;
        background: var(--bg-app);
        border: 1px solid var(--border-strong);
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        box-shadow: inset 0 0 12px rgba(0, 0, 0, 0.4);
      }

      .st-steam-row.is-unlocked .st-steam-icon {
        border-color: rgba(108, 158, 248, 0.45);
      }

      .st-steam-row.is-locked .st-steam-icon {
        filter: grayscale(1);
        opacity: 0.7;
      }

      .st-ach-emoji {
        font-size: 32px;
        line-height: 1;
      }

      .st-ach-img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }

      .st-steam-center {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }

      .st-steam-title-line {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 7px;
      }

      .st-steam-title {
        font-size: 15px;
        font-weight: 600;
        color: var(--text-primary);
      }

      .st-ach-tier {
        font-size: 11px; padding: 1px 7px; border-radius: 99px;
        background: var(--accent-soft); color: var(--accent); font-weight: 600;
      }

      .st-ach-secret-badge {
        font-size: 10.5px; padding: 1px 7px; border-radius: 99px;
        background: rgba(242, 201, 76, 0.16); color: var(--highlight-text);
      }

      .st-steam-desc {
        margin: 0;
        font-size: 13px;
        color: var(--text-secondary);
        line-height: 1.4;
      }

      .st-steam-prog {
        display: flex;
        align-items: center;
        gap: 10px;
        max-width: 340px;
        margin-top: 3px;
      }

      .st-steam-prog-bar {
        flex: 1;
        height: 5px;
        border-radius: 99px;
        background: var(--bg-app);
        overflow: hidden;
      }

      .st-steam-prog-fill {
        height: 100%;
        border-radius: 99px;
        background: var(--accent);
      }

      .st-steam-row.is-unlocked .st-steam-prog-fill {
        background: var(--success);
      }

      .st-steam-prog-txt {
        font-size: 11.5px;
        color: var(--text-muted);
        white-space: nowrap;
      }

      .st-steam-right {
        flex-shrink: 0;
        text-align: right;
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 3px;
        min-width: 155px;
      }

      .st-steam-date {
        font-size: 12.5px;
        color: var(--text-secondary);
        font-variant-numeric: tabular-nums;
      }

      .st-steam-jump {
        font-size: 11.5px;
        color: var(--accent);
        opacity: 0;
        transition: opacity 0.14s ease;
      }

      .st-steam-row.is-clickable:hover .st-steam-jump {
        opacity: 1;
      }

      .st-steam-locked-lbl {
        font-size: 12px;
        color: var(--text-muted);
      }

      .st-steam-edit-btn {
        flex-shrink: 0;
        width: 32px;
        height: 32px;
        border-radius: var(--radius-sm);
        border: 1px solid transparent;
        background: transparent;
        color: var(--text-muted);
        cursor: pointer;
        font-size: 14px;
        opacity: 0.35;
        transition: opacity 0.14s ease, background 0.14s ease, border-color 0.14s ease;
      }

      .st-steam-row:hover .st-steam-edit-btn {
        opacity: 1;
      }

      .st-steam-edit-btn:hover {
        background: var(--bg-elevated);
        border-color: var(--border-strong);
      }

      /* Steam-уведомление в правом нижнем углу */
      .st-steam-popup-root {
        position: fixed;
        right: 22px;
        bottom: 22px;
        z-index: 2000;
        pointer-events: none;
      }

      .st-steam-toast {
        position: relative;
        pointer-events: auto;
        cursor: pointer;
        width: 360px;
        max-width: calc(100vw - 32px);
        display: flex;
        align-items: center;
        gap: 14px;
        padding: 14px;
        border-radius: 8px;
        background: linear-gradient(135deg, #1d2636 0%, #141923 100%);
        border: 1px solid var(--accent);
        box-shadow: 0 14px 36px rgba(0, 0, 0, 0.65), 0 0 24px rgba(108, 158, 248, 0.25);
        overflow: hidden;
        opacity: 0;
        transform: translateY(28px) scale(0.96);
        transition: transform 0.38s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.3s ease;
      }

      .st-steam-toast.is-visible {
        opacity: 1;
        transform: translateY(0) scale(1);
      }

      .st-steam-toast.is-leaving {
        opacity: 0;
        transform: translateX(30px);
      }

      .st-steam-toast-sheen {
        position: absolute;
        inset: 0;
        background: linear-gradient(110deg, transparent 20%, rgba(255, 255, 255, 0.13) 50%, transparent 80%);
        transform: translateX(-100%);
        animation: stSheen 1.1s ease 0.25s forwards;
        pointer-events: none;
      }

      @keyframes stSheen {
        to { transform: translateX(120%); }
      }

      .st-steam-toast-icon {
        width: 60px;
        height: 60px;
        flex-shrink: 0;
        border-radius: 6px;
        background: var(--bg-app);
        border: 1px solid rgba(108, 158, 248, 0.5);
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
      }

      .st-steam-toast-body {
        flex: 1;
        min-width: 0;
      }

      .st-steam-toast-kicker {
        font-size: 10.5px;
        font-weight: 700;
        letter-spacing: 0.9px;
        color: var(--accent);
        margin-bottom: 2px;
      }

      .st-steam-toast-title {
        font-size: 14.5px;
        font-weight: 700;
        color: var(--text-primary);
        margin-bottom: 2px;
      }

      .st-steam-toast-desc {
        font-size: 12px;
        color: var(--text-secondary);
        line-height: 1.35;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }

      /* Модалка кастомизации ачивки */
      .st-modal-backdrop {
        position: fixed;
        inset: 0;
        z-index: 2100;
        background: rgba(8, 10, 15, 0.76);
        backdrop-filter: blur(4px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 16px;
      }

      .st-modal-box {
        width: 100%;
        max-width: 440px;
        background: var(--bg-surface);
        border: 1px solid var(--border-strong);
        border-radius: var(--radius-lg);
        padding: 20px 22px;
        display: flex;
        flex-direction: column;
        gap: 16px;
        box-shadow: 0 20px 50px rgba(0, 0, 0, 0.6);
      }

      .st-modal-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
      }

      .st-modal-head h3 { margin: 0; font-size: 17px; }
      .st-modal-close {
        border: none; background: transparent; color: var(--text-muted);
        font-size: 16px; cursor: pointer; padding: 4px 8px;
      }
      .st-modal-close:hover { color: var(--text-primary); }

      .st-modal-preview {
        display: flex;
        align-items: center;
        gap: 16px;
        padding: 12px;
        border-radius: var(--radius-md);
        background: var(--bg-elevated);
      }

      .st-modal-preview-info { display: flex; flex-direction: column; gap: 8px; }
      .st-modal-img-btns { display: flex; gap: 8px; flex-wrap: wrap; }

      .st-modal-field {
        display: flex;
        flex-direction: column;
        gap: 6px;
        font-size: 13px;
        color: var(--text-secondary);
      }

      .st-modal-foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding-top: 6px;
        border-top: 1px solid var(--border-subtle);
      }

      @media (max-width: 960px) {
        .st-page { padding: 16px; }
        .st-two-col { grid-template-columns: 1fr; }
      }

      @media (max-width: 680px) {
        .st-steam-row { flex-wrap: wrap; }
        .st-steam-right { min-width: auto; width: 100%; align-items: flex-start; text-align: left; padding-left: 80px; }
        .st-steam-edit-btn { position: absolute; top: 12px; right: 8px; opacity: 0.8; }
      }
    `;
    document.head.appendChild(style);
  }

  App.registerTab('stats', renderStatsTab);
})();