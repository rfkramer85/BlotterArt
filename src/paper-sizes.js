// Paper size catalog for the ET-8550. All dimensions in inches.
// Art sheets declare their tab grid explicitly. Production sheets are blank
// substrates for printing finished art with bleed (no tab grid).
// align: 'center' = grid centered on sheet; 'top' = grid pinned to top edge

(function () {
  'use strict';

  const TAB_INCH = 0.25;

  const SHEETS = [
    { id: '8x8',
      label: '8 × 8 (default — 30×30 = 900 tabs) ★',
      w: 8, h: 8,
      borderless: false, kind: 'art',
      gridCols: 30, gridRows: 30,
      align: 'center', isDefault: true,
      notes: '7.5×7.5 print area = exactly 900 tabs. 0.25" trim margin all around.' },

    { id: 'a6-card',
      label: 'A6 card (6.25 × 9, 25×32 = 800 tabs)',
      w: 6.25, h: 9,
      borderless: false, kind: 'art',
      gridCols: 25, gridRows: 32,
      align: 'center',
      foldedW: 6.25, foldedH: 4.5,
      notes: '6.25×8.0 print area = 25×32 tabs (800). NOTE: full 6.25" width — no side trim margin. Folds to 6.25×4.5.' },

    { id: 'a7-card',
      label: 'A7 card (7 × 10, 25×36 = 900 tabs)',
      w: 7, h: 10,
      borderless: false, kind: 'art',
      gridCols: 25, gridRows: 36,
      align: 'center',
      foldedW: 7, foldedH: 5,
      notes: '6.25×9.0 print area = exactly 900 tabs. 0.375" side margins, 0.5" top/bottom. Folds to 7×5.' },

    { id: 'a9-card',
      label: 'A9 card (5.75 × 17, 20×45 = 900 tabs, top)',
      w: 5.75, h: 17,
      borderless: false, kind: 'art',
      gridCols: 20, gridRows: 45,
      align: 'top',
      foldedW: 5.75, foldedH: 8.5,
      notes: '5.0×11.25 print area = exactly 900 tabs, top-aligned. Bottom 5.5" reserved for fold flap or branding. Folds to 5.75×8.5.' },

    { id: '11x15',
      label: '11 × 15 (large, 42×58 = 2436 tabs)',
      w: 11, h: 15,
      borderless: false, kind: 'art',
      gridCols: 42, gridRows: 58,
      align: 'center',
      notes: '10.5×14.5 print area = 42×58 tabs. Custom size, no borderless — trim with marks.' },

    // Borderless production sheets — substrates for printing finished art
    { id: '8x10',
      label: '8 × 10 (borderless, 1-up trim)',
      w: 8, h: 10, borderless: true, kind: 'production',
      notes: 'Borderless. Print 8×8 art with bleed, trim 1" off the long edge.' },
    { id: 'letter',
      label: 'Letter (8.5 × 11, borderless)',
      w: 8.5, h: 11, borderless: true, kind: 'production',
      notes: 'US standard. Borderless supported.' },
    { id: 'a4',
      label: 'A4 (8.27 × 11.69, borderless)',
      w: 8.27, h: 11.69, borderless: true, kind: 'production',
      notes: 'International standard. Borderless supported.' },
    { id: 'legal',
      label: 'Legal (8.5 × 14, borderless)',
      w: 8.5, h: 14, borderless: true, kind: 'production',
      notes: 'Long sheet. Borderless. Good for vertical layouts.' },
    { id: '11x14',
      label: '11 × 14 (borderless, ET-8550 only)',
      w: 11, h: 14, borderless: true, kind: 'production', et8550_only: true,
      notes: 'ET-8550 only. Borderless.' },
    { id: '11x17',
      label: '11 × 17 (borderless, 2-up trim)',
      w: 11, h: 17, borderless: true, kind: 'production', et8550_only: true,
      notes: 'ET-8550 only, borderless. Fits two 8×8 stacked, then trim.' },
    { id: 'a3',
      label: 'A3 (11.69 × 16.54, borderless)',
      w: 11.69, h: 16.54, borderless: true, kind: 'production', et8550_only: true,
      notes: 'ET-8550 only. Borderless.' },
    { id: 'a3plus',
      label: 'A3+ (13 × 19, borderless, 4-up trim)',
      w: 13, h: 19, borderless: true, kind: 'production', et8550_only: true,
      notes: 'ET-8550 max. Borderless. Fits 4× 8×8 in 2×2.' }
  ];

  // Compute print area + margins for art sheets
  SHEETS.forEach(s => {
    if (s.kind !== 'art') return;
    s.printW = s.gridCols * TAB_INCH;
    s.printH = s.gridRows * TAB_INCH;
    s.totalTabs = s.gridCols * s.gridRows;
    s.marginX = (s.w - s.printW) / 2;
    if (s.align === 'top') {
      s.marginTop = TAB_INCH;
      s.marginBottom = s.h - s.printH - s.marginTop;
    } else {
      s.marginTop = s.marginBottom = (s.h - s.printH) / 2;
    }
  });

  // Production sheet layout: how many 8×8 art units fit?
  function layoutFor(sheet, opts = {}) {
    if (sheet.kind === 'art') {
      // The whole sheet IS the art — 1 cell = the print area
      return {
        sheet, cols: 1, rows: 1, count: 1,
        cells: [{ x: sheet.marginX, y: sheet.marginTop, w: sheet.printW, h: sheet.printH }]
      };
    }
    const bleed = opts.bleed != null ? opts.bleed : 0.125;
    const artW = opts.artW || 8;
    const artH = opts.artH || 8;
    const usableW = sheet.borderless ? sheet.w : sheet.w - 0.5;
    const usableH = sheet.borderless ? sheet.h : sheet.h - 0.5;
    const candidates = [];
    for (let c = 1; c <= 4; c++) for (let r = 1; r <= 4; r++) {
      if (c * artW <= usableW + 1e-6 && r * artH <= usableH + 1e-6) candidates.push({ cols: c, rows: r, count: c * r });
    }
    candidates.sort((a, b) => b.count - a.count);
    const best = candidates[0] || { cols: 1, rows: 1, count: 1 };
    const totalW = best.cols * artW, totalH = best.rows * artH;
    const xOff = (sheet.w - totalW) / 2, yOff = (sheet.h - totalH) / 2;
    const cells = [];
    for (let r = 0; r < best.rows; r++) for (let c = 0; c < best.cols; c++) {
      cells.push({
        x: xOff + c * artW, y: yOff + r * artH, w: artW, h: artH,
        bleedX: xOff + c * artW - bleed, bleedY: yOff + r * artH - bleed,
        bleedW: artW + bleed * 2, bleedH: artH + bleed * 2
      });
    }
    return { sheet, cols: best.cols, rows: best.rows, count: best.count, cells, bleed };
  }

  function getById(id) { return SHEETS.find(s => s.id === id); }
  function defaultSheet() { return SHEETS.find(s => s.isDefault) || SHEETS[0]; }

  window.PaperSizes = { SHEETS, TAB_INCH, getById, defaultSheet, layoutFor };
})();
