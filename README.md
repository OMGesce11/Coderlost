<div align="center">

# 🧭 Coderlost

### Dinamik çoklu ajan orkestratörü — CLI · Electron Desktop · Web önizleme

Aynı `core/` motoru üzerinde çalışan, ajan ve API anahtarı sayısında
**yapay sınır tanımayan**, checkpoint'li ve onay kontrollü bir geliştirme yardımcısı.

[![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?style=flat-square&logo=python&logoColor=white)](#)
[![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white)](#)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](#)
[![Electron](https://img.shields.io/badge/Electron-Desktop-47848F?style=flat-square&logo=electron&logoColor=white)](#)
[![FastAPI](https://img.shields.io/badge/FastAPI-Bridge-009688?style=flat-square&logo=fastapi&logoColor=white)](#)

[Hızlı Başlangıç](#hizli-baslangic) · [Arayüzler](#arayuzler) · [Çoklu Ajan](#coklu-ajan) · [Sağlayıcı Havuzu](#saglayici-havuzu) · [Desktop Build](#desktop-build) · [Güvenlik](#guvenlik) · [Proje Yapısı](#proje-yapisi)

</div>

---

## ✨ Öne çıkanlar

| | Özellik | Açıklama |
|---|---|---|
| 🤖 | **Sınırsız ajan & credential** | 4 ajan / 20 anahtar gibi yapay sınırlar yok; istediğin kadar ekle |
| 🔑 | **Akıllı key havuzu** | Anahtar/model rotasyonu, `429` + `Retry-After` cooldown, offline yedek |
| 💾 | **Checkpoint & rollback** | `HANDOFF.md` + `state.json` + git diff ile kaldığın yerden devam et |
| 🛡️ | **Onay kontrollü araçlar** | Shell/dosya işlemleri onaylı; tehlikeli ve workspace dışı işler ayrıca işaretli |
| 📋 | **Durum fişi protokolü** | Model, kısa JSON fişiyle rapor verir — geçersiz JSON "başarı" sayılmaz |
| 🧩 | **14 servis kataloğu** | Groq, OpenRouter, Anthropic, Gemini, Ollama, LM Studio ve daha fazlası |

> [!IMPORTANT]
> Bulut havuzu **sınırsız kullanım sağlamaz**. Rotasyon, cooldown ve checkpoint; kota dolması ve ağ kesintisinin etkisini azaltır, sağlayıcı kotasını büyütmez.

## 🚀 Mimari

```mermaid
flowchart LR
    CLI["💻 CLI<br/>kabuk.py"] --> CORE
    TK["🖥️ Tkinter Desktop<br/>desktop/app.py"] --> CORE
    WEBAPI["🌐 FastAPI köprüsü<br/>server.py · 127.0.0.1:8767"] --> CORE
    EL["⚛️ Electron + React<br/>desktop/src"] -->|"tokenlı REST + WebSocket"| WEBAPI
    PREVIEW["🎨 Web önizleme<br/>src/ (Vite)"] -.-> CORE

    subgraph CORE["🧠 core/ — tek orkestratör"]
        direction TB
        RUN["runner · fast / pipeline / handoff"]
        POOL["pool · rotasyon + cooldown"]
        HAND["handoff · HANDOFF.md + checkpoint"]
        TOOLS["tools · onaylı shell / dosya / test"]
        RUN --> POOL
        RUN --> HAND
        RUN --> TOOLS
    end
```

Tek bir motor (`core/`), dört arayüz. CLI saf Python standart kütüphanesiyle çalışır;
Electron arayüzü aynı motora `server.py` üzerinden tokenlı ve yalnızca localhost'ta konuşur.
Web önizlemesi kökteki `src/` altındaki React/Vite prototipidir.

---

<a id="hizli-baslangic"></a>
## ⚡ Hızlı başlangıç

### 1) CLI — kurulum gerektirmez denecek kadar az

Python 3.10+ yeterli; runtime için `pip install` gerekmez.

```bash
cd /projenin/yolu
python3 kabuk.py init

# İlk credential — dilediğin kadar ekleyebilirsin
# '-' anahtarı gizli girişle okur (shell geçmişine yazılmaz)
python3 kabuk.py providers add-key groq - --model llama-3.3-70b-versatile
python3 kabuk.py providers add-key groq - --model llama-3.1-8b-instant

# Yerel yedekler (Ollama / LM Studio)
python3 kabuk.py providers add-key ollama '' --model llama3.1:8b
python3 kabuk.py providers add-key lmstudio '' --model local-model
```

<details>
<summary>📘 Windows (PowerShell) ve Tkinter notu</summary>

```powershell
cd C:\projenin\yolu
py kabuk.py init
py kabuk.py providers add-key groq 'gsk_BURAYA' --model llama-3.3-70b-versatile
py kabuk.py providers add-key ollama '' --model llama3.1:8b
```

Python.org Windows kurulumu Tcl/Tk içerir. Microsoft Store / minimal dağıtımlarda Tkinter olmayabilir.
Linux'ta Tkinter yoksa: `sudo apt install python3-tk` (Debian/Ubuntu).

</details>

### 2) Çalıştır

Global `--config`, `--keys`, `--yes` ve `--allow-dangerous` bayrakları alt komuttan **önce** gelir.

```bash
# Tek model, hızlı akış
python3 kabuk.py run "Bu Python hatasını açıkla" --mode fast

# Dinamik ajanlar, koşullu pipeline, gerçek dosya/test araçları
python3 kabuk.py run "Projeyi incele, hatayı düzelt ve testleri çalıştır" --mode pipeline

# Uzun işlerde API havuzu + checkpoint ile el devri
python3 kabuk.py run "Uzun refactoring işini sürdür" --mode handoff

# Kaldığın checkpoint'ten devam et
python3 kabuk.py run "Önce başarısız testi tekrar kontrol et" --mode pipeline --resume CHECKPOINT_ID

# Onayları otomatikleştir (tehlikeli / workspace dışı işlemler hâlâ onay ister)
python3 kabuk.py --yes run "Test ve build çalıştır" --mode pipeline
```

`Ctrl+C` stop sinyali gönderir, akışı keser ve aktif subprocess'i sonlandırır;
`HANDOFF.md` ve `state.json` `stopped` olarak güncellenir.

### 3) Masaüstü uygulaması

```bash
# Linux — tek komutla derleme (AppImage)
bash build.sh

# Windows — tek komutla derleme (Setup.exe)
powershell -ExecutionPolicy Bypass -File .\build.ps1

# Sadece frontend'i hızlı doğrula (tsc + vite, backend beklemeden)
bash build.sh web
```

Detaylar: [Desktop build](#desktop-build) · [`desktop/README.md`](desktop/README.md)

---

<a id="arayuzler"></a>
## 🖥️ Arayüzler

| Arayüz | Teknoloji | Nasıl çalıştırılır |
|---|---|---|
| **CLI** | Python (stdlib) | `python3 kabuk.py ...` |
| **Electron Desktop** | React + TypeScript + Electron + FastAPI | `bash build.sh` veya `cd desktop && bash start-linux.sh` |
| **Tkinter Desktop** | Python + Tkinter (legacy) | `python3 -m desktop.app` |
| **Web önizleme** | React + Vite | `npm install && npm run dev` (repo kökü) |

**Electron arayüzü:** sohbet çalışma alanı, solda proje ağacı + oturumlar (`WorkspaceSidebar`),
sağda terminal / ajanlar / handoff sekmeli Inspector, altta çoklu-ajan seçimli PromptBar ve ayarlar paneli.

**Tkinter arayüzü ekranları:** Çalıştır (streaming log + ajan kartları) · Dinamik Ajanlar ·
Sağlayıcı/API Havuzu · HANDOFF & Checkpoint (canlı önizleme, resume, kontrollü git rollback).
Worker thread'den gelen istekler ana UI'da onay penceresi açar.

---

<a id="coklu-ajan"></a>
## 🤖 Çoklu ajan sistemi

Hazır dört rol:

| Rol | Yetkiler | Koşul | Rolü |
|---|---|---|---|
| **Coder** | `file` `terminal` `search` | her zaman | Önce okur; küçük, geri alınabilir yamalar ister |
| **Tester** | `terminal` `test` `search` | her zaman | Test/build koşar; her değişiklikten sonra güncel `exit=0` kanıtı ister |
| **Debugger** | `file` `terminal` `test` `search` | `on_error` | Kök neden → minimal yama → yeniden test |
| **Helper** | `search` | `on_error` | Dokümantasyon/araştırma desteği; yapılmış gibi rapor vermez |

```bash
python3 kabuk.py agents list

python3 kabuk.py agents add \
  --name "Security Reviewer" \
  --role custom \
  --provider openrouter \
  --model anthropic/claude-sonnet-4 \
  --permissions file search test \
  --condition on_error \
  --max-retries 4 \
  --prompt "Yetkili kod tabanında güvenlik hatalarını incele; kanıt üret."

python3 kabuk.py agents remove agent-ID
```

### 📋 Durum fişi protokolü

Ajanlar serbest sohbet etmez; model çıktısı kısa bir JSON fişine zorlanır:

```json
{
  "durum": "working | done | need_tool | blocked | error",
  "komut": "npm test",
  "hata": "varsa gerçek hata",
  "dosya": [{"action": "patch", "path": "src/app.py", "old": "...", "new": "..."}],
  "sonraki_adim": "Aynı testi yeniden çalıştır",
  "mesaj": "En fazla 80 kelimelik teknik özet",
  "arama": "gerekirse gerçek web sorgusu"
}
```

Geçersiz JSON başarı sayılmaz ve retry bağlamına eklenir. Her ajanın `max_retries`,
pipeline'ın global `max_rounds` sınırı vardır. Çözülemezse runner `HANDOFF.md` ve
blocked checkpoint yazıp durur — sessizce "bitti" demez.

---

<a id="saglayici-havuzu"></a>
## 🔑 Sağlayıcı ve API havuzu

<details>
<summary>📘 Yerleşik 14 servis kataloğu</summary>

| Servis | Adapter / base URL |
|---|---|
| Groq | OpenAI `/openai/v1` |
| OpenRouter | OpenAI `/api/v1` |
| Google Gemini | Resmi OpenAI compatibility |
| OpenAI | OpenAI `/v1` |
| Anthropic | Native `/v1/messages` + `/v1/models` |
| DeepSeek | OpenAI `/v1` |
| Mistral | OpenAI `/v1` |
| Cohere | OpenAI compatibility `/compatibility/v1` |
| Together AI | OpenAI `/v1` |
| Fireworks AI | OpenAI `/inference/v1` |
| Hugging Face | OpenAI router `/v1` |
| NVIDIA NIM | OpenAI `/v1` |
| Ollama | Offline `127.0.0.1:11434/v1` |
| LM Studio | Offline `127.0.0.1:1234/v1` |

</details>

```bash
python3 kabuk.py providers list

# Herhangi bir özel OpenAI-uyumlu uç nokta
python3 kabuk.py providers add-custom \
  --id company-llm \
  --name "Şirket LLM" \
  --base-url https://llm.example.com/v1 \
  --kind openai

python3 kabuk.py providers add-key company-llm 'secret' --model company-model

# Cooldown / Retry-After / istek sayıları
python3 kabuk.py pool list
python3 kabuk.py pool reset
python3 kabuk.py pool test groq
```

### 🔄 Bulut → offline → bulut davranışı

1. Aktif credential'dan başlayarak hazır anahtarlar döndürülür.
2. `429` ve `Retry-After`, ilgili credential'a uygulanır; diğer key/model denenir.
3. Tüm bulut anahtarları beklemedeyse `runner.max_wait` kadar durulur.
4. Süre dolarsa Ollama/LM Studio, **kendi model adıyla** denenir.
5. Sonraki büyük adımda bulut yine önceliklidir; handoff/state bağlamıyla devam edilir.

> `config.json` yalnızca credential ID/model/enabled içerir; gerçek secret'lar
> `keys.json` içindedir ve `.gitignore` hem `keys.json`'ı hem `.kabuk/`'u dışlar.

---

## 💾 HANDOFF, state ve checkpoint

Her model/adım/tool/devir sonrası atomik state güncellenir: hedef, bitenler, değişen
dosyalar, açık hatalar, sıradaki adım, durum fişleri, gerçek araç sonuçları ve provider devirleri.

```bash
python3 kabuk.py handoff
python3 kabuk.py diff
python3 kabuk.py checkpoint create --label before-refactor
python3 kabuk.py checkpoint list
python3 kabuk.py checkpoint load CHECKPOINT_ID
python3 kabuk.py checkpoint rollback CHECKPOINT_ID
```

Checkpoint, `.kabuk/checkpoints/ID/` altında `state.json`, `HANDOFF.md`, `git.diff`,
`git-status.txt` ve metadata saklar. Rollback önce `git apply --reverse --check` yapar;
patch temiz uygulanmazsa dosya değişmez. Git diff'i olmayan/untracked dosyalar için
tam dosya sistemi snapshot'ı iddia edilmez. Resume, bitenler ve açık hataları korur.

---

<a id="desktop-build"></a>
## 📦 Desktop build

| Hedef | Komut | Çıktı |
|---|---|---|
| Linux AppImage | `bash build.sh` | `dist/Coderlost-x86_64.AppImage` |
| Windows Setup.exe | `.\build.ps1` | `dist/Coderlost-Setup-x64.exe` |
| Yalnızca frontend | `bash build.sh web` | `desktop/dist/` (tsc + vite) |

`build.sh` **fail-fast** çalışır: kaynak dosyalar ve TypeScript kontrolü,
1-2 dakikalık PyInstaller backend derlemesinden *önce* yapılır — eksik bir bileşen
artık uzun derlemeden sonra patlamaz. Gereksinimler: Node 20+ ve Python 3.10+;
sanal ortam (`desktop/.venv`) yoksa oluşturulur, `ensurepip` eksikse `uv`'ye düşülür.

> PyInstaller ve Electron native hedefleri bulundukları işletim sisteminde üretilir;
> Linux AppImage Linux'ta, Windows `.exe` Windows'ta derlenir — çapraz derleme yoktur.
> Ayrıntılar: [`desktop/README.md`](desktop/README.md)

---

<a id="guvenlik"></a>
## 🛡️ Güvenlik sınırları

> [!WARNING]
> Komutlar sandbox içinde değildir. Onaylanan shell, kullanıcının yetkileriyle çalışır;
> `cd` veya başka programlar üzerinden ek etkiler olabilir.

- Shell komutları varsayılan olarak onaylıdır; `--yes` tehlikeli/workspace dışı işlemleri kapsamaz.
- Dosya `write/create/patch/delete` işlemleri onaylıdır; workspace dışı okuma da onay ister.
- `patch`, hedef metni tam bir kez bulmak zorundadır; belirsiz patch uygulanmaz.
- Gerçek secret'lar loglanmaz ve public config'e yazılmaz. Kullanıcı komutla secret
  yazdırırsa tool çıktısında görünebilir — `HANDOFF`/export paylaşmadan önce incele.
- Web araması için `keys.json → tools.tavily` gerekir; anahtar yoksa sahte kaynak üretilmez.
- Electron köprüsü rastgele token üretir, FastAPI yalnızca `127.0.0.1:8767`'de dinler,
  renderer `contextIsolation` ile izole çalışır; Node entegrasyonu kapalıdır.

## ⚙️ Yapılandırma dosyaları

| Dosya | İçerik | Git'te? |
|---|---|---|
| `config.example.json` | Roller, runner/tool ayarları (örnek) | ✅ örnek |
| `config.json` | ID/model/enabled — secret içermez | senin kopyan |
| `keys.example.json` | Secret şablonu | ✅ örnek |
| `keys.json` | Gerçek API anahtarları | ❌ `.gitignore` |
| `.kabuk/` | `state.json`, `HANDOFF.md`, checkpoint'ler | ❌ `.gitignore` |

## ✅ Doğrulama

```bash
# Frontend: tip kontrolü + production build (build.sh'in ilk aşaması)
bash build.sh web

# Python tarafı sözdizimi kontrolü
python3 -m compileall -q core cli server.py
```

---

<a id="proje-yapisi"></a>
## 📁 Proje yapısı

```text
.
├── 🧠 core/                     # Ortak orkestratör (saf Python)
│   ├── models.py                # Agent, Credential, Provider, StatusNote, ToolResult
│   ├── config.py                # Sınırsız config/keys, servis kataloğu, atomik kayıt
│   ├── providers.py             # OpenAI-uyumlu + native Anthropic streaming adapter
│   ├── pool.py                  # Key/model rotasyonu, cooldown, max_wait, offline yedek
│   ├── handoff.py               # HANDOFF.md, state.json, checkpoint, git diff/rollback
│   ├── agents.py                # Durum fişi protokolü ve model çağrısı
│   ├── tools.py                 # Onaylı shell/dosya/test/Tavily araçları
│   └── runner.py                # fast / pipeline / handoff, retry ve tur sınırları
├── 💻 cli/main.py               # Streaming CLI, yönetim komutları, Ctrl+C
├── 🌐 server.py                 # Electron için tokenlı FastAPI köprüsü (+ server_support.py)
├── ⚛️ desktop/                  # Electron uygulaması
│   ├── electron/                # main.cjs, preload.cjs (güvenli köprü)
│   ├── src/                     # React+TS: App, ChatView, PromptBar, Inspector, SettingsPanel…
│   ├── scripts/                 # Backend (PyInstaller), ikon ve build doğrulama
│   ├── app.py                   # Legacy Tkinter arayüzü (aynı core)
│   └── electron-builder.yml
├── 🎨 src/                      # Kök web önizlemesi (React + Vite prototipi)
├── 🔨 build.sh / build.ps1      # Tek komutla masaüstü derleme
├── kabuk.py                     # CLI kısayolu
├── config.example.json          # Ayar şablonu
├── keys.example.json            # Secret şablonu (gerçek keys.json Git dışında)
├── requirements-desktop.txt     # FastAPI + Uvicorn + Pydantic
└── requirements-build.txt       # + PyInstaller (paketleme)
```

---

<div align="center">

**Kaybolmak serbest — yolunu bulmak `HANDOFF.md`'de.** 🧭

Katkılar, issue'lar ve PR'lar memnuniyetle karşılanır; başlamadan önce `bash build.sh web`'in geçtiğinden emin ol.

</div>
