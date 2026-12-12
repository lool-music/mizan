// Meezan desktop shell. The measurement app itself lives in ./app and is the same code as the web version.
// Security: no Node in the page, context isolation, sandbox, a strict content security policy, no navigation away from the app.
const { app, BrowserWindow, ipcMain, session, shell, Menu, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

const dataFile = () => path.join(app.getPath('userData'), 'meezan-projects.json');

// ---- project storage: one JSON file, written atomically (temp file, then rename), with one backup copy
ipcMain.on('meezan:load', e => {
  try { e.returnValue = fs.existsSync(dataFile()) ? fs.readFileSync(dataFile(), 'utf8') : null; }
  catch (err) { try { e.returnValue = fs.readFileSync(dataFile() + '.bak', 'utf8'); } catch (e2) { e.returnValue = null; } }
});
let pending = null, timer = null;
const flush = () => {
  timer = null; if (pending == null) return; const txt = pending; pending = null;
  try {
    if (fs.existsSync(dataFile())) fs.copyFileSync(dataFile(), dataFile() + '.bak');
    fs.writeFileSync(dataFile() + '.tmp', txt, 'utf8'); fs.renameSync(dataFile() + '.tmp', dataFile());
  } catch (err) { console.error('save failed', err); }
};
ipcMain.on('meezan:save', (e, txt) => { if (typeof txt !== 'string' || txt.length > 200e6) return; pending = txt; if (!timer) timer = setTimeout(flush, 400); });
ipcMain.handle('meezan:dataFolder', () => { shell.showItemInFolder(dataFile()); return dataFile(); });

function createWindow() {
  const win = new BrowserWindow({
    width: 1400, height: 900, minWidth: 380, minHeight: 600, backgroundColor: '#0f1418', title: 'Meezan ميزان',
    icon: path.join(__dirname, 'app', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, backgroundThrottling: false }
  });
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
  // never navigate away; external links open in the system browser
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file://')) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
}

app.whenReady().then(() => {
  const ses = session.defaultSession;
  // microphone / audio interface only, and only for the app's own pages
  const own = url => typeof url === 'string' && url.startsWith('file://');
  ses.setPermissionRequestHandler((wc, perm, cb, details) => cb((perm === 'media' && own(details.requestingUrl || wc.getURL())) || perm === 'clipboard-sanitized-write'));
  ses.setPermissionCheckHandler((wc, perm, origin) => (perm === 'media' && (own(origin) || origin === 'file:///')) || perm === 'clipboard-sanitized-write');
  // exported projects and reports: ask where to save
  ses.on('will-download', (e, item) => { item.setSaveDialogOptions({ title: 'Meezan', defaultPath: path.join(app.getPath('documents'), item.getFilename()) }); });

  const isMac = process.platform === 'darwin';
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(isMac ? [{ role: 'appMenu' }] : []),
    { label: 'File', submenu: [{ label: 'Show data folder', click: () => shell.showItemInFolder(dataFile()) }, { type: 'separator' }, isMac ? { role: 'close' } : { role: 'quit' }] },
    { role: 'editMenu' },   // copy / paste in text fields (needed on macOS)
    { label: 'View', submenu: [{ role: 'reload' }, { role: 'togglefullscreen' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'toggleDevTools' }] },
    { role: 'windowMenu' },
    { label: 'Help', submenu: [{ label: 'About Meezan', click: () => dialog.showMessageBox({ type: 'info', title: 'Meezan ميزان', message: `Meezan ${app.getVersion()}`, detail: 'Live sound measurement and tuning\nقياس وضبط الصوت الحي\n\n© 2026 Dr. Mohammad Loay Alshawaheen' }) }] }
  ]));
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('before-quit', flush);
app.on('window-all-closed', () => { flush(); if (process.platform !== 'darwin') app.quit(); });
