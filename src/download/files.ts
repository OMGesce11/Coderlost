/**
 * Kaynak paketi manifesti.
 *
 * Dosya içerikleri build sırasında `import.meta.glob` ile gömülür.
 * Statik `?raw` import'larının aksine glob, dosyayı bulamazsa build'i
 * patlatmaz; ilgili girdi boş içerikle listelenir ve aşağıdaki
 * `checkSourceManifest()` ile raporlanır (güvenli fallback).
 */

type RawMap = Record<string, string>;

const coreRaw = import.meta.glob('../../core/*.py', { eager: true, query: '?raw', import: 'default' }) as unknown as RawMap;
const cliRaw = import.meta.glob('../../cli/*.py', { eager: true, query: '?raw', import: 'default' }) as unknown as RawMap;
const rootRaw = import.meta.glob(
  [
    '../../server.py',
    '../../server_support.py',
    '../../kabuk.py',
    '../../requirements-desktop.txt',
    '../../requirements-build.txt',
    '../../config.example.json',
    '../../keys.example.json',
    '../../README.md',
    '../../.gitignore',
    '../../build.sh',
    '../../build.ps1',
    '../../desktop/electron-builder.yml',
    '../../desktop/package.json',
    '../../desktop/package-lock.json',
    '../../desktop/vite.config.ts',
    '../../desktop/tsconfig.json',
    '../../desktop/index.html',
    '../../desktop/README.md',
    '../../desktop/start-linux.sh',
    '../../desktop/start-windows.cmd',
  ],
  // Açık desen sayesinde .gitignore da yakalanır (Vite glob'unun dot seçeneği yoktur).
  { eager: true, query: '?raw', import: 'default' },
) as unknown as RawMap;
const desktopSrcRaw = import.meta.glob(
  ['../../desktop/src/**/*.tsx', '../../desktop/src/**/*.ts', '../../desktop/src/**/*.css'],
  { eager: true, query: '?raw', import: 'default' },
) as unknown as RawMap;
const desktopElectronRaw = import.meta.glob(
  ['../../desktop/electron/*.cjs', '../../desktop/electron/*.html'],
  { eager: true, query: '?raw', import: 'default' },
) as unknown as RawMap;
const desktopScriptsRaw = import.meta.glob(
  ['../../desktop/scripts/*.cjs', '../../desktop/scripts/*.mjs', '../../desktop/scripts/*.py'],
  { eager: true, query: '?raw', import: 'default' },
) as unknown as RawMap;
const buildIconsRaw = import.meta.glob(
  ['../../desktop/build/icon.png', '../../desktop/build/icon.ico'],
  { eager: true, query: '?inline', import: 'default' },
) as unknown as RawMap;

function normalizeKey(key: string): string {
  let s = key.replace(/\\/g, '/');
  while (s.startsWith('../')) s = s.slice(3);
  while (s.startsWith('./')) s = s.slice(2);
  return s;
}

/** Glob anahtarında yolu bulur; dosya yoksa boş metin (güvenli fallback) döner. */
function lookupRaw(map: RawMap, path: string): string {
  const exact = Object.keys(map).find((k) => normalizeKey(k) === path);
  if (exact) return map[exact];
  const suffix = Object.keys(map).find((k) => normalizeKey(k).endsWith(`/${path}`));
  return suffix ? map[suffix] : '';
}

export type SourceFile = { path: string; content: string; binary?: boolean };

const fromMap = (map: RawMap, path: string, binary = false): SourceFile => ({
  path,
  content: lookupRaw(map, path),
  binary,
});

const coreFiles: SourceFile[] = [
  'core/__init__.py', 'core/models.py', 'core/config.py', 'core/providers.py', 'core/pool.py',
  'core/handoff.py', 'core/agents.py', 'core/tools.py', 'core/runner.py',
].map((path) => fromMap(coreRaw, path));

const cliFiles: SourceFile[] = ['cli/__init__.py', 'cli/main.py'].map((path) => fromMap(cliRaw, path));

const sharedFiles: SourceFile[] = [
  'kabuk.py', 'config.example.json', 'keys.example.json', 'README.md', '.gitignore',
].map((path) => fromMap(rootRaw, path));

const startLinux = lookupRaw(rootRaw, 'desktop/start-linux.sh');
const startWindows = lookupRaw(rootRaw, 'desktop/start-windows.cmd');

