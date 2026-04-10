# Enhancer for Keio SFC

Chrome extension (Manifest V3) that improves the UI/UX of Keio University SFC web tools.

**Supported sites:**
- `gslbs.keio.jp/syllabus/*` — syllabus search, results, お気に入り
- `gacad.keio.jp/*` — academic progress / grades

## Features

### Syllabus (gslbs.keio.jp)

**Timetable Grid** — お気に入り replaces the default day-tab layout with a weekly grid. Toggle freely between grid and list view. Current period is highlighted.

**Semester Filter** — Filter お気に入り by 春学期 / 秋学期 / all. Selection persists across sessions.

**選抜方法 Badge** — Each timetable card shows the course selection method (抽選 / 課題 / なし) fetched from the detail page and cached.

**Unit Counter** — Running credit total shown above the grid, with a breakdown popover by 分野 category.

**Quick Filter** — Real-time search bar on result pages. Filters by course name, lecturer, or 分野.

**Course Filters** — Hide 言語の授業 / 情報基礎１ / 体育 / 研究会 from results.

**Field Visibility** — Toggle any of the 11 detail fields (学期, 曜日時限, キャンパス, 教室, 実施形態, 授業言語, 登録番号, 設置, 学年, 分野, K-Number) individually.

**Dark Mode** — Full dark theme across every page. Toggle with `Alt+D`.

**Deep Links** — Clicking a timetable card or result item opens the syllabus detail in a new tab.

**Empty Cell Search** — Clicking an empty timetable slot opens a pre-filtered search for that day/period.

**Keyboard Shortcuts** — `Alt+D` toggle dark mode · `Alt+T` toggle timetable/list.

**Enhanced Mode Toggle** — Master on/off switch. Off = completely stock UI.

### Grades (gacad.keio.jp)

**Progress Dashboard** — Floating panel showing promotion and graduation condition progress under 14学則. Detects faculty (総合政策学部 / 環境情報学部) and applies the correct rules. Shows credit totals, per-requirement progress bars, and pass/fail status for each year milestone.

## Install

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked**
4. Select the `extension/` folder
5. Navigate to `gslbs.keio.jp` or `gacad.keio.jp`

To update after code changes: click the reload button on the extension card at `chrome://extensions`.

## File Structure

```
extension/
├── manifest.json       MV3, permissions: storage; hosts: gslbs + gacad
├── content.js          Content script for syllabus pages (~950 lines)
├── styles.css          All syllabus CSS (~1030 lines)
├── grades.js           Content script for grades tracker (~450 lines)
├── grades.css          Grades dashboard styles (~235 lines)
├── popup.html          Extension popup
├── popup.js            Popup logic
└── icons/
    ├── icon48.png
    └── icon128.png
```
