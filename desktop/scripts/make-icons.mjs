import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pngToIco from 'png-to-ico';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const desktopRoot = path.resolve(scriptDir, '..');
const source = path.join(desktopRoot, 'build', 'icon.png');
const target = path.join(desktopRoot, 'build', 'icon.ico');
const png = await fs.readFile(source);
if (png.length < 1000) throw new Error('desktop/build/icon.png bulunamadı veya geçersiz.');
const ico = await pngToIco(source);
await fs.writeFile(target, ico);
console.log(`[icons] ${path.relative(desktopRoot, target)} üretildi (${ico.length} bayt).`);
