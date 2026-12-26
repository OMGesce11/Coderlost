# Coderlost Desktop — tek komutla derleme (Windows)
# Kullanım: powershell -ExecutionPolicy Bypass -File .\build.ps1 [-Target win|web]
param([ValidateSet("win", "web")][string]$Target = "win")
$ErrorActionPreference = "Stop"

$Root = $PSScriptRoot
$Desktop = Join-Path $Root "desktop"

function Die([string]$Msg) { Write-Host "[hata] $Msg" -ForegroundColor Red; exit 1 }

# Fail-fast: zorunlu kaynaklar backend'den önce. Eksik bileşen tsc'de
# TS2307 ("Cannot find module './components/...'") olarak patlar.
$required = @(
  "src/App.tsx", "src/main.tsx", "src/api.ts", "src/types.ts",
  "src/components/WorkspaceSidebar.tsx", "src/components/PromptBar.tsx",
  "src/components/Inspector.tsx", "src/components/ChatView.tsx",
  "src/components/SettingsPanel.tsx", "src/components/ui.tsx"
)
$missing = $required | Where-Object { -not (Test-Path (Join-Path $Desktop $_)) }
if ($missing) {
  $missing | ForEach-Object { Write-Host "[hata] Dosya eksik: desktop/$_" -ForegroundColor Red }
  Die "Eksik dosya(lar) var; git pull ile repoyu güncelleyin."
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Die "Node.js 20+ gerekli: https://nodejs.org" }

if ($Target -ne "web") {
  $py = Get-Command py -ErrorAction SilentlyContinue
  if ($py) { $pyArgs = @("-3") } else { $pyArgs = @(); $py = Get-Command python -ErrorAction SilentlyContinue }
  if (-not $py) { Die "Python 3.10+ gerekli: https://www.python.org/downloads/" }

  $venv = Join-Path $Desktop ".venv"
  $venvPy = Join-Path $venv "Scripts\python.exe"
  if (-not (Test-Path $venvPy)) {
    & $py.Source @pyArgs -m venv $venv
    if ($LASTEXITCODE -ne 0) { Die "Sanal ortam oluşturulamadı (venv)." }
  }
  & $venvPy -m pip install --disable-pip-version-check -r (Join-Path $Root "requirements-build.txt")
  if ($LASTEXITCODE -ne 0) { Die "pip install başarısız." }
}

Push-Location $Desktop
try {
  if (Test-Path "package-lock.json") { npm ci --no-audit --no-fund; if ($LASTEXITCODE -ne 0) { npm install --no-audit --no-fund } }
  else { npm install --no-audit --no-fund }
  if ($LASTEXITCODE -ne 0) { Die "npm install başarısız." }

  npm run icons
  npm run build
  if ($LASTEXITCODE -ne 0) { Die "Frontend derlemesi (tsc/vite) başarısız." }
  if ($Target -eq "web") { Write-Host "[build] Tamam: desktop\dist\"; return }

  npm run build:backend
  if ($LASTEXITCODE -ne 0) { Die "Backend derlemesi başarısız." }

  npx electron-builder --win nsis --config electron-builder.yml --publish never
  if ($LASTEXITCODE -ne 0) { Die "electron-builder başarısız." }
  Write-Host "[build] Tamam: dist\Coderlost-Setup-x64.exe"
} finally {
  Pop-Location
}
