const { app, BrowserWindow, ipcMain, screen } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const { spawn } = require('child_process');

let mainWindow = null;
let spectatorWindow = null;
let mlProcess = null;
let spawnedMlByUs = false;

function getAppBasePath() {
  return path.resolve(__dirname, '..');
}

function getMlServerScriptPath() {
  const inPackagedBackend = path.join(process.resourcesPath || '', 'backend', 'Rc F1 software', 'ml_server.py');
  if (fs.existsSync(inPackagedBackend)) return inPackagedBackend;
  const inAppDir = path.join(getAppBasePath(), 'ml_server.py');
  if (fs.existsSync(inAppDir)) return inAppDir;
  const inWorkspace = path.resolve(app.getAppPath(), '..', 'ml_server.py');
  if (fs.existsSync(inWorkspace)) return inWorkspace;
  return inAppDir;
}

function checkMlHealth() {
  return new Promise((resolve) => {
    const req = http.get('http://127.0.0.1:5000/health', { timeout: 1200 }, (res) => {
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function ensureMlServerRunning() {
  const alreadyAlive = await checkMlHealth();
  if (alreadyAlive) {
    console.log('[Vinewood F1 Desktop] Connected to running ML server on 127.0.0.1:5000');
    return;
  }

  const scriptPath = getMlServerScriptPath();
  if (!fs.existsSync(scriptPath)) {
    console.error('[Vinewood F1 Desktop] ml_server.py not found at:', scriptPath);
    return;
  }

  const cwd = path.dirname(scriptPath);
  const candidates = [process.env.VINEWOOD_PYTHON, 'python', 'py'].filter(Boolean);
  const userDataDir = app.getPath('userData');
  console.log('[Vinewood F1 Desktop] Launching Python YOLO11n backend:', scriptPath);

  const launchWith = (idx) => {
    if (idx >= candidates.length) {
      console.error('[Vinewood F1 Desktop] No Python interpreter found on PATH (tried python, py).');
      return;
    }
    const pythonExe = candidates[idx];
    const args = pythonExe === 'py' ? ['-3', '-u', scriptPath] : ['-u', scriptPath];
    mlProcess = spawn(pythonExe, args, {
      cwd,
      env: { ...process.env, PYTHONUNBUFFERED: '1', VINEWOOD_DATA_DIR: userDataDir },
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    spawnedMlByUs = true;

    mlProcess.on('error', (err) => {
      if (err && err.code === 'ENOENT') {
        launchWith(idx + 1);
      } else {
        console.error('[Vinewood F1 Desktop] Failed to spawn Python backend:', err);
      }
    });
    mlProcess.stdout.on('data', (chunk) => {
      process.stdout.write(`[ML] ${chunk}`);
    });
    mlProcess.stderr.on('data', (chunk) => {
      process.stderr.write(`[ML ERR] ${chunk}`);
    });
    mlProcess.on('exit', (code) => {
      console.log(`[Vinewood F1 Desktop] ML process exited with code ${code}`);
      mlProcess = null;
    });
  };

  launchWith(0);
}

function getDisplayListPayload() {
  const primary = screen.getPrimaryDisplay();
  return screen.getAllDisplays().map((d, idx) => ({
    id: d.id,
    index: idx,
    label: d.label || (d.id === primary.id ? 'Primary Monitor' : `External Monitor ${idx + 1}`),
    isPrimary: d.id === primary.id,
    bounds: d.bounds,
    workArea: d.workArea,
  }));
}

function notifyDisplaysUpdated() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('vinewood:displays-changed', getDisplayListPayload());
  }
}

function notifySpectatorStatus() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const open = !!(spectatorWindow && !spectatorWindow.isDestroyed());
  const isFullscreen = open ? spectatorWindow.isFullScreen() : false;
  const bounds = open ? spectatorWindow.getBounds() : null;
  mainWindow.webContents.send('vinewood:spectator-state', {
    open,
    isFullscreen,
    bounds,
    displays: getDisplayListPayload(),
  });
}

function loadRoute(win, isSpectator) {
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    const u = new URL(devUrl);
    if (isSpectator) u.searchParams.set('view', 'spectator');
    return win.loadURL(u.toString());
  }
  const distHtml = path.join(getAppBasePath(), 'dist', 'index.html');
  return win.loadFile(distHtml, isSpectator ? { query: { view: 'spectator' } } : {});
}

function createMainWindow() {
  const primary = screen.getPrimaryDisplay();
  const iconPath = path.join(getAppBasePath(), 'build', 'icon.ico');

  mainWindow = new BrowserWindow({
    x: primary.workArea.x + 20,
    y: primary.workArea.y + 10,
    width: Math.min(1480, primary.workArea.width - 30),
    height: Math.min(920, primary.workArea.height - 20),
    minWidth: 1100,
    minHeight: 720,
    title: 'Vinewood F1 Race — AI Lap Timing System',
    backgroundColor: '#06090E',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  mainWindow.maximize();
  void loadRoute(mainWindow, false);

  mainWindow.on('closed', () => {
    mainWindow = null;
    if (spectatorWindow && !spectatorWindow.isDestroyed()) {
      spectatorWindow.close();
    }
  });
}

function openSpectatorWindow(opts = {}) {
  const autoSecond = opts.autoPositionSecondMonitor !== false;
  const preferFullscreen = !!opts.fullscreen;
  const displays = getDisplayListPayload();
  const external = displays.find((d) => !d.isPrimary) || displays[1] || displays[0];
  const target = autoSecond && displays.length > 1 ? external : displays[0];

  if (spectatorWindow && !spectatorWindow.isDestroyed()) {
    if (target && autoSecond && displays.length > 1) {
      spectatorWindow.setBounds(target.bounds);
    }
    spectatorWindow.show();
    spectatorWindow.focus();
    notifySpectatorStatus();
    return { ok: true, display: target, monitorCount: displays.length };
  }

  const iconPath = path.join(getAppBasePath(), 'build', 'icon.ico');
  const winBounds = displays.length > 1 && autoSecond
    ? target.bounds
    : {
        x: target.workArea.x + 80,
        y: target.workArea.y + 60,
        width: Math.min(1280, target.workArea.width - 100),
        height: Math.min(720, target.workArea.height - 80),
      };

  spectatorWindow = new BrowserWindow({
    x: winBounds.x,
    y: winBounds.y,
    width: winBounds.width,
    height: winBounds.height,
    title: 'VINEWOOD F1 — LIVE RACE BROADCAST',
    backgroundColor: '#04060A',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    autoHideMenuBar: true,
    frame: !(displays.length > 1 && autoSecond),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  void loadRoute(spectatorWindow, true);

  spectatorWindow.once('ready-to-show', () => {
    if (!spectatorWindow || spectatorWindow.isDestroyed()) return;
    if (preferFullscreen || (displays.length > 1 && autoSecond)) {
      spectatorWindow.setFullScreen(true);
    }
    spectatorWindow.show();
    notifySpectatorStatus();
  });

  spectatorWindow.on('enter-full-screen', notifySpectatorStatus);
  spectatorWindow.on('leave-full-screen', notifySpectatorStatus);
  spectatorWindow.on('resize', notifySpectatorStatus);
  spectatorWindow.on('moved', notifySpectatorStatus);

  spectatorWindow.on('closed', () => {
    spectatorWindow = null;
    notifySpectatorStatus();
  });

  return { ok: true, display: target, monitorCount: displays.length };
}

ipcMain.handle('vinewood:get-displays', () => getDisplayListPayload());

ipcMain.handle('vinewood:open-spectator', (_evt, opts) => openSpectatorWindow(opts));

ipcMain.handle('vinewood:close-spectator', () => {
  if (spectatorWindow && !spectatorWindow.isDestroyed()) {
    spectatorWindow.close();
  }
  spectatorWindow = null;
  notifySpectatorStatus();
  return { ok: true };
});

ipcMain.handle('vinewood:set-spectator-fullscreen', (_evt, fullscreen) => {
  if (spectatorWindow && !spectatorWindow.isDestroyed()) {
    spectatorWindow.setFullScreen(!!fullscreen);
    notifySpectatorStatus();
    return { ok: true, isFullscreen: spectatorWindow.isFullScreen() };
  }
  return { ok: false, isFullscreen: false };
});

ipcMain.handle('vinewood:move-spectator-display', (_evt, displayId) => {
  if (!spectatorWindow || spectatorWindow.isDestroyed()) return { ok: false };
  const target = screen.getAllDisplays().find((d) => d.id === displayId);
  if (!target) return { ok: false };
  const wasFs = spectatorWindow.isFullScreen();
  if (wasFs) spectatorWindow.setFullScreen(false);
  spectatorWindow.setBounds(target.bounds);
  if (wasFs) spectatorWindow.setFullScreen(true);
  notifySpectatorStatus();
  return { ok: true };
});

ipcMain.on('vinewood:snapshot', (_evt, snapshot) => {
  if (spectatorWindow && !spectatorWindow.isDestroyed()) {
    spectatorWindow.webContents.send('vinewood:snapshot', snapshot);
  }
});

ipcMain.on('vinewood:spectator-ack', (_evt, ackPayload) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('vinewood:spectator-ack', ackPayload);
  }
});

app.whenReady().then(async () => {
  await ensureMlServerRunning();
  createMainWindow();

  screen.on('display-added', notifyDisplaysUpdated);
  screen.on('display-removed', notifyDisplaysUpdated);
  screen.on('display-metrics-changed', notifyDisplaysUpdated);
});

app.on('before-quit', () => {
  if (spawnedMlByUs && mlProcess) {
    try {
      mlProcess.kill();
    } catch {
      // Ignore cleanup errors
    }
    mlProcess = null;
  }
});

app.on('window-all-closed', () => {
  app.quit();
});
