// Test pattern generators for blotter art calibration prints
// Each function takes a canvas context and a size, draws to it.

(function() {
  'use strict';

  const TABS = 30;

  function bg(ctx, size) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
  }

  function regMark(ctx, x, y, sz, color = '#000') {
    // Crosshair registration mark
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(0.5, sz * 0.05);
    ctx.beginPath();
    ctx.arc(x, y, sz * 0.4, 0, Math.PI * 2);
    ctx.moveTo(x - sz * 0.6, y); ctx.lineTo(x + sz * 0.6, y);
    ctx.moveTo(x, y - sz * 0.6); ctx.lineTo(x, y + sz * 0.6);
    ctx.stroke();
  }

  // ---- Alignment: 30x30 grid + registration marks at corners + center ----
  function drawAlignment(ctx, size) {
    bg(ctx, size);
    const cell = size / TABS;

    // Light grid
    ctx.strokeStyle = '#000';
    ctx.lineWidth = Math.max(0.4, size * 0.0008);
    for (let i = 0; i <= TABS; i++) {
      ctx.beginPath();
      ctx.moveTo(i * cell, 0); ctx.lineTo(i * cell, size); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * cell); ctx.lineTo(size, i * cell); ctx.stroke();
    }

    // Heavier lines every 5 tabs
    ctx.lineWidth = Math.max(1, size * 0.002);
    for (let i = 0; i <= TABS; i += 5) {
      ctx.beginPath();
      ctx.moveTo(i * cell, 0); ctx.lineTo(i * cell, size); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * cell); ctx.lineTo(size, i * cell); ctx.stroke();
    }

    // Registration crosshairs at 4 corners (inside tab 1) and center
    const m = cell * 0.5; // half a tab in
    regMark(ctx, m, m, cell * 0.7);
    regMark(ctx, size - m, m, cell * 0.7);
    regMark(ctx, m, size - m, cell * 0.7);
    regMark(ctx, size - m, size - m, cell * 0.7);
    regMark(ctx, size / 2, size / 2, cell * 1.2);

    // Tab numbering — A1, A30, AA1, AA30 corners
    ctx.fillStyle = '#000';
    ctx.font = `${size * 0.018}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // numbers along top edge every 5
    for (let i = 0; i <= TABS; i += 5) {
      if (i > 0 && i < TABS) {
        ctx.fillText(String(i), i * cell, cell * 0.3);
        ctx.fillText(String(i), i * cell, size - cell * 0.3);
      }
    }
    // letters (A=0... AD=29) along left edge — keeping it simple with numbers
    for (let i = 0; i <= TABS; i += 5) {
      if (i > 0 && i < TABS) {
        ctx.fillText(String(i), cell * 0.3, i * cell);
        ctx.fillText(String(i), size - cell * 0.3, i * cell);
      }
    }

    // Title
    ctx.font = `${size * 0.03}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('Alignment Test — 30×30 grid', size / 2, size - cell * 0.15);
  }

  // ---- Density swatches: CMYK + RGB at 25/50/75/100 ----
  function drawDensity(ctx, size) {
    bg(ctx, size);
    const colors = [
      { name: 'C', rgb: [0, 200, 230] },
      { name: 'M', rgb: [232, 56, 188] },
      { name: 'Y', rgb: [255, 230, 0] },
      { name: 'K', rgb: [0, 0, 0] },
      { name: 'R', rgb: [220, 30, 30] },
      { name: 'G', rgb: [30, 180, 60] },
      { name: 'B', rgb: [40, 70, 220] }
    ];
    const levels = [25, 50, 75, 100];
    const margin = size * 0.08;
    const usableW = size - margin * 2;
    const usableH = size - margin * 2;
    const colW = usableW / levels.length;
    const rowH = usableH / colors.length;

    // headers
    ctx.fillStyle = '#000';
    ctx.font = `${size * 0.025}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < levels.length; i++) {
      ctx.fillText(`${levels[i]}%`, margin + colW * (i + 0.5), margin * 0.5);
    }
    ctx.textAlign = 'right';
    for (let r = 0; r < colors.length; r++) {
      ctx.fillText(colors[r].name, margin * 0.85, margin + rowH * (r + 0.5));
    }

    // swatches
    for (let r = 0; r < colors.length; r++) {
      for (let c = 0; c < levels.length; c++) {
        const [R, G, B] = colors[r].rgb;
        const a = levels[c] / 100;
        // Composite onto white to simulate ink density
        const cR = Math.round(255 - (255 - R) * a);
        const cG = Math.round(255 - (255 - G) * a);
        const cB = Math.round(255 - (255 - B) * a);
        ctx.fillStyle = `rgb(${cR},${cG},${cB})`;
        ctx.fillRect(margin + colW * c + 4, margin + rowH * r + 4, colW - 8, rowH - 8);
      }
    }

    // title
    ctx.fillStyle = '#000';
    ctx.font = `${size * 0.025}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('Ink density swatches — find sweet spot before pooling', size / 2, size - margin * 0.4);
  }

  // ---- Line weight test ----
  function drawLines(ctx, size) {
    bg(ctx, size);
    const margin = size * 0.06;
    const weights = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4]; // points
    const dpi = size / 7.5; // we're rendering at "size" px for 7.5"
    const ptToPx = dpi / 72;

    ctx.strokeStyle = '#000';
    ctx.fillStyle = '#000';
    ctx.font = `${size * 0.02}px sans-serif`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    // Three sections: horizontal, vertical, diagonal
    const sectionH = (size - margin * 2) / 3;

    // Horizontal lines
    weights.forEach((w, i) => {
      const y = margin + (sectionH / weights.length) * (i + 0.5);
      ctx.lineWidth = w * ptToPx;
      ctx.beginPath();
      ctx.moveTo(margin * 1.5, y); ctx.lineTo(size - margin, y);
      ctx.stroke();
      ctx.fillText(`${w}pt`, margin * 1.4, y);
    });

    // Vertical lines
    const verticalY = margin + sectionH;
    weights.forEach((w, i) => {
      const x = margin * 1.5 + ((size - margin * 2.5) / weights.length) * (i + 0.5);
      ctx.lineWidth = w * ptToPx;
      ctx.beginPath();
      ctx.moveTo(x, verticalY + 10); ctx.lineTo(x, verticalY + sectionH - 30);
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(`${w}pt`, x, verticalY + sectionH - 22);
    });

    // Diagonal lines (45°)
    const diagY = margin + sectionH * 2;
    weights.forEach((w, i) => {
      const x0 = margin * 1.5 + ((size - margin * 2.5) / weights.length) * i;
      ctx.lineWidth = w * ptToPx;
      ctx.beginPath();
      ctx.moveTo(x0 + 5, diagY + 10);
      ctx.lineTo(x0 + (size - margin * 2.5) / weights.length - 5, diagY + sectionH - 25);
      ctx.stroke();
    });

    // Title
    ctx.fillStyle = '#000';
    ctx.font = `${size * 0.025}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('Line weight test — note where lines disappear or fill in', size / 2, size - margin * 0.3);
  }

  // ---- Text legibility ----
  function drawText(ctx, size) {
    bg(ctx, size);
    const margin = size * 0.06;
    const dpi = size / 7.5;
    const ptToPx = dpi / 72;

    const sizes = [4, 5, 6, 7, 8, 9, 10, 12, 14, 18];
    const sample = 'PURE the quick brown fox 25 YES 1234567890';

    ctx.fillStyle = '#000';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    let y = margin;
    sizes.forEach(pt => {
      const fs = pt * ptToPx;
      // Regular
      ctx.font = `400 ${fs}px sans-serif`;
      ctx.fillText(`${pt}pt regular   ${sample}`, margin, y);
      y += fs * 1.4;
      // Bold
      ctx.font = `700 ${fs}px sans-serif`;
      ctx.fillText(`${pt}pt bold      ${sample}`, margin, y);
      y += fs * 1.6;
    });

    // Title
    ctx.font = `${size * 0.022}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('Text legibility — find your minimum readable size', size / 2, size - margin * 0.3);
  }

  // ---- Edge bleed: hard color blocks at perforation lines ----
  function drawBleed(ctx, size) {
    bg(ctx, size);
    const cell = size / TABS;

    // Checkerboard of saturated colors at every other tab
    const colors = ['#dc2626', '#16a34a', '#2563eb', '#000000', '#facc15', '#a855f7'];
    for (let i = 0; i < TABS; i++) {
      for (let j = 0; j < TABS; j++) {
        if ((i + j) % 2 === 0) {
          const c = colors[(Math.floor(i / 5) + Math.floor(j / 5)) % colors.length];
          ctx.fillStyle = c;
          ctx.fillRect(i * cell, j * cell, cell, cell);
        }
      }
    }

    // Reference grid in white
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(0.5, size * 0.001);
    for (let i = 0; i <= TABS; i++) {
      ctx.beginPath();
      ctx.moveTo(i * cell, 0); ctx.lineTo(i * cell, size); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * cell); ctx.lineTo(size, i * cell); ctx.stroke();
    }

    // Title — black box on white background to ensure visibility
    const titleH = size * 0.04;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, size - titleH * 1.5, size, titleH * 1.5);
    ctx.fillStyle = '#000';
    ctx.font = `${size * 0.025}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Edge bleed test — measure ink creep across perf lines', size / 2, size - titleH * 0.7);
  }

  // ---- Full diagnostic: 9-up panels combining everything ----
  function drawFull(ctx, size) {
    bg(ctx, size);
    const panelSize = size / 3;
    const tasks = [
      { fn: drawAlignmentMini, label: 'Alignment' },
      { fn: drawDensityMini, label: 'Density' },
      { fn: drawLinesMini, label: 'Lines' },
      { fn: drawTextMini, label: 'Text' },
      { fn: drawBleedMini, label: 'Bleed' },
      { fn: drawGradientMini, label: 'Gradient' },
      { fn: drawDotPatternMini, label: 'Dot pattern' },
      { fn: drawColorWheelMini, label: 'Color wheel' },
      { fn: drawNeutralRamp, label: 'Gray ramp' }
    ];
    tasks.forEach((t, idx) => {
      const col = idx % 3, row = Math.floor(idx / 3);
      const x = col * panelSize, y = row * panelSize;
      // Panel background
      ctx.save();
      ctx.translate(x, y);
      ctx.beginPath();
      ctx.rect(2, 2, panelSize - 4, panelSize - 4);
      ctx.clip();
      t.fn(ctx, panelSize, panelSize);
      ctx.restore();
      // Border
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, panelSize - 1, panelSize - 1);
      // Label
      ctx.fillStyle = '#000';
      ctx.font = `${panelSize * 0.05}px sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(t.label, x + 6, y + 4);
    });
  }

  // Mini versions for the 9-up
  function drawAlignmentMini(ctx, w, h) {
    const cell = w / 10;
    ctx.strokeStyle = '#000'; ctx.lineWidth = 0.5;
    for (let i = 0; i <= 10; i++) {
      ctx.beginPath(); ctx.moveTo(i * cell, 0); ctx.lineTo(i * cell, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i * cell); ctx.lineTo(w, i * cell); ctx.stroke();
    }
    regMark(ctx, w * 0.5, h * 0.5, cell * 0.6);
  }
  function drawDensityMini(ctx, w, h) {
    const colors = ['#000', '#dc2626', '#16a34a', '#2563eb'];
    const levels = [0.25, 0.5, 0.75, 1];
    const cw = w / levels.length, rh = (h - 20) / colors.length;
    for (let r = 0; r < colors.length; r++) {
      for (let c = 0; c < levels.length; c++) {
        ctx.fillStyle = colors[r];
        ctx.globalAlpha = levels[c];
        ctx.fillRect(c * cw + 2, 16 + r * rh + 2, cw - 4, rh - 4);
      }
    }
    ctx.globalAlpha = 1;
  }
  function drawLinesMini(ctx, w, h) {
    const weights = [0.5, 1, 1.5, 2, 3];
    const dpi = w / 2.5;
    weights.forEach((wt, i) => {
      const y = 20 + (h - 30) / weights.length * (i + 0.5);
      ctx.lineWidth = wt * dpi / 72;
      ctx.strokeStyle = '#000';
      ctx.beginPath();
      ctx.moveTo(8, y); ctx.lineTo(w - 8, y);
      ctx.stroke();
    });
  }
  function drawTextMini(ctx, w, h) {
    const sizes = [6, 8, 10, 12];
    const dpi = w / 2.5;
    let y = 22;
    sizes.forEach(pt => {
      ctx.fillStyle = '#000';
      ctx.font = `${pt * dpi / 72}px sans-serif`;
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.fillText(`${pt}pt PURE 25`, 6, y);
      y += pt * dpi / 72 * 1.4;
    });
  }
  function drawBleedMini(ctx, w, h) {
    const cell = w / 10;
    const colors = ['#dc2626', '#16a34a', '#2563eb', '#facc15'];
    for (let i = 0; i < 10; i++) {
      for (let j = 0; j < 10; j++) {
        if ((i + j) % 2 === 0) {
          ctx.fillStyle = colors[(i + j) % colors.length];
          ctx.fillRect(i * cell, 18 + j * cell * 0.85, cell, cell * 0.85);
        }
      }
    }
  }
  function drawGradientMini(ctx, w, h) {
    // CMY blend strips
    const stripeH = (h - 20) / 3;
    const gradients = [
      ['#ffffff', '#00bcd4'],
      ['#ffffff', '#e91e63'],
      ['#ffffff', '#ffeb3b']
    ];
    gradients.forEach((cs, i) => {
      const g = ctx.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, cs[0]);
      g.addColorStop(1, cs[1]);
      ctx.fillStyle = g;
      ctx.fillRect(0, 20 + i * stripeH, w, stripeH);
    });
  }
  function drawDotPatternMini(ctx, w, h) {
    const grid = 8;
    const cell = w / grid;
    for (let i = 0; i < grid; i++) {
      for (let j = 0; j < grid; j++) {
        const r = (cell * 0.5) * ((i + j) / (grid * 2 - 2));
        ctx.fillStyle = '#000';
        ctx.beginPath();
        ctx.arc(i * cell + cell/2, 20 + j * cell * 0.85 + cell/2, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  function drawColorWheelMini(ctx, w, h) {
    const cx = w / 2, cy = 20 + (h - 20) / 2;
    const r = Math.min(w, h - 20) / 2 - 8;
    const segments = 12;
    for (let i = 0; i < segments; i++) {
      const hue = (i / segments) * 360;
      ctx.fillStyle = `hsl(${hue}, 80%, 50%)`;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, (i / segments) * Math.PI * 2, ((i + 1) / segments) * Math.PI * 2);
      ctx.closePath();
      ctx.fill();
    }
  }
  function drawNeutralRamp(ctx, w, h) {
    const steps = 16;
    const sw = w / steps;
    for (let i = 0; i < steps; i++) {
      const v = Math.round(255 * (i / (steps - 1)));
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(i * sw, 20, sw, h - 20);
    }
  }

  // Export
  window.TestPatterns = {
    alignment: drawAlignment,
    density: drawDensity,
    lines: drawLines,
    text: drawText,
    bleed: drawBleed,
    full: drawFull
  };
})();
