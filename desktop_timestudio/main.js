const { app, BrowserWindow, Tray, Menu, ipcMain, nativeImage, screen } = require('electron'); const path = require('path');
const { createBadgeOverlayIcon, createLiveStopwatchIcon } = require('./taskbarIcon');

const TARGET_URL = process.env.TIMESTUDIO_URL || 'https://dre.grupovendamaistech.cloud/timestudio/';
const ICON_ICO = path.join(__dirname, 'icon.ico');
const ICON_PNG = path.join(__dirname, 'icon.png');

let mainWin = null;
let miniWin = null;
let tray = null;
let isQuitting = false;
let lastState = { state: 'stopped', hms: '00:00:00', minutes: 0, contract: '' };
let lastOverlayKey = '';

function updateTrayMenu() {
  if (!tray) return;
  const st = lastState;
  const statusTxt = st.state === 'running'
    ? `▶ ${st.hms} (Rodando)`
    : (st.state === 'paused' ? `❚❚ ${st.hms} (Pausado)` : '⏹ Cronômetro parado');

  const menu = Menu.buildFromTemplate([
    { label: statusTxt, enabled: false },
    ...(st.contract ? [{ label: `📁 ${st.contract}`, enabled: false }] : []),
    { type: 'separator' },
    { label: st.state === 'running' ? '⏸️ Pausar' : '▶ Retomar / Iniciar', click: () => { if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('ts:command', 'pause-resume'); } },
    { label: '⏹ Finalizar & Salvar', enabled: st.state !== 'stopped', click: () => { if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('ts:command', 'finish'); } },
    { type: 'separator' },
    { label: '📌 Mostrar / Ocultar Mini-Timer', click: () => toggleMiniWindow() },
    { label: '🖥️ Abrir Time Studio', click: () => restoreMainWindow() },
    { type: 'separator' },
    { label: '✕ Fechar Aplicativo', click: () => { isQuitting = true; app.quit(); } }
  ]);
  tray.setContextMenu(menu);
  tray.setToolTip(st.state === 'stopped' ? 'Time Studio • DRE Jurídico' : `${statusTxt}${st.contract ? ' · ' + st.contract : ''}`);
}

function restoreMainWindow() {
  if (!mainWin || mainWin.isDestroyed()) return;
  if (mainWin.isMinimized()) mainWin.restore();
  mainWin.show();
  mainWin.focus();
}