export const DESKTOP_FILES: SourceFile[] = [
  ...sharedFiles,
  ...coreFiles,
  ...cliFiles,
  fromMap(rootRaw, 'server.py'),
  fromMap(rootRaw, 'server_support.py'),
  fromMap(rootRaw, 'requirements-desktop.txt'),
  fromMap(rootRaw, 'requirements-build.txt'),
  fromMap(rootRaw, 'desktop/electron-builder.yml'),
  fromMap(desktopScriptsRaw, 'desktop/scripts/make-icons.mjs'),
  fromMap(desktopScriptsRaw, 'desktop/scripts/build-backend.mjs'),
  fromMap(desktopScriptsRaw, 'desktop/scripts/build_backend.py'),
  fromMap(desktopScriptsRaw, 'desktop/scripts/afterPack.cjs'),
  fromMap(desktopScriptsRaw, 'desktop/scripts/verify-build.cjs'),
  fromMap(desktopElectronRaw, 'desktop/electron/loading.html'),
  fromMap(desktopElectronRaw, 'desktop/electron/error.html'),
  fromMap(desktopElectronRaw, 'desktop/electron/main.cjs'),
  fromMap(desktopElectronRaw, 'desktop/electron/preload.cjs'),
  fromMap(rootRaw, 'build.sh'),
  fromMap(rootRaw, 'build.ps1'),
  fromMap(buildIconsRaw, 'desktop/build/icon.png', true),
  fromMap(buildIconsRaw, 'desktop/build/icon.ico', true),
  fromMap(rootRaw, 'desktop/package.json'),
  fromMap(rootRaw, 'desktop/package-lock.json'),
  fromMap(rootRaw, 'desktop/vite.config.ts'),
  fromMap(rootRaw, 'desktop/tsconfig.json'),
  fromMap(rootRaw, 'desktop/index.html'),
  fromMap(rootRaw, 'desktop/README.md'),
  fromMap(rootRaw, 'desktop/start-linux.sh'),
  fromMap(rootRaw, 'desktop/start-windows.cmd'),
  fromMap(desktopSrcRaw, 'desktop/src/App.tsx'),
  fromMap(desktopSrcRaw, 'desktop/src/api.ts'),
  fromMap(desktopSrcRaw, 'desktop/src/types.ts'),
  fromMap(desktopSrcRaw, 'desktop/src/main.tsx'),
  fromMap(desktopSrcRaw, 'desktop/src/styles.css'),
  fromMap(desktopSrcRaw, 'desktop/src/components/Sidebar.tsx'),
  fromMap(desktopSrcRaw, 'desktop/src/components/RunScreen.tsx'),
  fromMap(desktopSrcRaw, 'desktop/src/components/AgentsScreen.tsx'),
  fromMap(desktopSrcRaw, 'desktop/src/components/ProvidersScreen.tsx'),
  fromMap(desktopSrcRaw, 'desktop/src/components/HandoffScreen.tsx'),
  fromMap(desktopSrcRaw, 'desktop/src/components/ApprovalCenter.tsx'),
  fromMap(desktopSrcRaw, 'desktop/src/components/WorkspaceSidebar.tsx'),
  fromMap(desktopSrcRaw, 'desktop/src/components/PromptBar.tsx'),
  fromMap(desktopSrcRaw, 'desktop/src/components/Inspector.tsx'),
  fromMap(desktopSrcRaw, 'desktop/src/components/ChatView.tsx'),
  fromMap(desktopSrcRaw, 'desktop/src/components/SettingsPanel.tsx'),
  fromMap(desktopSrcRaw, 'desktop/src/components/ui.tsx'),
];

export const CLI_FILES: SourceFile[] = [...sharedFiles, ...coreFiles, ...cliFiles];

export const START_SCRIPTS = {
  linux: { filename: 'start-linux.sh', content: startLinux },
  windows: { filename: 'start-windows.cmd', content: startWindows },
};

export const INSTALL_GUIDES = {
  linux: {
    name: 'CachyOS / Linux', short: 'Linux', command: 'cd desktop && bash start-linux.sh',
    cliCommand: 'python3 kabuk.py init', requirement: 'Python 3.10+ · Node.js 20+ · python3-venv',
    steps: ['ZIP’i bir klasöre çıkarın.', 'Terminalde desktop klasörüne geçin.', 'start-linux.sh bağımlılıkları kursun ve uygulamayı açsın.'],
  },
  windows: {
    name: 'Windows 10 / 11', short: 'Windows', command: 'cd desktop && start-windows.cmd',
    cliCommand: 'py kabuk.py init', requirement: 'Python 3 · Node.js 20+ · PowerShell / CMD',
    steps: ['ZIP’i bir klasöre çıkarın.', 'CMD veya PowerShell’de desktop klasörüne geçin.', 'start-windows.cmd sanal ortamı ve arayüzü başlatsın.'],
  },
} as const;

export type OSKey = keyof typeof INSTALL_GUIDES;
export type PackageKind = 'desktop' | 'cli';

export function packageFiles(kind: PackageKind) {
  return kind === 'desktop' ? DESKTOP_FILES : CLI_FILES;
}

export function sourceBytes(item: SourceFile) {
  if (!item.binary) return new TextEncoder().encode(item.content).length;
  const base64 = item.content.split(',')[1] || '';
  return Math.floor(base64.length * 3 / 4) - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0);
}

export function packageBytes(kind: PackageKind) {
  return packageFiles(kind).reduce((total, item) => total + sourceBytes(item), 0);
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/* ------------------------------------------------------------------ */
/*  Manifest kontrolü: eksik dosyaları raporla, sessiz geçme.          */
/* ------------------------------------------------------------------ */

export type SourceManifestCheck = { kind: PackageKind; total: number; missing: string[] };

export function checkSourceManifest(kind: PackageKind): SourceManifestCheck {
  const files = packageFiles(kind);
  return {
    kind,
    total: files.length,
    missing: files.filter((f) => !f.content).map((f) => f.path),
  };
}

export const SOURCE_MANIFEST_CHECKS: Record<PackageKind, SourceManifestCheck> = {
  desktop: checkSourceManifest('desktop'),
  cli: checkSourceManifest('cli'),
};

for (const check of Object.values(SOURCE_MANIFEST_CHECKS)) {
  if (check.missing.length > 0) {
    console.warn(
      `[Coderlost Kaynak Manifesti] ${check.kind} paketinde ${check.missing.length} dosya bulunamadı; boş bırakıldı:`,
      check.missing.join(', '),
    );
  }
}
