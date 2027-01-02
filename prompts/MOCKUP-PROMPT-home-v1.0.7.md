# 首页设计稿生图 Prompt（对齐 SPEC v1.0.7 拍板结果）

> 用途：重新生成首页概念图。已按 2027-01-02 三次拍板修正：① 保留 tabBar 但纯黑白灰；② 彩色徽章回退黑白灰，音标已通关=实心黑；③ 百词标尺保留 + 掌握率小字；④ 词数 10/20/30/自定义；⑤ 首页极简——无配置区/横幅，单按钮「开始学习」（配置在弹层内，图上不画）。
> 注意：图中「CET-4 核心高频 / 1800 词」仅为示意数据；真实实现默认词书为 100词闪电挑战包，CET-4/6 占位「即将推出」（ARBITRATION 第 15 条）。本 Prompt 只用于出图，不是实现依据。

## 修正后的英文 Prompt（可直接复制）

An exact, highly polished UI refinement of an iPhone screen frame, presenting a clean, de-duplicated iOS minimalist strictly black-and-white vocabulary learning interface with crisp Chinese typography on an off-white canvas (#F6F6F6).

Device Frame & Top Status Bar:
- iPhone screen frame with rounded corners, Dynamic Island centered at the top.
- Status bar displays '02:39' on the far left, cellular '4G', Wi-Fi, and battery with '56' inside the icon on the far right.

Top Navigation Bar:
- Left: A rounded white pill button with subtle shadow: 'CET-4 核心高频 ▾'.
- Right: A solid black pill badge '✓ 音标已通关' with bold white text (strictly black, no green tint), and a far-right circular white gear settings icon button '⚙'.

Main White Hero Card:
- Large rounded white container with soft, subtle drop shadow and thin border:
  * Top row: '已掌握词汇量' in dark bold text on the left; '四级高频核心 · 3.5%' in muted gray text on the right.
  * Below: Large, prominent bold black number '63' paired with '/ 1800 词' in gray text.
  * Progress bar: A clean flat rounded progress bar track (#EFEFEF) with a short solid black fill (#141414) at 3.5% width on the far left. Strictly NO slider thumb circle and NO dots.
  * Directly beneath the progress bar: a thin row of small muted-gray tick numerals '0 — 100 — 200 — 300' evenly spaced (the hundred-word milestone scale), completely clean, no decorative marks.
  * Divider & Bottom columns: Separated by a thin, subtle horizontal divider, the bottom portion is neatly split by a vertical divider line into two equal-width columns:
    - Left column: Small open book icon, bold text '全部词库 1800', light gray subtext '冷却中 0', and a small chevron '›' on the far right of the cell.
    - Right column: Small star icon, bold text '星标词汇 5', light gray subtext '专练与筛选', and a small chevron '›' on the far right of the cell.

Primary Action Button (single, home is minimal):
- A single full-width solid black (#141414) rounded pill button reading '开始学习 →' with bold white text, with generous clean empty space between the hero card and this button.
- Crucially, NO configuration grid, NO word-count pills, NO resume banner, and NO extra text rows on the home screen — the learning configuration lives in a bottom sheet that opens when this button is tapped.

Bottom Tab Bar:
- Clean white iOS system tab bar, strictly monochrome:
  * Left tab: Active solid-black book icon above bold black text '学习'
  * Right tab: Inactive muted gray linear icon (simple data/chart glyph, no trophy color) above muted gray text '段位'
  * No red dot, no badge, no color tint anywhere.
  * Centered black iOS home indicator line at the very bottom.

The overall UI is perfectly balanced, crisp, and high-fidelity, keeping the authentic iOS 17/18 minimalist light mode aesthetic with a strictly black/white/gray palette (semantic colors are exclusively reserved for the quiz feedback cards, which are NOT shown on this screen).
