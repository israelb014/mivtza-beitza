// Desktop wrapper (Windows / Linux). Fullscreen by default, F11 toggles. The game itself checks GitHub for a newer
// release at startup and shows a Hebrew banner with a download link.
const { app, BrowserWindow, ipcMain, shell, Menu } = require('electron');
const path = require('path');

const REPO = 'israelb014/mivtza-beitza';
let win = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1344, height: 756, minWidth: 800, minHeight: 450,
    title: 'מבצע ביצה', backgroundColor: '#140c06', autoHideMenuBar: true, fullscreen: true,
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
  });
  win.on('closed', () => { win = null; });
}

ipcMain.on('toggle-fullscreen', () => { if (win) win.setFullScreen(!win.isFullScreen()); });
ipcMain.on('open-external', (_e, url) => {
  if (typeof url === 'string' && (url.startsWith(`https://github.com/${REPO}`) || url.startsWith('https://israelb014.github.io/mivtza-beitza'))) shell.openExternal(url);
});
ipcMain.on('quit', () => app.quit());

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(createWindow);
  app.on('window-all-closed', () => app.quit());
}
