const { app, BrowserWindow, Menu, dialog, shell, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const { exec } = require('child_process');

let mainWindow = null;

// =====================================================================
// Window setup
// =====================================================================

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 920,
    minWidth: 980,
    minHeight: 720,
    backgroundColor: '#f5f3ee',
    title: 'Blotter Art Studio',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, 'preload.js')
    }
  });
  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  const template = [
    {
      label: 'File',
      submenu: [
        { label: 'Save project...', accelerator: 'CmdOrCtrl+S', click: () => mainWindow.webContents.send('menu:save-project') },
        { label: 'Open project...', accelerator: 'CmdOrCtrl+O', click: () => mainWindow.webContents.send('menu:open-project') },
        { type: 'separator' },
        {
          label: 'About',
          click: () => {
            dialog.showMessageBox(mainWindow, {
              type: 'info', title: 'Blotter Art Studio',
              message: 'Blotter Art Studio v1.5.0',
              detail: '7.5 x 7.5 in / 30x30 grid / 900 tabs at 0.25 in.\nOptimized for Epson EcoTank ET-8550.'
            });
          }
        },
        { type: 'separator' },
        { role: 'quit' }
      ]
    },
    { label: 'Edit', submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }] },
    { label: 'View', submenu: [{ role: 'reload' }, { role: 'toggleDevTools' }, { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }] },
    {
      label: 'Help',
      submenu: [
        { label: 'Open user data folder', click: () => shell.openPath(app.getPath('userData')) },
        { label: 'Open printer preferences (Windows)', click: () => openPrinterPreferences('EPSON ET-8550 Series') }
      ]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// =====================================================================
// Helpers (Windows shell calls etc.)
// =====================================================================

function listPrinters() {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') return resolve([]);
    exec('powershell -Command "Get-Printer | Select-Object -ExpandProperty Name"', { timeout: 5000 }, (err, stdout) => {
      if (err) return resolve([]);
      const lines = stdout.split('\n').map(s => s.trim()).filter(Boolean);
      resolve(lines);
    });
  });
}

function openPrinterPreferences(printerName) {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') {
      dialog.showMessageBox(mainWindow, { type: 'info', message: 'This action is Windows-only.' });
      return resolve({ ok: false });
    }
    const cmd = `rundll32 printui.dll,PrintUIEntry /e /n "${String(printerName).replace(/"/g, '')}"`;
    exec(cmd, (err) => resolve({ ok: !err, error: err && err.message }));
  });
}

function openDevicesAndPrinters() {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') return resolve({ ok: false });
    exec('control printers', (err) => resolve({ ok: !err }));
  });
}

function listInstalledIccProfiles() {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') return resolve([]);
    const dir = 'C:\\Windows\\System32\\spool\\drivers\\color';
    fs.readdir(dir, (err, files) => {
      if (err) return resolve([]);
      resolve(files.filter(f => /\.(icm|icc)$/i.test(f)));
    });
  });
}

async function installIccProfile(sourcePath) {
  if (process.platform !== 'win32') return { ok: false, reason: 'Windows only' };
  const targetDir = 'C:\\Windows\\System32\\spool\\drivers\\color';
  const filename = path.basename(sourcePath);
  const target = path.join(targetDir, filename);
  return new Promise((resolve) => {
    fs.copyFile(sourcePath, target, (err) => {
      if (err) resolve({ ok: false, reason: err.message + ' (try running as administrator)' });
      else resolve({ ok: true, target });
    });
  });
}

function getResourcesPath() {
  // In packaged builds we use extraResources -> outside app.asar.
  // In dev, resources are at <project root>/printer-resources.
  // app.isPackaged distinguishes the two.
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'printer-resources');
  }
  return path.join(__dirname, '..', 'printer-resources');
}

// =====================================================================
// IPC handlers — REGISTERED EXACTLY ONCE EACH
// Channels match preload.js exposures and app.js call sites.
// =====================================================================

ipcMain.handle('platform:info', () => ({
  platform: process.platform,
  arch: process.arch,
  version: app.getVersion(),
  userData: app.getPath('userData')
}));

