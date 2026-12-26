const { app, BrowserWindow, Notification, dialog, ipcMain, shell } = require('electron');
const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const net = require('node:net');
const path = require('node:path');
const fs = require('node:fs');

app.setName('Coderlost');
if (process.platform === 'win32') app.setAppUserModelId('com.coderlost.desktop');

const desktopRoot = path.resolve(__dirname, '..');
const projectRoot = path.resolve(desktopRoot, '..');
const token = randomBytes(32).toString('hex');
let port = Number(process.env.CODERLOST_PORT || process.env.KABUK_PORT || 0);
let apiUrl = '';
let backendProcess = null;
let mainWindow = null;
let logStream = null;
let logFile = process.env.CODERLOST_LOG || '';
let bridgeFailure = null;
let intentionalStop = false;
let errorVisible = false;
let starting = null;

function writeLog(message) {
  const line = `[${new Date().toISOString()}] ${message}`;
  if (logStream) logStream.write(`${line}\n`);
  console.log(line);
}

function prepareLog() {
  if (!logFile) logFile = path.join(app.getPath('userData'), 'logs', 'coderlost.log');
  fs.mkdirSync(path.dirname(logFile), { recursive: true });
  if (!process.env.CODERLOST_LOG) logStream = fs.createWriteStream(logFile, { flags: 'a' });
  writeLog(`Coderlost başlatılıyor · packaged=${app.isPackaged}`);
}

async function choosePort() {
  if (port > 0) {
    apiUrl = `http://127.0.0.1:${port}`;
    return;
  }
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  apiUrl = `http://127.0.0.1:${port}`;
  writeLog(`Boş port ayrıldı: ${port}`);
}

function pythonExecutable() {
  if (process.env.KABUK_PYTHON) return process.env.KABUK_PYTHON;
  const local = process.platform === 'win32'
    ? path.join(desktopRoot, '.venv', 'Scripts', 'python.exe')
    : path.join(desktopRoot, '.venv', 'bin', 'python');
  if (fs.existsSync(local)) return local;
  return process.platform === 'win32' ? 'py' : 'python3';
}

