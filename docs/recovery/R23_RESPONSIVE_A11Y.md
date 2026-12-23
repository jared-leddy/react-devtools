# R23 responsive, theme and accessibility pass

Audited with a Playwright script against the playground, for each of Overview,
Components, Pages, Timeline, Stores, Assets, Graph, Settings and Router, in
light and dark, at 360x640, 420x800, 1920x828, 1000x260 (short docked panel)
and 960x414 (the content area of a 200% zoom of 1920x828).

Checked: horizontal or vertical document overflow, visible elements past the
right edge that are not inside a clipping container, and buttons, links and
inputs with no accessible name.

Fixed:

- Icon-only controls had no name: the value row "more" menu, and the route
  test input on Pages. `Button` and `Input` now take `aria-label`.
- The splitter could only be dragged. It is now a focusable `separator` with
  `aria-valuenow/min/max`; arrows resize by 2 (10 with Shift), Home/End jump to
  the limits.
- Text inputs showed no focus state for keyboard focus (Vue only reacts to a
  click). They now show the focus bar and a darker border.
- Keyboard focus ring: buttons, links, tab stops and the splitter get a 2px
  outline, `primary-700` on light and `primary-500` on dark, both above 3:1.
- `prefers-reduced-motion` now turns transitions and animations off, as the
  Settings "reduce motion" switch already did.
- The Timeline list and details stack when their area is under 520px.
- Stacked panes now shrink (`min-h-0`) instead of covering the next pane.

Not done, on purpose:

- The Vue source's own `outline-none` plus focus bar on inputs stays; there is
  no extra outline on top of it.
- Tooltips: the existing `Popper` already portals them, opens them on keyboard focus and closes them on Escape, so it was not changed.
- Native screen readers were not run. Names and roles were checked in the DOM
  only.
