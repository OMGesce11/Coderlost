/* Sitede paylaşılan sabit adresler: indirme ve dokümantasyon linkleri. */

export const REPO_URL = 'https://github.com/OMGesce11/Coderlost';
export const RELEASE_PAGE_URL = `${REPO_URL}/releases/tag/desktop-downloads`;
export const RELEASE_BASE = `${REPO_URL}/releases/download/desktop-downloads`;
export const APPIMAGE_URL = `${RELEASE_BASE}/Coderlost-x86_64.AppImage`;
export const SETUP_EXE_URL = `${RELEASE_BASE}/Coderlost-Setup-x64.exe`;
export const DOCS_URL = 'https://docs.coderlost.vercel.app';

/** localStorage'da saklanan sayfa tema rengini oku (sayfalar arası tutarlılık). */
const ACCENT_IDS = ['phosphor', 'ice', 'amber', 'violet'] as const;
export type AccentId = (typeof ACCENT_IDS)[number];

export function storedAccent(): AccentId {
  try {
    const saved = localStorage.getItem('coderlost.site.accent');
    return ACCENT_IDS.includes(saved as AccentId) ? (saved as AccentId) : 'phosphor';
  } catch {
    return 'phosphor';
  }
}
