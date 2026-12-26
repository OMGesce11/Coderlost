import JSZip from 'jszip';
import { packageFiles, type PackageKind } from './files';

export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function createSourcePackage(kind: PackageKind, onProgress: (percent: number) => void) {
  const zip = new JSZip();
  const root = zip.folder(kind === 'desktop' ? 'Coderlost-Desktop' : 'Coderlost-CLI')!;
  packageFiles(kind).forEach((item) => {
    if (item.binary) root.file(item.path, item.content.split(',')[1] || '', { base64: true });
    else root.file(item.path, item.content);
  });
  const blob = await zip.generateAsync(
    { type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } },
    (metadata) => onProgress(Math.round(metadata.percent)),
  );
  return blob;
}

export async function sha256(blob: Blob) {
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function copyText(text: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  const copied = document.execCommand('copy');
  textarea.remove();
  if (!copied) throw new Error('Kopyalama desteklenmiyor.');
}
