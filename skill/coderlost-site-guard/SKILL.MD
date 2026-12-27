---
name: coderlost-site-guard
description: Coderlost React/Vite web sitesi, etkileşimli demo/terminal akışları, JSZip kaynak manifesti ve Vercel yayını için kapsamlı geliştirme ve doğrulama kuralları.
---

# Coderlost Site Guard — Kapsamlı Ajan Rehberi

Bu skill; Coderlost web sitesinde (React 19, TypeScript, Vite, Tailwind v4, Framer Motion, JSZip, SHA-256) yapılan **her türlü** ekleme, refaktör, hata düzeltme ve tasarım yükseltmesinde zorunludur[cite: 3].

---

## 1. Proje Mimarisi ve Dosya Haritası

Aşağıdaki sınırları koru; dosya sorumluluklarını birbirine karıştırma:

- `index.html`: Türkçe `<html lang="tr">`, meta description, tema rengi ve Google Fonts (`IBM Plex Mono`, `Inter`, `Space Grotesk`)[cite: 3].
- `src/main.tsx`: Yalnızca React root ve `./index.css` bağlantısı[cite: 3].
- `src/App.tsx`: Sayfa iskeleti, navigasyon, tema seçici (`ACCENTS`), işletim sistemi seçici (`linux` / `windows`), ZIP indirme akışı (`createSourcePackage`, `sha256`), bildirim (`toast`) ve modal yönetimi[cite: 3]. Büyük demo, terminal, SSS veya sağlayıcı bloklarını buraya geri taşıma[cite: 3].
- `src/components/Reveal.tsx`: `Reveal`, `CountUp`, `SectionHead` animasyonlu yardımcıları[cite: 3].
- `src/components/DemoWindow.tsx`: `Single`/`Multi` geçişli canlı demo, kullanıcı görev girişi, diff onay/red/geri-al mekanizması ve bitişte net `"Hepsi bitti."` kartı[cite: 3].
- `src/components/SystemTabs.tsx`: `Durum fişi`, `Onay kontrolü` ve `Checkpoint` etkileşimli sekmeleri[cite: 3].
- `src/components/ProvidersExplorer.tsx`: 14 sağlayıcı kataloğu (`cloud` / `local`), arama/filtre, havuz dağılım çubuğu ve tek tıkla CLI `add-key` kopyalama[cite: 3].
- `src/components/TerminalSim.tsx`: Tarayıcı içi `kabuk.py` simülasyonu, komut geçmişi, `run` görevinin çıktılara ve canlı `HANDOFF.md` önizleme kartına yansıması[cite: 3].
- `src/components/FaqList.tsx`: Erişilebilir (`aria-expanded`) akordeon SSS bileşeni[cite: 3].
- `src/components/PackageModal.tsx`: Gerçek ZIP manifesti önizleme modalı, arama kutusu ve eksik dosya uyarısı (`checkSourceManifest`)[cite: 3].
- `src/download/download.ts`: `saveBlob`, `createSourcePackage`, `sha256`, `copyText`[cite: 3].
- `src/download/files.ts`: `import.meta.glob` tabanlı kaynak manifesti, `DESKTOP_FILES`, `CLI_FILES`, `INSTALL_GUIDES`, `sourceBytes`, `packageBytes`, `checkSourceManifest`[cite: 3].
- `src/index.css`: Tasarım token'ları (`:root`), tema renkleri (`data-accent`), bileşen stilleri, responsive medya sorguları ve `prefers-reduced-motion` kuralları[cite: 3].

---

## 2. Etkileşim ve Ürün Davranışı Kuralları

### A. `DemoWindow.tsx`
1. `Single` ve `Multi` modları arasında geçiş net ve anında olmalı; mod değiştiğinde adım (`step`), diff onayı (`approval`) ve geri alma (`rolledBack`) sıfırlanmalı[cite: 3].
2. Kullanıcı kendi görevini yazıp çalıştırabilmeli; boş veya yalnızca boşluk içeren görev gönderilmemeli (`disabled={!input.trim()}`)[cite: 3].
3. Kullanıcı görevi çalışırken akış son adımda durmalı ve tüm işlemler tamamlandığında açıkça **`"Hepsi bitti."`** metnini içeren durum kartı (`role="status"`) görünmeli[cite: 3].
4. **Durum tutarlılığı (kritik):**
   - Diff `rejected` (reddedildi) ise terminal bloğu `"exit=0 · 12 passed"` dememeli; `"atlandı · patch onaylanmadı"` gibi tutarlı bir çıktı göstermeli[cite: 3].
   - Diff `rejected` ise bitiş kartı `"Hepsi bitti."` olmamalı; engellendiğini (`blocked`) açıkça belirtmeli[cite: 3].
   - Diff `approved` sonrası `Geri al` (`rolledBack`) seçilirse hem diff görünümü hem terminal hem bitiş kartı geri alındığını yansıtmalı[cite: 3].
5. `prefers-reduced-motion` açıksa otomatik oynatma kapalı başlamalı, geçişler sadeleşmeli[cite: 3].

### B. `TerminalSim.tsx`
1. `help`, `run`, `agents list`, `providers list`, `pool list`, `pool reset`, `handoff`, `checkpoint list`, `checkpoint create`, `version`, `clear` komutlarını koru[cite: 3].
2. `run "<görev>" --mode <mod>` çalıştırıldığında `--mode` bayrağı görev metninden temizlenmeli, görev hem terminal satırlarına hem sağdaki canlı **`HANDOFF.md`** önizleme kartına yansımalı[cite: 3].
3. `clear` çalıştırıldığında bekleyen `setTimeout` zamanlayıcıları mutlaka iptal edilmeli (`clearTimeout`), bellek sızıntısı veya hayalet satır oluşmamalı[cite: 3].
4. Bitiş satırında net **`Hepsi bitti.`** ifadesi bulunmalı[cite: 3].

