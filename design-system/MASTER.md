# Nirmaanco Video Studio — Design System (MASTER)

**Source skills:** `frontend-design` (full process: plan → review → build) and
`ui-ux-pro-max` (priority rules). Built 2026-12-09.

> **Honest note on tooling:** the `ui-ux-pro-max` skill's search tool
> (`--design-system` query) is **not installed** — `~/workspace/custom-skills/ui-ux-pro-max/`
> contains only `SKILL.md` (no `scripts/search.py`, no `references/`). The
> `--design-system` query could not be run, so no verified tool-generated
> match exists for this product. This MASTER.md is built from the skill's
> **published priority rules** (quoted in the SKILL.md) plus the
> `frontend-design` process — labelled as fallback guidance, not as a
> tool-verified system. If the search tool is installed later, re-run the
> query and revise this file.

## 1. Design plan (frontend-design process)

**Product in one line:** one question → 5-beat cartoon script → theme →
1080×1920 MP4 → publish to Instagram. A creator tool, not a dashboard.

**Principles**
1. **The wizard is the product.** One column, one job per screen, no sidebar,
   no settings maze. Progress is a row of step pills, not a sidebar nav.
2. **One memorable element, everything else disciplined.** The memorable
   element is the **hook-rating stamp** — a big 0–4 score badge next to the
   Opening beat. Everything else is quiet: 2px ink borders, flat surfaces,
   generous whitespace.
3. **Deliberate, opinionated choices — no generic SaaS tells.** No cream +
   terracotta default, no identical rounded cards everywhere, no ALL-CAPS
   eyebrow labels, no generic gradients (gradients appear only inside theme
   swatches, where they describe the theme itself). Headings are sentence
   case, black weight, tight tracking.
4. **The video is the hero.** Player and preview frames sit on ink-dark
   panels so the cartoon colours do the talking.

## 2. Token system (CSS variables in `app/globals.css`)

Brand ground: Nirmaanco palette — Ember `#FF3300`, Ink `#111111`,
Paper `#FFFFFF`, Amber `#FFB020`.

| Token | Value | Role |
|---|---|---|
| `--nvs-ember` | `#FF3300` | Primary accent. Large display text + accents only (see §3). |
| `--nvs-ink` | `#111111` | Text, borders, primary buttons. |
| `--nvs-paper` | `#FFFFFF` | Page + card surface. |
| `--nvs-amber` | `#FFB020` | Highlight wash (with ink text), hook-rating stamp. |
| `--nvs-ok` | `#15803D` | Pass / success. |
| `--nvs-danger` | `#FF3300` | Fail / error (same hue as ember — one red, not two). |
| `--nvs-muted` | `rgba(17,17,17,.6)` | Secondary text. |
| `--nvs-border` | `#111111` | 2px structural borders. |
| `--nvs-border-soft` | `rgba(17,17,17,.2)` | Dividers, unselected cards. |
| `--nvs-radius` | `24px` | Cards; `999px` for pills/buttons. |
| `--nvs-shadow` | `0 2px 0 #111111` | Hard offset shadow on primary buttons only. |

Tailwind maps these in `tailwind.config.ts` (`ember`, `ink`, `paper`,
`amber` colour names). Use the Tailwind names in components; use the CSS
variables only in `globals.css` and inline styles that need them.

## 3. Accessibility rules (ui-ux-pro-max priority rules)

- **Contrast 4.5:1 for body text.** Ember `#FF3300` on white is ~4.0:1 —
  it is used ONLY for large display text (≥24px black weight, 3:1 rule) and
  for non-text accents. Body text is ink on paper (17:1). **Primary buttons
  are ink background + white text**, never white text on ember, so CTAs pass
  4.5:1 at every size.
- **44px minimum touch targets.** All buttons and chips are `min-height:
  44px` (`py-2.5`+ on pills, `py-3` on CTAs). Niche chips and duration
  buttons meet this.
- **Keyboard focus visible.** `:focus-visible` gets a 3px ember outline
  with 2px offset (see `globals.css`). Never remove outlines.
- **Mobile-first, no horizontal scroll.** Single column to `max-w-5xl`;
  grids collapse to one column on small screens; the Player is width-capped
  (`216×384` preview) so it never overflows.
- **Reduced motion respected.** `@media (prefers-reduced-motion: reduce)`
  disables transitions/animations in `globals.css`; the Remotion Player
  still plays only when the user presses play (`clickToPlay`).
- **Semantic colour tokens.** Status is never colour-only: pass/fail rows
  carry ✓/✗ glyphs + words ("Pass"/"Flagged"), the hook stamp carries a
  word verdict ("Ready to ship" / "Rewrite the hook").

## 4. Screen map (every screen uses the same system)

| Screen | Layout | Signature element |
|---|---|---|
| Connect with MCP (home top) | Ink-dark panel, 3 copy-paste command blocks | Monospace commands on ink, ember `LIVE` tag |
| 1 · Niche + question | Niche chips first, question box, suggestion chips, duration pills | Amber suggestion chips |
| 2 · Story planner | Beat cards in order, hook-rating stamp on top | 0–4 stamp + per-killer rows with quoted offending words |
| 3 · Review frames | 2–3 stills in a row on an ink panel | Frame labels (Opening / Hook / Answer) |
| 4 · Theme picker | 6 theme swatch cards + Player preview | Theme gradient swatch + selected ring |
| 5 · Render | Progress bar + status card | Ember progress bar, download CTA (ink button) |
| 6 · Publish | Connect card → caption + schedule → comments list | Amber "scheduled" state, ink publish CTA |
| Pricing | Placeholder tiers, same cards | — |

## 5. Self-critique checklist (run against screenshots before shipping)

- [ ] No ALL-CAPS eyebrow labels; headings sentence case.
- [ ] No two cards look identical — each screen has one signature element.
- [ ] Primary CTA is ink, not ember; ember appears only as large text/accent.
- [ ] Every button ≥44px tall; focus ring visible when tabbing.
- [ ] No horizontal scroll at 390px wide; Player fits.
- [ ] Pass/fail is words + glyphs, not colour alone.
- [ ] Reduced-motion: no auto-playing animation on load.
