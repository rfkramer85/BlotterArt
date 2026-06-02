const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('app', {
  version: '1.5.0',
  platform: process.platform,
  // platform info
  info: () => ipcRenderer.invoke('platform:info'),
  // printers (PowerShell name list)
  listPrinters: () => ipcRenderer.invoke('printers:list'),
  openPrinterPrefs: (name) => ipcRenderer.invoke('printers:open-prefs', name),
  openControlPanel: () => ipcRenderer.invoke('printers:open-control-panel'),
  // print devices (Electron rich list) + silent print
  listPrintDevices: () => ipcRenderer.invoke('print:list-printers'),
  printSilent: (opts) => ipcRenderer.invoke('print:silent', opts),
  // ICC
  listIcc: () => ipcRenderer.invoke('icc:list'),
  openIccFolder: () => ipcRenderer.invoke('icc:open-folder'),
  installIcc: () => ipcRenderer.invoke('icc:install'),
  // shell
  openExternal: (url) => ipcRenderer.invoke('shell:open', url),
  openPath: (p) => ipcRenderer.invoke('shell:open-path', p),
  // printer resources
  openResources: () => ipcRenderer.invoke('resources:open-folder'),
  runPaperFormInstaller: (opts) => ipcRenderer.invoke('resources:run-paper-form', opts || { size: '7.25' }),
  // project
  saveProject: (data) => ipcRenderer.invoke('project:save', data),
  loadProject: () => ipcRenderer.invoke('project:load'),
  // batch
  chooseBatchFolder: () => ipcRenderer.invoke('batch:choose-folder'),
  writeBatchPng: (opts) => ipcRenderer.invoke('batch:write-png', opts),
  // fonts
  listFonts: () => ipcRenderer.invoke('fonts:list'),
  readFont: (path) => ipcRenderer.invoke('fonts:read', path),
  installFonts: () => ipcRenderer.invoke('fonts:install-custom'),
  removeFont: (filename) => ipcRenderer.invoke('fonts:remove-custom', filename),
  // export profile
  saveProfile: (opts) => ipcRenderer.invoke('profile:save', opts),
  // menu events
  onMenuSave: (cb) => ipcRenderer.on('menu:save-project', cb),
  onMenuOpen: (cb) => ipcRenderer.on('menu:open-project', cb)
});