function createMiniWindow() {
  if (miniWin && !miniWin.isDestroyed()) {
    miniWin.show();
    return;
  }
  const { workArea } = screen.getPrimaryDisplay();
  const winW = 356;
  const winH = 44;
  miniWin = new BrowserWindow({
    width: winW,
    height: winH,
    x: workArea.x + workArea.width - winW - 12,
    y: workArea.y + workArea.height - winH - 6,
    frame: false,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    transparent: false,
    backgroundColor: '#010E38',
    icon: ICON_ICO,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  miniWin.setAlwaysOnTop(true, 'screen-saver');
  miniWin.loadFile(path.join(__dirname, 'miniTimer.html'));
  miniWin.webContents.once('did-finish-load', () => updateTaskbarVisuals());
  miniWin.on('closed', () => { miniWin = null; });
}

function toggleMiniWindow() {
  if (miniWin && !miniWin.isDestroyed() && miniWin.isVisible()) {
    miniWin.hide();
  } else {
    createMiniWindow();
  }
}

function updateTaskbarVisuals() {
  if (!mainWin || mainWin.isDestroyed()) return;
  const st = lastState;
  if (st.state === 'running') {
    mainWin.setTitle(`▶ ${st.hms} • Time Studio`);
    mainWin.setIcon(createLiveStopwatchIcon(st.hms, 'running'));
    const minsLabel = st.minutes >= 100 ? '99' : String(Math.max(0, st.minutes));
    const key = 'run:' + minsLabel;
    if (key !== lastOverlayKey) {
      lastOverlayKey = key;
      const badge = createBadgeOverlayIcon(minsLabel, [22, 163, 74]);
      mainWin.setOverlayIcon(badge, `Em andamento: ${st.hms}`);
    }
  } else if (st.state === 'paused') {
    mainWin.setTitle(`❚❚ ${st.hms} • Time Studio`);
    mainWin.setIcon(createLiveStopwatchIcon(st.hms, 'paused'));
    if (lastOverlayKey !== 'paused') {
      lastOverlayKey = 'paused';
      const badge = createBadgeOverlayIcon('||', [217, 119, 6]);
      mainWin.setOverlayIcon(badge, `Pausado: ${st.hms}`);
    }
  } else {
    mainWin.setTitle('Time Studio • DRE Jurídico');
    if (lastOverlayKey !== 'stopped') {
      lastOverlayKey = 'stopped';
      mainWin.setIcon(nativeImage.createFromPath(ICON_PNG));
      mainWin.setOverlayIcon(null, '');
    }
  }

  if (miniWin && !miniWin.isDestroyed()) {
    const dotCol = st.state === 'running' ? '#22C55E' : (st.state === 'paused' ? '#F59E0B' : '#64748B');
    const js = `
      document.getElementById('m-clk').textContent=${JSON.stringify(st.hms)};
      document.getElementById('m-clk').style.color=${JSON.stringify(st.state === 'running' ? '#FDE047' : '#94A3B8')};
      document.getElementById('m-dot').style.background=${JSON.stringify(dotCol)};
      document.getElementById('m-dot').style.boxShadow=${JSON.stringify('0 0 8px ' + dotCol)};
      document.getElementById('m-ct').textContent=${JSON.stringify(st.contract || 'Cronômetro')};
      document.getElementById('m-pause').textContent=${JSON.stringify(st.state === 'running' ? '⏸️ Pausar' : (st.state === 'paused' ? '▶ Retomar' : '▶ Iniciar'))};
    `;
    miniWin.webContents.executeJavaScript(js).catch(() => {});
  }
}

function createWindow() {
  mainWin = new BrowserWindow({
    width: 470,
    height: 760,
    minWidth: 380,
    minHeight: 560,
    autoHideMenuBar: true,
    backgroundColor: '#010E38',
    icon: ICON_ICO,
    title: 'Time Studio • DRE Jurídico',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWin.loadURL(TARGET_URL);

  mainWin.on('minimize', () => {
    if (lastState.state === 'running' || lastState.state === 'paused') {
      createMiniWindow();
    }
  });

  mainWin.on('restore', () => {
    if (miniWin && !miniWin.isDestroyed() && miniWin.isVisible()) {
      miniWin.hide();
    }
  });

  mainWin.on('close', (e) => {
    if (!isQuitting && (lastState.state === 'running' || lastState.state === 'paused')) {
      e.preventDefault();
      mainWin.hide();
      createMiniWindow();
    }
  });

  mainWin.on('closed', () => {
    mainWin = null;
    if (miniWin && !miniWin.isDestroyed()) {
      miniWin.close();
    }
  });

  tray = new Tray(nativeImage.createFromPath(ICON_PNG));
  tray.on('double-click', restoreMainWindow);
  updateTrayMenu();
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => restoreMainWindow());
  app.whenReady().then(createWindow);
  app.on('before-quit', () => { isQuitting = true; });
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}

ipcMain.on('ts:timer-update', (_ev, payload) => {
  if (!payload || typeof payload !== 'object') return;
  const prevState = lastState.state;
  const prevHms = lastState.hms;
  const prevContract = lastState.contract;
  lastState = {
    state: payload.state || 'stopped',
    hms: payload.hms || '00:00:00',
    minutes: Number(payload.minutes || 0),
    contract: String(payload.contract || '')
  };
  if (prevState !== lastState.state || prevHms !== lastState.hms || prevContract !== lastState.contract) {
    updateTaskbarVisuals();
    updateTrayMenu();
  }
});

ipcMain.on('ts:mini-action', (_ev, action) => {
  if (action === 'hide-mini') {
    if (miniWin && !miniWin.isDestroyed()) miniWin.hide();
  } else if (action === 'pause-resume' || action === 'finish') {
    if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('ts:command', action);
  }
});
