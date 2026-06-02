// CMYK gamut simulation for soft-proof preview.
// This is NOT a true ICC-managed conversion (browser canvas is sRGB-only).
// It's a perceptual approximation using SWOP-coated CMYK math, useful for
// catching out-of-gamut saturated colors that won't print as expected.

(function() {
  'use strict';

  // sRGB -> CMYK using the standard naive formula
  // (subtract from 1, find K = min, then C/M/Y = (color - K) / (1 - K))
  function rgbToCmyk(r, g, b) {
    const rf = r / 255, gf = g / 255, bf = b / 255;
    const k = 1 - Math.max(rf, gf, bf);
    if (k === 1) return [0, 0, 0, 1];
    const c = (1 - rf - k) / (1 - k);
    const m = (1 - gf - k) / (1 - k);
    const y = (1 - bf - k) / (1 - k);
    return [c, m, y, k];
  }

  // CMYK -> sRGB
  function cmykToRgb(c, m, y, k) {
    const r = Math.round(255 * (1 - c) * (1 - k));
    const g = Math.round(255 * (1 - m) * (1 - k));
    const b = Math.round(255 * (1 - y) * (1 - k));
    return [r, g, b];
  }

  // Apply CMYK gamut compression: high-saturation sRGB colors that exceed
  // typical inkjet gamut get desaturated. SWOP-coated approximation:
  // - max ink coverage ~280% (sum of CMYK)
  // - cyan/magenta peak ~0.95, yellow ~0.95
  function compressCmyk(c, m, y, k) {
    const maxCoverage = 2.8; // SWOP-coated typical
    const sum = c + m + y + k;
    if (sum > maxCoverage) {
      const scale = maxCoverage / sum;
      c *= scale; m *= scale; y *= scale; k *= scale;
    }
    // Cap individual ink density (real printers desaturate at extremes)
    c = Math.min(c, 0.95);
    m = Math.min(m, 0.95);
    y = Math.min(y, 0.95);
    return [c, m, y, k];
  }

  // Apply soft-proof transform to image data
  function softProofImageData(imageData) {
    const d = imageData.data;
    for (let i = 0; i < d.length; i += 4) {
      let [c, m, y, k] = rgbToCmyk(d[i], d[i+1], d[i+2]);
      [c, m, y, k] = compressCmyk(c, m, y, k);
      const [r, g, b] = cmykToRgb(c, m, y, k);
      d[i] = r; d[i+1] = g; d[i+2] = b;
      // alpha untouched
    }
    return imageData;
  }

  // Generate gamut warning overlay - highlight pixels that get significantly clipped
  function gamutWarningImageData(imageData, threshold = 30) {
    const d = imageData.data;
    const out = new ImageData(imageData.width, imageData.height);
    const od = out.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i+1], b = d[i+2];
      let [c, m, y, k] = rgbToCmyk(r, g, b);
      [c, m, y, k] = compressCmyk(c, m, y, k);
      const [r2, g2, b2] = cmykToRgb(c, m, y, k);
      const dist = Math.abs(r - r2) + Math.abs(g - g2) + Math.abs(b - b2);
      if (dist > threshold) {
        // Highlight in magenta/cyan stripe pattern
        const x = (i / 4) % imageData.width;
        const yy = Math.floor((i / 4) / imageData.width);
        if ((x + yy) % 6 < 3) {
          od[i] = 255; od[i+1] = 0; od[i+2] = 200; od[i+3] = 200;
        } else {
          od[i] = r; od[i+1] = g; od[i+2] = b; od[i+3] = d[i+3];
        }
      } else {
        od[i] = r; od[i+1] = g; od[i+2] = b; od[i+3] = d[i+3];
      }
    }
    return out;
  }

  window.SoftProof = {
    rgbToCmyk, cmykToRgb, compressCmyk, softProofImageData, gamutWarningImageData
  };
})();
