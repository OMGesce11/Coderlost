import coreInit from '../../core/__init__.py?raw';
import coreModels from '../../core/models.py?raw';
import coreConfig from '../../core/config.py?raw';
import coreProviders from '../../core/providers.py?raw';
import corePool from '../../core/pool.py?raw';
import coreHandoff from '../../core/handoff.py?raw';
import coreAgents from '../../core/agents.py?raw';
import coreTools from '../../core/tools.py?raw';
import coreRunner from '../../core/runner.py?raw';
import cliInit from '../../cli/__init__.py?raw';
import cliMain from '../../cli/main.py?raw';
import kabukPy from '../../kabuk.py?raw';
import afterPack from '../../desktop/scripts/afterPack.cjs?raw';
import verifyBuild from '../../desktop/scripts/verify-build.cjs?raw';
import loadingHtml from '../../desktop/electron/loading.html?raw';
import errorHtml from '../../desktop/electron/error.html?raw';
import serverPy from '../../server.py?raw';
import serverSupportPy from '../../server_support.py?raw';
import requirements from '../../requirements-desktop.txt?raw';
import configExample from '../../config.example.json?raw';
import keysExample from '../../keys.example.json?raw';
import rootReadme from '../../README.md?raw';
import gitignore from '../../.gitignore?raw';
import desktopPackage from '../../desktop/package.json?raw';
import desktopLock from '../../desktop/package-lock.json?raw';
import desktopVite from '../../desktop/vite.config.ts?raw';
import desktopTsconfig from '../../desktop/tsconfig.json?raw';
import desktopHtml from '../../desktop/index.html?raw';
import desktopReadme from '../../desktop/README.md?raw';
import startLinux from '../../desktop/start-linux.sh?raw';
import startWindows from '../../desktop/start-windows.cmd?raw';
import electronMain from '../../desktop/electron/main.cjs?raw';
import electronPreload from '../../desktop/electron/preload.cjs?raw';
import appTsx from '../../desktop/src/App.tsx?raw';
import apiTs from '../../desktop/src/api.ts?raw';
import typesTs from '../../desktop/src/types.ts?raw';
import mainTsx from '../../desktop/src/main.tsx?raw';
import stylesCss from '../../desktop/src/styles.css?raw';
import sidebar from '../../desktop/src/components/Sidebar.tsx?raw';
import runScreen from '../../desktop/src/components/RunScreen.tsx?raw';
import agentsScreen from '../../desktop/src/components/AgentsScreen.tsx?raw';
import providersScreen from '../../desktop/src/components/ProvidersScreen.tsx?raw';
import handoffScreen from '../../desktop/src/components/HandoffScreen.tsx?raw';
import approvalCenter from '../../desktop/src/components/ApprovalCenter.tsx?raw';
import workspaceSidebar from '../../desktop/src/components/WorkspaceSidebar.tsx?raw';
import promptBar from '../../desktop/src/components/PromptBar.tsx?raw';
import inspectorPanel from '../../desktop/src/components/Inspector.tsx?raw';
import chatView from '../../desktop/src/components/ChatView.tsx?raw';
import settingsPanel from '../../desktop/src/components/SettingsPanel.tsx?raw';
import ui from '../../desktop/src/components/ui.tsx?raw';
import electronBuilder from '../../desktop/electron-builder.yml?raw';
import makeIcons from '../../desktop/scripts/make-icons.mjs?raw';
import buildBackendMjs from '../../desktop/scripts/build-backend.mjs?raw';
import buildBackendPy from '../../desktop/scripts/build_backend.py?raw';
import requirementsBuild from '../../requirements-build.txt?raw';
import buildSh from '../../build.sh?raw';
import buildPs1 from '../../build.ps1?raw';
import iconData from '../../desktop/build/icon.png?inline';
import iconIcoData from '../../desktop/build/icon.ico?inline';

export type SourceFile = { path: string; content: string; binary?: boolean };
const file = (path: string, content: string, binary = false): SourceFile => ({ path, content, binary });

const coreFiles = [
  file('core/__init__.py', coreInit), file('core/models.py', coreModels), file('core/config.py', coreConfig),
  file('core/providers.py', coreProviders), file('core/pool.py', corePool), file('core/handoff.py', coreHandoff),
  file('core/agents.py', coreAgents), file('core/tools.py', coreTools), file('core/runner.py', coreRunner),
];
const cliFiles = [file('cli/__init__.py', cliInit), file('cli/main.py', cliMain)];
const sharedFiles = [
  file('kabuk.py', kabukPy), file('config.example.json', configExample), file('keys.example.json', keysExample),
  file('README.md', rootReadme), file('.gitignore', gitignore),
];

export const DESKTOP_FILES: SourceFile[] = [
  ...sharedFiles, ...coreFiles, ...cliFiles,
  file('server.py', serverPy), file('server_support.py', serverSupportPy),
  file('requirements-desktop.txt', requirements), file('requirements-build.txt', requirementsBuild),
  file('desktop/electron-builder.yml', electronBuilder),
  file('desktop/scripts/make-icons.mjs', makeIcons), file('desktop/scripts/build-backend.mjs', buildBackendMjs),
  file('desktop/scripts/build_backend.py', buildBackendPy), file('desktop/scripts/afterPack.cjs', afterPack), file('desktop/scripts/verify-build.cjs', verifyBuild),
  file('desktop/electron/loading.html', loadingHtml), file('desktop/electron/error.html', errorHtml),
  file('build.sh', buildSh), file('build.ps1', buildPs1),
  file('desktop/build/icon.png', iconData, true), file('desktop/build/icon.ico', iconIcoData, true),
  file('desktop/package.json', desktopPackage), file('desktop/package-lock.json', desktopLock),
  file('desktop/vite.config.ts', desktopVite), file('desktop/tsconfig.json', desktopTsconfig),
  file('desktop/index.html', desktopHtml), file('desktop/README.md', desktopReadme),
  file('desktop/start-linux.sh', startLinux), file('desktop/start-windows.cmd', startWindows),
  file('desktop/electron/main.cjs', electronMain), file('desktop/electron/preload.cjs', electronPreload),
  file('desktop/src/App.tsx', appTsx), file('desktop/src/api.ts', apiTs), file('desktop/src/types.ts', typesTs),
  file('desktop/src/main.tsx', mainTsx), file('desktop/src/styles.css', stylesCss),
  file('desktop/src/components/Sidebar.tsx', sidebar), file('desktop/src/components/RunScreen.tsx', runScreen),
  file('desktop/src/components/AgentsScreen.tsx', agentsScreen), file('desktop/src/components/ProvidersScreen.tsx', providersScreen),
  file('desktop/src/components/HandoffScreen.tsx', handoffScreen), file('desktop/src/components/ApprovalCenter.tsx', approvalCenter),
  file('desktop/src/components/WorkspaceSidebar.tsx', workspaceSidebar), file('desktop/src/components/PromptBar.tsx', promptBar),
  file('desktop/src/components/Inspector.tsx', inspectorPanel), file('desktop/src/components/ChatView.tsx', chatView),
  file('desktop/src/components/SettingsPanel.tsx', settingsPanel), file('desktop/src/components/ui.tsx', ui),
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
