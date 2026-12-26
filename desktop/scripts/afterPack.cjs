const fs = require('node:fs');
const path = require('node:path');

const APP_RUN = `#!/usr/bin/env bash
set -e

APPDIR="\${APPDIR:-$(cd "$(dirname "$(readlink -f "$0")")" && pwd)}"
export APPDIR
export LD_LIBRARY_PATH="$APPDIR/usr/lib:\${LD_LIBRARY_PATH:-}"
export CODERLOST_LOG_DIR="\${XDG_STATE_HOME:-$HOME/.local/state}/coderlost/logs"
export CODERLOST_LOG="$CODERLOST_LOG_DIR/coderlost.log"
mkdir -p "$CODERLOST_LOG_DIR"
touch "$CODERLOST_LOG"
exec > >(tee -a "$CODERLOST_LOG") 2>&1

fail() {
  trap - ERR
  local message="$1"
  local code="\${2:-1}"
  printf '\n[Coderlost] HATA: %s\nLog: %s\n' "$message" "$CODERLOST_LOG" >&2
  if command -v notify-send >/dev/null 2>&1; then
    notify-send "Coderlost başlatılamadı" "$message\nLog: $CODERLOST_LOG" || true
  fi
  if command -v zenity >/dev/null 2>&1 && [ -n "\${DISPLAY:-}" ]; then
    zenity --error --title="Coderlost başlatılamadı" --text="$message\n\nLog: $CODERLOST_LOG" || true
  fi
  exit "$code"
}
trap 'fail "AppRun beklenmeyen bir hatayla durdu." "$?"' ERR

find_free_port() {
  local candidate
  for candidate in $(seq 8767 8866); do
    if command -v ss >/dev/null 2>&1; then
      if ! ss -ltn "sport = :$candidate" | grep -q "$candidate"; then
        printf '%s' "$candidate"
        return 0
      fi
    elif ! (echo >/dev/tcp/127.0.0.1/$candidate) >/dev/null 2>&1; then
      printf '%s' "$candidate"
      return 0
    fi
  done
  return 1
}

BIN="$APPDIR/coderlost"
[ -f "$BIN" ] || fail "GUI binary bulunamadı: $BIN" 2
[ -x "$BIN" ] || fail "GUI binary çalıştırılabilir değil: $BIN" 3
CODERLOST_PORT="$(find_free_port)" || fail "8767–8866 aralığında boş localhost portu bulunamadı." 4
export CODERLOST_PORT
export CODERLOST_CONFIG_HOME="\${XDG_CONFIG_HOME:-$HOME/.config}/coderlost"
mkdir -p "$CODERLOST_CONFIG_HOME"

printf '[Coderlost] APPDIR=%s\n[Coderlost] Port=%s\n[Coderlost] Log=%s\n' "$APPDIR" "$CODERLOST_PORT" "$CODERLOST_LOG"
set +e
"$BIN" "$@"
STATUS=$?
set -e
if [ "$STATUS" -ne 0 ]; then
  fail "GUI/backend kapandı (exit=$STATUS). Ayrıntılar log dosyasında." "$STATUS"
fi
`;

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'linux') return;
  const target = path.join(context.appOutDir, 'AppRun');
  fs.writeFileSync(target, APP_RUN, { mode: 0o755 });
  fs.chmodSync(target, 0o755);
  const executable = path.join(context.appOutDir, 'coderlost');
  if (fs.existsSync(executable)) fs.chmodSync(executable, 0o755);
  console.log(`[coderlost] AppRun yazıldı: ${target}`);
};
