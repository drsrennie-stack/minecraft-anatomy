# Compliance notes: SomaForge

## 1. Project, files, date

* Project: SomaForge (Minecraft Anatomy project), an original A&P voxel building game
* Files covered: `index.html`, `somaforge.js` (built from `src/`), `data/*.js`
* Date: December 15, 2026

## 2. WCAG 2.2 target and level achieved

| Criterion | Level | Status |
|---|---|---|
| 1.1.1 Non-text content | A | Pass. Canvas has an accessible name and description; decorative icons use `alt=""` and `aria-hidden`. |
| 1.3.1 Info and relationships | A | Pass. Landmarks (`main`, `nav`, `section`), heading order h1 > h2 > h3, fieldset/legend for subject and answer choices, table headers with `scope`. |
| 1.3.2 Meaningful sequence | A | Pass. DOM order matches visual order. |
| 1.4.1 Use of color | A | Pass. Correct and chosen answers are labeled in text ("(correct)", "(your choice)") as well as by border. |
| 1.4.3 Contrast (minimum) | AA | Pass. See section 3. |
| 1.4.6 Contrast (enhanced) | AAA | Partial. Navy body text passes 7:1. Terra-dark headings (5.62:1) pass AAA only at large sizes; the 12px eyebrow is AA only. |
| 1.4.10 Reflow | AA | Pass for all panels and dialogs at 320px wide. The 3D view itself needs a landscape screen to be playable. |
| 1.4.11 Non-text contrast | AA | Pass. Interactive borders are navy (11.5:1). Selected block uses a 3px navy border plus gold ring. |
| 1.4.13 Content on hover or focus | AA | Pass. Block tooltips appear on hover and on keyboard focus, and Esc dismisses them. |
| 2.1.1 Keyboard | A | Pass. The full game is playable without a mouse (see section 4). |
| 2.1.2 No keyboard trap | A | Pass. Pointer lock releases with Esc; native `<dialog>` modals close with Esc and return focus to the game. |
| 2.1.4 Character key shortcuts | A | Pass. Single-key shortcuts only work while the game view has focus or a HUD button is focused, never inside form fields. |
| 2.2.2 Pause, stop, hide | A | Pass. Clouds, sun, and plasma motion stop with Reduce motion; nothing auto-advances. |
| 2.3.3 Animation from interactions | AAA | Pass. Reduce motion (defaults to the OS setting) removes camera bob, particles, drifting clouds, and CSS transitions. |
| 2.4.1 Bypass blocks | A | Pass. Skip link to game setup. |
| 2.4.3 Focus order | A | Pass. Canvas is removed from tab order while the setup screen is showing. |
| 2.4.7 Focus visible | AA | Pass. Two-tone white and navy focus ring on every control, inset ring on the game view. |
| 2.4.11 Focus not obscured | AA | Pass. Dialogs are modal; nothing overlaps focused items. |
| 2.5.7 Dragging movements | AA | Pass. Looking around also works with arrow keys; no action requires dragging. |
| 2.5.8 Target size (minimum) | AA | Pass. Buttons are at least 40 by 40 px. |
| 3.3.1 Error identification | A | Pass. Submitting with no choice shows "Choose an answer first." in an assertive live region. |
| 3.3.2 Labels or instructions | A | Pass. Every input has a `for`/`id` label. |
| 4.1.2 Name, role, value | A | Pass. Hotbar buttons expose block name, count, key, and `aria-pressed`. |
| 4.1.3 Status messages | AA | Pass. Rewards, toasts, and "what you are facing" use polite live regions. |

## 3. Color contrast audit

| Text / background | Ratio | Result |
|---|---|---|
| Navy #1E3D4C on white | 11.49:1 | AAA pass |
| Navy on off-white #FAFAF9 | 11.01:1 | AAA pass |
| Navy on navy-tint #EDF1F3 (selected states) | 10.11:1 | AAA pass |
| White on navy (primary buttons, count badges) | 11.49:1 | AAA pass |
| White on navy-deep #142A36 (tooltips) | 14.85:1 | AAA pass |
| Terra-dark #A0522D on white (h2, h3, eyebrow) | 5.62:1 | AA pass, AAA large text |
| Terra-dark on navy-tint | 4.94:1 | AA pass |
| Muted #4A5A63 on white (hints, byline) | 7.16:1 | AAA pass |
| Error red #8B1E1E on white | 9.12:1 | AAA pass |
| Disabled text #4F5A60 on white | 7.09:1 | AAA pass |
| Gold #B8924A borders on white | 2.90:1 | Decorative only; never the only state indicator |
| White target label over the 3D scene | varies | Decorative (`aria-hidden`); same info is in the live region and on T |

## 4. Keyboard navigation flow (verified in Chrome with Playwright, keyboard only)

Tab to the Anatomy radio, Space selects it, Tab to the focus menu, Tab to Start building, Enter. Help opens with focus on "Got it"; Enter closes it and focus lands on the game view. Q opens Earn blocks with focus on the heading; Tab reaches each DOK button; Enter loads a question with focus on the question text; Tab and arrow keys choose an answer; Enter submits; focus moves to the result. Esc closes and returns focus to the game. In the world: W A S D move, arrow keys look, Space jumps, F flies, Enter or K places, Delete or J clears, 1 to 9 and [ ] pick blocks, T speaks what you are facing, B, H, M open panels.

## 5. Screen reader testing

* Verified by automation: accessible names, roles, live region output ("Facing Epithelium, 4 blocks away.", "Placed Compact bone. 3 left."), and dialog focus handling.
* Not yet verified by hand with VoiceOver or NVDA. Recommended before student release: question panel with VoiceOver on Safari and NVDA on Firefox.

## 6. Known limitations and remediation plan

* The 3D world is visual. A screen reader user can answer every question and hear what they face and build, but spatial building is limited. Remediation idea: a text "build log" and a 2D grid builder mode.
* Touch play is basic (drag to look, tap to place, long press to clear; no on-screen movement pad yet). Planned: on-screen D-pad for tablets.
* WebGL is required. If WebGL is off, the question panels still need the 3D view to start. Planned: a "questions only" fallback.
* Google Fonts are loaded from fonts.googleapis.com; the page falls back to system fonts if blocked.
* The skip link stays inside the frame (no `target="_top"`) because it is an in-page anchor; sending it to the top window would break the embed. The page has no other links.

## 7. Reviewer

Automated review by Claude (Opus 5.5), December 15, 2026. Human review by Dr. Sharilyn Rennie pending.