### C. `ProvidersExplorer.tsx`
1. Sağlayıcı `id` değerleri `core/config.py` ile uyumlu kalmalı (`groq`, `openrouter`, `gemini`, `openai`, `anthropic`, `deepseek`, `mistral`, `cohere`, `together`, `fireworks`, `huggingface`, `nvidia`, `ollama`, `lmstudio`)[cite: 3].
2. Arama Türkçe locale duyarlı (`toLocaleLowerCase('tr-TR')`) olmalı[cite: 3].
3. `Config kopyala` butonu yerel sağlayıcılarda boş anahtar (`''`), bulut sağlayıcılarda `-` argümanı üreten geçerli `python3 kabuk.py providers add-key ... --model ...` satırını kopyalamalı[cite: 3].

---

## 3. ZIP Manifesti ve İndirme Güvenliği (`src/download/files.ts`)

1. Statik `?raw` import'lara geri dönme; `import.meta.glob(..., { eager: true, query: '?raw', import: 'default' })` yapısını koru[cite: 3].
2. `.gitignore` gibi nokta ile başlayan dosyalar açık desenle listelenmeye devam etmeli[cite: 3].
3. `keys.json`, gerçek API anahtarları, `node_modules`, `.venv` ve build çıktıları pakete **asla** dahil edilmemeli[cite: 3].
4. Bir dosya bulunamazsa build kırılmamalı; `lookupRaw` boş metin dönmeli ve `checkSourceManifest()` ile `PackageModal` içinde kullanıcıya açık uyarı gösterilmeli[cite: 3].
5. `createSourcePackage` ilerleme yüzdesini (`onProgress`) güncellemeli, indirme sonrası `sha256` özeti hesaplanıp ekranda gösterilmeli[cite: 3].

---

## 4. Görsel Tasarım, CSS ve Erişilebilirlik

1. Koyu zemin (`#07090b`), yüksek okunabilirlik (`--muted`, `--dim` kontrastı yeterli), fosfor yeşili varsayılan vurgu (`#b7ed73`) ve `data-accent` tema desteği (`phosphor`, `ice`, `amber`, `violet`) korunmalı[cite: 3].
2. Mobilde (`<= 720px`) yatay taşma olmamalı; uzun kod/komut satırlarında `overflow-wrap: anywhere` veya `overflow-x: auto` kullanılmalı[cite: 3].
3. Tüm ikon-only butonlarda `aria-label`, açılır/seçili butonlarda `aria-pressed` veya `aria-expanded`, canlı bildirimlerde `role="status"` / `aria-live` olmalı[cite: 3].
4. Uygulama kökü `<MotionConfig reducedMotion="user">` ile sarılı kalmalı[cite: 3].

---

## 5. TypeScript & Vercel Deploy Kuralları

- `tsconfig.json` içindeki `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true` ve `noFallthroughCasesInSwitch: true` ayarlarını gevşetme[cite: 3].
- `vite.config.ts` içindeki `viteSingleFile()` ve `@` alias'ını bozma[cite: 3].
- Vercel ayarlarında **Framework Preset: Vite**, **Output Directory: `dist`**, **Root Directory: repo kökü** varsayımıyla çalış; `../../core` veya `../../desktop` yollarını bozacak göreli yol değişiklikleri yapma[cite: 3].

---

## 6. Kod Kalitesi ve Çıktı Disiplini

- Kod içinde `...`, `// TODO`, `// burayı tamamla` veya sahte/yarım fonksiyon bırakma.
- Tek seferde kontrolsüz 500+ satır yerine mantıklı, hedefli ve okunabilir değişiklikler yap.
- Konu dışı etiketler, alakasız İngilizce terimler veya gereksiz uzun pazarlama metinleri üretme; tüm arayüz metinleri kısa, teknik ve doğal Türkçe olmalı.

---

## 7. Teslim Öncesi Zorunlu 3 Aşamalı Doğrulama

Bir görevi "bitti" olarak raporlamadan önce şu üç turu eksiksiz uygula:

1. **Tur 1 — Derleme ve Tip Kontrolü:**
   - Tüm `import` / `export` yollarını, kullanılmayan değişken ve parametreleri kontrol et.
   - `npx tsc --noEmit` ve `npm run build` komutlarının hatasız geçtiğini doğrula (komut çalıştırma erişimin yoksa tüm dosyaları `strict` kurallarına göre satır satır tara).
2. **Tur 2 — Davranış ve Edge-Case Kontrolü:**
   - `DemoWindow`: Single/Multi geçişi, boş görev engeli, `"Hepsi bitti."` kartı, diff `approved` / `rejected` / `rolledBack` tutarlılığı[cite: 3].
   - `TerminalSim`: `run` görevinin `HANDOFF.md` kartına yansıması, `clear` sırasında timer temizliği[cite: 3].
   - `files.ts` & `PackageModal`: `checkSourceManifest()` eksik dosya uyarısı, `SHA-256` hesaplaması[cite: 3].
3. **Tur 3 — CSS, Mobil ve Erişilebilirlik:**
   - `720px` ve `1080px` kırılımlarında taşma olmadığını, odak (`:focus-visible`) stillerinin ve `prefers-reduced-motion` uyumunun korunduğunu doğrula[cite: 3].

### Rapor Formatı
Teslim sonunda yalnızca şunları kısa maddelerle yaz:
- Değiştirilen dosyalar
- Her dosyada yapılan somut değişiklik
- Doğrulamada yakalanıp düzeltilen hatalar (varsa)
- `tsc` / `build` / Vercel uyumluluk durumu