// Printers (PowerShell-based, simple name list)
ipcMain.handle('printers:list', () => listPrinters());
ipcMain.handle('printers:open-prefs', (_e, name) => openPrinterPreferences(name));
ipcMain.handle('printers:open-control-panel', () => openDevicesAndPrinters());

// Print devices (Electron getPrinters, returns rich objects)
ipcMain.handle('print:list-printers', async () => {
  if (!mainWindow) return [];
  try {
    const printers = await mainWindow.webContents.getPrintersAsync();
    return printers.map(p => ({
      name: p.name,
      displayName: p.displayName || p.name,
      isDefault: !!p.isDefault,
      description: p.description || '',
      status: p.status
    }));
  } catch (e) {
    return [];
  }
});

// Silent direct print to a specific device, 7.5x7.5" page size in microns
ipcMain.handle('print:silent', async (_e, { dataUrl, printerName, copies }) => {
  const printWin = new BrowserWindow({
    width: 800, height: 800, show: false,
    webPreferences: { offscreen: false }
  });
  const html = `<!DOCTYPE html><html><head><style>
    @page { size: 7.5in 7.5in; margin: 0; }
    html, body { margin: 0; padding: 0; }
    img { width: 7.5in; height: 7.5in; display: block; }
  </style></head><body><img src="${dataUrl}" /></body></html>`;
  await printWin.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  return new Promise((resolve) => {
    printWin.webContents.print({
      silent: true,
      printBackground: true,
      deviceName: printerName,
      copies: copies || 1,
      pageSize: { width: 190500, height: 190500 },
      margins: { marginType: 'none' },
      color: true
    }, (success, failureReason) => {
      try { printWin.close(); } catch (_) {}
      resolve({ ok: success, reason: failureReason || null });
    });
  });
});

// ICC profile management
ipcMain.handle('icc:list', () => listInstalledIccProfiles());
ipcMain.handle('icc:open-folder', () => {
  if (process.platform === 'win32') {
    shell.openPath('C:\\Windows\\System32\\spool\\drivers\\color');
  }
  return { ok: true };
});
ipcMain.handle('icc:install', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select ICC profile to install',
    filters: [{ name: 'ICC Profiles', extensions: ['icm', 'icc'] }],
    properties: ['openFile']
  });
  if (result.canceled || !result.filePaths.length) return { ok: false, canceled: true };
  return installIccProfile(result.filePaths[0]);
});

// Shell helpers
ipcMain.handle('shell:open', (_e, url) => shell.openExternal(url));
ipcMain.handle('shell:open-path', (_e, p) => shell.openPath(p));

// Resources (paper form installer + folder open)
ipcMain.handle('resources:open-folder', () => {
  shell.openPath(getResourcesPath());
  return { ok: true };
});
ipcMain.handle('resources:run-paper-form', (_e, opts) => {
  if (process.platform !== 'win32') return Promise.resolve({ ok: false, reason: 'Windows only' });
  const size = (opts && opts.size) || '7.25';
  const filename = size === '7.5' ? 'Blotter-7.5in.ps1' : 'Blotter-7.25in.ps1';
  const ps1 = path.join(getResourcesPath(), filename);
  if (!fs.existsSync(ps1)) return Promise.resolve({ ok: false, reason: 'Script not found at ' + ps1 });
  return new Promise((resolve) => {
    const cmd = `powershell -NoProfile -Command "Start-Process powershell -ArgumentList '-NoProfile -ExecutionPolicy Bypass -File \\"${ps1}\\"' -Verb RunAs"`;
    exec(cmd, (err) => resolve({ ok: !err, reason: err && err.message }));
  });
});

