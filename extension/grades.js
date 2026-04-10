/*  Enhancer for Keio SFC — Academic Progress Tracker
    gacad.keio.jp/rcs/*

    Scrapes grade data from the academic records page and displays
    a progress dashboard showing promotion/graduation conditions.

    Requirements source: SFC Guide 2026, 14学則 (2014年度以降の入学者)

    PAGE STRUCTURE (gacad.keio.jp/rcs/topMenu)
    ──────────────────────────────────────────
    • tables[0] = 判定欄
    • tables[1] = GPA
    • tables[2] = Grade table
      - row 0: header (8 TH: 科目名称, 担当者, 評語, 単位, 追試再試, 年度, 開講学期, 取得学年)
      - 分野 rows: 2 TD (colspan=6 "分野：XX-XX-XX …", colspan=2 "取得合計 N.N単位")
      - course rows: 8 TD (name, teacher, grade, credits, retake, year, semester, gradeYear)
    • Grades use fullwidth chars: Ｓ/Ａ/Ｂ/Ｃ/Ｐ = pass, Ｄ/Ｆ = fail, Ｇ = 認定(pass), ？ = pending, － = no grade
    • Faculty info is in the <form> text before the table
    ────────────────────────────────────────────────────────────── */

(() => {
  'use strict';

  /* ══════════════════════════════════════════════
     0.  GRADE PARSING
     ══════════════════════════════════════════════ */

  const PASS_GRADES = ['Ｓ', 'Ａ', 'Ｂ', 'Ｃ', 'Ｐ', 'Ｇ', 'S', 'A', 'B', 'C', 'P', 'G'];
  const FAIL_GRADES = ['Ｄ', 'Ｆ', 'D', 'F'];

  function isPassed(grade) {
    return PASS_GRADES.includes(grade.trim());
  }

  function detectFaculty() {
    const text = document.body.textContent;
    if (text.includes('環境情報学部')) return '環境情報';
    if (text.includes('総合政策学部')) return '総合政策';
    return null;
  }

  function scrapeGrades() {
    const tables = document.querySelectorAll('table');
    let gradeTable = null;
    for (const t of tables) {
      const ths = Array.from(t.querySelectorAll('tr:first-child th')).map(h => h.textContent.trim());
      if (ths.includes('科目名称') && ths.includes('評語') && ths.includes('単位')) {
        gradeTable = t;
        break;
      }
    }
    if (!gradeTable) {
      console.log('[EKSFC] Grade table not found');
      return [];
    }
    const rows = gradeTable.querySelectorAll('tr');
    const courses = [];
    let currentField = '';

    for (let i = 1; i < rows.length; i++) {
      const cells = rows[i].querySelectorAll('td, th');

      if (cells.length === 2) {
        const raw = cells[0].textContent.trim();
        if (!raw.startsWith('分野：')) continue;
        // 分野 header row: "分野：01-02-04 基盤科目 言語コミュニケーション科目 中国語"
        const m = raw.match(/分野：[\d\-]+\s*(.*)/);
        currentField = m ? m[1].trim() : raw;
        continue;
      }

      if (cells.length === 8) {
        const name = cells[0].textContent.trim();
        const teacher = cells[1].textContent.trim();
        const grade = cells[2].textContent.trim();
        const credits = parseFloat(cells[3].textContent.trim()) || 0;
        const year = cells[5].textContent.trim();
        const semester = cells[6].textContent.trim();

        if (!name || credits <= 0) continue;

        const passed = isPassed(grade);

        courses.push({
          name,
          teacher,
          grade,
          credits,
          field: currentField,
          year,
          semester,
          passed,
        });
      }
    }

    console.log('[EKSFC] Scraped', courses.length, 'courses (' +
      courses.filter(c => c.passed).length + ' passed)');
    return courses;
  }


  /* ══════════════════════════════════════════════
     1.  PROMOTION / GRADUATION RULES  (14学則)
     ══════════════════════════════════════════════ */

  function sumPassed(courses, predicate) {
    return courses.filter(c => c.passed && predicate(c))
      .reduce((s, c) => s + c.credits, 0);
  }

  function totalPassedNonFree(courses) {
    return courses.filter(c => c.passed && !c.field.includes('自由'))
      .reduce((s, c) => s + c.credits, 0);
  }

  function totalPassed(courses) {
    return courses.filter(c => c.passed).reduce((s, c) => s + c.credits, 0);
  }

  /* ── Language helpers ─────────────────────────── */

  const EXCLUDED_LANG_NAMES = ['ロシア語', 'イタリア語'];

  function isExcludedLanguageCourse(name) {
    return EXCLUDED_LANG_NAMES.some(l => name.includes(l));
  }

  const LANG_KEYWORDS = [
    '英語', '韓国', '朝鮮', '中国語', 'マレー', 'インドネシア',
    'アラビア語', 'ドイツ語', 'フランス語', 'スペイン語', '日本語',
  ];

  function detectLanguage(name, field) {
    // Field often contains language: "言語コミュニケーション科目 中国語"
    for (const l of LANG_KEYWORDS) {
      if (field.includes(l) || name.includes(l)) return l;
    }
    if (name.includes('SFC実践英語')) return '英語';
    // Check field for language after "言語コミュニケーション科目"
    const m = field.match(/言語コミュニケーション科目\s*(.+)/);
    if (m) return m[1].trim();
    return null;
  }

  function buildRules(faculty) {
    const isSogo = faculty === '総合政策';

    return {
      '2年': {
        totalCredits: 30,
        items: [
          {
            label: isSogo ? '総合政策学' : '環境情報学',
            test: cs => {
              const target = isSogo ? '総合政策学' : '環境情報学';
              const c = sumPassed(cs, x => x.name === target);
              return { earned: c, required: 1, met: c >= 1 };
            }
          },
          {
            label: '心身ウェルネス',
            test: cs => {
              const c = sumPassed(cs, x => x.name.startsWith('心身ウェルネス'));
              return { earned: c, required: 1, met: c >= 1 };
            }
          },
          {
            label: '体育１',
            test: cs => {
              const c = sumPassed(cs, x => x.name === '体育１' || x.name === '体育1');
              return { earned: c, required: 1, met: c >= 1 };
            }
          },
        ]
      },
      '3年': {
        totalCredits: 60,
        items: [
          {
            label: '言語コミュニケーション (8単位, 1語種4+)',
            test: cs => {
              const langCourses = cs.filter(c =>
                c.passed &&
                c.field.includes('言語コミュニケーション') &&
                !isExcludedLanguageCourse(c.name)
              );
              const total = langCourses.reduce((s, c) => s + c.credits, 0);
              const byLang = {};
              langCourses.forEach(c => {
                const lang = detectLanguage(c.name, c.field);
                if (lang) byLang[lang] = (byLang[lang] || 0) + c.credits;
              });
              const maxLang = Math.max(0, ...Object.values(byLang));
              const met = total >= 8 && maxLang >= 4;
              const bestLang = Object.entries(byLang).sort((a, b) => b[1] - a[1])[0];
              const detail = bestLang ? `${bestLang[0]}: ${bestLang[1]}単位` : '';
              return { earned: total, required: 8, met, detail };
            }
          },
          {
            label: 'データサイエンス１ (2単位)',
            test: cs => {
              const c = sumPassed(cs, x => x.field.includes('データサイエンス１') || x.field.includes('データサイエンス1'));
              return { earned: c, required: 2, met: c >= 2 };
            }
          },
          {
            label: 'データサイエンス２ (2単位)',
            test: cs => {
              const c = sumPassed(cs, x => x.field.includes('データサイエンス２') || x.field.includes('データサイエンス2'));
              return { earned: c, required: 2, met: c >= 2 };
            }
          },
          {
            label: '情報技術基礎科目 (4単位)',
            test: cs => {
              const c = sumPassed(cs, x => x.field.includes('情報技術基礎'));
              return { earned: c, required: 4, met: c >= 4 };
            }
          },
        ]
      },
      '4年': {
        totalCredits: null,
        items: [
          {
            label: '基盤科目 (30単位)',
            test: cs => {
              const c = sumPassed(cs, x => x.field.startsWith('基盤'));
              return { earned: c, required: 30, met: c >= 30 };
            }
          },
          {
            label: '体育２',
            test: cs => {
              const c = sumPassed(cs, x => x.name === '体育２' || x.name === '体育2');
              return { earned: c, required: 1, met: c >= 1 };
            }
          },
          {
            label: '体育３',
            test: cs => {
              const c = sumPassed(cs, x => x.name === '体育３' || x.name === '体育3');
              return { earned: c, required: 1, met: c >= 1 };
            }
          },
          {
            label: '研究会A or B (2単位)',
            test: cs => {
              const c = sumPassed(cs, x =>
                x.name.includes('研究会Ａ') || x.name.includes('研究会A') ||
                x.name.includes('研究会Ｂ') || x.name.includes('研究会B')
              );
              return { earned: c, required: 2, met: c >= 2 };
            }
          },
        ]
      },
      '卒業': {
        totalCredits: 124,
        items: [
          {
            label: '先端科目 (30単位)',
            test: cs => {
              const c = sumPassed(cs, x => x.field.startsWith('先端'));
              return { earned: c, required: 30, met: c >= 30 };
            }
          },
          {
            label: '卒業プロジェクト２ (2単位)',
            test: cs => {
              const c = sumPassed(cs, x =>
                x.name.includes('卒業プロジェクト２') || x.name.includes('卒業プロジェクト2') ||
                x.name.includes('卒プロ２') || x.name.includes('卒プロ2')
              );
              return { earned: c, required: 2, met: c >= 2 };
            }
          },
        ]
      }
    };
  }


  /* ══════════════════════════════════════════════
     2.  BUILD DASHBOARD UI
     ══════════════════════════════════════════════ */

  function buildDashboard(courses) {
    const old = document.getElementById('eksfc-progress');
    if (old) old.remove();
    const oldBtn = document.getElementById('eksfc-reopen');
    if (oldBtn) oldBtn.remove();

    const faculty = detectFaculty();
    if (!faculty) {
      const panel = document.createElement('div');
      panel.id = 'eksfc-progress';
      panel.innerHTML = `
        <div class="eksfc-header">
          <span class="eksfc-title">進級・卒業条件チェッカー</span>
          <button class="eksfc-close" title="閉じる">✕</button>
        </div>
        <div style="padding:16px;color:#ef4444">学部を判定できませんでした。対応学部：総合政策学部・環境情報学部</div>`;
      document.body.appendChild(panel);
      panel.querySelector('.eksfc-close').onclick = () => { panel.style.display = 'none'; showReopenButton(); };
      return;
    }
    const rules = buildRules(faculty);

    const earnedTotal = totalPassed(courses);
    const earnedNonFree = totalPassedNonFree(courses);
    const kibanCredits = sumPassed(courses, c => c.field.startsWith('基盤'));
    const sentanCredits = sumPassed(courses, c => c.field.startsWith('先端'));

    const panel = document.createElement('div');
    panel.id = 'eksfc-progress';

    let html = `
      <div class="eksfc-header">
        <span class="eksfc-title"><svg class="eksfc-logo" width="20" height="20" viewBox="0 0 128 128"><rect width="128" height="128" rx="28" fill="#0f172a"/><g transform="translate(64,64) rotate(-45)"><path d="M0,-40 L-13,-6 L-13,6 L13,6 L13,-6 Z" fill="#e2e8f0"/><line x1="0" y1="-40" x2="0" y2="-2" stroke="#0f172a" stroke-width="2"/><circle cx="0" cy="-4" r="2.5" fill="#0f172a"/><path d="M-13,6 L-16,24 L16,24 L13,6 Z" fill="#94a3b8"/><line x1="-14" y1="12" x2="14" y2="12" stroke="#64748b" stroke-width="1.5"/><line x1="-15" y1="18" x2="15" y2="18" stroke="#64748b" stroke-width="1.5"/></g><line x1="100" y1="20" x2="100" y2="40" stroke="#14b8a6" stroke-width="3.5" stroke-linecap="round"/><line x1="90" y1="30" x2="110" y2="30" stroke="#14b8a6" stroke-width="3.5" stroke-linecap="round"/></svg> 進級・卒業条件チェッカー</span>
        <button class="eksfc-close" title="閉じる">✕</button>
      </div>
      <div class="eksfc-faculty">${faculty}学部 · GPA ${getGPA()}</div>
      <div class="eksfc-summary">
        <div class="eksfc-stat">
          <div class="eksfc-stat-value">${earnedTotal}</div>
          <div class="eksfc-stat-label">総取得単位</div>
        </div>
        <div class="eksfc-stat eksfc-stat-kiban">
          <div class="eksfc-stat-value">${kibanCredits}<span class="eksfc-stat-req">/30</span></div>
          <div class="eksfc-stat-label">基盤科目</div>
        </div>
        <div class="eksfc-stat eksfc-stat-sentan">
          <div class="eksfc-stat-value">${sentanCredits}<span class="eksfc-stat-req">/30</span></div>
          <div class="eksfc-stat-label">先端科目</div>
        </div>
      </div>
    `;

    for (const [key, rule] of Object.entries(rules)) {
      const results = rule.items.map(item => ({ label: item.label, ...item.test(courses) }));
      const creditCheck = rule.totalCredits == null || earnedNonFree >= rule.totalCredits;
      const allMet = results.every(r => r.met) && creditCheck;

      const statusClass = allMet ? 'eksfc-met' : 'eksfc-unmet';
      const statusIcon = allMet ? '✓' : '…';
      const statusText = allMet ? '達成' : '未達成';

      html += `
        <div class="eksfc-section ${statusClass}">
          <div class="eksfc-section-header">
            <span class="eksfc-section-icon">${statusIcon}</span>
            <span class="eksfc-section-title">${key === '卒業' ? '卒業' : key + 'への進級'}</span>
            <span class="eksfc-section-status">${statusText}</span>
          </div>
          <div class="eksfc-section-body">
      `;

      if (rule.totalCredits != null) {
        const pct = Math.min(100, (earnedNonFree / rule.totalCredits) * 100);
        const met = earnedNonFree >= rule.totalCredits;
        html += reqRow('総単位数 (自由科目除く)', earnedNonFree, rule.totalCredits, met, '');
      }

      for (const r of results) {
        html += reqRow(r.label, r.earned, r.required, r.met, r.detail || '');
      }

      html += '</div></div>';
    }

    html += `
      <div class="eksfc-footer">
        <span>Enhancer for Keio SFC · 14学則</span>
      </div>
    `;

    panel.innerHTML = html;
    document.body.appendChild(panel);

    panel.querySelector('.eksfc-close').onclick = () => {
      panel.style.display = 'none';
      showReopenButton();
    };
  }

  function reqRow(label, earned, required, met, detail) {
    const pct = required > 0 ? Math.min(100, (earned / required) * 100) : (met ? 100 : 0);
    const detailHtml = detail ? ` <span class="eksfc-req-detail">(${detail})</span>` : '';
    return `
      <div class="eksfc-req ${met ? 'eksfc-req-met' : ''}">
        <div class="eksfc-req-top">
          <span class="eksfc-req-label">${label}</span>
          <span class="eksfc-req-nums">${earned} / ${required}${detailHtml}</span>
        </div>
        <div class="eksfc-req-bar-wrap">
          <div class="eksfc-req-bar" style="width:${pct}%"></div>
        </div>
      </div>
    `;
  }

  function getGPA() {
    const text = document.body.textContent;
    const m = text.match(/累積[：:]\s*([\d.]+)/);
    return m ? m[1] : '—';
  }

  function showReopenButton() {
    if (document.getElementById('eksfc-reopen')) return;
    const btn = document.createElement('button');
    btn.id = 'eksfc-reopen';
    btn.textContent = '📊';
    btn.title = '進級・卒業チェッカーを開く';
    btn.onclick = () => {
      btn.remove();
      const panel = document.getElementById('eksfc-progress');
      if (panel) panel.style.display = '';
    };
    document.body.appendChild(btn);
  }


  /* ══════════════════════════════════════════════
     3.  INIT
     ══════════════════════════════════════════════ */

  function init() {
    console.log('[EKSFC] Academic Progress Tracker loading on', location.href);

    // Wait for content to render
    setTimeout(() => {
      const courses = scrapeGrades();
      if (courses.length > 0) {
        buildDashboard(courses);
      } else {
        console.log('[EKSFC] No courses found — may not be on the grade display page');
      }
    }, 800);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
