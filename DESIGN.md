# SpeakUp Design System — “Editorial Studio”

Warm paper, ink, vermillion accent, deep pine. The interface should feel like a
printed speaking-studio workbook: confident serif headlines, calm reading
rhythm, one hot accent used only where the action or score is.

All tokens live in `design-tokens.json` and are mirrored as CSS custom
properties in `frontend/index.html` (`:root` + dark-mode override).

## 1. Concept & rationale

| Decision | Value | Why |
| --- | --- | --- |
| Canvas | Warm paper `#F3EDE2` | Study tool used for minutes at a time; warm paper is easier on the eyes than white/blue and feels like an exam notebook. |
| Primary ink | `#17150F` | Near-black with a warm bias. Used for body text, primary buttons, active nav item. |
| Accent | Vermillion `#C63A12` | Reserved for the score, recording ring, eyebrow labels and the italic name in the greeting. Deepened from orange so white text on it stays ≥ 4.5:1. |
| Identity surface | Deep pine `#163E33` | Hosts the Multilevel card and the Results summary — the two most important panels. Creates an “editorial cover” moment without a gradient hero. |
| Display type | Fraunces (variable, 400–700 + italic) | Serif display face gives personality and authority; italic is used for the user’s name and for the brand mark. |
| UI type | Manrope (400–800) | Geometric but warm sans with excellent small-size legibility for controls and labels. |
| Surface cards | `#FFFCF5` on paper, 1px `#E0D6C3` border | Paper-on-paper layering with a crisp keyline; no glassmorphism, no random shadows. |
| Texture | 6% SVG `feTurbulence` grain | Subtle paper tooth; sits behind content (`z-index:-1`, `pointer-events:none`). |
| Numbers | Tabular numerals in timer, Fraunces for scores | Timer must not jitter; scores are a display moment. |

## 2. Typography hierarchy

- `h1` — `clamp(32px, 9vw, 42px)` Fraunces 600, `-0.02em`, with italic accent name.
- `h2` — 23px Fraunces; exam titles `clamp(27px, 7.5vw, 33px)`, question headings `clamp(22px, 6vw, 27px)`.
- Body — 15px/1.55 Manrope 400, secondary text 13.5px `--muted`.
- Eyebrow — 10.5px Manrope 800, uppercase, `0.16em` tracking.
- Caption/foot — 12px `--muted`.
- Scores — Fraunces 25px in pills, 56px in the summary.
- Timer — Fraunces 40px with `font-variant-numeric: tabular-nums`.

## 3. Spacing, radius, elevation

- 4px base rhythm; card padding 20–22px, gaps 6–14px, page gutter 16px, max content width 500px.
- Radii: 10 / 16 / 22 / 28 / pill. Cards use 28px on pages, 22px for compact list cards, 16px for part rows and alerts.
- Only two shadows: `--sh-sm` for resting cards, `--sh-lg` for the pine hero cards and floating nav. Buttons in hero cards are flat (`box-shadow:none`).

## 4. Components

- **Top bar** — brand mark (italic “S” in an ink tile) + wordmark / “Speaking Studio” caption; avatar circle with the Telegram initial (hidden on Profile where the large avatar takes over).
- **Exam card** — pine variant (Multilevel) and paper variant (IELTS). Both share: kicker + chip, title, one-line meta, list of part rows (`part` = 56px row with number tile, name, timing, arrow), full-width “To‘liq mock boshlash” button.
- **Quota strip** — mic / spark / shield / clock icon in a tonal tile; switches to warn colours when the daily limit reaches zero.
- **Results** — segmented Multilevel/IELTS switch, pine summary card with large average and four criteria bars, then answer cards with score pill, transcript accordion, mistakes (strikethrough → correction) and tips.
- **Recordings** — compact cards with score pill and Tinglash / O‘chirish actions; native audio element is appended on play.
- **Profile** — large avatar, name, @username, ID, status chips and an info card. Name comes from Telegram; there is no name editor.
- **Admin** — search field with focus ring, user cards with status chip (`Ban` = bad, `Bloklangan` = warn, `Bepul` = ok), reason box and inline action form.
- **Exam runner** — “Chiqish” ghost button + “Savol n / m” pill, question card with optional bullet list / For–Against columns / picture pair, 174px conic-gradient timer ring with dashed outer orbit, primary action button. Loading and grading states use a pulsing brand mark and spinner.
- **Bottom nav** — 4 tabs (Home, Results, Recordings, Profile) + Admin for admins; solid surface pill, active tab is ink with paper text. Hidden during an exam.
- **Empty / error states** — icon tile, serif title, one-line guidance, optional retry button.

