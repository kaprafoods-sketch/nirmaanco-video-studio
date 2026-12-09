# Design System — Nirmaanco Video Studio

Per the source skills `frontend-design` and `ui-ux-pro-max`. The brief pins
the palette; everything else follows from the product: a tool that turns one
question into a cartoon short, for Indian creators, in Hinglish.

## Tokens

| Token | Value | Role |
|---|---|---|
| Ember | `#FF3300` | Primary action, hook highlight, brand mark |
| Ink | `#111111` | Text, borders, caption bars |
| Paper | `#FFFFFF` | Page background |
| Amber | `#FFB020` | Secondary accent, hook-check panel, selection |
| Radius | `16–24px` (cards), `999px` (pills/buttons) | Rounded, friendly, cartoon-adjacent |
| Type | system-ui stack, one family | Black (900) for headlines, bold (700) for labels, regular for body |

## Principles

1. **One bold thing per screen.** The hero is the question input; the
   script editor's bold thing is the hook-rating panel; the theme step's bold
   thing is the live preview. Everything else stays quiet.
2. **The flow IS a sequence — numbered steps are honest.** Step pills
   (1 Ask → 2 Script → 3 Theme → 4 Render) are the navigation, not decoration.
3. **Copy in plain verbs, sentence case.** Buttons say what happens:
   "Generate script", "Render 30s video", "Download MP4". Errors say what
   went wrong and how to fix it, in the interface's voice.
4. **Cast and stage stay minimal.** One character, one scene, the question
   does the work. No extra decoration in the video or the page.
5. **No emoji as icons.** Text marks (✓ / ✗) and SVG shapes only.
6. **Accessibility floor (ui-ux-pro-max P1–P2).** Visible labels on every
   input (never placeholder-only), buttons ≥ 44px tall, focus states via the
   Ember outline, loading feedback on every async action, contrast ≥ 4.5:1
   for body text (Ink on Paper, white on Ember/ Ink).
7. **Responsive down to mobile.** Wizard stacks to one column; the live
   preview keeps its 9:16 ratio at any width.

## Layout

Left-aligned, single column, max-width 5xl. Steps header on top, one step
visible at a time — progressive disclosure (ui-ux-pro-max P8): the user never
sees the theme picker before the script exists, and never sees the render
button before a theme is picked.
