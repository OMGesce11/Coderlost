# Coderlost Desktop — Electron + React + FastAPI

Bu klasör, mevcut `core/` Python kodunu değiştirmeden çalışan modern Desktop arayüzüdür. Önceki `desktop/app.py` Tkinter istemcisi de korunmuştur.

## Mimari

```text
server.py                    # Proje kökünde, tek yeni ince Python köprüsü
requirements-desktop.txt     # FastAPI + Uvicorn + Pydantic

desktop/
├── electron/
│   ├── main.cjs             # Python process, token, BrowserWindow yaşam döngüsü
│   └── preload.cjs          # contextIsolation + güvenli bootstrap IPC
├── src/
│   ├── App.tsx              # Snapshot, WebSocket, log/fiş ve ekran durumu
│   ├── api.ts               # Tokenlı REST + reconnecting WebSocket
│   ├── types.ts             # Core sözleşmeleri
│   ├── styles.css           # Tailwind + koyu Desktop tasarım sistemi
│   └── components/
│       ├── Sidebar.tsx
│       ├── RunScreen.tsx
│       ├── AgentsScreen.tsx
│       ├── ProvidersScreen.tsx
│       ├── HandoffScreen.tsx
│       ├── ApprovalCenter.tsx
│       └── ui.tsx
├── index.html
├── package.json
├── vite.config.ts
├── tsconfig.json
├── start-linux.sh
└── start-windows.cmd
```

Electron, her oturumda rastgele token üretir. Python FastAPI yalnızca `127.0.0.1:8767` üzerinde dinler ve bütün REST/WebSocket isteklerinde bu tokenı ister. Renderer, tokenı Node entegrasyonu olmadan izole preload IPC üzerinden alır. API snapshot’larına secret anahtarlar eklenmez.

## CachyOS / Linux — tek komut

```bash
cd desktop && bash start-linux.sh
```

Script:

1. `desktop/.venv` yoksa Python sanal ortamı oluşturur.
2. `requirements-desktop.txt` bağımlılıklarını kurar.
3. `npm install` çalıştırır.
4. Vite ve Electron’u başlatır; Electron da mevcut Python core köprüsünü açar.

## Windows — tek komut

```cmd
cd desktop && start-windows.cmd
```

Python 3 ve Node.js 20+ (22 önerilir) önceden kurulu olmalıdır. Script `.venv`, FastAPI ve npm bağımlılıklarını hazırlayıp aynı geliştirme kabuğunu açar.

## Manuel geliştirme

```bash
# Proje kökünde
python3 -m venv desktop/.venv
desktop/.venv/bin/python -m pip install -r requirements-desktop.txt

cd desktop
npm install
npm run dev
```

Windows’ta Python yolu `desktop/.venv/Scripts/python.exe` olur.

## Production arayüzü

```bash
cd desktop
npm run preview
```

Bu komut TypeScript kontrolü ve Vite production build yapar, ardından Electron `dist/index.html` dosyasını açar. Python bağımlılıklarının start scriptiyle bir kez kurulmuş olması gerekir.

## Tek komutla yerel derleme

Proje kökünde:

```bash
# CachyOS / Linux
bash build.sh

# Windows PowerShell
powershell -ExecutionPolicy Bypass -File .\build.ps1
```

Scriptler Node.js 20+ ve Python 3.10+ kontrolü yapar, sanal ortamı ve tüm bağımlılıkları kurar, ikonları/backend’i derler ve installer’ı üretir. `ensurepip` yoksa root gerektirmeden bağımsız `uv` Python kurulumuna geçer.

## AppImage ve Windows Setup.exe üretimi

Paketler, kullanıcının ayrı Python veya FastAPI kurmasına gerek kalmaması için `coderlost-core` backend’ini de PyInstaller ile tek binary olarak içerir. Electron packaged modda bu binary’yi `process.resourcesPath/backend` altından başlatır. Config, keys ve handoff dosyaları kullanıcının yazılabilir `userData/workspace` klasöründedir.

### CachyOS / Linux AppImage

```bash
cd desktop
python3 -m venv .venv
.venv/bin/python -m pip install -r ../requirements-build.txt
npm install
npm run dist:linux
```

Çıktı: `dist/Coderlost-x86_64.AppImage`

```bash
chmod +x dist/Coderlost-x86_64.AppImage
./dist/Coderlost-x86_64.AppImage
```

### Windows NSIS Setup.exe

Windows’ta CMD veya PowerShell:

```cmd
cd desktop
py -3 -m venv .venv
.venv\Scripts\python.exe -m pip install -r ..\requirements-build.txt
npm install
npm run dist:win
```

Çıktı: `dist/Coderlost-Setup-*.exe`

NSIS paketi kullanıcı bazlı kurulur, kurulum dizini değiştirilebilir ve Desktop/Başlat Menüsü kısayolu oluşturur. Kod imzalama sertifikası zorunlu değildir; kurumsal dağıtım için Windows sertifikasıyla imzalanması önerilir.

### Neden iki ayrı işletim sistemi?

PyInstaller ve Electron native hedefleri bulundukları işletim sistemine göre üretir. Linux AppImage Linux’ta, Windows exe Windows’ta derlenir. `.github/workflows/release.yml` bu iki işi `ubuntu-latest` ve `windows-latest` üzerinde ayrı çalıştırır ve gerçek artifact’leri yükler. Çapraz derlenmiş gibi gösterilen bir hedef yoktur.

```bash
# Vite/TypeScript kontrolü dışında yalnızca backend üretmek için
npm run build:backend
```

`npm run icons`, `desktop/build/icon.png` kaynağından Windows `icon.ico` üretir. Build scriptleri yayınlama yapmaz (`--publish never`).

## Ekranlar

- **Run:** Fast/Pipeline/Handoff, başlat/durdur, resume, sınırsız ajan kartları, canlı filtreli log ve token akışı.
- **Agents:** Sınırsız ekle/düzenle/sil, rol/prompt/model/provider, `arena-auto`, araç yetkileri, koşul ve retry.
- **Providers & Pool:** Sınırsız credential, Arena/özel base_url, gerçek model testi, aktif/cooldown/offline durumları ve canlı sayaç.
- **Handoff & Checkpoint:** Canlı Markdown önizleme, dirty-state korumalı editör, checkpoint/resume/rollback ve git diff.
- **Security Approval:** Komut, mevcut/önerilen içerik veya unified diff; tehlikeli ve workspace dışı rozetleriyle Onayla/Reddet.

## Güvenlik notları

- Core dosyalarına dokunulmaz; köprü mevcut sınıfların public metotlarını kullanır.
- Yapılandırma, görev çalışırken değiştirilemez.
- Shell ve dosya yazmaları core onay akışından geçer; kartı kapatmak veya backdrop’a tıklamak onay vermez.
- `contextIsolation` ve `sandbox` açıktır; renderer’da Node integration kapalıdır.
- `keys.json`, `.kabuk/`, `.venv/` ve `node_modules/` Git dışında tutulur.
- HANDOFF düzenlemesi gerçek dosyayı değiştirir; core sonraki canlı olayda kendi state’inden ilgili bölümleri yeniden üretebilir.
