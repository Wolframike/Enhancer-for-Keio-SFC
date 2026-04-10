/*  Keio Syllabus Enhancer — content script (gslbs.keio.jp/syllabus/*) */

(() => {
  'use strict';

  /* ── Constants ─────────────────────────────── */

  const ALL_FIELDS = {
    '学期': true, '曜日時限': true, 'キャンパス': true, '教室': true,
    '実施形態': true, '授業言語': true, '登録番号': false, '設置': true,
    '学年': true, '分野': true, 'K-Number': false,
  };
  const DEFAULTS = {
    enhancedMode: true, darkMode: false,
    hideLanguage: false, hideJohoKiso: false, hideTaiiku: false, hideKenkyukai: false,
    fields: { ...ALL_FIELDS }, lastView: 'timetable', semester: null,
  };
  let settings = JSON.parse(JSON.stringify(DEFAULTS));

  const DAY_NAMES = ['月', '火', '水', '木', '金', '土', '他'];
  const PERIOD_TIMES = {
    1: ['09:25', '10:55'], 2: ['11:10', '12:40'], 3: ['13:00', '14:30'],
    4: ['14:45', '16:15'], 5: ['16:30', '18:00'], 6: ['18:10', '19:40'],
    7: ['19:50', '21:20'],
  };
  const DAY_INDEX = { '月': 0, '火': 1, '水': 2, '木': 3, '金': 4, '土': 5, '日': 6 };
  const DAY_TO_DOWCD = { '月': '1', '火': '2', '水': '3', '木': '4', '金': '5', '土': '6' };
  const FILTER_TOGGLES = [
    ['kse-s-hide-lang', 'hideLanguage'], ['kse-s-hide-joho', 'hideJohoKiso'],
    ['kse-s-hide-taiiku', 'hideTaiiku'], ['kse-s-hide-kenkyukai', 'hideKenkyukai'],
  ];
  const SEL_MAP = { '抽選': 'lottery', '課題': 'task', 'なし': 'none' };
  const BUNYA_COLORS = {
    '基盤科目':           { light: '#dbeafe', dark: '#1e3a5f' },
    '先端科目':           { light: '#dcfce7', dark: '#1a3d22' },
    '研究プロジェクト科目': { light: '#fef3c7', dark: '#4a3728' },
    '特設科目':           { light: '#fce7f3', dark: '#3d1f30' },
  };
  const BUNYA_DEFAULT = { light: '#f1f5f9', dark: '#262630' };
  const LANG_PREFIX = '基盤科目言語コミュニケーション科目';
  const SEMESTER_SPRING = [[2, 1], [7, 31]]; // [start, end] as [month, day]

  /* ── Utilities ─────────────────────────────── */

  function trimBunya(raw) {
    if (!raw) return '';
    const i = raw.indexOf('科目');
    return i >= 0 ? raw.substring(0, i + 2) : raw;
  }

  function getBunyaColor(bunya) { return BUNYA_COLORS[trimBunya(bunya)] || BUNYA_DEFAULT; }

  function getDetail(item, heading) {
    for (const o of item.querySelectorAll('.detail-outer')) {
      const h = o.querySelector('.detail-heading');
      if (h && h.textContent.trim() === heading) {
        const c = o.querySelector('.detail-contents');
        return c ? c.textContent.trim() : '';
      }
    }
    return '';
  }

  // Extract all detail fields in a single DOM pass
  function getAllDetails(item) {
    const out = {};
    for (const o of item.querySelectorAll('.detail-outer')) {
      const h = o.querySelector('.detail-heading');
      if (!h) continue;
      const c = o.querySelector('.detail-contents');
      out[h.textContent.trim()] = c ? c.textContent.trim() : '';
    }
    return out;
  }

  function parseDayPeriod(raw) {
    if (!raw) return [];
    const results = [];
    for (const part of raw.split('/')) {
      const m = part.match(/([月火水木金土日])(\d(?:,\d)*)?/);
      if (m) results.push({ day: m[1], periods: m[2] ? m[2].split(',').map(Number) : [0] });
    }
    return results;
  }

  const isOkiniiriPage = () => document.title.includes('お気に入り') || document.title.includes('Bookmark');
  const isResultPage = () => location.pathname.includes('syllabus/result');
  const isSearchPage = () => location.pathname.includes('syllabus/search');

  function matchesSemester(semStr, filter) {
    if (filter === 'all' || !semStr) return true;
    const s = semStr.trim();
    if (s.includes('通年')) return true;
    return filter === 'spring' ? s.includes('春') : s.includes('秋');
  }

  function defaultSemesterByDate() {
    const now = new Date(), m = now.getMonth() + 1, d = now.getDate();
    const [ss, se] = SEMESTER_SPRING;
    const after = m > ss[0] || (m === ss[0] && d >= ss[1]);
    const before = m < se[0] || (m === se[0] && d <= se[1]);
    return (after && before) ? 'spring' : 'fall';
  }

  function getCurrentPeriod() {
    const m = new Date().getHours() * 60 + new Date().getMinutes();
    const ranges = [[565,655],[670,760],[780,870],[885,975],[990,1080],[1090,1180],[1190,1280]];
    for (let i = 0; i < ranges.length; i++) { if (m >= ranges[i][0] && m <= ranges[i][1]) return i + 1; }
    return -1;
  }

  function parseCredits(str) { const m = (str || '').match(/(\d+)/); return m ? +m[1] : 0; }
  function courseKey(c) { return c.name + '|' + c.lecturer + '|' + c.dayTime + '|' + c.semester + '|' + c.campus; }

  function logoSvg(size) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 128 128"><rect width="128" height="128" rx="28" fill="#0f172a"/><g transform="translate(64,64) rotate(-45)"><path d="M0,-40 L-13,-6 L-13,6 L13,6 L13,-6 Z" fill="#e2e8f0"/><line x1="0" y1="-40" x2="0" y2="-2" stroke="#0f172a" stroke-width="2"/><circle cx="0" cy="-4" r="2.5" fill="#0f172a"/><path d="M-13,6 L-16,24 L16,24 L13,6 Z" fill="#94a3b8"/><line x1="-14" y1="12" x2="14" y2="12" stroke="#64748b" stroke-width="1.5"/><line x1="-15" y1="18" x2="15" y2="18" stroke="#64748b" stroke-width="1.5"/></g><line x1="100" y1="20" x2="100" y2="40" stroke="#14b8a6" stroke-width="3.5" stroke-linecap="round"/><line x1="90" y1="30" x2="110" y2="30" stroke="#14b8a6" stroke-width="3.5" stroke-linecap="round"/></svg>`;
  }

  /* ── Selection fetch & badge ───────────────── */

  const selectionCache = new Map();

  function mapSelection(raw) {
    if (!raw) return 'なし';
    if (raw.includes('抽選')) return '抽選';
    if (raw.includes('課題')) return '課題';
    return 'その他';
  }

  async function fetchSelection(course) {
    if (!course.href) return 'なし';
    if (selectionCache.has(course.href)) return selectionCache.get(course.href);
    try {
      const html = await (await fetch(course.href)).text();
      const doc = new DOMParser().parseFromString(html, 'text/html');
      for (const row of doc.querySelectorAll('tr')) {
        const th = row.querySelector('th');
        if (th && th.textContent.includes('選抜方法')) {
          const td = row.querySelector('td');
          const val = mapSelection(td ? td.textContent.trim() : '');
          selectionCache.set(course.href, val);
          return val;
        }
      }
    } catch (_) { /* ignore */ }
    selectionCache.set(course.href, 'なし');
    return 'なし';
  }

  async function enrichSelections(courses) {
    await Promise.all(courses.map(async c => {
      c.selection = await fetchSelection(c);
      const cls = `kse-card-selection kse-sel-${SEL_MAP[c.selection] || 'other'}`;
      document.querySelectorAll(`.kse-course-card[data-href="${CSS.escape(c.href)}"], .kse-other-item[data-href="${CSS.escape(c.href)}"]`).forEach(card => {
        const tags = card.querySelector('.kse-card-tags');
        if (!tags) return;
        let badge = tags.querySelector('.kse-card-selection');
        if (!badge) { badge = document.createElement('span'); tags.prepend(badge); }
        badge.className = cls;
        badge.textContent = c.selection;
      });
    }));
  }

  /* ── Scrape courses ────────────────────────── */

  function scrapeActivePane() {
    const pane = document.querySelector('.tab-pane.active[id^="dow"]');
    if (!pane) return [];
    const courses = [];
    pane.querySelectorAll('.search-result-item').forEach(item => {
      const d = getAllDetails(item);
      let entNo = '';
      const star = item.querySelector('[data-action_id="SYLLABUS_RESULT_SBJT_FAVORITE"]');
      if (star) try { entNo = JSON.parse(star.getAttribute('data-json_row_key') || '{}').ENTNO || ''; } catch (_) {}
      const detailLink = item.querySelector('.syllabus-detail');
      const bunya = d['分野'] || '';
      courses.push({
        name: item.querySelector('.sbjtnm')?.textContent.trim() || '',
        lecturer: item.querySelector('.lctnm')?.textContent.trim() || '',
        credit: item.querySelector('.credit')?.textContent.trim() || '',
        semester: d['学期'] || '', dayTime: d['曜日時限'] || '',
        campus: d['キャンパス'] || '', room: d['教室'] || '',
        format: d['実施形態'] || '', language: d['授業言語'] || '',
        setting: d['設置'] || '', year: d['学年'] || '',
        bunya, bunyaTrimmed: trimBunya(bunya),
        kNumber: d['K-Number'] || '', regNum: d['登録番号'] || '',
        entNo, href: detailLink ? detailLink.href : '',
        slots: parseDayPeriod(d['曜日時限'] || ''),
      });
    });
    return courses;
  }

  async function waitForTabContent(maxMs = 1500) {
    const start = Date.now();
    while (Date.now() - start < maxMs) {
      const pane = document.querySelector('.tab-pane.active[id^="dow"]');
      if (pane && pane.querySelector('.search-result-item')) return;
      await new Promise(r => setTimeout(r, 50));
    }
  }

  async function collectAllCourses(onDay) {
    const tabs = document.querySelectorAll('#search-result-timetable ul.nav .nav-link');
    if (!tabs.length) return [];
    const allCourses = [], seen = new Set(), scrapedDays = new Set();
    const originalTab = document.querySelector('#search-result-timetable ul.nav .nav-link.active');

    for (let i = 0; i < tabs.length; i++) {
      tabs[i].click();
      const tabText = tabs[i].textContent.trim();
      for (const [ch, di] of Object.entries({ '月': 0, '火': 1, '水': 2, '木': 3, '金': 4, '土': 5 }))
        if (tabText.includes(ch)) scrapedDays.add(di);
      await waitForTabContent();
      scrapeActivePane().forEach(c => {
        const key = courseKey(c);
        if (!seen.has(key)) { seen.add(key); allCourses.push(c); }
      });
      if (onDay) onDay(i, allCourses, scrapedDays);
    }
    if (originalTab) originalTab.click();
    return allCourses;
  }

  /* ── Timetable grid ────────────────────────── */

  function buildEmptyGrid(maxPeriod) {
    const curP = getCurrentPeriod();
    const wrapper = document.createElement('div');
    wrapper.id = 'kse-timetable-wrapper';
    let headerHtml = '<tr><th class="kse-time-col"></th>';
    for (let d = 0; d < 6; d++) headerHtml += `<th class="kse-day-header">${DAY_NAMES[d]}</th>`;
    headerHtml += '</tr>';
    let bodyHtml = '';
    for (let p = 1; p <= maxPeriod; p++) {
      const t = PERIOD_TIMES[p] || ['', ''];
      bodyHtml += `<tr data-period="${p}"${p === curP ? ' class="kse-current-period"' : ''}>` +
        `<td class="kse-time-cell"><span class="kse-period-num">${p}</span><span class="kse-period-time">${t[0]}<br>${t[1]}</span></td>`;
      for (let d = 0; d < 6; d++) bodyHtml += `<td class="kse-cell kse-cell-loading" data-day="${d}" data-period="${p}"></td>`;
      bodyHtml += '</tr>';
    }
    wrapper.innerHTML = `<table id="kse-timetable"><thead>${headerHtml}</thead><tbody id="kse-timetable-body">${bodyHtml}</tbody></table>`;
    return wrapper;
  }

  function addPeriodRow(tbody, p) {
    const curP = getCurrentPeriod();
    const t = PERIOD_TIMES[p] || ['', ''];
    const tr = document.createElement('tr');
    tr.dataset.period = p;
    if (p === curP) tr.classList.add('kse-current-period');
    tr.innerHTML = `<td class="kse-time-cell"><span class="kse-period-num">${p}</span><span class="kse-period-time">${t[0]}<br>${t[1]}</span></td>` +
      Array.from({ length: 6 }, (_, d) => `<td class="kse-cell kse-cell-loading" data-day="${d}" data-period="${p}"></td>`).join('');
    tbody.appendChild(tr);
  }

  function makeCard(c) {
    const card = document.createElement('div');
    card.className = 'kse-course-card';
    card.dataset.bunya = c.bunya || '';
    if (c.entNo) card.dataset.entno = c.entNo;
    if (c.href) card.dataset.href = c.href;
    const colors = getBunyaColor(c.bunya);
    card.style.background = settings.darkMode ? colors.dark : colors.light;
    const meta = [c.lecturer, c.room].filter(Boolean).join(' · ');
    const bunyaHtml = settings.fields['分野'] && c.bunyaTrimmed ? `<span class="kse-card-bunya">${c.bunyaTrimmed}</span>` : '';
    const unfav = isOkiniiriPage() && c.entNo ? `<button class="kse-unfav-btn" data-entno="${c.entNo}" title="お気に入りから削除">★</button>` : '';
    card.innerHTML = `<div class="kse-card-name">${c.name}</div>` +
      (meta ? `<div class="kse-card-meta">${meta}</div>` : '') +
      `<div class="kse-card-tags">${bunyaHtml}</div>${unfav}`;
    if (c.href) {
      card.style.cursor = 'pointer';
      card.onclick = (e) => { if (!e.target.closest('.kse-unfav-btn')) window.open(c.href, '_blank', 'noopener,noreferrer'); };
    }
    card.title = [c.name, `${c.lecturer}  ${c.credit}`, `教室: ${c.room}`, `設置: ${c.setting}`, `分野: ${c.bunya}`, `言語: ${c.language}`].join('\n');
    return card;
  }

  function populateGrid(wrapper, courses) {
    let maxPeriod = 5;
    courses.forEach(c => c.slots.forEach(s => s.periods.forEach(p => { if (p > maxPeriod) maxPeriod = p; })));

    const tbody = wrapper.querySelector('#kse-timetable-body');
    const existing = tbody.querySelectorAll('tr').length;
    for (let p = existing + 1; p <= maxPeriod; p++) addPeriodRow(tbody, p);

    wrapper.querySelectorAll('.kse-course-card').forEach(c => c.remove());
    wrapper.querySelector('.kse-other-section')?.remove();

    // Build cell lookup for O(1) placement
    const cellMap = {};
    wrapper.querySelectorAll('td.kse-cell').forEach(cell => {
      cellMap[`${cell.dataset.day}-${cell.dataset.period}`] = cell;
    });

    courses.forEach(c => {
      c.slots.forEach(s => {
        const di = DAY_INDEX[s.day] ?? 6;
        if (di >= 6) return;
        s.periods.forEach(p => {
          if (p < 1 || p > maxPeriod) return;
          const cell = cellMap[`${di}-${p}`];
          if (cell) cell.appendChild(makeCard(c));
        });
      });
    });

    // Hide 土 column if no Saturday courses
    const hasSat = courses.some(c => c.slots.some(s => s.day === '土'));
    wrapper.querySelectorAll('tr').forEach(tr => {
      if (tr.children[6]) tr.children[6].style.display = hasSat ? '' : 'none';
    });
    const headers = wrapper.querySelectorAll('thead th');
    if (headers[6]) headers[6].style.display = hasSat ? '' : 'none';

    // Empty cells → clickable search
    wrapper.querySelectorAll('.kse-cell').forEach(cell => {
      const empty = !cell.querySelector('.kse-course-card');
      cell.classList.toggle('kse-cell-clickable', empty);
      cell.title = empty ? 'この時限の科目を検索' : '';
      cell.onclick = empty ? () => {
        if (cell.querySelector('.kse-course-card')) return;
        const base = location.pathname.includes('pub-syllabus') ? '/pub-syllabus/search' : '/syllabus/search';
        const url = new URL(base, location.origin);
        url.hash = `kse-slot=${DAY_NAMES[+cell.dataset.day]}${cell.dataset.period}`;
        window.open(url.href, '_blank', 'noopener,noreferrer');
      } : null;
    });

    // Other / irregular courses
    const other = courses.filter(c => c.slots.length === 0 || c.slots.some(s => (DAY_INDEX[s.day] ?? 6) >= 6 || s.periods.includes(0)));
    if (other.length) {
      const sec = document.createElement('div');
      sec.className = 'kse-other-section';
      sec.innerHTML = '<div class="kse-other-title">その他 / 集中講義</div>';
      other.forEach(c => {
        const it = document.createElement('div');
        it.className = 'kse-other-item';
        it.dataset.bunya = c.bunya || '';
        if (c.entNo) it.dataset.entno = c.entNo;
        if (c.href) it.dataset.href = c.href;
        const colors = getBunyaColor(c.bunya);
        it.style.background = settings.darkMode ? colors.dark : colors.light;
        it.style.borderLeft = `3px solid ${settings.darkMode ? '#60a5fa' : '#3b82f6'}`;
        const units = parseCredits(c.credit);
        const bunyaHtml = c.bunyaTrimmed ? `<span class="kse-card-bunya">${c.bunyaTrimmed}</span>` : '';
        const unfav = isOkiniiriPage() && c.entNo ? `<button class="kse-unfav-btn" data-entno="${c.entNo}" title="お気に入りから削除">★</button>` : '';
        it.innerHTML = `<div class="kse-other-name">${c.name}</div>` +
          `<div class="kse-other-meta">${c.lecturer}${units ? ` · ${units}単位` : ''}</div>` +
          `<div class="kse-meta-text">${[c.dayTime, c.room, c.campus].filter(Boolean).join(' · ')}</div>` +
          `<div class="kse-card-tags">${bunyaHtml}</div>${unfav}`;
        if (c.href) { it.style.cursor = 'pointer'; it.onclick = (e) => { if (!e.target.closest('.kse-unfav-btn')) window.open(c.href, '_blank', 'noopener,noreferrer'); }; }
        sec.appendChild(it);
      });
      wrapper.appendChild(sec);
    }

    updateTotalUnits(courses);
  }

  function triggerUnfavorite(entNo) {
    const sr = document.getElementById('screen-result');
    if (!sr) return;
    const yr = +(document.querySelector('select[name="FAVORITE_TTBLYR"]')?.value ?? new Date().getFullYear());
    const trigger = document.createElement('span');
    trigger.setAttribute('data-action_id', 'SYLLABUS_RESULT_SBJT_FAVORITE');
    trigger.setAttribute('data-json_row_key', JSON.stringify({ TTBLYR: yr, ENTNO: entNo }));
    trigger.style.display = 'none';
    sr.appendChild(trigger);
    trigger.click();
    // Start fade animation immediately for visual feedback
    document.querySelectorAll(`.kse-course-card[data-entno="${entNo}"], .kse-other-item[data-entno="${entNo}"]`).forEach(el => {
      el.style.transition = 'opacity 0.3s, transform 0.3s';
      el.style.opacity = '0';
      el.style.transform = 'scale(0.9)';
    });
    setTimeout(() => {
      trigger.remove();
      cachedCourses = cachedCourses.filter(c => c.entNo !== entNo);
      const wrapper = document.getElementById('kse-timetable-wrapper');
      if (wrapper) populateGrid(wrapper, cachedCourses.filter(c => matchesSemester(c.semester, settings.semester)));
      else updateTotalUnits(cachedCourses.filter(c => matchesSemester(c.semester, settings.semester)));
    }, 300);
  }

  // Event delegation for unfav buttons
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.kse-unfav-btn');
    if (btn) { e.stopPropagation(); triggerUnfavorite(btn.dataset.entno); }
  });

  function updateCardColors() {
    document.querySelectorAll('.kse-course-card, .kse-other-item[data-bunya]').forEach(card => {
      const colors = getBunyaColor(card.dataset.bunya || '');
      card.style.background = settings.darkMode ? colors.dark : colors.light;
    });
  }

  /* ── Timetable injection ───────────────────── */

  let timetableInjected = false, coursesLoaded = false, loadingInProgress = false;
  let cachedCourses = [];

  function injectTimetable() {
    if (!isOkiniiriPage() || timetableInjected) return;
    timetableInjected = true;

    const tc = document.getElementById('search-result-timetable');
    if (!tc) { timetableInjected = false; return; }

    const grid = buildEmptyGrid(5);
    const toggleBar = document.createElement('div');
    toggleBar.id = 'kse-view-toggle';
    toggleBar.innerHTML = `
      <div class="kse-toggle-row"><div class="kse-toggle-group">
        <button class="kse-toggle-btn" data-view="timetable">
          <svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor"><path d="M0 1.5A1.5 1.5 0 0 1 1.5 0h13A1.5 1.5 0 0 1 16 1.5v13a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 0 14.5v-13zM1.5 1a.5.5 0 0 0-.5.5V5h4V1H1.5zM5 6H1v4h4V6zm1 4h4V6H6v4zm-1 1H1v3.5a.5.5 0 0 0 .5.5H5v-4zm1 0v4h4v-4H6zm5 0v4h3.5a.5.5 0 0 0 .5-.5V11h-4zm0-1h4V6h-4v4zm0-5h4V1.5a.5.5 0 0 0-.5-.5H11v4zm-1 0V1H6v4h4z"/></svg>
          時間割</button>
        <button class="kse-toggle-btn" data-view="list">
          <svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor"><path fill-rule="evenodd" d="M2.5 12a.5.5 0 0 1 .5-.5h10a.5.5 0 0 1 0 1H3a.5.5 0 0 1-.5-.5zm0-4a.5.5 0 0 1 .5-.5h10a.5.5 0 0 1 0 1H3a.5.5 0 0 1-.5-.5zm0-4a.5.5 0 0 1 .5-.5h10a.5.5 0 0 1 0 1H3a.5.5 0 0 1-.5-.5z"/></svg>
          リスト</button>
      </div></div>
      <div class="kse-meta-row">
        <select id="kse-semester-select" class="kse-semester-select">
          <option value="all">すべての学期</option>
          <option value="spring">春学期</option>
          <option value="fall">秋学期</option>
        </select>
        <span id="kse-total-units" class="kse-total-units"></span>
      </div>`;

    tc.parentNode.insertBefore(toggleBar, tc);
    tc.parentNode.insertBefore(grid, tc);

    const filteredCourses = () => cachedCourses.filter(c => matchesSemester(c.semester, settings.semester));

    function setView(view) {
      toggleBar.querySelectorAll('.kse-toggle-btn').forEach(b => b.classList.toggle('kse-active', b.dataset.view === view));
      grid.style.display = view === 'timetable' ? '' : 'none';
      tc.style.display = view === 'timetable' ? 'none' : '';
      chrome.storage.sync.set({ lastView: view });
      settings.lastView = view;

      if (view === 'timetable' && !coursesLoaded && !loadingInProgress) {
        loadingInProgress = true;
        collectAllCourses((dayIdx, coursesSoFar, scrapedDays) => {
          cachedCourses = [...coursesSoFar];
          populateGrid(grid, filteredCourses());
          scrapedDays.forEach(di => grid.querySelectorAll(`td.kse-cell[data-day="${di}"]`).forEach(c => c.classList.remove('kse-cell-loading')));
        }).then(() => {
          coursesLoaded = true; loadingInProgress = false;
          grid.querySelectorAll('.kse-cell-loading').forEach(c => c.classList.remove('kse-cell-loading'));
          enrichSelections(cachedCourses);
        });
      } else if (view === 'timetable' && coursesLoaded) {
        populateGrid(grid, filteredCourses());
      }
      if (view === 'list') applySemesterFilter();
    }

    const semSelect = document.getElementById('kse-semester-select');
    semSelect.value = settings.semester;
    semSelect.addEventListener('change', () => {
      settings.semester = semSelect.value;
      chrome.storage.sync.set({ semester: settings.semester });
      if (settings.lastView === 'timetable' && coursesLoaded) populateGrid(grid, filteredCourses());
      else applySemesterFilter();
    });

    toggleBar.querySelectorAll('.kse-toggle-btn').forEach(btn => btn.addEventListener('click', () => setView(btn.dataset.view)));
    setView(settings.lastView || 'timetable');

    const yearSelect = document.querySelector('select[name="FAVORITE_TTBLYR"], select[name="KEYWORD_TTBLYR"]');
    if (yearSelect && !yearSelect.dataset.kseYearWatched) {
      yearSelect.dataset.kseYearWatched = '1';
      yearSelect.addEventListener('change', () => {
        removeTimetable();
        selectionCache.clear();
        setTimeout(() => { if (settings.enhancedMode && isOkiniiriPage()) injectTimetable(); }, 1000);
      });
    }
  }

  function updateTotalUnits(courses) {
    const el = document.getElementById('kse-total-units');
    if (!el) return;
    const seen = new Set();
    let total = 0;
    const byBunya = {};
    courses.forEach(c => {
      const key = courseKey(c);
      if (seen.has(key)) return;
      seen.add(key);
      const credits = parseCredits(c.credit);
      total += credits;
      const cat = trimBunya(c.bunya) || 'その他';
      byBunya[cat] = (byBunya[cat] || 0) + credits;
    });
    el.textContent = `${total} 単位`;

    let popup = document.getElementById('kse-units-breakdown');
    if (!popup) {
      popup = document.createElement('div');
      popup.id = 'kse-units-breakdown';
      popup.className = 'kse-units-breakdown';
      el.parentNode.appendChild(popup);
      el.addEventListener('click', (e) => { e.stopPropagation(); popup.classList.toggle('kse-breakdown-visible'); });
      document.addEventListener('click', () => popup.classList.remove('kse-breakdown-visible'));
      popup.addEventListener('click', (e) => e.stopPropagation());
    }

    const order = ['基盤科目', '先端科目', '研究プロジェクト科目', '特設科目'];
    const sorted = order.filter(k => byBunya[k]).concat(Object.keys(byBunya).filter(k => !order.includes(k)));
    popup.innerHTML = `<div class="kse-breakdown-title">単位内訳</div>` +
      sorted.map(cat => {
        const bg = settings.darkMode ? getBunyaColor(cat).dark : getBunyaColor(cat).light;
        return `<div class="kse-breakdown-row"><span class="kse-breakdown-dot" style="background:${bg}"></span><span class="kse-breakdown-cat">${cat}</span><span class="kse-breakdown-val">${byBunya[cat]}</span></div>`;
      }).join('') +
      `<div class="kse-breakdown-total"><span>合計</span><span>${total}</span></div>`;
  }

  function removeTimetable() {
    document.getElementById('kse-timetable-wrapper')?.remove();
    document.getElementById('kse-view-toggle')?.remove();
    const tc = document.getElementById('search-result-timetable');
    if (tc) tc.style.display = '';
    timetableInjected = false; coursesLoaded = false; loadingInProgress = false; cachedCourses = [];
  }

  /* ── Field visibility & 分野 trimming ──────── */

  function applyFieldVisibility() {
    document.querySelectorAll('.detail-outer').forEach(outer => {
      const h = outer.querySelector('.detail-heading');
      if (!h) return;
      const label = h.textContent.trim();
      if (label in settings.fields) {
        outer.style.display = settings.fields[label] ? '' : 'none';
        outer.classList.add('kse-field-managed');
      }
      if (label === '分野') {
        const c = outer.querySelector('.detail-contents');
        if (c && !c.dataset.kseTrimmed) {
          c.dataset.kseTrimmed = '1';
          c.dataset.kseOriginal = c.textContent.trim();
          c.textContent = trimBunya(c.textContent.trim());
        }
      }
    });
  }

  function resetFieldVisibility() {
    const siteHidden = ['授業言語', '登録番号', '分野', 'K-Number'];
    document.querySelectorAll('.kse-field-managed').forEach(outer => {
      const h = outer.querySelector('.detail-heading');
      if (!h) return;
      outer.style.display = siteHidden.includes(h.textContent.trim()) ? 'none' : '';
      outer.classList.remove('kse-field-managed');
      if (h.textContent.trim() === '分野') {
        const c = outer.querySelector('.detail-contents');
        if (c && c.dataset.kseOriginal) {
          c.textContent = c.dataset.kseOriginal;
          delete c.dataset.kseTrimmed;
          delete c.dataset.kseOriginal;
        }
      }
    });
  }

  /* ── Course & semester filters ─────────────── */

  function applyCourseFilters() {
    if (isOkiniiriPage()) return;
    const active = settings.enhancedMode;
    document.querySelectorAll('.search-result-item').forEach(item => {
      const name = item.querySelector('.sbjtnm')?.textContent.trim() || '';
      let bunya = '';
      for (const o of item.querySelectorAll('.detail-outer')) {
        const h = o.querySelector('.detail-heading');
        if (h && h.textContent.trim() === '分野') {
          const c = o.querySelector('.detail-contents');
          if (c) bunya = c.dataset.kseOriginal || c.textContent.trim();
          break;
        }
      }
      const hidden = active && (
        (settings.hideLanguage && bunya.startsWith(LANG_PREFIX)) ||
        (settings.hideJohoKiso && name.startsWith('情報基礎１')) ||
        (settings.hideTaiiku && name.startsWith('体育')) ||
        (settings.hideKenkyukai && name.startsWith('研究会'))
      );
      item.classList.toggle('kse-course-hidden', hidden);
    });
  }

  function applySemesterFilter() {
    if (!isOkiniiriPage()) return;
    const filter = settings.semester;
    document.querySelectorAll('.search-result-item').forEach(item => {
      const sem = getDetail(item, '学期');
      item.classList.toggle('kse-semester-hidden', !matchesSemester(sem, filter));
    });
  }

  /* ── Result/search page enhancements ───────── */

  function applyStickyHeadings() {
    if (!isResultPage()) return;
    document.querySelectorAll('h3.sub-title:not(.kse-sticky-heading)').forEach(h3 => h3.classList.add('kse-sticky-heading'));
  }

  function hideNativeBanners() {
    document.querySelectorAll('.alert-warning').forEach(b => b.classList.add('kse-course-hidden'));
  }

  let filterInjected = false;

  function applyQuickFilter() {
    const input = document.getElementById('kse-filter-input');
    const count = document.getElementById('kse-filter-count');
    if (!input || !count) return;
    const q = input.value.toLowerCase().trim();
    let vis = 0, tot = 0;
    document.querySelectorAll('.search-result-item').forEach(item => {
      tot++;
      if (!q) { item.classList.remove('kse-filter-hidden'); vis++; return; }
      const ok = item.textContent.toLowerCase().includes(q);
      item.classList.toggle('kse-filter-hidden', !ok);
      if (ok) vis++;
    });
    count.textContent = q ? `${vis} / ${tot}` : '';
    let noRes = document.getElementById('kse-no-results');
    if (q && vis === 0) {
      if (!noRes) {
        noRes = document.createElement('div');
        noRes.id = 'kse-no-results';
        const target = document.getElementById('search-result-timetable');
        if (target) target.parentNode.insertBefore(noRes, target);
      }
      noRes.textContent = `「${input.value.trim()}」に一致する科目はありません`;
      noRes.style.display = '';
    } else if (noRes) noRes.style.display = 'none';
  }

  function injectQuickFilter() {
    if (!isResultPage() || isOkiniiriPage() || filterInjected) return;
    const target = document.getElementById('search-result-timetable');
    if (!target) return;
    const bar = document.createElement('div');
    bar.id = 'kse-quick-filter';
    bar.innerHTML = `<input type="text" id="kse-filter-input" placeholder="絞り込み: 科目名・教員名・分野..."><span id="kse-filter-count"></span>`;
    target.parentNode.insertBefore(bar, target);
    document.getElementById('kse-filter-input').addEventListener('input', applyQuickFilter);
    filterInjected = true;
  }

  function removeQuickFilter() {
    document.getElementById('kse-quick-filter')?.remove();
    document.getElementById('kse-no-results')?.remove();
    document.querySelectorAll('.search-result-item').forEach(i => i.classList.remove('kse-filter-hidden'));
    filterInjected = false;
  }

  function applySearchPageEnhancements() {
    if (!isSearchPage()) return;
    [['subjectName', '例: マクロ経済, プログラミング...'], ['teacherName', '例: 白井, Smith...'], ['keyword', '例: AI, データ分析...']].forEach(([name, text]) => {
      const el = document.querySelector(`input[name="${name}"]`);
      if (el && !el.placeholder) el.placeholder = text;
    });
    autoFillFromHash();
  }

  function autoFillFromHash() {
    const m = decodeURIComponent(location.hash).match(/kse-slot=([月火水木金土])(\d+)/);
    if (!m) return;
    const [, day, period] = m;
    history.replaceState(null, '', location.pathname + location.search);
    const dowVal = DAY_TO_DOWCD[day];
    if (dowVal) {
      const cb = document.getElementById(`KEYWORD_DOWCD_screen_${dowVal}`);
      if (cb && !cb.checked) { cb.checked = true; cb.dispatchEvent(new Event('change', { bubbles: true })); }
    }
    const pcb = document.getElementById(`KEYWORD_PDCD_screen_${period}`);
    if (pcb && !pcb.checked) { pcb.checked = true; pcb.dispatchEvent(new Event('change', { bubbles: true })); }
    setTimeout(() => document.querySelector('button[data-action_id="SYLLABUS_SEARCH_KEYWORD_EXECUTE"]')?.click(), 300);
    const banner = document.createElement('div');
    banner.className = 'kse-slot-banner';
    banner.textContent = `${day}曜${period}限 の科目を検索中…`;
    (document.querySelector('form') || document.querySelector('.main'))?.prepend(banner);
    setTimeout(() => banner.remove(), 5000);
  }

  function applyDeepLinks() {
    if (!isResultPage()) return;
    document.querySelectorAll('.search-result-item').forEach(item => {
      const detailBtn = item.querySelector('.syllabus-detail');
      if (!detailBtn || item.dataset.kseLinked) return;
      item.dataset.kseLinked = '1';
      item.style.cursor = 'pointer';
      item.onclick = (e) => {
        if (e.target.closest('a, button, .kse-star-area, [data-action_id]')) return;
        window.open(detailBtn.href, '_blank', 'noopener,noreferrer');
      };
    });
  }

  function applyResultPageEnhancements() {
    if (!isResultPage()) return;
    const condBox = document.querySelector('.alert-info');
    if (condBox && !condBox.dataset.kseProcessed) {
      condBox.dataset.kseProcessed = '1';
      condBox.style.cursor = 'pointer';
      condBox.onclick = () => condBox.classList.toggle('kse-collapsed');
    }
    document.querySelectorAll('.fa-star').forEach(star => {
      const p = star.closest('span');
      if (p) p.classList.add('kse-star-area');
    });
    const dispDrop = document.querySelector('.dispdropdown');
    if (dispDrop) (dispDrop.closest('.dropdown') || dispDrop).style.display = 'none';
  }

  /* ── Dark mode ─────────────────────────────── */

  function applyDarkMode(on) {
    const effective = on && settings.enhancedMode;
    document.documentElement.classList.toggle('kse-dark', effective);
    updateCardColors();
    const cb = document.getElementById('kse-s-dark');
    if (cb && cb.checked !== effective) cb.checked = effective;
  }

  /* ── Settings panel ────────────────────────── */

  let settingsInjected = false;

  function injectSettingsPanel() {
    if (settingsInjected) return;
    settingsInjected = true;

    const fab = document.createElement('button');
    fab.id = 'kse-settings-fab';
    fab.innerHTML = logoSvg(24);
    fab.title = 'KSE Settings';

    const panel = document.createElement('div');
    panel.id = 'kse-settings-panel';
    panel.classList.add('kse-settings-hidden');

    const fieldChips = Object.keys(ALL_FIELDS).map(f => `<button class="kse-chip kse-field-toggle" data-field="${f}">${f}</button>`).join('');
    panel.innerHTML = `
      <div class="kse-s-header"><span class="kse-s-header-left">${logoSvg(20)} 設定</span><button id="kse-settings-close">&times;</button></div>
      <div class="kse-s-body">
        <div class="kse-s-row"><span class="kse-s-label">拡張モード</span><label class="kse-sw"><input type="checkbox" id="kse-s-enhanced"><span class="kse-sl"></span></label></div>
        <div class="kse-s-row"><span class="kse-s-label">ダークモード</span><label class="kse-sw"><input type="checkbox" id="kse-s-dark"><span class="kse-sl"></span></label></div>
        <div class="kse-s-divider"></div>
        <div class="kse-s-subtitle">科目フィルター</div>
        <div class="kse-s-row"><span class="kse-s-label">言語の授業を非表示</span><label class="kse-sw"><input type="checkbox" id="kse-s-hide-lang"><span class="kse-sl"></span></label></div>
        <div class="kse-s-row"><span class="kse-s-label">情報基礎１を非表示</span><label class="kse-sw"><input type="checkbox" id="kse-s-hide-joho"><span class="kse-sl"></span></label></div>
        <div class="kse-s-row"><span class="kse-s-label">体育を非表示</span><label class="kse-sw"><input type="checkbox" id="kse-s-hide-taiiku"><span class="kse-sl"></span></label></div>
        <div class="kse-s-row"><span class="kse-s-label">研究会を非表示</span><label class="kse-sw"><input type="checkbox" id="kse-s-hide-kenkyukai"><span class="kse-sl"></span></label></div>
        <div class="kse-s-divider"></div>
        <div class="kse-s-subtitle">表示項目</div>
        <div class="kse-chip-grid">${fieldChips}</div>
        <div class="kse-s-divider"></div>
        <div class="kse-s-hint">Alt+D ダークモード &middot; Alt+T 時間割/リスト</div>
      </div>`;

    document.body.appendChild(fab);
    document.body.appendChild(panel);

    fab.onclick = (e) => { e.stopPropagation(); panel.classList.toggle('kse-settings-hidden'); };
    document.getElementById('kse-settings-close').onclick = () => panel.classList.add('kse-settings-hidden');
    document.addEventListener('click', (e) => {
      if (!panel.contains(e.target) && e.target !== fab && !fab.contains(e.target)) panel.classList.add('kse-settings-hidden');
    });

    syncSettingsPanel();

    document.getElementById('kse-s-enhanced').onchange = (e) => {
      settings.enhancedMode = e.target.checked;
      chrome.storage.sync.set({ enhancedMode: settings.enhancedMode });
      if (settings.enhancedMode) { applyAll(); }
      else {
        settings.darkMode = false;
        chrome.storage.sync.set({ darkMode: false });
        applyDarkMode(false);
        document.documentElement.classList.remove('kse-enhanced');
        resetFieldVisibility(); removeTimetable(); removeQuickFilter();
      }
      syncSettingsPanel();
    };

    document.getElementById('kse-s-dark').onchange = (e) => {
      if (!settings.enhancedMode) { e.target.checked = false; return; }
      settings.darkMode = e.target.checked;
      chrome.storage.sync.set({ darkMode: settings.darkMode });
      applyDarkMode(settings.darkMode);
    };

    FILTER_TOGGLES.forEach(([id, key]) => {
      document.getElementById(id).onchange = (e) => {
        settings[key] = e.target.checked;
        chrome.storage.sync.set({ [key]: settings[key] });
        applyCourseFilters();
      };
    });

    panel.querySelectorAll('.kse-field-toggle').forEach(chip => {
      chip.onclick = () => {
        const field = chip.dataset.field;
        settings.fields[field] = !settings.fields[field];
        chip.classList.toggle('kse-chip-on', settings.fields[field]);
        chrome.storage.sync.set({ fields: settings.fields });
        applyFieldVisibility();
      };
    });
  }

  function syncSettingsPanel() {
    const enh = document.getElementById('kse-s-enhanced');
    const drk = document.getElementById('kse-s-dark');
    if (enh) enh.checked = settings.enhancedMode;
    if (drk) {
      drk.checked = settings.darkMode;
      drk.disabled = !settings.enhancedMode;
      const row = drk.closest('.kse-s-row');
      if (row) row.style.opacity = settings.enhancedMode ? '' : '0.4';
    }
    FILTER_TOGGLES.forEach(([id, key]) => { const el = document.getElementById(id); if (el) el.checked = settings[key]; });
    document.querySelectorAll('.kse-field-toggle').forEach(chip => chip.classList.toggle('kse-chip-on', settings.fields[chip.dataset.field] ?? true));
  }

  /* ── Master apply & observer ───────────────── */

  function applyAll() {
    applyDarkMode(settings.darkMode);
    injectSettingsPanel();
    if (settings.enhancedMode) {
      document.documentElement.classList.add('kse-enhanced');
      applyFieldVisibility(); applyCourseFilters(); applySemesterFilter();
      applyResultPageEnhancements(); applySearchPageEnhancements();
      applyStickyHeadings(); applyDeepLinks(); hideNativeBanners();
      injectQuickFilter();
      if (isOkiniiriPage()) injectTimetable();
    } else {
      document.documentElement.classList.remove('kse-enhanced');
      resetFieldVisibility(); removeTimetable(); removeQuickFilter();
    }
  }

  let lastTitle = '', observerPaused = false, observerTimer = null;

  function runEnhancements() {
    observerPaused = true;
    try {
      applyFieldVisibility(); applyCourseFilters(); applySemesterFilter();
      applyStickyHeadings(); applyDeepLinks(); hideNativeBanners();
      const qi = document.getElementById('kse-filter-input');
      if (qi && qi.value.trim()) applyQuickFilter();
    } finally {
      Promise.resolve().then(() => { observerPaused = false; });
    }
  }

  function startObserver() {
    new MutationObserver(() => {
      if (observerPaused) return;
      if (document.title !== lastTitle) {
        lastTitle = document.title;
        document.getElementById('kse-settings-fab')?.remove();
        document.getElementById('kse-settings-panel')?.remove();
        timetableInjected = false; filterInjected = false; settingsInjected = false;
        coursesLoaded = false; loadingInProgress = false; cachedCourses = [];
        setTimeout(() => { if (settings.enhancedMode) applyAll(); }, 500);
        return;
      }
      if (!settings.enhancedMode) return;
      clearTimeout(observerTimer);
      observerTimer = setTimeout(runEnhancements, 80);
    }).observe(document.body, { childList: true, subtree: true });
    lastTitle = document.title;
  }

  /* ── Keyboard shortcuts ────────────────────── */

  document.addEventListener('keydown', (e) => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    if (e.altKey && e.key === 'd') {
      e.preventDefault();
      if (!settings.enhancedMode) return;
      settings.darkMode = !settings.darkMode;
      chrome.storage.sync.set({ darkMode: settings.darkMode });
      applyDarkMode(settings.darkMode);
      syncSettingsPanel();
    }
    if (e.altKey && e.key === 't') {
      e.preventDefault();
      const toggle = document.getElementById('kse-view-toggle');
      if (toggle) toggle.querySelector(`[data-view="${settings.lastView === 'timetable' ? 'list' : 'timetable'}"]`)?.click();
    }
  });

  /* ── Message handler (popup compat) ────────── */

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type !== 'settingsChanged') return;
    const s = msg.settings;
    if ('fields' in s) settings.fields = { ...settings.fields, ...s.fields };
    if ('darkMode' in s) settings.darkMode = s.darkMode;
    if ('enhancedMode' in s) settings.enhancedMode = s.enhancedMode;
    if ('hideLanguage' in s) settings.hideLanguage = s.hideLanguage;
    if ('hideJohoKiso' in s) settings.hideJohoKiso = s.hideJohoKiso;
    if ('hideTaiiku' in s) settings.hideTaiiku = s.hideTaiiku;
    if ('hideKenkyukai' in s) settings.hideKenkyukai = s.hideKenkyukai;
    if ('semester' in s) settings.semester = s.semester;
    if ('lastView' in s) settings.lastView = s.lastView;
    if ('darkMode' in s) applyDarkMode(settings.darkMode);
    if ('enhancedMode' in s) {
      if (settings.enhancedMode) applyAll();
      else { document.documentElement.classList.remove('kse-enhanced'); resetFieldVisibility(); removeTimetable(); removeQuickFilter(); }
    }
    if ('fields' in s && settings.enhancedMode) applyFieldVisibility();
    if (('hideLanguage' in s || 'hideJohoKiso' in s || 'hideTaiiku' in s || 'hideKenkyukai' in s) && settings.enhancedMode) applyCourseFilters();
    if ('semester' in s && settings.enhancedMode) applySemesterFilter();
    syncSettingsPanel();
  });

  /* ── Init ──────────────────────────────────── */

  function init() {
    chrome.storage.sync.get(DEFAULTS, (stored) => {
      settings = { ...DEFAULTS, ...stored, fields: { ...DEFAULTS.fields, ...(stored.fields || {}) } };
      if (settings.semester === null) settings.semester = defaultSemesterByDate();
      applyAll();
      startObserver();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