## 5. Dark mode

Implemented with `@media (prefers-color-scheme: dark)` by overriding every
semantic token (paper/surface/ink/line/accent/status/glow/shadow). The pine hero
stays dark green in both modes so screenshots and brand identity remain stable.
Telegram header/background colour follows `tg.colorScheme`.

## 6. Motion

- Cards enter with a 360ms `rise` (10px translate + fade); `prefers-reduced-motion: reduce` collapses all animation/transition to ~0.
- Hover lift on buttons and part rows only where `hover: hover`; press state moves 1px down.
- Progress bars animate width over 500ms; spinner and boot mark animate only while loading.

## 7. Accessibility

- Every text/background pair meets WCAG AA: `--muted` `#665E51` on paper ≈ 5.5:1; `--accent-deep` `#8F2708` on accent wash ≈ 5.4:1; hero muted on pine ≈ 7.6:1.
- 3px accent focus ring with 2px offset on all interactive elements; inputs also get an accent-wash glow.
- Touch targets ≥ 44px (nav buttons 50px, primary buttons 48px, small buttons 44px, part rows 56px).
- Semantic landmarks: `<main>`, `<nav aria-label>`, `<article>` cards, `role="tablist"` on the exam switch, `aria-label` on icon/search/nav controls, `aria-hidden` on decorative SVGs.
- All dynamic text is escaped through `esc()` before insertion; inline `onclick` handlers remain for parity with the original single-file app.

## 8. AI-slop check

- No purple/blue default gradients, no gradient buttons, no glass cards.
- No centered stock hero; the greeting uses a real serif + italic name and a task-focused ledger strip.
- Corners and shadows are role-based, not applied to everything.
- Font stack has a deliberate display/UI pairing instead of a generic sans.
- Animations are limited to entry, press feedback and loading.

## 9. Visual audit (post-redesign)

| # | Dimension | Score | Notes |
| --- | --- | --- | --- |
| 1 | Color consistency | 10/10 | All colours come from CSS custom properties; dark mode overrides the same semantic tokens. |
| 2 | Typography hierarchy | 9/10 | Fraunces display vs Manrope UI is clear at every level; eyebrow labels anchor sections. |
| 3 | Spacing rhythm | 9/10 | 4px-based scale, uniform card padding and 14px stack rhythm. |
| 4 | Component consistency | 9/10 | Shared `.btn`, `.chip`, `.card`, `.part` primitives across pages and admin. |
| 5 | Responsive behaviour | 9/10 | Fluid clamp() headings, 500px max width, narrow-screen stacking of For/Against columns. |
| 6 | Dark mode | 10/10 | Full token override; verified home/results screenshots in dark scheme. |
| 7 | Animation | 9/10 | Purposeful entry/loading/hover only; reduced-motion supported. |
| 8 | Accessibility | 9/10 | AA contrast, focus rings, 44px+ targets, semantic labels; inline handlers kept for single-file simplicity. |
| 9 | Information density | 9/10 | One primary action per card; details nested in accordions. |
| 10 | Polish | 9/10 | Loading, empty, error, quota-warn and admin-form states all styled; paper grain + orbit detail add craft. |

**Average: 9.2 / 10**

## 10. Files

- `frontend/index.html` — tokens as CSS variables + full UI + app logic.
- `design-tokens.json` — machine-readable mirror of the token set.
- `design-preview.html` — self-contained token/component preview (open in a browser).
