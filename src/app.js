// Blotter Art Studio v1.5 — main renderer
// Dynamic canvas dimensions per active sheet. Crop tool aspect-locked to print
// area. Tab grids declared per sheet (8x8=30x30, A6=25x32, A7=25x36, A9=20x45).
(function () {
  'use strict';

  const STAGE_MAX = 540;
  const DPI = 300;

  const state = {
    mode: 'single',
    multitileGrid: '3x3',
    multitileSelection: [],
    overlayGrid: true,
    overlaySafe: false,
    frameFill: 'color',
    frameColor: '#ffffff',
    sat: 15,
    proof: 'off',
    paperSize: '8x8',
    cropTool: { active: false, rect: null, dragging: null },
    perItemCrops: {},
    textLayers: [],
    selectedTextId: null,
    nextTextId: 1,
    wizardStep: 0,
    iccProfiles: [],
    batch: { outputFolder: null, running: false, cancelRequested: false }
  };

  const $ = (id) => document.getElementById(id);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function toast(msg, ms = 2200) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    setTimeout(() => t.classList.remove('show'), ms);
  }

  const artCanvas = $('art-canvas');
  const overlayCanvas = $('overlay-canvas');
  const textCanvas = $('text-canvas');
  const cropCanvas = $('crop-canvas');
  const artCtx = artCanvas.getContext('2d');
  const overlayCtx = overlayCanvas.getContext('2d');
  const textCtx = textCanvas.getContext('2d');
  const cropCtx = cropCanvas.getContext('2d');

  // ===== Active sheet helpers =====
  function activeSheet() {
    return window.PaperSizes.getById(state.paperSize) || window.PaperSizes.defaultSheet();
  }
  function stageDims() {
    const s = activeSheet();
    // Stage represents the print area (the actual art zone)
    const w = s.printW || s.w, h = s.printH || s.h;
    const aspect = w / h;
    let stageW, stageH;
    if (aspect >= 1) { stageW = STAGE_MAX; stageH = Math.round(STAGE_MAX / aspect); }
    else { stageH = STAGE_MAX; stageW = Math.round(STAGE_MAX * aspect); }
    return { w: stageW, h: stageH, aspect, sheet: s, printW: w, printH: h };
  }
  function applyStageDims() {
    const { w, h } = stageDims();
    [artCanvas, overlayCanvas, textCanvas, cropCanvas].forEach(c => {
      c.width = w; c.height = h;
      c.style.width = w + 'px'; c.style.height = h + 'px';
    });
    const stage = $('stage');
    stage.style.width = w + 'px';
    stage.style.height = h + 'px';
  }
  function tabGrid() {
    const s = activeSheet();
    if (s.kind === 'art') return { cols: s.gridCols, rows: s.gridRows };
    return { cols: 30, rows: 30 }; // production sheets fall back
  }

  // ===== Drawing =====
  function bgColor() { return state.frameColor; }

  function computeDrawRect(img, stageW, stageH) {
    if (!img) return null;
    const sel = window.Library.selected();
    const crop = sel && state.perItemCrops[sel.id];
    let sx, sy, sw, sh;
    if (crop) { sx = crop.x; sy = crop.y; sw = crop.w; sh = crop.h; }
    else { sx = 0; sy = 0; sw = img.width; sh = img.height; }
    const ratio = Math.min(stageW / sw, stageH / sh);
    const dw = sw * ratio, dh = sh * ratio;
    return { sx, sy, sw, sh, dx: (stageW - dw) / 2, dy: (stageH - dh) / 2, dw, dh };
  }

  function fillFrameAround(ctx, w, h, rect, img) {
    if (!img || !rect) {
      ctx.fillStyle = bgColor(); ctx.fillRect(0, 0, w, h); return;
    }
    const { sx, sy, sw, sh, dx, dy, dw, dh } = rect;
    ctx.fillStyle = bgColor(); ctx.fillRect(0, 0, w, h);
    if (state.frameFill === 'color') return;
    if (state.frameFill === 'mirror') {
      if (dy > 0) { ctx.save(); ctx.translate(dx, dy); ctx.scale(1, -1); ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh); ctx.restore(); }
      if (dy + dh < h) { ctx.save(); ctx.translate(dx, dy + dh + dh); ctx.scale(1, -1); ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh); ctx.restore(); }
      if (dx > 0) { ctx.save(); ctx.translate(dx, dy); ctx.scale(-1, 1); ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh); ctx.restore(); }
      if (dx + dw < w) { ctx.save(); ctx.translate(dx + dw + dw, dy); ctx.scale(-1, 1); ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh); ctx.restore(); }
    } else if (state.frameFill === 'extend') {
      if (dy > 0) ctx.drawImage(img, sx, sy, sw, 1, dx, 0, dw, dy);
      if (dy + dh < h) ctx.drawImage(img, sx, sy + sh - 1, sw, 1, dx, dy + dh, dw, h - (dy + dh));
      if (dx > 0) ctx.drawImage(img, sx, sy, 1, sh, 0, dy, dx, dh);
      if (dx + dw < w) ctx.drawImage(img, sx + sw - 1, sy, 1, sh, dx + dw, dy, w - (dx + dw), dh);
    } else if (state.frameFill === 'blur') {
      ctx.save(); ctx.filter = 'blur(20px) saturate(180%)';
      ctx.drawImage(img, sx, sy, sw, sh, -10, -10, w + 20, h + 20);
      ctx.restore();
    }
  }

  function drawSingleArt(ctx, w, h, img, applyFrame = true) {
    const rect = computeDrawRect(img, w, h);
    if (!img || !rect) {
      ctx.fillStyle = bgColor(); ctx.fillRect(0, 0, w, h);
      drawPlaceholder(ctx, w, h);
      return;
    }
    if (applyFrame) fillFrameAround(ctx, w, h, rect, img);
    if (state.sat > 0) ctx.filter = `saturate(${100 + state.sat}%)`;
    ctx.drawImage(img, rect.sx, rect.sy, rect.sw, rect.sh, rect.dx, rect.dy, rect.dw, rect.dh);
    ctx.filter = 'none';
  }

  function drawPlaceholder(ctx, w, h) {
    const grid = tabGrid();
    const cellW = w / grid.cols, cellH = h / grid.rows;
    for (let i = 0; i < grid.cols; i++) for (let j = 0; j < grid.rows; j++) {
      if ((i + j) % 7 === 0) {
        ctx.fillStyle = '#534ab7';
        ctx.beginPath();
        ctx.arc(i * cellW + cellW/2, j * cellH + cellH/2, Math.min(cellW, cellH) * 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#3c3489';
    ctx.font = `500 ${Math.min(w, h) * 0.05}px sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('upload art to begin', w / 2, h / 2);
  }

  function drawArt(ctx, w, h) {
    const sel = window.Library.selected();
    ctx.save();
    if (state.mode === 'single' || !sel) {
      drawSingleArt(ctx, w, h, sel ? sel.image : null);
    } else if (state.mode === 'repeat3' || state.mode === 'repeat6') {
      ctx.fillStyle = bgColor(); ctx.fillRect(0, 0, w, h);
      const div = state.mode === 'repeat3' ? 3 : 6;
      const cellW = w / div, cellH = h / div;
      const tmp = document.createElement('canvas');
      tmp.width = cellW; tmp.height = cellH;
      drawSingleArt(tmp.getContext('2d'), cellW, cellH, sel.image, false);
      for (let i = 0; i < div; i++) for (let j = 0; j < div; j++) ctx.drawImage(tmp, i * cellW, j * cellH);
    } else if (state.mode === 'multitile') {
      ctx.fillStyle = bgColor(); ctx.fillRect(0, 0, w, h);
      const [cols, rows] = state.multitileGrid.split('x').map(Number);
      const cellW = w / cols, cellH = h / rows;
      const ids = state.multitileSelection.length ? state.multitileSelection : window.Library.all().map(i => i.id);
      if (!ids.length) { drawPlaceholder(ctx, w, h); }
      else {
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
          const item = window.Library.get(ids[(r * cols + c) % ids.length]);
          if (!item) continue;
          const tmp = document.createElement('canvas');
          tmp.width = cellW; tmp.height = cellH;
          const tctx = tmp.getContext('2d');
          const ratio = Math.min(cellW / item.image.width, cellH / item.image.height);
          const dw = item.image.width * ratio, dh = item.image.height * ratio;
          tctx.fillStyle = bgColor(); tctx.fillRect(0, 0, cellW, cellH);
          if (state.sat > 0) tctx.filter = `saturate(${100 + state.sat}%)`;
          tctx.drawImage(item.image, (cellW - dw) / 2, (cellH - dh) / 2, dw, dh);
          ctx.drawImage(tmp, c * cellW, r * cellH);
        }
      }
    }
    ctx.restore();
  }

  function applySoftProof(ctx, w, h) {
    if (state.proof === 'off' || !window.SoftProof) return;
    try {
      const imgData = ctx.getImageData(0, 0, w, h);
      const result = state.proof === 'warn'
        ? window.SoftProof.gamutWarningImageData(imgData)
        : window.SoftProof.softProofImageData(imgData);
      ctx.putImageData(result, 0, 0);
    } catch (_) {}
  }

  function drawOverlays() {
    const { w, h } = stageDims();
    overlayCtx.clearRect(0, 0, w, h);
    const grid = tabGrid();
    if (state.overlayGrid) {
      const cellW = w / grid.cols, cellH = h / grid.rows;
      overlayCtx.strokeStyle = 'rgba(0,0,0,0.18)';
      overlayCtx.lineWidth = 0.5;
      for (let i = 0; i <= grid.cols; i++) {
        overlayCtx.beginPath();
        overlayCtx.moveTo(i * cellW, 0); overlayCtx.lineTo(i * cellW, h); overlayCtx.stroke();
      }
      for (let j = 0; j <= grid.rows; j++) {
        overlayCtx.beginPath();
        overlayCtx.moveTo(0, j * cellH); overlayCtx.lineTo(w, j * cellH); overlayCtx.stroke();
      }
    }
    if (state.overlaySafe) {
      const cellW = w / grid.cols, cellH = h / grid.rows;
      const mx = cellW * 0.05, my = cellH * 0.05;
      overlayCtx.strokeStyle = 'rgba(232, 56, 188, 0.4)';
      overlayCtx.lineWidth = 0.5;
      overlayCtx.setLineDash([2, 2]);
      for (let i = 0; i < grid.cols; i++) for (let j = 0; j < grid.rows; j++) {
        overlayCtx.strokeRect(i * cellW + mx, j * cellH + my, cellW - mx * 2, cellH - my * 2);
      }
      overlayCtx.setLineDash([]);
    }
  }

  function drawTextLayers(ctx, w, h) {
    ctx.clearRect(0, 0, w, h);
    const refMin = Math.min(w, h);
    state.textLayers.forEach(t => {
      ctx.save();
      ctx.translate(t.x * w, t.y * h);
      ctx.rotate(t.rotation * Math.PI / 180);
      ctx.globalAlpha = t.opacity / 100;
      // Scale text size by stage min-edge (so fonts look consistent across aspect ratios)
      const scale = refMin / STAGE_MAX;
      ctx.font = `${t.size * scale}px "${t.font}", sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const lines = (t.text || '').split('\n');
      const lh = t.size * 1.2 * scale;
      const totalH = lh * lines.length;
      if (t.strokeWidth > 0) {
        ctx.strokeStyle = t.strokeColor;
        ctx.lineWidth = t.strokeWidth * scale;
        ctx.lineJoin = 'round';
        lines.forEach((line, i) => ctx.strokeText(line, 0, -totalH / 2 + lh * (i + 0.5)));
      }
      ctx.fillStyle = t.color;
      lines.forEach((line, i) => ctx.fillText(line, 0, -totalH / 2 + lh * (i + 0.5)));
      if (t.id === state.selectedTextId) {
        ctx.strokeStyle = '#534ab7'; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
        const widest = Math.max(...lines.map(l => ctx.measureText(l).width));
        ctx.strokeRect(-widest / 2 - 4, -totalH / 2 - 4, widest + 8, totalH + 8);
        ctx.setLineDash([]);
      }
      ctx.restore();
    });
  }

  function render() {
    const { w, h } = stageDims();
    drawArt(artCtx, w, h);
    applySoftProof(artCtx, w, h);
    drawOverlays();
    drawTextLayers(textCtx, w, h);
  }

  // ===== Library UI =====
  function renderLibrary() {
    const grid = $('lib-grid');
    const items = window.Library.all();
    $('lib-count').textContent = items.length;
    if ($('batch-lib-count')) $('batch-lib-count').textContent = items.length;
    if (!items.length) {
      grid.innerHTML = '<div class="library-empty">No images yet</div>';
      $('multitile-card').style.display = 'none';
      return;
    }
    const sel = window.Library.selected();
    grid.innerHTML = items.map(item => `
      <div class="library-thumb ${sel && sel.id === item.id ? 'selected' : ''}" data-id="${item.id}" title="${item.name} (${item.image.naturalWidth}×${item.image.naturalHeight})">
        <img src="${item.thumb}" alt="${item.name}" />
        <div class="actions"><button class="remove" data-id="${item.id}" title="Remove">×</button></div>
        <div class="name">${item.name}</div>
      </div>
    `).join('');
    grid.querySelectorAll('.library-thumb').forEach(el => {
      el.addEventListener('click', e => {
        if (e.target.classList.contains('remove')) {
          window.Library.remove(el.dataset.id);
          delete state.perItemCrops[el.dataset.id];
          state.multitileSelection = state.multitileSelection.filter(id => id !== el.dataset.id);
          return;
        }
        window.Library.select(el.dataset.id);
      });
    });
    $('multitile-card').style.display = state.mode === 'multitile' ? '' : 'none';
    if (state.mode === 'multitile') renderMultitilePicker();
    updateBatchUi();
  }

  function renderMultitilePicker() {
    const grid = $('multitile-grid');
    const items = window.Library.all();
    grid.innerHTML = items.map(item => {
      const idx = state.multitileSelection.indexOf(item.id);
      return `
        <div class="multitile-thumb ${idx >= 0 ? 'selected' : ''}" data-id="${item.id}">
          <img src="${item.thumb}" />
          ${idx >= 0 ? `<div class="order">${idx + 1}</div>` : ''}
        </div>
      `;
    }).join('');
    grid.querySelectorAll('.multitile-thumb').forEach(el => {
      el.addEventListener('click', () => {
        const id = el.dataset.id;
        const idx = state.multitileSelection.indexOf(id);
        if (idx >= 0) state.multitileSelection.splice(idx, 1);
        else state.multitileSelection.push(id);
        $('multitile-count').textContent = state.multitileSelection.length;
        renderMultitilePicker();
        render();
      });
    });
    $('multitile-count').textContent = state.multitileSelection.length;
  }

  // ===== Crop tool — aspect-locked to print area =====
  function startCrop() {
    state.cropTool.active = true;
    cropCanvas.style.display = 'block';
    $('crop-controls').style.display = 'flex';
    $('crop-controls').style.gap = '8px';
    const { w, h } = stageDims();
    // Initialize to 80% of stage, in stage aspect
    const m = Math.min(w, h) * 0.1;
    state.cropTool.rect = { x: m, y: m, w: w - m * 2, h: h - m * 2 };
    drawCropOverlay();
    setActiveTool('crop');
  }

  function endCrop(commit) {
    if (commit && state.cropTool.rect) {
      const sel = window.Library.selected();
      if (sel) {
        const { w: stageW, h: stageH } = stageDims();
        const r = computeDrawRect(sel.image, stageW, stageH);
        if (r) {
          // Map stage-space crop to image-space
          const scaleX = r.sw / r.dw;
          const scaleY = r.sh / r.dh;
          let imgX = r.sx + (state.cropTool.rect.x - r.dx) * scaleX;
          let imgY = r.sy + (state.cropTool.rect.y - r.dy) * scaleY;
          let imgW = state.cropTool.rect.w * scaleX;
          let imgH = state.cropTool.rect.h * scaleY;
          imgX = Math.max(0, Math.min(imgX, sel.image.width));
          imgY = Math.max(0, Math.min(imgY, sel.image.height));
          imgW = Math.min(imgW, sel.image.width - imgX);
          imgH = Math.min(imgH, sel.image.height - imgY);
          state.perItemCrops[sel.id] = { x: imgX, y: imgY, w: imgW, h: imgH };
        }
      }
      toast('Crop applied');
    }
    state.cropTool.active = false;
    state.cropTool.rect = null;
    state.cropTool.dragging = null;
    cropCanvas.style.display = 'none';
    $('crop-controls').style.display = 'none';
    setActiveTool('select');
    render();
  }

  function resetCrop() {
    const sel = window.Library.selected();
    if (sel) delete state.perItemCrops[sel.id];
    endCrop(false);
    toast('Crop reset');
  }

  function drawCropOverlay() {
    const { w, h } = stageDims();
    cropCtx.clearRect(0, 0, w, h);
    if (!state.cropTool.rect) return;
    const r = state.cropTool.rect;
    cropCtx.fillStyle = 'rgba(0,0,0,0.5)';
    cropCtx.fillRect(0, 0, w, h);
    cropCtx.clearRect(r.x, r.y, r.w, r.h);
    cropCtx.strokeStyle = '#fff'; cropCtx.lineWidth = 2;
    cropCtx.strokeRect(r.x, r.y, r.w, r.h);
    cropCtx.strokeStyle = 'rgba(255,255,255,0.5)'; cropCtx.lineWidth = 0.5;
    for (let i = 1; i < 3; i++) {
      cropCtx.beginPath();
      cropCtx.moveTo(r.x + (r.w / 3) * i, r.y); cropCtx.lineTo(r.x + (r.w / 3) * i, r.y + r.h); cropCtx.stroke();
      cropCtx.beginPath();
      cropCtx.moveTo(r.x, r.y + (r.h / 3) * i); cropCtx.lineTo(r.x + r.w, r.y + (r.h / 3) * i); cropCtx.stroke();
    }
    const hs = 8;
    cropCtx.fillStyle = '#fff';
    [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]]
      .forEach(([x, y]) => cropCtx.fillRect(x - hs / 2, y - hs / 2, hs, hs));
  }

  // Aspect-locked resize: maintain stage aspect ratio (printW/printH)
  function cropMouseDown(e) {
    if (!state.cropTool.active) return;
    const rect = cropCanvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (cropCanvas.width / rect.width);
    const y = (e.clientY - rect.top) * (cropCanvas.height / rect.height);
    const r = state.cropTool.rect;
    const hs = 12;
    const corners = [
      { x: r.x, y: r.y, name: 'tl' },
      { x: r.x + r.w, y: r.y, name: 'tr' },
      { x: r.x, y: r.y + r.h, name: 'bl' },
      { x: r.x + r.w, y: r.y + r.h, name: 'br' }
    ];
    const corner = corners.find(c => Math.abs(c.x - x) < hs && Math.abs(c.y - y) < hs);
    if (corner) {
      state.cropTool.dragging = { kind: 'resize', corner: corner.name, startX: x, startY: y, startRect: { ...r } };
    } else if (x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) {
      state.cropTool.dragging = { kind: 'move', startX: x, startY: y, startRect: { ...r } };
    } else {
      // Start a new aspect-locked rect anchored at this point
      state.cropTool.dragging = { kind: 'new', startX: x, startY: y };
      state.cropTool.rect = { x, y, w: 0, h: 0 };
      drawCropOverlay();
    }
  }

  function cropMouseMove(e) {
    if (!state.cropTool.active || !state.cropTool.dragging) return;
    const rect = cropCanvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (cropCanvas.width / rect.width);
    const y = (e.clientY - rect.top) * (cropCanvas.height / rect.height);
    const d = state.cropTool.dragging;
    const r = state.cropTool.rect;
    const { aspect } = stageDims();
    const stageW = cropCanvas.width, stageH = cropCanvas.height;

    if (d.kind === 'move') {
      const dx = x - d.startX, dy = y - d.startY;
      r.x = Math.max(0, Math.min(stageW - r.w, d.startRect.x + dx));
      r.y = Math.max(0, Math.min(stageH - r.h, d.startRect.y + dy));
    } else if (d.kind === 'resize') {
      const sr = d.startRect;
      let newW, newH, newX = sr.x, newY = sr.y;
      // Use the larger of dx, dy (normalized to aspect) to drive resize
      if (d.corner === 'br') {
        const dx = x - sr.x;
        const dy = y - sr.y;
        // Pick the dimension that wins (preserves aspect)
        if (dx / aspect > dy) { newW = Math.max(20, dx); newH = newW / aspect; }
        else { newH = Math.max(20 / aspect, dy); newW = newH * aspect; }
      } else if (d.corner === 'tr') {
        const dx = x - sr.x;
        const dy = sr.y + sr.h - y;
        if (dx / aspect > dy) { newW = Math.max(20, dx); newH = newW / aspect; }
        else { newH = Math.max(20 / aspect, dy); newW = newH * aspect; }
        newY = sr.y + sr.h - newH;
      } else if (d.corner === 'bl') {
        const dx = sr.x + sr.w - x;
        const dy = y - sr.y;
        if (dx / aspect > dy) { newW = Math.max(20, dx); newH = newW / aspect; }
        else { newH = Math.max(20 / aspect, dy); newW = newH * aspect; }
        newX = sr.x + sr.w - newW;
      } else { // tl
        const dx = sr.x + sr.w - x;
        const dy = sr.y + sr.h - y;
        if (dx / aspect > dy) { newW = Math.max(20, dx); newH = newW / aspect; }
        else { newH = Math.max(20 / aspect, dy); newW = newH * aspect; }
        newX = sr.x + sr.w - newW;
        newY = sr.y + sr.h - newH;
      }
      // Clamp to stage
      newW = Math.min(newW, stageW - newX, (stageH - newY) * aspect);
      newH = newW / aspect;
      if (newX < 0) { newX = 0; }
      if (newY < 0) { newY = 0; }
      r.x = newX; r.y = newY; r.w = newW; r.h = newH;
    } else if (d.kind === 'new') {
      // Drag from anchor — figure out direction, then aspect-lock
      const dx = x - d.startX, dy = y - d.startY;
      const absDx = Math.abs(dx), absDy = Math.abs(dy);
      let w, h;
      if (absDx / aspect > absDy) { w = absDx; h = w / aspect; }
      else { h = absDy; w = h * aspect; }
      r.x = dx >= 0 ? d.startX : d.startX - w;
      r.y = dy >= 0 ? d.startY : d.startY - h;
      r.w = w; r.h = h;
    }
    drawCropOverlay();
  }

  function cropMouseUp() {
    if (state.cropTool.dragging?.kind !== 'text-move') state.cropTool.dragging = null;
  }

  // ===== Text tool =====
  function setActiveTool(t) {
    ['select', 'crop', 'text'].forEach(name => {
      const btn = $('tool-' + name);
      if (btn) btn.classList.toggle('active', name === t);
    });
  }

  function addTextLayer() {
    const layer = {
      id: state.nextTextId++,
      text: 'PURE',
      font: window.Fonts.getAll().find(f => f.scope !== 'system')?.family || 'sans-serif',
      size: 48, color: '#000000',
      strokeColor: '#ffffff', strokeWidth: 0,
      rotation: 0, opacity: 100,
      x: 0.5, y: 0.5
    };
    state.textLayers.push(layer);
    state.selectedTextId = layer.id;
    $('text-controls').style.display = '';
    renderTextControls();
    render();
  }

  function renderTextControls() {
    $('text-count').textContent = state.textLayers.length;
    const list = $('text-layer-list');
    list.innerHTML = state.textLayers.map(t => `
      <div class="text-layer-item ${t.id === state.selectedTextId ? 'selected' : ''}" data-id="${t.id}">
        <span class="preview" style="font-family: '${t.font}', sans-serif;">${t.text || '(empty)'}</span>
        <button data-act="delete" data-id="${t.id}" title="Delete">×</button>
      </div>
    `).join('');
    list.querySelectorAll('.text-layer-item').forEach(el => {
      el.addEventListener('click', e => {
        if (e.target.dataset.act === 'delete') {
          state.textLayers = state.textLayers.filter(t => t.id !== parseInt(e.target.dataset.id, 10));
          state.selectedTextId = state.textLayers.length ? state.textLayers[0].id : null;
          if (!state.textLayers.length) $('text-editor').style.display = 'none';
          renderTextControls(); render();
          return;
        }
        state.selectedTextId = parseInt(el.dataset.id, 10);
        renderTextControls(); loadTextEditor(); render();
      });
    });
    if (state.selectedTextId) loadTextEditor();
  }

  function loadTextEditor() {
    const t = state.textLayers.find(t => t.id === state.selectedTextId);
    if (!t) { $('text-editor').style.display = 'none'; return; }
    $('text-editor').style.display = '';
    $('text-content').value = t.text;
    $('text-font').value = t.font;
    $('text-size').value = t.size; $('text-size-val').textContent = t.size + ' px';
    $('text-color').value = t.color;
    $('text-stroke-color').value = t.strokeColor;
    $('text-stroke-width').value = t.strokeWidth;
    $('text-rotation').value = t.rotation; $('text-rot-val').textContent = t.rotation + '°';
    $('text-opacity').value = t.opacity; $('text-op-val').textContent = t.opacity + '%';
  }

  function updateSelectedText(patch) {
    const t = state.textLayers.find(t => t.id === state.selectedTextId);
    if (!t) return;
    Object.assign(t, patch);
    render();
  }

  function populateFontSelect() {
    const sel = $('text-font');
    if (!sel) return;
    const fonts = window.Fonts.getAll();
    const groups = { bundled: [], user: [], system: [] };
    fonts.forEach(f => groups[f.scope]?.push(f));
    sel.innerHTML = '';
    if (groups.bundled.length) {
      const og = document.createElement('optgroup'); og.label = 'Bundled';
      groups.bundled.forEach(f => { const o = document.createElement('option'); o.value = f.family; o.textContent = f.family; o.style.fontFamily = `'${f.family}', sans-serif`; og.appendChild(o); });
      sel.appendChild(og);
    }
    if (groups.user.length) {
      const og = document.createElement('optgroup'); og.label = 'Your fonts';
      groups.user.forEach(f => { const o = document.createElement('option'); o.value = f.family; o.textContent = f.family; o.style.fontFamily = `'${f.family}', sans-serif`; og.appendChild(o); });
      sel.appendChild(og);
    }
    const og = document.createElement('optgroup'); og.label = 'System';
    groups.system.forEach(f => { const o = document.createElement('option'); o.value = f.family; o.textContent = f.family; og.appendChild(o); });
    sel.appendChild(og);
  }

  function textMouseDown(e) {
    if (!$('tool-text').classList.contains('active')) return;
    const rect = textCanvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    const hit = [...state.textLayers].reverse().find(t => Math.abs(t.x - x) < 0.15 && Math.abs(t.y - y) < 0.1);
    if (hit) {
      state.selectedTextId = hit.id;
      state.cropTool.dragging = { kind: 'text-move', layerId: hit.id, startX: x, startY: y, origX: hit.x, origY: hit.y };
      renderTextControls(); render();
    }
  }
  function textMouseMove(e) {
    const d = state.cropTool.dragging;
    if (!d || d.kind !== 'text-move') return;
    const rect = textCanvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    const t = state.textLayers.find(t => t.id === d.layerId);
    if (t) {
      t.x = Math.max(0, Math.min(1, d.origX + (x - d.startX)));
      t.y = Math.max(0, Math.min(1, d.origY + (y - d.startY)));
      render();
    }
  }
  function textMouseUp() {
    if (state.cropTool.dragging?.kind === 'text-move') state.cropTool.dragging = null;
  }

  // ===== Paper picker =====
  function populatePaperSelect() {
    const sel = $('paper-size');
    sel.innerHTML = window.PaperSizes.SHEETS.map(s => `<option value="${s.id}" ${s.id === state.paperSize ? 'selected' : ''}>${s.label}</option>`).join('');
    updatePaperInfo();
  }
  function updatePaperInfo() {
    const sheet = window.PaperSizes.getById(state.paperSize);
    if (!sheet) return;
    let info = '';
    if (sheet.kind === 'art') {
      info = `<span class="pill ${sheet.totalTabs === 900 ? 'ok' : 'info'}">${sheet.gridCols}×${sheet.gridRows} = ${sheet.totalTabs} tabs</span> · ${sheet.printW}″×${sheet.printH}″ print area`;
      if (sheet.align === 'top') info += ' · <span class="pill warn">top-aligned</span>';
    } else {
      const layout = window.PaperSizes.layoutFor(sheet);
      info = `${sheet.borderless ? '<span class="pill ok">borderless</span>' : '<span class="pill warn">no borderless</span>'} · fits <strong>${layout.count}</strong> art${layout.count > 1 ? 's' : ''}${sheet.et8550_only ? ' · ET-8550 only' : ''}`;
    }
    $('paper-info').innerHTML = info;
  }

  // ===== Export =====
  function exportPNG() {
    const sel = window.Library.selected();
    if (!sel && state.mode !== 'multitile') { toast('Library is empty'); return; }
    const sheet = activeSheet();
    const printW = sheet.printW || sheet.w;
    const printH = sheet.printH || sheet.h;
    const exportW = Math.round(printW * DPI);
    const exportH = Math.round(printH * DPI);
    const c = document.createElement('canvas');
    c.width = exportW; c.height = exportH;
    drawArt(c.getContext('2d'), exportW, exportH);
    drawTextLayers(c.getContext('2d'), exportW, exportH);
    c.toBlob(blob => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const name = sel ? sel.name.replace(/\.[^.]+$/, '') : 'multi';
      a.href = url; a.download = `blotter-${name}-${sheet.id}-${DPI}dpi.png`;
      a.click();
      URL.revokeObjectURL(url);
      toast(`PNG exported (${exportW}×${exportH})`);
    }, 'image/png');
  }

  function exportSheetPDF() {
    if (!window.jspdf) { toast('PDF lib not loaded'); return; }
    const sheet = window.PaperSizes.getById(state.paperSize);
    if (!sheet) return;
    const layout = window.PaperSizes.layoutFor(sheet);
    const printW = sheet.printW || sheet.w;
    const printH = sheet.printH || sheet.h;
    const artExportW = Math.round(printW * DPI);
    const artExportH = Math.round(printH * DPI);
    const tmp = document.createElement('canvas');
    tmp.width = artExportW; tmp.height = artExportH;
    drawArt(tmp.getContext('2d'), artExportW, artExportH);
    drawTextLayers(tmp.getContext('2d'), artExportW, artExportH);
    const artDataUrl = tmp.toDataURL('image/png');

    const { jsPDF } = window.jspdf;
    const orient = sheet.h > sheet.w ? 'p' : 'l';
    const doc = new jsPDF({ unit: 'in', format: [sheet.w, sheet.h], orientation: orient });

    layout.cells.forEach(cell => {
      doc.addImage(artDataUrl, 'PNG', cell.x, cell.y, cell.w, cell.h);
      doc.setLineWidth(0.005);
      const m = 0.15;
      [[cell.x, cell.y, -1, -1], [cell.x + cell.w, cell.y, 1, -1],
       [cell.x, cell.y + cell.h, -1, 1], [cell.x + cell.w, cell.y + cell.h, 1, 1]].forEach(([px, py, xd, yd]) => {
        doc.line(px + xd * m, py, px + xd * 0.02, py);
        doc.line(px, py + yd * m, px, py + yd * 0.02);
      });
    });
    doc.setFontSize(7); doc.setTextColor(150);
    doc.text(`${sheet.label.split(' (')[0]} · ${layout.count}-up · trim along marks · BlotterStudio v1.5`, 0.2, sheet.h - 0.15);
    doc.save(`blotter-${sheet.id}-${layout.count}up.pdf`);
    toast(`PDF exported (${layout.count}-up on ${sheet.label.split(' ')[0]})`);
  }

  async function directPrint() {
    if (!window.app) { toast('Direct print only in desktop app'); return; }
    if (!window.Library.selected() && state.mode !== 'multitile') { toast('Library is empty'); return; }
    const sheet = activeSheet();
    const printW = sheet.printW || sheet.w, printH = sheet.printH || sheet.h;
    const exportW = Math.round(printW * DPI), exportH = Math.round(printH * DPI);
    const c = document.createElement('canvas');
    c.width = exportW; c.height = exportH;
    drawArt(c.getContext('2d'), exportW, exportH);
    drawTextLayers(c.getContext('2d'), exportW, exportH);
    const dataUrl = c.toDataURL('image/png');
    const printers = await window.app.listPrintDevices();
    if (!printers.length) { toast('No printers found'); return; }
    const target = printers.find(p => /ET-8550/i.test(p.name)) || printers.find(p => /epson/i.test(p.name)) || printers.find(p => p.isDefault) || printers[0];
    if (!confirm(`Send to "${target.name}"? Make sure your driver preset is set as the active default.`)) return;
    toast('Sending to printer…');
    const r = await window.app.printSilent({ dataUrl, printerName: target.name, copies: 1 });
    toast(r.ok ? 'Sent to printer' : 'Print failed: ' + (r.reason || 'unknown'));
  }

  function exportProfile() {
    const sheet = window.PaperSizes.getById(state.paperSize);
    const md = window.ExportProfile.buildMarkdown({ sheet });
    if (window.app && window.app.saveProfile) {
      const b64 = btoa(unescape(encodeURIComponent(md)));
      window.app.saveProfile({ defaultName: 'export-profile.md', mime: 'text/markdown', contentBase64: b64 }).then(r => {
        if (r.ok) toast('Profile saved');
        else if (!r.canceled) toast('Save failed');
      });
    } else {
      window.ExportProfile.downloadAs(md, 'export-profile.md');
      toast('Profile downloaded');
    }
  }

  // ===== Batch =====
  function updateBatchUi() {
    const count = window.Library.count();
    const summary = $('batch-settings-summary');
    if (summary) summary.textContent = `${state.mode} / sat +${state.sat}% / ${state.paperSize}`;
    const run = $('batch-run');
    if (run) run.disabled = !(count > 0 && state.batch.outputFolder && !state.batch.running);
    const display = $('batch-output-display');
    if (display) {
      display.textContent = state.batch.outputFolder || 'No folder selected';
      display.classList.toggle('muted', !state.batch.outputFolder);
    }
  }
  async function pickBatchOutput() {
    if (!window.app) return;
    const r = await window.app.chooseBatchFolder();
    if (r.ok) { state.batch.outputFolder = r.path; updateBatchUi(); }
  }
  async function runBatch() {
    if (!window.app) return;
    const items = window.Library.all();
    if (!items.length || !state.batch.outputFolder) return;
    state.batch.running = true; state.batch.cancelRequested = false;
    $('batch-run').disabled = true; $('batch-cancel').disabled = false;
    $('batch-progress-wrap').style.display = 'block';
    let done = 0, failed = 0;
    const sheet = activeSheet();
    const exportW = Math.round((sheet.printW || sheet.w) * DPI);
    const exportH = Math.round((sheet.printH || sheet.h) * DPI);
    const wasMode = state.mode;
    if (state.mode === 'multitile') state.mode = 'single';
    for (const item of items) {
      if (state.batch.cancelRequested) break;
      $('batch-status').textContent = `Processing ${item.name} (${done + 1}/${items.length})…`;
      try {
        const wasSel = window.Library.selected()?.id;
        window.Library.select(item.id);
        const c = document.createElement('canvas');
        c.width = exportW; c.height = exportH;
        drawArt(c.getContext('2d'), exportW, exportH);
        drawTextLayers(c.getContext('2d'), exportW, exportH);
        const base64 = c.toDataURL('image/png').split(',')[1];
        const cleanName = item.name.replace(/\.[^.]+$/, '').replace(/[^a-z0-9._-]/gi, '_');
        const filename = `blotter-${cleanName}-${sheet.id}-${DPI}dpi.png`;
        const r = await window.app.writeBatchPng({ folder: state.batch.outputFolder, filename, base64 });
        if (r.ok) done++; else failed++;
        if (wasSel) window.Library.select(wasSel);
      } catch (e) { console.error(e); failed++; }
      $('batch-progress').style.width = `${((done + failed) / items.length) * 100}%`;
      await new Promise(r => setTimeout(r, 10));
    }
    state.mode = wasMode;
    state.batch.running = false;
    $('batch-cancel').disabled = true;
    $('batch-status').textContent = state.batch.cancelRequested ? `Cancelled — ${done} written` : `Done — ${done} written${failed ? `, ${failed} failed` : ''}`;
    updateBatchUi();
    toast(state.batch.cancelRequested ? 'Cancelled' : `${done} files written`);
  }

  // ===== Test patterns =====
  function drawPreviews() {
    if (!window.TestPatterns) return;
    ['alignment','density','lines','text','bleed','full'].forEach(name => {
      const c = $('prev-' + name); if (!c) return;
      window.TestPatterns[name](c.getContext('2d'), c.width);
    });
  }
  function exportTestPattern(name) {
    if (!window.TestPatterns?.[name]) return;
    const sheet = activeSheet();
    const px = Math.round((sheet.printW || sheet.w) * DPI);
    const c = document.createElement('canvas');
    c.width = px; c.height = px;
    window.TestPatterns[name](c.getContext('2d'), px);
    c.toBlob(blob => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `blotter-test-${name}-${DPI}dpi.png`;
      a.click();
      URL.revokeObjectURL(url);
      toast(`Test pattern '${name}' exported`);
    }, 'image/png');
  }

  // ===== Wizard =====
  function setWizardStep(n) {
    state.wizardStep = n;
    $$('.wizard-nav button').forEach(b => b.classList.toggle('active', parseInt(b.dataset.step, 10) === n));
    $$('.wizard-step').forEach(s => s.classList.toggle('active', parseInt(s.dataset.step, 10) === n));
  }

  // ===== ICC =====
  async function refreshIcc() {
    if (!window.app) {
      $('icc-platform-msg').textContent = 'Desktop app only';
      $('icc-list').innerHTML = ''; return;
    }
    const info = await window.app.info();
    if (info.platform !== 'win32') {
      $('icc-platform-msg').textContent = `Windows-only (you're on ${info.platform})`;
      $('icc-list').innerHTML = ''; return;
    }
    $('icc-platform-msg').textContent = 'Scanning…';
    const profiles = await window.app.listIcc();
    state.iccProfiles = profiles;
    renderIccList();
  }
  function renderIccList() {
    const list = $('icc-list');
    const filter = ($('icc-search').value || '').toLowerCase();
    const filtered = state.iccProfiles.filter(p => p.toLowerCase().includes(filter));
    const re = /et.?8550|et.?8500|matte|velvet|fine.?art|cotton|hahnemuhle|canson|red.?river/i;
    list.innerHTML = filtered.map(p => `<div class="profile-item ${re.test(p) ? 'match' : ''}"><span>${p}</span>${re.test(p) ? '<span class="pill ok">blotter</span>' : ''}</div>`).join('') || '<div class="profile-item">No matches.</div>';
    $('icc-platform-msg').textContent = `${state.iccProfiles.length} profile(s)`;
  }

  // ===== Project save/load =====
  function saveProject() {
    if (!window.app) { toast('Desktop app only'); return; }
    const data = {
      version: '1.5.0',
      state: {
        mode: state.mode, multitileGrid: state.multitileGrid, multitileSelection: state.multitileSelection,
        overlayGrid: state.overlayGrid, overlaySafe: state.overlaySafe,
        frameFill: state.frameFill, frameColor: state.frameColor,
        sat: state.sat, proof: state.proof, paperSize: state.paperSize,
        perItemCrops: state.perItemCrops, textLayers: state.textLayers
      },
      library: window.Library.serialize()
    };
    window.app.saveProject(data).then(res => {
      if (res.ok) toast('Project saved');
      else if (!res.canceled) toast('Save failed');
    });
  }
  function loadProject() {
    if (!window.app) return;
    window.app.loadProject().then(async res => {
      if (!res.ok) { if (!res.canceled) toast('Load failed'); return; }
      const s = res.data.state || {};
      Object.assign(state, {
        mode: s.mode || 'single',
        multitileGrid: s.multitileGrid || '3x3',
        multitileSelection: s.multitileSelection || [],
        overlayGrid: s.overlayGrid !== false,
        overlaySafe: !!s.overlaySafe,
        frameFill: s.frameFill || 'color',
        frameColor: s.frameColor || '#ffffff',
        sat: s.sat || 15,
        proof: s.proof || 'off',
        paperSize: s.paperSize || '8x8',
        perItemCrops: s.perItemCrops || {},
        textLayers: s.textLayers || []
      });
      if (res.data.library) await window.Library.restore(res.data.library);
      syncUiToState();
      applyStageDims();
      render();
      toast('Project loaded');
    });
  }

  function syncUiToState() {
    $('sat').value = state.sat; $('sat-val').textContent = '+' + state.sat + '%';
    $('frame-color').value = state.frameColor;
    $$('#seg-mode button').forEach(b => b.classList.toggle('active', b.dataset.mode === state.mode));
    $$('#seg-frame-fill button').forEach(b => b.classList.toggle('active', b.dataset.fill === state.frameFill));
    $$('#seg-proof button').forEach(b => b.classList.toggle('active', b.dataset.proof === state.proof));
    $$('#seg-multitile-grid button').forEach(b => b.classList.toggle('active', b.dataset.grid === state.multitileGrid));
    $('overlay-grid').classList.toggle('active', state.overlayGrid);
    $('overlay-safe').classList.toggle('active', state.overlaySafe);
    $('paper-size').value = state.paperSize;
    $('frame-fill-val').textContent = state.frameFill;
    updatePaperInfo();
    if (state.mode === 'multitile') $('multitile-grid-group').style.display = '';
    if (state.textLayers.length) {
      $('text-controls').style.display = '';
      state.selectedTextId = state.textLayers[0].id;
      renderTextControls();
    }
  }

  function resetAll() {
    Object.assign(state, {
      mode: 'single', multitileGrid: '3x3', multitileSelection: [],
      overlayGrid: true, overlaySafe: false,
      frameFill: 'color', frameColor: '#ffffff',
      sat: 15, proof: 'off', paperSize: '8x8',
      perItemCrops: {}, textLayers: [], selectedTextId: null
    });
    window.Library.clear();
    syncUiToState();
    applyStageDims();
    $('text-controls').style.display = 'none';
    render();
    toast('Reset');
  }

  function activateTab(name) {
    $$('nav.tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
    $$('.panel').forEach(p => p.classList.toggle('active', p.id === 'panel-' + name));
    if (name === 'testpatterns') drawPreviews();
    if (name === 'profiles') refreshIcc();
    if (name === 'batch') updateBatchUi();
  }

  async function loadFiles(files) {
    if (!files || !files.length) return;
    const results = await window.Library.addMany(files);
    const ok = results.filter(r => r.status === 'fulfilled').length;
    toast(`Loaded ${ok}${results.length - ok ? `, ${results.length - ok} failed` : ''}`);
  }

  function wire() {
    $$('nav.tabs button').forEach(b => b.addEventListener('click', () => activateTab(b.dataset.tab)));

    $$('#seg-mode button').forEach(b => b.addEventListener('click', () => {
      $$('#seg-mode button').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      state.mode = b.dataset.mode;
      $('multitile-grid-group').style.display = state.mode === 'multitile' ? '' : 'none';
      renderLibrary(); render();
    }));
    $$('#seg-multitile-grid button').forEach(b => b.addEventListener('click', () => {
      $$('#seg-multitile-grid button').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      state.multitileGrid = b.dataset.grid;
      $('multitile-grid-val').textContent = state.multitileGrid;
      render();
    }));
    $$('#seg-frame-fill button').forEach(b => b.addEventListener('click', () => {
      $$('#seg-frame-fill button').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      state.frameFill = b.dataset.fill;
      $('frame-fill-val').textContent = state.frameFill;
      render();
    }));
    $$('#seg-proof button').forEach(b => b.addEventListener('click', () => {
      $$('#seg-proof button').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      state.proof = b.dataset.proof;
      render();
    }));

    $('frame-color').addEventListener('input', e => { state.frameColor = e.target.value; render(); });
    $('sat').addEventListener('input', e => { state.sat = parseInt(e.target.value, 10); $('sat-val').textContent = '+' + state.sat + '%'; render(); updateBatchUi(); });

    $('tool-select').addEventListener('click', () => setActiveTool('select'));
    $('tool-crop').addEventListener('click', startCrop);
    $('tool-text').addEventListener('click', () => { setActiveTool('text'); addTextLayer(); });
    $('frame-fit').addEventListener('click', () => {
      const sel = window.Library.selected();
      if (sel) delete state.perItemCrops[sel.id];
      render(); toast('Reset to fit');
    });
    $('frame-fill').addEventListener('click', () => {
      const sel = window.Library.selected();
      if (!sel) return;
      // Crop to fill the active sheet's print aspect
      const w = sel.image.width, h = sel.image.height;
      const aspect = stageDims().aspect;
      let cw, ch;
      if (w / h > aspect) { ch = h; cw = h * aspect; }
      else { cw = w; ch = w / aspect; }
      state.perItemCrops[sel.id] = { x: (w - cw) / 2, y: (h - ch) / 2, w: cw, h: ch };
      render(); toast('Filled to sheet aspect');
    });
    $('overlay-grid').addEventListener('click', () => {
      state.overlayGrid = !state.overlayGrid;
      $('overlay-grid').classList.toggle('active', state.overlayGrid);
      drawOverlays();
    });
    $('overlay-safe').addEventListener('click', () => {
      state.overlaySafe = !state.overlaySafe;
      $('overlay-safe').classList.toggle('active', state.overlaySafe);
      drawOverlays();
    });

    cropCanvas.addEventListener('mousedown', cropMouseDown);
    window.addEventListener('mousemove', cropMouseMove);
    window.addEventListener('mouseup', cropMouseUp);
    $('crop-confirm').addEventListener('click', () => endCrop(true));
    $('crop-cancel').addEventListener('click', () => endCrop(false));
    $('crop-reset').addEventListener('click', resetCrop);

    textCanvas.addEventListener('mousedown', textMouseDown);
    window.addEventListener('mousemove', textMouseMove);
    window.addEventListener('mouseup', textMouseUp);

    $('text-content').addEventListener('input', e => updateSelectedText({ text: e.target.value }));
    $('text-font').addEventListener('change', e => { updateSelectedText({ font: e.target.value }); renderTextControls(); });
    $('text-size').addEventListener('input', e => { const v = parseInt(e.target.value, 10); $('text-size-val').textContent = v + ' px'; updateSelectedText({ size: v }); });
    $('text-color').addEventListener('input', e => updateSelectedText({ color: e.target.value }));
    $('text-stroke-color').addEventListener('input', e => updateSelectedText({ strokeColor: e.target.value }));
    $('text-stroke-width').addEventListener('input', e => updateSelectedText({ strokeWidth: parseFloat(e.target.value) }));
    $('text-rotation').addEventListener('input', e => { const v = parseInt(e.target.value, 10); $('text-rot-val').textContent = v + '°'; updateSelectedText({ rotation: v }); });
    $('text-opacity').addEventListener('input', e => { const v = parseInt(e.target.value, 10); $('text-op-val').textContent = v + '%'; updateSelectedText({ opacity: v }); });
    $('install-fonts').addEventListener('click', async () => {
      if (!window.app) { toast('Desktop app only'); return; }
      const r = await window.app.installFonts();
      if (r.ok) { await window.Fonts.refresh(); populateFontSelect(); toast(`Installed ${r.installed.length} font(s)`); }
      else if (!r.canceled) toast('Install failed');
    });

    // Paper picker — reshape stage on change
    $('paper-size').addEventListener('change', e => {
      state.paperSize = e.target.value;
      updatePaperInfo();
      applyStageDims();
      render();
      updateBatchUi();
    });

    $('art-upload').addEventListener('change', e => loadFiles(e.target.files));
    const stageWrap = document.querySelector('.stage-wrap');
    stageWrap.addEventListener('dragover', e => { e.preventDefault(); stageWrap.style.outline = '2px dashed var(--accent)'; });
    stageWrap.addEventListener('dragleave', () => { stageWrap.style.outline = ''; });
    stageWrap.addEventListener('drop', e => { e.preventDefault(); stageWrap.style.outline = ''; loadFiles(e.dataTransfer.files); });

    $('lib-clear').addEventListener('click', () => {
      if (!window.Library.count()) return;
      if (confirm(`Clear ${window.Library.count()} images?`)) { window.Library.clear(); state.perItemCrops = {}; state.multitileSelection = []; }
    });

    $('export-png').addEventListener('click', exportPNG);
    $('export-pdf').addEventListener('click', exportSheetPDF);
    $('direct-print').addEventListener('click', directPrint);
    $('export-profile').addEventListener('click', exportProfile);
    $('save-project').addEventListener('click', saveProject);
    $('load-project').addEventListener('click', loadProject);
    $('reset').addEventListener('click', resetAll);

    $('batch-pick-output').addEventListener('click', pickBatchOutput);
    $('batch-run').addEventListener('click', runBatch);
    $('batch-cancel').addEventListener('click', () => { state.batch.cancelRequested = true; $('batch-cancel').disabled = true; });

    $$('.test-card').forEach(c => c.addEventListener('click', () => exportTestPattern(c.dataset.test)));

    $$('.wizard-nav button').forEach(b => b.addEventListener('click', () => setWizardStep(parseInt(b.dataset.step, 10))));
    $$('[data-wiz-next]').forEach(b => b.addEventListener('click', () => setWizardStep(state.wizardStep + 1)));
    $$('[data-wiz-prev]').forEach(b => b.addEventListener('click', () => setWizardStep(state.wizardStep - 1)));
    $$('[data-link-tab]').forEach(b => b.addEventListener('click', () => activateTab(b.dataset.linkTab)));
    $$('.checklist li').forEach(li => li.addEventListener('click', () => li.classList.toggle('done')));

    const detect = $('detect-printers-btn');
    if (detect) detect.addEventListener('click', async () => {
      if (!window.app) return;
      const result = $('printer-detect-result');
      result.innerHTML = '<p class="muted">Scanning…</p>';
      const printers = await window.app.listPrinters();
      const epsons = printers.filter(p => /epson/i.test(p));
      result.innerHTML = `<ul>${printers.map(p => `<li>${/epson/i.test(p) ? '<strong>' + p + '</strong> ✓' : p}</li>`).join('')}</ul>${epsons.length ? '<p class="pill ok">Epson detected</p>' : '<p class="pill warn">No Epson found</p>'}`;
    });
    $('open-control-panel').addEventListener('click', () => window.app?.openControlPanel());
    $('open-prefs-btn').addEventListener('click', async () => {
      if (!window.app) return;
      const printers = await window.app.listPrinters();
      const epson = printers.find(p => /epson/i.test(p));
      if (epson) window.app.openPrinterPrefs(epson);
      else toast('No Epson printer found');
    });
    $('wiz-print-test').addEventListener('click', () => exportTestPattern('alignment'));

    $('icc-refresh').addEventListener('click', refreshIcc);
    $('icc-search').addEventListener('input', renderIccList);
    $('icc-install-btn').addEventListener('click', async () => {
      if (!window.app) return;
      const r = await window.app.installIcc();
      if (r.ok) { toast('Profile installed'); refreshIcc(); }
      else if (!r.canceled) toast('Failed: ' + (r.reason || ''));
    });
    $('icc-open-folder').addEventListener('click', () => window.app?.openIccFolder());

    $('install-paper-form-7-25').addEventListener('click', async () => {
      if (!window.app) return;
      const r = await window.app.runPaperFormInstaller({ size: '7.25' });
      if (r.ok) toast('Admin prompt opened (7.25")');
      else toast('Failed: ' + (r.reason || ''));
    });
    $('install-paper-form-7-5').addEventListener('click', async () => {
      if (!window.app) return;
      const r = await window.app.runPaperFormInstaller({ size: '7.5' });
      if (r.ok) toast('Admin prompt opened (7.5")');
      else toast('Failed: ' + (r.reason || ''));
    });
    $('open-resources-folder').addEventListener('click', () => window.app?.openResources());

    $$('[data-ext]').forEach(a => a.addEventListener('click', e => {
      e.preventDefault();
      if (window.app) window.app.openExternal(a.dataset.ext);
      else window.open(a.dataset.ext, '_blank');
    }));

    if (window.app?.onMenuSave) {
      window.app.onMenuSave(() => saveProject());
      window.app.onMenuOpen(() => loadProject());
    }

    window.Library.setOnChange(() => { renderLibrary(); render(); });

    document.addEventListener('keydown', e => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === 'v') setActiveTool('select');
      else if (e.key === 'c' && !e.ctrlKey && !e.metaKey) startCrop();
      else if (e.key === 't') { setActiveTool('text'); addTextLayer(); }
      else if (e.key === 'Escape' && state.cropTool.active) endCrop(false);
      else if ((e.ctrlKey || e.metaKey) && e.key === 'e') { e.preventDefault(); exportPNG(); }
      else if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); saveProject(); }
    });
  }

  async function init() {
    populatePaperSelect();
    wire();
    applyStageDims();
    renderLibrary();
    if (window.app) {
      const info = await window.app.info();
      $('platform-pill').textContent = info.platform === 'win32' ? 'Windows' : info.platform;
      await window.Fonts.loadAll();
      populateFontSelect();
    } else {
      $('platform-pill').textContent = 'browser';
      populateFontSelect();
    }
    syncUiToState();
    render();
  }

  init();
})();