function startBridge() {
  bridgeFailure = null;
  intentionalStop = false;
  let executable;
  let args;
  let cwd = projectRoot;
  const env = { ...process.env, KABUK_TOKEN: token, CODERLOST_TOKEN: token, CODERLOST_PORT: String(port), PYTHONUNBUFFERED: '1' };
  if (app.isPackaged) {
    const workspace = path.join(app.getPath('userData'), 'workspace');
    fs.mkdirSync(workspace, { recursive: true });
    executable = path.join(process.resourcesPath, 'backend', process.platform === 'win32' ? 'coderlost-core.exe' : 'coderlost-core');
    args = ['--port', String(port), '--config', path.join(workspace, 'config.json'), '--keys', path.join(workspace, 'keys.json')];
    cwd = workspace;
  } else {
    executable = pythonExecutable();
    args = process.platform === 'win32' && path.basename(executable).toLowerCase() === 'py'
      ? ['-3', path.join(projectRoot, 'server.py'), '--port', String(port)]
      : [path.join(projectRoot, 'server.py'), '--port', String(port)];
  }
  if (!fs.existsSync(executable) && app.isPackaged) throw new Error(`Backend binary bulunamadı: ${executable}`);
  writeLog(`Backend başlatılıyor: ${executable} ${args.join(' ')}`);
  backendProcess = spawn(executable, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  backendProcess.stdout.on('data', (data) => writeLog(`[core] ${data.toString().trim()}`));
  backendProcess.stderr.on('data', (data) => writeLog(`[core:error] ${data.toString().trim()}`));
  backendProcess.on('error', (error) => {
    bridgeFailure = error;
    writeLog(`Backend spawn hatası: ${error.message}`);
  });
  backendProcess.on('exit', (code, signal) => {
    writeLog(`Backend kapandı: code=${code} signal=${signal}`);
    if (!intentionalStop && code !== 0) {
      bridgeFailure = new Error(`Backend beklenmedik şekilde kapandı (code=${code}, signal=${signal}).`);
      if (mainWindow && !errorVisible) void showFatalError(bridgeFailure);
    }
  });
}

async function waitForBridge(timeoutMs = 30000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (bridgeFailure) throw bridgeFailure;
    try {
      const response = await fetch(`${apiUrl}/api/health`, { headers: { 'X-KABUK-TOKEN': token }, signal: AbortSignal.timeout(1500) });
      if (response.ok) { writeLog('Backend sağlık kontrolü başarılı.'); return; }
    } catch { /* backend is starting */ }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Backend 30 saniyede sağlık kontrolüne cevap vermedi. Port: ${port}. Log: ${logFile}`);
}

function stopBridge() {
  intentionalStop = true;
  if (backendProcess && !backendProcess.killed) backendProcess.kill('SIGTERM');
  backendProcess = null;
}

async function createWindow() {
  if (mainWindow) return;
  mainWindow = new BrowserWindow({
    width: 1440, height: 920, minWidth: 1040, minHeight: 700,
    backgroundColor: '#0b0d0f', title: 'Coderlost', show: false, autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true,
      nodeIntegration: false, sandbox: true, devTools: true,
    },
  });
  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.on('closed', () => { mainWindow = null; });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  mainWindow.webContents.on('did-fail-load', (_event, code, description) => {
    if (code !== -3 && !errorVisible) void showFatalError(new Error(`Arayüz yüklenemedi: ${description} (${code})`));
  });
  await mainWindow.loadFile(path.join(__dirname, 'loading.html'));
}

async function loadApplication() {
  if (!mainWindow) return;
  if (process.env.KABUK_DEV_URL) await mainWindow.loadURL(process.env.KABUK_DEV_URL);
  else await mainWindow.loadFile(path.join(desktopRoot, 'dist', 'index.html'));
}

async function showFatalError(error) {
  if (errorVisible) return;
  errorVisible = true;
  const message = error instanceof Error ? error.message : String(error);
  writeLog(`AÇILIŞ HATASI: ${message}`);
  if (Notification.isSupported()) {
    new Notification({ title: 'Coderlost başlatılamadı', body: `${message}\nLog: ${logFile}` }).show();
  }
  if (mainWindow) {
    const query = `?error=${encodeURIComponent(message)}&log=${encodeURIComponent(logFile)}`;
    await mainWindow.loadFile(path.join(__dirname, 'error.html'), { search: query }).catch(() => undefined);
  }
  const choice = await dialog.showMessageBox({
    type: 'error', title: 'Coderlost başlatılamadı', message: 'Backend veya arayüz açılamadı.',
    detail: `${message}\n\nLog: ${logFile}`, buttons: ['Yeniden dene', 'Kapat'], defaultId: 0, cancelId: 1, noLink: true,
  });
  if (choice.response === 0) {
    errorVisible = false;
    stopBridge();
    await bootstrap();
  } else app.quit();
}

async function bootstrap() {
  if (starting) return starting;
  starting = (async () => {
    errorVisible = false;
    stopBridge();
    startBridge();
    await waitForBridge();
    await loadApplication();
  })();
  try { await starting; }
  catch (error) { await showFatalError(error); }
  finally { starting = null; }
}

const hasLock = app.requestSingleInstanceLock();
if (!hasLock) app.quit();
else {
  app.on('second-instance', () => {
    if (mainWindow) { if (mainWindow.isMinimized()) mainWindow.restore(); mainWindow.focus(); }
  });
  app.whenReady().then(async () => {
    prepareLog();
    ipcMain.handle('kabuk:bootstrap', () => ({ apiUrl, token, platform: process.platform }));
    ipcMain.handle('kabuk:open-external', (_event, url) => { if (/^https:\/\//.test(url)) return shell.openExternal(url); });
    ipcMain.handle('coderlost:restart', async () => { stopBridge(); await bootstrap(); });
    ipcMain.handle('coderlost:close', () => app.quit());
    ipcMain.handle('coderlost:notify', (_event, payload) => {
      if (Notification.isSupported()) new Notification({ title: String(payload.title || 'Coderlost'), body: String(payload.body || '') }).show();
    });
    await choosePort();
    await createWindow();
    await bootstrap();
  }).catch((error) => showFatalError(error));
  app.on('activate', async () => {
    if (BrowserWindow.getAllWindows().length === 0) { await createWindow(); await bootstrap(); }
  });
  app.on('before-quit', () => {
    intentionalStop = true;
    stopBridge();
    if (logStream) logStream.end();
  });
  app.on('window-all-closed', () => app.quit());
}
