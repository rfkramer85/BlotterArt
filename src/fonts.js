// Font loader. Reads font files via IPC, registers them with the browser via
// the FontFace API so they're usable in canvas and CSS.

(function() {
  'use strict';

  const loaded = new Map(); // family -> { family, filename, scope, status }

  async function loadFont(fontInfo) {
    if (loaded.has(fontInfo.family)) return loaded.get(fontInfo.family);
    if (!window.app || !window.app.readFont) {
      const stub = { ...fontInfo, status: 'unavailable' };
      loaded.set(fontInfo.family, stub);
      return stub;
    }
    try {
      const result = await window.app.readFont(fontInfo.path);
      if (!result.ok) throw new Error(result.reason || 'read failed');
      // Decode base64 to ArrayBuffer
      const binary = atob(result.base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const face = new FontFace(fontInfo.family, bytes.buffer);
      await face.load();
      document.fonts.add(face);
      const entry = { ...fontInfo, status: 'loaded' };
      loaded.set(fontInfo.family, entry);
      return entry;
    } catch (e) {
      console.error('Font load failed:', fontInfo.family, e);
      const entry = { ...fontInfo, status: 'failed', error: e.message };
      loaded.set(fontInfo.family, entry);
      return entry;
    }
  }

  async function loadAll() {
    if (!window.app || !window.app.listFonts) return [];
    const list = await window.app.listFonts();
    // Load in parallel — font loading is independent
    const results = await Promise.all(list.map(loadFont));
    return results;
  }

  async function refresh() {
    return loadAll();
  }

  function getLoaded() {
    return Array.from(loaded.values()).filter(e => e.status === 'loaded');
  }

  // Always-available system fallbacks alongside bundled
  const SYSTEM_FALLBACKS = [
    { family: 'system-ui', filename: 'system-ui', scope: 'system', status: 'loaded' },
    { family: 'serif', filename: 'serif', scope: 'system', status: 'loaded' },
    { family: 'sans-serif', filename: 'sans-serif', scope: 'system', status: 'loaded' },
    { family: 'monospace', filename: 'monospace', scope: 'system', status: 'loaded' }
  ];

  function getAll() {
    const bundled = getLoaded();
    return [...SYSTEM_FALLBACKS, ...bundled];
  }

  window.Fonts = { loadAll, refresh, getLoaded, getAll };
})();
