---
name: Cabin Crew - Fortal Airways
description: The crew's HUD is Fortal Airways' own departure board, on the PC and on every headset panel.
colors:
  board: "#0f1c33"
  board-glass: "rgba(15, 28, 51, 0.95)"
  page: "#0b1426"
  row: "#162845"
  row-lit: "#1d3356"
  rule: "rgba(243, 234, 215, 0.16)"
  rule-strong: "rgba(243, 234, 215, 0.32)"
  ink: "#f3ead7"
  ink-bright: "#fffaf0"
  dim: "#aab6c8"
  coral: "#e8674a"
  amber: "#ffbf2e"
  amber-ink: "#1a1406"
  red: "#ff5a4a"
  red-ink: "#1c0503"
  red-ground: "#8f1d16"
  alarm-ink: "#fff1ee"
  alarm-dim: "#ffd2cc"
  green: "#5fd08f"
typography:
  flap-card:
    fontFamily: "Cabin Board, Cabin Sans, system-ui, sans-serif"
    fontSize: "44px"
    fontWeight: 800
    lineHeight: 1
  clock:
    fontFamily: "Cabin Board, Cabin Sans, system-ui, sans-serif"
    fontSize: "30px"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "0.03em"
    fontFeature: "tnum"
  headline:
    fontFamily: "Cabin Board, Cabin Sans, system-ui, sans-serif"
    fontSize: "30px"
    fontWeight: 800
    lineHeight: 1.05
    letterSpacing: "0.02em"
  phase-title:
    fontFamily: "Cabin Board, Cabin Sans, system-ui, sans-serif"
    fontSize: "28px"
    fontWeight: 800
    lineHeight: 1.1
    letterSpacing: "0.01em"
  title:
    fontFamily: "Cabin Board, Cabin Sans, system-ui, sans-serif"
    fontSize: "19px"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "0.02em"
  wordmark:
    fontFamily: "Cabin Board, Cabin Sans, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "0.14em"
  time-chip:
    fontFamily: "Cabin Board, Cabin Sans, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 800
    lineHeight: 1.35
    letterSpacing: "0.04em"
    fontFeature: "tnum"
  body:
    fontFamily: "Cabin Sans, system-ui, Leelawadee UI, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.45
  body-small:
    fontFamily: "Cabin Sans, system-ui, Leelawadee UI, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.45
  button:
    fontFamily: "Cabin Sans, system-ui, Leelawadee UI, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1.2
  station-code:
    fontFamily: "Cabin Sans, system-ui, Leelawadee UI, sans-serif"
    fontSize: "14px"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "0.02em"
    fontFeature: "tnum"
  caption:
    fontFamily: "Cabin Sans, system-ui, Leelawadee UI, sans-serif"
    fontSize: "12px"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "0.12em"
    fontFeature: "tnum"
rounded:
  pc: "2px"
  canvas-chip: "3px"
  canvas-row: "4px"
  canvas-board: "8px"
spacing:
  hair: "4px"
  xs: "6px"
  sm: "8px"
  md: "10px"
  lg: "12px"
  xl: "16px"
