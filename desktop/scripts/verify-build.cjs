const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const os = require('node:os');

const desktopRoot = path.resolve(__dirname, '..');
const distRoot = path.resolve(desktopRoot, '..', 'dist');
const appRun = path.join(distRoot, 'linux-unpacked', 'AppRun');
const artifact = path.join(distRoot, 'Coderlost-x86_64.AppImage');
const required = ['set -e', 'APPDIR', 'find_free_port', 'CODERLOST_PORT', 'coderlost.log', 'notify-send'];
for (const file of [appRun, artifact]) {
  if (!fs.existsSync(file)) throw new Error(`Coderlost build doğrulaması başarısız; dosya yok: ${file}`);
}
const script = fs.readFileSync(appRun, 'utf8');
for (const marker of required) {
  if (!script.includes(marker)) throw new Error(`AppRun zorunlu işaret eksik: ${marker}`);
}
const syntax = spawnSync('bash', ['-n', appRun], { encoding: 'utf8' });
if (syntax.status !== 0) throw new Error(`AppRun bash sözdizimi hatası: ${syntax.stderr}`);
fs.chmodSync(appRun, 0o755);
fs.chmodSync(artifact, 0o755);
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'coderlost-appimage-check-'));
try {
  const extracted = spawnSync(artifact, ['--appimage-extract'], { cwd: temporary, encoding: 'utf8', timeout: 60000 });
  if (extracted.status !== 0) throw new Error(`AppImage açılamadı: ${extracted.stderr}`);
  const packagedAppRun = path.join(temporary, 'squashfs-root', 'AppRun');
  const packagedScript = fs.readFileSync(packagedAppRun, 'utf8');
  for (const marker of required) {
    if (!packagedScript.includes(marker)) throw new Error(`Paket içi AppRun zorunlu işaret eksik: ${marker}`);
  }
  console.log('[coderlost] Paket içi AppRun da doğrulandı.');
} finally {
  fs.rmSync(temporary, { recursive: true, force: true });
}
console.log(`[coderlost] AppRun doğrulandı ve çalıştırma izni verildi: ${artifact}`);
