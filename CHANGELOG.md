# Enhancer for Keio SFC — Changelog

Current version: **1.3.0**

## v1.1.0 — Initial Release

First public release as "Enhancer for Keio SFC" on gslbs.keio.jp and gacad.keio.jp.

- Renamed from "Keio SFC Syllabus Enhancer" to "Enhancer for Keio SFC"
- Logo: minimalistic fountain pen + teal plus sign, dark slate background. Integrated into FAB button, settings header, grades dashboard header.
- Icons: icon48.png, icon128.png generated from logo SVG
- Timetable grid view for お気に入り (5-day grid with period rows)
- List view with sticky period headings
- Toggle between timetable / list views
- Dark mode (Alt+D shortcut)
- In-page settings panel (FAB button)
- 表示項目 field toggles (学期, 曜日時限, キャンパス, 教室, 実施形態, 授業言語, 登録番号, 設置, 学年, 分野, K-Number)
- 分野 trimming (shortened labels everywhere)
- 分野-based card color coding
- Conflict detection on timetable
- Unit counting (dedup by name+lecturer)
- Full-width layout override
- Course filters: 言語の授業を非表示, 情報基礎１を非表示, 体育を非表示
- Empty cell click → open search for that slot
- Unfavorite (★ button) from timetable cards, with cachedCourses and total unit count updated immediately
- Deep links to search slots
- Quick filter injection
- Modernised site UI via CSS classes
- Keyboard shortcuts: Alt+D dark mode, Alt+T toggle timetable/list
- Academic progress tracker (grades.js + grades.css) for gacad.keio.jp: scrapes grade table, detects faculty (総合政策学部 vs 環境情報学部), builds 14学則 promotion/graduation rules dynamically, displays floating progress dashboard with section progress bars

## v1.2.0

### Changelog (for Chrome Web Store)

- 時間割カードクリック時の不要な検索ページ遷移を修正
- 「研究会を非表示」フィルターを追加
- 時間割グリッドに選抜方法バッジを表示（抽選・課題・なし・その他）
- コードリファクタリング

### Full notes

- **Fix**: Timetable card click no longer opens unwanted search page (empty cell onclick cleared for non-empty cells + runtime guard)
- **Add**: 研究会を非表示 course filter (hides courses starting with '研究会')
- **Add**: 選抜方法 display on 時間割 grid view cards (async fetch from detail pages, cached). Shows as colored badge: 抽選 (amber), 課題 (purple), なし (grey), その他 (slate). Displayed in tags row alongside 分野 badge.
- **Refactor**: Extracted logo SVG into reusable function, consolidated filter toggle handlers into data-driven loop, extracted unfavorite HTML/binding helpers, removed dead aliases and redundant code

## v1.3.0

### Changelog (for Chrome Web Store)

(in progress)

### Full notes

- **Fix**: Unfavoriting a multi-period course now removes all occurrences from the grid (cards identified by `data-entno`), not just the clicked card. Unit count updates accordingly.
- **Remove**: 分野バー / border style feature removed entirely (CSS `.kse-border-tag`, `.kse-bunya-bar-hidden`, `.kse-s-logo` rules deleted; `applyListStyle()` no longer injects border tags)
- **Fix**: 年度 dropdown on お気に入り now properly tears down and re-injects timetable on change. Previously broken because selector missed `FAVORITE_TTBLYR` (only matched `KEYWORD_TTBLYR`), and stale DOM references persisted after AJAX reload. Guard flag (`dataset.kseYearWatched`) prevents duplicate listeners on re-injection.
- **Fix**: `settingsInjected` now reset on SPA title-change navigation, preventing settings panel from failing to re-inject.
- **Add**: 学期 (semester) filter dropdown on お気に入り. Three options: すべての学期 / 春学期 / 秋学期. Applies to both grid view (`filteredCourses()` before `populateGrid`) and list view (`applySemesterFilter()` toggles `kse-semester-hidden` class on `.search-result-item`). Unit count respects the active filter. Integrated into `runEnhancements()` and `applyAll()` so observer resets and tab switches stay filtered.
- **Add**: Date-based semester default. Spring: Feb 1 – Jul 31, Fall: Aug 1 – Jan 31. Controlled by `SEMESTER_SPRING_START` / `SEMESTER_SPRING_END` constants in `content.js` (easy to change). `defaultSemesterByDate()` sets `settings.semester` at init. Not persisted to storage — always recalculated on page load.