// Project save/load
ipcMain.handle('project:save', async (_e, data) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Save blotter project',
    defaultPath: 'blotter-project.blotter',
    filters: [{ name: 'Blotter Project', extensions: ['blotter', 'json'] }]
  });
  if (result.canceled || !result.filePath) return { ok: false, canceled: true };
  try {
    fs.writeFileSync(result.filePath, JSON.stringify(data, null, 2));
    return { ok: true, path: result.filePath };
  } catch (e) {
    return { ok: false, reason: e.message };
  }
});
ipcMain.handle('project:load', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Open blotter project',
    filters: [{ name: 'Blotter Project', extensions: ['blotter', 'json'] }],
    properties: ['openFile']
  });
  if (result.canceled || !result.filePaths.length) return { ok: false, canceled: true };
  try {
    const data = JSON.parse(fs.readFileSync(result.filePaths[0], 'utf8'));
    return { ok: true, data, path: result.filePaths[0] };
  } catch (e) {
    return { ok: false, reason: e.message };
  }
});

// Batch export
ipcMain.handle('batch:choose-folder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Choose output folder for batch export',
    properties: ['openDirectory', 'createDirectory']
  });
  if (result.canceled || !result.filePaths.length) return { ok: false, canceled: true };
  return { ok: true, path: result.filePaths[0] };
});
ipcMain.handle('batch:write-png', async (_e, { folder, filename, base64 }) => {
  try {
    const target = path.join(folder, filename);
    fs.writeFileSync(target, Buffer.from(base64, 'base64'));
    return { ok: true, path: target };
  } catch (e) {
    return { ok: false, reason: e.message };
  }
});

// Fonts: list bundled + user fonts, allow user to add custom .ttf/.otf
function bundledFontsDir() {
  if (app.isPackaged) return path.join(process.resourcesPath, 'fonts');
  return path.join(__dirname, '..', 'fonts');
}
function userFontsDir() {
  const dir = path.join(app.getPath('userData'), 'fonts');
  if (!fs.existsSync(dir)) {
    try { fs.mkdirSync(dir, { recursive: true }); } catch (_) {}
  }
  return dir;
}
function listFontsIn(dir, scope) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter(f => /\.(ttf|otf|woff2?)$/i.test(f))
    .map(f => ({
      filename: f,
      family: f.replace(/\.[^.]+$/, '').replace(/[-_]/g, ' '),
      path: path.join(dir, f),
      scope
    }));
}
ipcMain.handle('fonts:list', () => {
  return [
    ...listFontsIn(bundledFontsDir(), 'bundled'),
    ...listFontsIn(userFontsDir(), 'user')
  ];
});
ipcMain.handle('fonts:read', (_e, fontPath) => {
  try {
    const data = fs.readFileSync(fontPath);
    return { ok: true, base64: data.toString('base64') };
  } catch (e) {
    return { ok: false, reason: e.message };
  }
});
ipcMain.handle('fonts:install-custom', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Add custom font',
    filters: [{ name: 'Fonts', extensions: ['ttf', 'otf', 'woff', 'woff2'] }],
    properties: ['openFile', 'multiSelections']
  });
  if (result.canceled || !result.filePaths.length) return { ok: false, canceled: true };
  const installed = [];
  for (const src of result.filePaths) {
    const dest = path.join(userFontsDir(), path.basename(src));
    try {
      fs.copyFileSync(src, dest);
      installed.push(path.basename(src));
    } catch (e) {
      console.error('Font copy failed:', e);
    }
  }
  return { ok: installed.length > 0, installed };
});
ipcMain.handle('fonts:remove-custom', (_e, filename) => {
  const target = path.join(userFontsDir(), path.basename(filename));
  try {
    if (fs.existsSync(target)) fs.unlinkSync(target);
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: e.message };
  }
});

// Save export profile (markdown / pdf / etc.)
ipcMain.handle('profile:save', async (_e, { defaultName, contentBase64, mime }) => {
  const ext = (mime && mime.split('/')[1]) || 'md';
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Save export profile',
    defaultPath: defaultName || `export-profile.${ext}`,
    filters: [{ name: ext.toUpperCase(), extensions: [ext] }]
  });
  if (result.canceled || !result.filePath) return { ok: false, canceled: true };
  try {
    fs.writeFileSync(result.filePath, Buffer.from(contentBase64, 'base64'));
    return { ok: true, path: result.filePath };
  } catch (e) {
    return { ok: false, reason: e.message };
  }
});

// =====================================================================
// App lifecycle
// =====================================================================

app.whenReady().then(createWindow);
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
