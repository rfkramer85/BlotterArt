# Blotter Art Studio v1.5

Desktop app for formatting and printing blotter art on the Epson EcoTank ET-8550. **New default sheet: 8×8" with 30×30 = 900 tabs.** Plus card-size presets for A6, A7, A9 greeting card stock.

## What's new in v1.5

### New sheet presets

| Preset | Sheet | Tab grid | Total | Print zone | Notes |
|---|---|---|---|---|---|
| **8×8** ★ | 8 × 8 | 30 × 30 | **900** | 7.5 × 7.5 | New default. 0.25" trim margin all around. |
| A6 card | 6.25 × 9 | 25 × 32 | 800 | 6.25 × 8.0 | Folds to 6.25×4.5 finished. **No side trim margin** — print zone = full sheet width. |
| A7 card | 7 × 10 | 25 × 36 | **900** | 6.25 × 9.0 | Folds to 7×5 finished. 0.375" side / 0.5" end margins. |
| A9 card | 5.75 × 17 | 20 × 45 | **900** | 5.0 × 11.25 | Folds to 5.75×8.5 finished. **Top-aligned** — bottom 5.5" reserved for fold flap or branding. |
| 11×15 | 11 × 15 | 42 × 58 | 2436 | 10.5 × 14.5 | Large native sheet. |

7.5"×7.5" sheet preset removed. Production sheets (8×10, Letter, A4, Legal, 11×14, 11×17, A3, A3+) all retained for borderless trim workflows.

### Dynamic studio canvas
Stage canvas now reshapes to active sheet's print-area aspect ratio. Pick A9 → tall narrow canvas. Pick A6 → square-ish. Pick 11×15 → big tall canvas. Tab grid overlay redistributes per sheet (no more hardcoded 30×30 everywhere).

### Aspect-locked crop tool
Crop selection now locks to the active sheet's print aspect ratio. On A9, you'll be cropping a 1:2.25 thin tall window. On 8×8, still 1:1. The tool used to be 1:1 only — that was wrong for non-square sheets.

### Other touch-ups
- "Fill" button (in the toolbar) now crops to active sheet aspect, not 1:1.
- Export PNG/PDF/Direct print all use the active sheet's print dimensions at 300 DPI.
- Paper info panel shows tab count and grid for art sheets, borderless flag and N-up for production sheets.

## Carried over from v1.4

- 1:1 crop tool with rule-of-thirds guides (now aspect-locked)
- Multi-line text layers with bundled font library (15 OFL/Apache fonts) + custom .ttf/.otf upload
- Frame fill modes: color, mirror, extend, blur
- Multi-tile mode (up to 30 images, configurable grid)
- Export Photo Profile button (Lightroom/Photoshop/Firefly settings doc)
- Both 7.25" and 7.5" Windows paper-form installers
- Session library, batch export, direct print, project save/load
- Test patterns, setup wizard, ICC profile manager
- Soft-proof preview (off / sim / gamut warn)

## How to use

1. **Drop image(s)** onto the Studio canvas.
2. **Pick paper preset** in the right panel. Default is 8×8 (900 tabs).
3. Image auto-fits to the canvas with frame fill (no silent crop).
4. **Crop 1:1** button (or `C`) to crop into the image — locks to sheet aspect.
5. **Add text** (`T`) for any text layers.
6. **Export PDF** for print, or **Direct print** to send straight to printer.

## Keyboard shortcuts

| Key | Action |
|---|---|
| V | Select tool |
| C | Crop tool |
| T | Add text layer |
| Esc | Cancel crop |
| Ctrl/Cmd+E | Export PNG |
| Ctrl/Cmd+S | Save project |

## A6 caveat (read this)

A6's 25×32 grid uses the **full 6.25" sheet width** — there's no side trim margin. The ET-8550 doesn't support borderless on custom sizes, so the driver will force a small left/right margin and your edge tabs may shift or clip slightly. Either accept the clip, or print on slightly oversized 6.5"+ stock and trim sides manually.

If you want comfortable side margins on A6, switch to a 23×34 = 782 grid (drop side tabs, lose 18 from total).

## Build

```
npm install
npm run dist
```

Output: `dist/Blotter Art Studio-1.5.0-x64.exe` (NSIS installer) and `dist/Blotter Art Studio-1.5.0-portable.exe`.

## Recurring bug pattern

Three times in v1.0 → v1.3 history, in-place patches accumulated stale code that caused launch crashes. v1.3.1 introduced a Python audit script that cross-checks IPC channel registration, preload exposure, and renderer usage. v1.5 was rebuilt clean and re-audited (22 handlers, 22 invokes, no duplicates, all bindings consistent).