components:
  board:
    backgroundColor: "{colors.board-glass}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pc}"
  brand-strip:
    textColor: "{colors.ink}"
    typography: "{typography.wordmark}"
    padding: "8px 12px"
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.board}"
    typography: "{typography.button}"
    rounded: "{rounded.pc}"
    padding: "8px 16px"
  button-primary-hover:
    backgroundColor: "{colors.ink-bright}"
    textColor: "{colors.board}"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    typography: "{typography.button}"
    rounded: "{rounded.pc}"
    padding: "8px 16px"
  button-ghost-hover:
    backgroundColor: "{colors.row-lit}"
    textColor: "{colors.ink}"
  station-code:
    textColor: "{colors.ink}"
    typography: "{typography.station-code}"
    rounded: "{rounded.pc}"
    padding: "1px 6px"
  chip-time:
    backgroundColor: "{colors.amber}"
    textColor: "{colors.amber-ink}"
    typography: "{typography.time-chip}"
    rounded: "{rounded.pc}"
    padding: "1px 7px"
  chip-late:
    backgroundColor: "{colors.red}"
    textColor: "{colors.red-ink}"
    typography: "{typography.time-chip}"
    rounded: "{rounded.pc}"
    padding: "1px 7px"
  job-row:
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    padding: "8px 8px"
  job-row-urgent:
    backgroundColor: "{colors.amber}"
    textColor: "{colors.amber-ink}"
    rounded: "{rounded.pc}"
  captain-strip:
    backgroundColor: "{colors.amber}"
    textColor: "{colors.amber-ink}"
    rounded: "{rounded.pc}"
    padding: "9px 12px"
  message-line:
    backgroundColor: "{colors.row}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pc}"
    padding: "7px 10px"
  message-line-bad:
    backgroundColor: "{colors.red-ground}"
    textColor: "{colors.ink}"
  alarm:
    backgroundColor: "{colors.red-ground}"
    textColor: "{colors.alarm-ink}"
    rounded: "{rounded.pc}"
    width: "min(560px, calc(100vw - 32px))"
  boarding-pass:
    backgroundColor: "{colors.row}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pc}"
    height: "52px"
  boarding-pass-mine:
    backgroundColor: "{colors.row-lit}"
    textColor: "{colors.ink}"
---

# Design System: Cabin Crew - Fortal Airways

## Overview

**Creative North Star: "The Departure Board"**

Every surface the crew reads is Fortal Airways' own departure board: a navy ground with cream letters, a coral livery stripe across the top, the tail-fin mark and a code in a header strip, then rows. A job is a board row with a pictogram, a verb and a time; only what is on a clock turns black-on-amber like a gate sign. The same tokens, faces and pictogram paths drive the PC HTML overlay (index.html, src/hud.js), the headset boards drawn on canvas (src/board-panel.js via src/hud-mr.js) and the crew room's wall screen (src/cabin/crew-room.js), so a job looks the same on a wall, in a headset and on a monitor.

The board is read in glances while both hands are busy. Density is compact and left-aligned: a 390 px board in the top-left corner on the PC, panels only as tall as their content in the headset. Everything stays calm on navy until something is timed (amber), late or critical (red), or done (green). Danger is the one loud thing: a full-width red banner at top centre.

The world refuses the stock dark-glass game HUD: no soft rounded cards, no floating toast stack over the flight, no neon. Its devices come from airports and aircraft: split-flap letters, boarding-pass stubs with a dashed perforation, safety-card pictograms, the galley's attendant panel.

**Key Characteristics:**
- Navy board, cream ink, coral only as the livery stripe and mark.
- Amber means on a clock; red means critical or past its deadline; green means done.
- Two faces: Cabin Board (Big Shoulders Display) for clocks, chips and display heads; Cabin Sans (Noto Sans Thai) for words and station codes.
- Square shoulders: 2 px corners on the PC, hairline cream rules between rows.
- One 1.75 stroke pictogram set on a 24 grid, shared by DOM SVG and canvas Path2D.
- Split-flap entrance for phase titles and new rows, once, off under reduced motion.

## Colors

A navy-and-cream livery with three signal colours that carry meaning and nothing else.

### Primary
- **Livery Coral** (coral): the 3 px stripe across the top of every board and the tail fin of the mark. Brand, never signal.

### Secondary
- **Gate-Sign Amber** (amber) with **Amber Ink** (amber-ink): anything on a clock. Time chips, the phase clock, a timed row's pictogram, a job row under 10 seconds (whole row amber), the Captain's PA strip, the crew room's waiting strip, the debrief stars, keyboard focus rings.

### Tertiary
- **Fault Red** (red) on **Red Ground** (red-ground), lettered in **Red Ink** (red-ink) on red and **Alarm Ink** / **Alarm Dim** on the ground: critical errors and anything past its deadline. The alarm banner, the late chip, a late row's pictogram, a bad message line, the fail grade, a critical tag in the debrief.
- **Done Green** (green): done only. A ready stub, a check, the pass grade, a good message's pictogram, the crew room's go strip.

