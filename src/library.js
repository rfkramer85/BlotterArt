// Session library - in-memory image storage. Per-session only.
// Closes with the app. Surfaces this clearly in UI.

(function() {
  'use strict';

  // Library state
  const lib = {
    items: [],       // [{ id, name, dataUrl, image, thumb, addedAt }]
    selectedId: null,
    onChange: null,  // callback when items/selection changes
    nextId: 1
  };

  function genId() { return 'img-' + (lib.nextId++); }

  // Generate a small thumbnail dataUrl from an image
  function makeThumb(img, maxSize = 96) {
    const ratio = Math.min(maxSize / img.width, maxSize / img.height, 1);
    const w = Math.round(img.width * ratio);
    const h = Math.round(img.height * ratio);
    const c = document.createElement('canvas');
    c.width = maxSize; c.height = maxSize;
    const ctx = c.getContext('2d');
    // checkerboard background to show transparency
    ctx.fillStyle = '#f0f0f0';
    ctx.fillRect(0, 0, maxSize, maxSize);
    ctx.fillStyle = '#e0e0e0';
    for (let y = 0; y < maxSize; y += 8)
      for (let x = (y / 8) % 2 ? 0 : 8; x < maxSize; x += 16)
        ctx.fillRect(x, y, 8, 8);
    // image centered
    ctx.drawImage(img, (maxSize - w) / 2, (maxSize - h) / 2, w, h);
    return c.toDataURL('image/jpeg', 0.7);
  }

  function add(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith('image/')) return reject(new Error('Not an image'));
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const item = {
            id: genId(),
            name: file.name,
            dataUrl: reader.result,
            image: img,
            thumb: makeThumb(img),
            addedAt: Date.now()
          };
          lib.items.push(item);
          if (!lib.selectedId) lib.selectedId = item.id;
          notify();
          resolve(item);
        };
        img.onerror = () => reject(new Error('Image failed to load'));
        img.src = reader.result;
      };
      reader.onerror = () => reject(new Error('Could not read file'));
      reader.readAsDataURL(file);
    });
  }

  function addMany(files) {
    return Promise.allSettled(Array.from(files).map(add));
  }

  function remove(id) {
    const idx = lib.items.findIndex(i => i.id === id);
    if (idx < 0) return;
    lib.items.splice(idx, 1);
    if (lib.selectedId === id) {
      lib.selectedId = lib.items.length ? lib.items[Math.min(idx, lib.items.length - 1)].id : null;
    }
    notify();
  }

  function clear() {
    lib.items = [];
    lib.selectedId = null;
    notify();
  }

  function select(id) {
    if (lib.items.find(i => i.id === id)) {
      lib.selectedId = id;
      notify();
    }
  }

  function selected() {
    return lib.items.find(i => i.id === lib.selectedId) || null;
  }

  function get(id) {
    return lib.items.find(i => i.id === id) || null;
  }

  function all() { return lib.items.slice(); }

  function count() { return lib.items.length; }

  function setOnChange(cb) { lib.onChange = cb; }

  function notify() { if (lib.onChange) lib.onChange(); }

  // Restore from project file (state.imgDataUrl was a single image — keep
  // backward compat by treating it as a one-item library)
  function restore(serialized) {
    return new Promise((resolve) => {
      lib.items = [];
      lib.selectedId = null;
      if (!serialized || !serialized.length) { notify(); return resolve(); }
      // Rebuild images
      let pending = serialized.length;
      serialized.forEach(s => {
        const img = new Image();
        img.onload = () => {
          const item = {
            id: s.id || genId(),
            name: s.name,
            dataUrl: s.dataUrl,
            image: img,
            thumb: makeThumb(img),
            addedAt: s.addedAt || Date.now()
          };
          lib.items.push(item);
          if (--pending === 0) {
            lib.selectedId = lib.items[0] && lib.items[0].id;
            notify();
            resolve();
          }
        };
        img.onerror = () => { if (--pending === 0) { notify(); resolve(); } };
        img.src = s.dataUrl;
      });
    });
  }

  function serialize() {
    // Return for project save (excluding the in-memory Image object)
    return lib.items.map(i => ({
      id: i.id, name: i.name, dataUrl: i.dataUrl, addedAt: i.addedAt
    }));
  }

  window.Library = {
    add, addMany, remove, clear, select, selected, get, all, count,
    setOnChange, restore, serialize
  };
})();
