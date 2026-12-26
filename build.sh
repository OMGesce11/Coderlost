#!/usr/bin/env bash
# Coderlost Desktop — tek komutla derleme (Linux / CachyOS)
#
# Kullanım:
#   bash build.sh           Linux AppImage üretir (varsayılan)
#   bash build.sh linux     Linux AppImage üretir
#   bash build.sh win       Windows NSIS Setup.exe üretir (Windows'ta çalıştırın)
#   bash build.sh web       Yalnızca frontend'i derler (tsc + vite build), hızlı kontrol
#
# Sıra bilinçli olarak fail-fast'tir: önce kaynak dosyalar ve TypeScript
# kontrol edilir, Python backend'i (PyInstaller, ~1-2 dk) en sona bırakılır.
# Böylece eksik bir bileşen dosyası, uzun backend derlemesinden SONRA
# "Cannot find module './components/...'" (TS2307) olarak patlamaz.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DESKTOP="$ROOT/desktop"
TARGET="${1:-linux}"

info() { echo "[build] $*"; }
die() { echo "[hata] $*" >&2; exit 1; }

case "$TARGET" in
  linux|win|web) ;;
  *) die "Bilinmeyen hedef: $TARGET (kullanım: bash build.sh [linux|win|web])" ;;
esac

# --- 0) Fail-fast: zorunlu kaynak dosyaları backend'den ÖNCE kontrol et ----
# App.tsx şu bileşenleri import ediyor; biri eksikse tsc TS2307 verir ve
# satır içi callback parametreleri de "implicitly any" (TS7006) olur.
required_files=(
  "src/App.tsx"
  "src/main.tsx"
  "src/api.ts"
  "src/types.ts"
  "src/components/WorkspaceSidebar.tsx"
  "src/components/PromptBar.tsx"
  "src/components/Inspector.tsx"
  "src/components/ChatView.tsx"
  "src/components/SettingsPanel.tsx"
  "src/components/ui.tsx"
)
missing=0
for rel in "${required_files[@]}"; do
  if [ ! -f "$DESKTOP/$rel" ]; then
    echo "[hata] Dosya eksik: desktop/$rel" >&2
    missing=1
  fi
done
if [ "$missing" -ne 0 ]; then
  die "Eksik dosya(lar) var; derleme başlamadı. Bu dosyalar repoda mevcut — kopyanızı güncelleyin: git pull (veya taze clone) ve ./build.sh'i repo kökünden çalıştırın."
fi
info "Kaynak dosyalar tamam (desktop/src/components/* mevcut)."

# --- 1) Node.js kontrolü -----------------------------------------------------
command -v node >/dev/null 2>&1 || die "Node.js bulunamadı. Node 20+ kurun: https://nodejs.org"
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[ "$NODE_MAJOR" -ge 20 ] 2>/dev/null || die "Node 20+ gerekli, bulunan: $(node -v)"
info "Node $(node -v)"

# --- 2) Python sanal ortamı (yalnızca masaüstü hedefleri için) ---------------
if [ "$TARGET" != "web" ]; then
  command -v python3 >/dev/null 2>&1 || die "python3 bulunamadı. Python 3.10+ kurun."
  python3 -c 'import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)' \
    || die "Python 3.10+ gerekli, bulunan: $(python3 -V 2>&1)"
  info "Python $(python3 -V 2>&1 | awk '{print $2}')"

  VENV="$DESKTOP/.venv"
  if [ ! -x "$VENV/bin/python" ]; then
    info "Sanal ortam oluşturuluyor: desktop/.venv"
    rm -rf "$VENV"
    if ! python3 -m venv "$VENV" 2>/dev/null; then
      # ensurepip yok (örn. eksik python3-venv paketi) -> root gerektirmeyen uv yolu
      info "python3 -m venv başarısız (ensurepip eksik olabilir); uv deneniyor..."
      rm -rf "$VENV"
      if ! command -v uv >/dev/null 2>&1; then
        python3 -m pip install --user uv 2>/dev/null \
          || curl -LsSf https://astral.sh/uv/install.sh | sh
        export PATH="$HOME/.local/bin:$PATH"
      fi
      command -v uv >/dev/null 2>&1 || die "uv kurulamadı ve venv oluşturulamadı. 'sudo pacman -S python-venv' (veya distro eşdeğeri) deneyin."
      uv venv --seed "$VENV"
    fi
  fi
  PY="$VENV/bin/python"

  if "$PY" -m pip --version >/dev/null 2>&1; then
    "$PY" -m pip install --disable-pip-version-check -r "$ROOT/requirements-build.txt"
  else
    info "pip yok; uv pip ile kuruluyor..."
    uv pip install --python "$PY" -r "$ROOT/requirements-build.txt"
  fi
fi

# --- 3) Frontend bağımlılıkları + ikonlar ------------------------------------
cd "$DESKTOP"
if [ -f package-lock.json ]; then
  npm ci --no-audit --no-fund || npm install --no-audit --no-fund
else
  npm install --no-audit --no-fund
fi

# --- 4) Frontend derlemesi (tsc --noEmit && vite build) — backend'den ÖNCE ---
npm run icons
info "Frontend derleniyor (tsc + vite)..."
npm run build
if [ "$TARGET" = "web" ]; then
  info "Tamam: desktop/dist/ (web hedefi, masaüstü paketi üretilmedi)"
  exit 0
fi

# --- 5) Python backend (PyInstaller, tek binary) ------------------------------
info "Backend derleniyor (coderlost-core)..."
npm run build:backend

# --- 6) Electron paketi --------------------------------------------------------
if [ "$TARGET" = "win" ]; then
  info "Windows NSIS paketi üretiliyor..."
  npx electron-builder --win nsis --config electron-builder.yml --publish never
  info "Tamam: dist/Coderlost-Setup-x64.exe"
else
  info "Linux AppImage üretiliyor..."
  npx electron-builder --linux AppImage --config electron-builder.yml --publish never
  node scripts/verify-build.cjs
  info "Tamam: dist/Coderlost-x86_64.AppImage"
fi