### Neutral
- **Board Navy** (board) and **Board Glass** (board-glass): the ground of every board; the PC version is 95% opaque over the 3D scene.
- **Night Page** (page): the page behind the canvas.
- **Lifted Row** (row) and **Lit Row** (row-lit): rows lifted off the board; lit is a row that is mine or pointed at.
- **Cream Hairline** (rule) and **Strong Hairline** (rule-strong): the rules between rows; strong for outlines, dashed perforations and ghost button borders.
- **Board Cream** (ink) and **Bright Cream** (ink-bright): the letters; bright cream is only the primary button's hover.
- **Navy Mist** (dim): secondary letters, captions, idle pictograms.

### Named Rules
**The Livery Stripe Rule.** Coral is the brand stripe and the mark only. It never signals state, never fills a button, never colours text.

**The Gate Sign Rule.** Amber means only "on a clock". A pointed or hovered control is never amber; it is a lifted row with a cream rule.

**The Late Is a Fault Rule.** Red means critical, or past its deadline. A late chip is red because a missed deadline is a fault the debrief scores. (Deliberate widening of the direction contract's "red only for critical".)

**The Green Is Done Rule.** Green appears only for something finished or cleared to go.

## Typography

**Display Font:** Cabin Board = Big Shoulders Display 700/800, self-hosted woff2 (SIL OFL), Latin only, falling back to Cabin Sans for Thai
**Body Font:** Cabin Sans = Noto Sans Thai 400/600/700, self-hosted woff2 (SIL OFL), Thai and Latin subsets, with system-ui and Leelawadee UI behind it

**Character:** a condensed airport-board face for numbers and headings against a humanist Thai-first sans for every word a player has to read. (Deliberate departure from the direction contract's "humanist system sans" and "uppercase tracked codes": the faces ship with the app so canvases and DOM match, and codes are untracked Cabin Sans for the reason in The L1 Rule.)

### Hierarchy
- **Flap card** (800, 44 px, 30 px under 520 px): the phase name flipping in tile by tile at a phase change.
- **Clock** (800, 30 px, tabular, amber): time left in the phase, right of the phase title.
- **Headline** (800, 30 px, 1.05): board headings such as the lobby title and the debrief.
- **Phase title** (800, 28 px, 24 px under 520 px): the current phase on the flight board.
- **Title** (800, 19 px): the flight of the day inside the story block; the award title in the debrief (22 px).
- **Wordmark** (800, 15 px, 0.14em, uppercase): FORTAL AIRWAYS in the brand strip.
- **Time chip** (800, 16 px, tabular): seconds left on a job, LATE when past.
- **Body** (400, 15 px, 1.45): job rows, stories, the alarm text (16 px 600). Debrief reasons cap at 70ch.
- **Body small** (13 px): status, help, roles, sub-lines.
- **Station code** (700, 14 px, tabular, Cabin Sans): L1, R1 and the like in an outlined code box; 20 px on the lobby boarding pass and the debrief stub.
- **Caption** (700, 12 px, 0.12em, uppercase, tabular, Cabin Sans): column captions over a hairline (To do / When).

### Named Rules
**The L1 Rule.** Station codes, the brand strip's route and flight number, and column captions are set in Cabin Sans 700 with tabular figures, never Cabin Board: Big Shoulders' unflagged "1" makes L1 read as LI. Cabin Board keeps the clock, the wordmark, phase titles, display headings without flight numbers, and time chips.

**The Untracked Thai Rule.** Thai is never letter-spaced and never upper-cased: tracking breaks its stacked vowels and tone marks. Every tracked style carries a :lang(th) reset to 0.01em, and canvases test for Thai before setting letterSpacing.

**The Plain Thai Rule.** Thai UI text uses no commas and never the middle dot (U+00B7); use spaces or line breaks.

## Layout

The PC overlay is fixed over the 3D canvas with pointer events only on its boards. The flight board sits top-left (12 px inset, min(390 px, 100vw - 32 px), scrolling inside if tall). The status strip sits top-right; the alarm spans top centre (up to 560 px); the aim label and crosshair sit at screen centre; help sits bottom centre. Lobby (500 px), handset (460 px) and debrief (660 px) are centred boards. Under 520 px the flight board drops below the status strip and the type steps down. Over the lobby and debrief the 3D scene dims (brightness 0.6, saturate 0.85).

Inside a board: an 8 x 12 px header strip, 12 px side padding, rows of 8 px padding divided by hairlines, groups separated by a captioned rule. Spacing runs on 4, 6, 8, 10, 12 and 16 px.

Headset boards are canvases on the SDK's Panel, drawn as the same board: coral stripe, header strip, then left-aligned rows. **The Content-Height Rule.** A headset board is only as tall as its content; the navy ground is painted behind the rows last and the rest of the canvas stays transparent.

## Elevation & Depth

Boards float over a live 3D scene, so they carry soft ambient shadows; inside a board depth is tonal (board, then row, then lit row) and the 3D scene is never blurred. Headset canvases carry no shadows.

### Shadow Vocabulary
- **Board lift** (`box-shadow: 0 10px 30px rgba(3, 8, 18, 0.45), 0 2px 6px rgba(3, 8, 18, 0.35)`): every PC board.
- **Alarm lift** (`box-shadow: 0 12px 34px rgba(3, 8, 18, 0.5), 0 2px 6px rgba(3, 8, 18, 0.35)`): the critical banner, highest on screen.
- **Tile lift** (`box-shadow: 0 6px 18px rgba(3, 8, 18, 0.45)`): each split-flap tile; free-floating messages use the same at 0.35.
- **Mine ring** (`box-shadow: inset 0 0 0 1px #f3ead7`): the row or pass that is mine.

### Named Rules
**The Tonal Row Rule.** Rows inside a board are lifted by colour (row, row-lit), not by shadow.

## Shapes

Square-shouldered. **The Two Pixel Rule.** Every PC corner is 2 px (score bars 1 px); canvases scale up so corners survive the headset's texture filtering: 3 px chips, 4 px rows and buttons, 8 px board ground. Hairline cream rules divide rows; a dashed strong hairline is a perforation (the boarding-pass stub) or an unconfirmed row (a job only the Purser sees yet). Codes sit in 1 px outlined boxes. The split-flap tile is split across its middle by a 2 px dark band. The mark is a filled coral tail fin with a cream cap; every other pictogram is a 1.75 stroke line drawing on a 24 grid, round caps and joins, no fills (the star fills when earned).

## Components

### Buttons
Plain function tiles, like an aircraft's attendant panel.
- **Shape:** 2 px corners, 1 px strong hairline border, 8 x 16 px padding, 15 px 600.
- **Primary:** cream fill with navy letters (700): the one action to take now (Start, Again, a ready call).
- **Ghost:** transparent with a strong hairline.
- **Hover / Focus:** hover lifts to the lit row with a cream border (primary goes bright cream); focus is a 2 px amber outline 2 px out; press nudges down 1 px; disabled is 40% opacity. Colour transitions 0.18 s on the board ease.
- **Headset:** a full-width row; primary is cream, others are rows with a hairline; pointed at, a row lights and takes a 4 px cream rule (a primary takes a dark rule).

### Chips
- **Time chip:** amber with amber ink, Cabin Board 800 tabular, right-aligned on its row.
- **Late chip:** red with red ink, the word LATE in place of the seconds.
- **On an urgent row:** colours invert (amber-ink chip, amber letters).

### Cards / Containers
- **Board:** glass navy, 3 px coral top border, 2 px corners, board lift. Opens with the brand strip: mark (20 px), wordmark, and a right-aligned dim code (route and flight number, check-in, station).
- **Story block:** a lifted row (10 x 12 px) with a Title line.
- **Captain strip:** amber with amber ink, handset pictogram, a short Cabin Board name line (Captain calls), the call and a dimmed line telling the Purser to pass it on.

### Navigation
None in the web sense. The handset is the only menu: a centred board of full-width rows, each with a 30 px outlined number key in Cabin Board, a label and a 12 px sub-line; ready calls are primary; Close is a ghost row.

### Job Row (signature)
A board row: pictogram (dim; amber when timed; amber ink on an amber row when under 10 s; red when late), the verb text, the time at right. Rows are keyed and patched in place so a row already up never flips again; a new row flips in once (0.42 s rotateX from -88deg).

**One at a time** (src/hud.js rowsFor): the board holds at most 4 of my rows; the rest are a dim "+N" line under them (counted against the 4 slots, so it does not jump while a slot refills). The top row is the one to do now: lifted to row-hi, 600 weight (an amber row stays amber). A phase starts on a clean board and its rows flip in 70 ms apart. A row I finish turns into a green tick with dim text and no chip, holds 600 ms, flaps away (0.2 s rotateX to 88deg, ease-in), the rows below slide up (FLIP, 0.18 s) and the next row flips into the free slot. A row pushed out by a more urgent one just flaps away, with no tick. The headset boards do the same at their 4 Hz redraw: 3 or 4 rows, one more revealed per tick on a new phase, a green tick held 600 ms, a "+N" line.

### Message Line
In flight a message is the board's own message line at the foot of the flight board: lifted rows, newest on top, two at most, red ground when bad. Outside flight the #toasts stack remains (four at most, tile lift) but is hidden over the lobby, the handset and the debrief. On a headset board it is one row without a rule. (Deliberate departure from a floating toast stack.)

### Alarm
The one loud thing: a red-ground banner at top centre with a red code block (warn pictogram, CRITICAL) and the message with its reason underneath; it stays 7 s. On a headset it is a red-ground row at the top of the board.

### Boarding Pass
The lobby station rows and the debrief crew cards: a lifted row with the station code on the left (or a plane-and-code stub on the right in the debrief), a dashed perforation before the stub, and an inset cream ring on mine.

### Split-flap Entrance
Phase titles are cut into Thai-safe grapheme clusters (Intl.Segmenter) and each drops in once (0.36 s, 22 ms apart on the board, 0.4 s and 30 ms apart on the flap card, ease cubic-bezier(0.16, 1, 0.3, 1)). All of it follows one switch (src/motion.js, `html[data-motion]`): the OS's reduced-motion setting, unless the URL says `?motion=1` or `?motion=0` (remembered in the browser; `?motion=auto` forgets it). A PC with animations turned off in Windows reports reduced motion, so a demo there needs `?motion=1`. With motion off the board keeps its states (the green tick still holds) and only the movement goes.

## Do's and Don'ts

### Do:
- **Do** take every colour, face and pictogram from src/brand.js (canvas) or the matching custom properties in index.html (DOM); they are one system.
- **Do** keep coral to the 3 px stripe and the mark.
- **Do** turn a row or chip amber only when it is on a clock, and red when it is critical or past its deadline.
- **Do** set station codes, flight numbers and captions in Cabin Sans 700 with tabular figures.
- **Do** reset tracking to 0.01em (DOM) or 0 (canvas) for Thai and leave Thai in its own case.
- **Do** keep PC corners at 2 px and canvas corners at 3 to 8 px.
- **Do** draw every pictogram from the one 24-grid 1.75 stroke set (svgIcon for DOM, drawIcon for canvas).
- **Do** keep headset boards only as tall as their content.
- **Do** put flight messages on the board's message line, two at most.
- **Do** switch the split-flap entrance off under reduced motion.

### Don't:
- **Don't** use amber for hover, selection-only states or emphasis; a pointed control is a lifted row with a cream rule.
- **Don't** use coral as a signal, a button fill or a text colour.
- **Don't** set station codes like L1 in Cabin Board; its "1" reads as I.
- **Don't** letter-space or upper-case Thai.
- **Don't** write commas or the middle dot (U+00B7) in Thai UI text.
- **Don't** float a toast stack over the flight; messages belong to the board.
- **Don't** round PC corners past 2 px or soften boards into glass cards.
- **Don't** mix in a second icon set or filled pictograms beyond the mark and the earned star.
- **Don't** let a split-flap row flip again once it is up.
