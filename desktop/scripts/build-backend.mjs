import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const desktopRoot = path.resolve(scriptDir, '..');
const local = process.platform === 'win32'
  ? path.join(desktopRoot, '.venv', 'Scripts', 'python.exe')
  : path.join(desktopRoot, '.venv', 'bin', 'python');
const python = process.env.KABUK_PYTHON || (fs.existsSync(local) ? local : process.platform === 'win32' ? 'py' : 'python3');
const script = path.join(scriptDir, 'build_backend.py');
const args = process.platform === 'win32' && path.basename(python).toLowerCase() === 'py' ? ['-3', script] : [script];
const result = spawnSync(python, args, { cwd: desktopRoot, stdio: 'inherit', env: process.env });
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status || 1);
