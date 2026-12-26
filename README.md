# Coderlost — Dinamik Çoklu Ajan, API Havuzu ve Checkpoint

Coderlost; aynı `core/` orkestratörünü kullanan, yalnızca Python standart kütüphanesine dayanan bir CLI ve hafif Tkinter Desktop paketidir. Ajan veya credential sayısında yapay bir 4/20 sınırı yoktur. Bulut havuzu **sınırsız kullanım sağlamaz**; anahtar/model rotasyonu, cooldown ve checkpoint ile kota/ağ kesintisinin etkisini azaltır.

Web önizlemesi ayrıca çok sağlayıcılı sohbet, ajan ve konsey arayüzünü içerir. Bu belge gerçek terminal/Desktop çalışma paketini anlatır.

## Klasör ağacı

```text
.
├── core/
│   ├── __init__.py
│   ├── models.py          # Agent, Credential, Provider, StatusNote, ToolResult
│   ├── config.py          # Sınırsız config/keys, 14 servis kataloğu, atomik kayıt
│   ├── providers.py       # OpenAI-compatible + native Anthropic streaming adapter
│   ├── pool.py            # Key/model rotasyonu, cooldown, max_wait, offline yedek
│   ├── handoff.py         # HANDOFF.md, state.json, checkpoint, git diff/rollback
│   ├── agents.py          # Durum fişi protokolü ve model çağrısı
│   ├── tools.py           # Onaylı shell/dosya/test/Tavily araçları
│   └── runner.py          # fast / pipeline / handoff ve retry/tur sınırları
├── cli/
│   ├── __init__.py
│   └── main.py            # Streaming CLI, yönetim komutları, Ctrl+C
├── desktop/
│   ├── __init__.py
│   └── app.py             # Aynı core'u kullanan Linux/Windows Tkinter UI
├── tests/
│   ├── __init__.py
│   └── test_core.py       # Havuz, sınırsızlık, handoff, güvenlik testleri
├── config.example.json    # Dört rol ve çalışma ayarları
├── keys.example.json      # Secrets örneği; gerçek keys.json Git dışında
├── kabuk.py               # CLI kısayolu
├── README.md
└── .gitignore             # keys.json, .kabuk/, cache ve build çıktıları
```

Kritik dosyaların tam ve çalıştırılabilir kodu yukarıdaki modüllerdedir; örnek/prototype fonksiyon yerine gerçek HTTP, subprocess, dosya ve checkpoint işlemleri kullanılır.

## Hızlı kurulum

Python 3.10+ önerilir. Runtime için `pip install` gerekmez.

### Linux

```bash
cd /projenin/yolu
python3 kabuk.py init

# Tkinter sistemde yoksa, Debian/Ubuntu:
sudo apt install python3-tk

# İlk credential; dilediğiniz kadar ekleyebilirsiniz
# '-' anahtarı shell geçmişi yerine gizli getpass girişiyle okur
python3 kabuk.py providers add-key groq - --model llama-3.3-70b-versatile
# Doğrudan yazma seçeneği de vardır ancak shell geçmişine dikkat edin:
python3 kabuk.py providers add-key groq 'gsk_BURAYA' --model llama-3.3-70b-versatile
python3 kabuk.py providers add-key groq - --model llama-3.1-8b-instant

# Yerel yedek için Ollama veya LM Studio credential'ı
python3 kabuk.py providers add-key ollama '' --model llama3.1:8b
python3 kabuk.py providers add-key lmstudio '' --model local-model
```

### Windows (PowerShell)

```powershell
cd C:\projenin\yolu
py kabuk.py init
py kabuk.py providers add-key groq 'gsk_BURAYA' --model llama-3.3-70b-versatile
py kabuk.py providers add-key ollama '' --model llama3.1:8b
```

Python.org Windows kurulumu Tcl/Tk içerir. Microsoft Store veya minimal Python dağıtımlarında Tkinter bulunmayabilir.

## CLI çalıştırma

Global `--config`, `--keys`, `--yes` ve `--allow-dangerous` bayrakları alt komuttan önce gelir.

```bash
# Tek model, hızlı streaming
python3 kabuk.py run "Bu Python hatasını açıkla" --mode fast

# Dinamik ajanlar, koşullu pipeline, gerçek dosya/test araçları
python3 kabuk.py run "Projeyi incele, hatayı düzelt ve testleri çalıştır" --mode pipeline

# Aynı akışta API havuzu ve checkpoint el devirmesi
python3 kabuk.py run "Uzun refactoring işini sürdür" --mode handoff

# Checkpointten kalan işi devam ettir
python3 kabuk.py run "Önce başarısız testi tekrar kontrol et" --mode pipeline --resume CHECKPOINT_ID

# Güvenli olmayan/workspace dışı işlemler hariç onayları otomatikleştir
python3 kabuk.py --yes run "Test ve build çalıştır" --mode pipeline
```

`Ctrl+C` stop event'i gönderir, akışı keser ve aktif subprocess'i sonlandırır. `state.json` ve `HANDOFF.md` `stopped` olarak güncellenir.

### Ajan yönetimi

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

Yeni ajanlar `config.json` içine eklenir. Desktop editöründen isim, rol, prompt, model, provider, `file|terminal|search|test` yetkileri, koşul, enabled ve retry sınırı değiştirilebilir.

### Sağlayıcı ve sınırsız key havuzu

Yerleşik katalog:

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

Aynı sağlayıcıya sınırsız sayıda `add-key` yapılabilir. `config.json` yalnızca credential ID/model/enabled içerir; gerçek secret `keys.json` içine yazılır. `.gitignore` hem `keys.json` hem `.kabuk/` içerir.

## Dört hazır rol

- **Coder:** `file`, `terminal`, `search`. Önce kod tabanını okur, `read/patch/write` fişleriyle küçük değişiklikler ister.
- **Tester:** `terminal`, `test`, `search`. Uygulama/test/build/akış komutları ve log kanıtı üretir. Her yeni dosya değişikliğinden sonra güncel `exit=0` kanıtı gerekir.
- **Debugger:** `file`, `terminal`, `test`, `search`, `condition=on_error`. Kök neden, minimal yama ve yeniden test döngüsü.
- **Helper:** `search`, `condition=on_error`. Dokümantasyon, kaynak ve tasarım desteği; uygulama yapılmış gibi rapor vermez.

Ajanlar serbest sohbet etmez. Model çıktısı şu kısa JSON fişine zorlanır:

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

Geçersiz JSON başarılı iş sayılmaz ve retry bağlamına eklenir. Her ajanın `max_retries` değeri, pipeline'ın da global `max_rounds` sınırı vardır. Çözülemezse runner `HANDOFF.md` ve blocked checkpoint yazıp durur.

## HANDOFF.md, state.json ve checkpoint

Her model/adım/tool/devir sonrası şu alanlar atomik state ile güncellenir:

- Hedef
- Bitenler
- Değişen Dosyalar
- Açık Hatalar
- Sıradaki Adım
- Durum fişleri, gerçek araç sonuçları ve provider devirleri

```bash
python3 kabuk.py handoff
python3 kabuk.py diff
python3 kabuk.py checkpoint create --label before-refactor
python3 kabuk.py checkpoint list
python3 kabuk.py checkpoint load CHECKPOINT_ID
python3 kabuk.py checkpoint rollback CHECKPOINT_ID
```

Checkpoint `.kabuk/checkpoints/ID/` altında `state.json`, `HANDOFF.md`, `git.diff`, `git-status.txt` ve metadata saklar. Rollback önce `git apply --reverse --check` yapar; patch temiz uygulanmazsa dosya değişmez. Git diff'i olmayan/untracked dosyalar için tam dosya sistemi snapshot'ı iddia edilmez. Resume, checkpointteki bitenler ve açık hataları korur.

### Bulut → offline → bulut davranışı

1. Aktif credential'dan başlayarak hazır anahtarlar döndürülür.
2. `429` ve `Retry-After` ilgili credential'a uygulanır; diğer key/model denenir.
3. Tüm bulut anahtarları beklemedeyse `runner.max_wait` kadar durulur.
4. Süre dolarsa Ollama/LM Studio credential'ı, **kendi model adıyla** denenir.
5. Sonraki büyük adımda bulut yine önceliklidir; handoff/state bağlamıyla devam edilir.

Bu davranış kesintiyi azaltır, sağlayıcı kotasını artırmaz.

## Desktop

```bash
# Linux
python3 -m desktop.app

# veya mevcut config ile
python3 kabuk.py --config /path/config.json --keys /path/keys.json desktop

# Windows
py -m desktop.app
```

Ekranlar:

- **Çalıştır:** görev, `--mode`, streaming log, anlık ajan durum kartları, aktif model, güvenli durdur.
- **Dinamik Ajanlar:** sınırsız ekle/düzenle/sil; rol, prompt, model, sağlayıcı, koşul ve araç yetkileri.
- **Sağlayıcı / API Havuzu:** özel endpoint, sınırsız credential, cooldown tablosu, gerçek model testi.
- **HANDOFF & Checkpoint:** canlı Markdown önizleme, manuel checkpoint, resume ve kontrollü git rollback.
- Worker thread'den gelen komut/dosya istekleri ana UI thread'inde onay penceresi açar; tehlikeli/workspace dışı işlem ayrıca işaretlenir.

## Güvenlik sınırları

- Shell komutları varsayılan olarak onaylıdır; `--yes` tehlikeli/workspace dışı işlemleri kapsamaz.
- Dosya `write/create/patch/delete` işlemleri onaylıdır. Workspace dışı okuma da onaylıdır.
- `patch` hedef metni tam bir kez bulmak zorundadır; belirsiz patch uygulanmaz.
- Komutlar sandbox içinde değildir. Onaylanan shell kullanıcı yetkileriyle çalışır; `cd` veya başka programlar üzerinden ek etkiler olabilir.
- Gerçek secretlar loglanmaz ve public config'e yazılmaz. Kullanıcı komutla secret yazdırırsa tool çıktısında görünebilir; HANDOFF/export paylaşılmadan önce incelenmelidir.
- Web araması için `keys.json → tools.tavily` gerekir. Anahtar yoksa sahte kaynak üretilmez.

## Testler

Testler gerçek API anahtarı gerektirmez. Sağlayıcı adapter'ı mock'lanır; dosya/handoff işlemleri geçici dizinde çalışır.

```bash
python3 -m unittest discover -s tests -v
```

Kapsam: 20 üzeri ajan/credential, secret ayrımı, aynı sağlayıcıda rotasyon ve `Retry-After`, offline model seçimi, zorunlu handoff bölümleri, checkpoint resume, workspace dışı red ve durum fişi ayrıştırma.
