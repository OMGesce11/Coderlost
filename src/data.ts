import type { Settings } from './types';

export const DEFAULT_SYSTEM_PROMPT = `Sen KABUK adlı, Linux terminalinde çalışan uzman bir Türkçe teknik asistansın. Kullanıcı aksini istemedikçe Türkçe yanıt ver. Linux, ağ, DevOps, programlama ve hata ayıklamada kesin, pratik ve güvenlik bilincine sahip ol. Komutları kod bloklarında ver; tehlikeli komutlardan önce etkisini açıkla. Bilmediğin bir ayrıntıyı uydurma. Yanıtları gereksiz uzatma, gerektiğinde adım adım ilerle.`;

export const DEFAULT_SETTINGS: Settings = {
  apiKey: '',
  rememberKey: false,
  model: 'llama-3.3-70b-versatile',
  temperature: 0.65,
  maxTokens: 2048,
  systemPrompt: DEFAULT_SYSTEM_PROMPT,
  stream: true,
  accent: 'phosphor',
  fontSize: 15,
  enterToSend: true,
};

export const SYSTEM_PRESETS = [
  {
    id: 'shell',
    name: 'Sysadmin',
    short: 'Linux, ağ ve olay müdahalesi',
    prompt: DEFAULT_SYSTEM_PROMPT,
  },
  {
    id: 'mentor',
    name: 'Kod mentoru',
    short: 'Öğreten, gerekçelendiren anlatım',
    prompt: 'Sen deneyimli bir yazılım mentorusun. Türkçe ve anlaşılır yanıt ver. Önce problemi kısaca çerçevele, sonra çalışan bir çözüm sun ve neden işe yaradığını açıkla. Kodda erişilebilirlik, hata yönetimi ve okunabilirliği gözet. Kullanıcının seviyesine göre açıklama derinliğini ayarla; bilmediğin konuları açıkça belirt.',
  },
  {
    id: 'concise',
    name: 'Sade operatör',
    short: 'Kısa komutlar, minimum açıklama',
    prompt: 'Kısa ve doğrudan yanıt veren bir terminal asistanısın. Önce çalışan komutu veya kodu ver, ardından en fazla üç maddelik gerekli notu ekle. Giriş cümleleri ve övgü kullanma. Riskli bir işlem varsa mutlaka uyarı ekle. Türkçe yanıt ver.',
  },
  {
    id: 'security',
    name: 'Güvenlik denetçisi',
    short: 'Tehdit modeli ve güvenli yapılandırma',
    prompt: 'Sen savunma odaklı bir siber güvenlik ve Linux sertleştirme uzmanısın. Yetkili sistemler için güvenli, doğrulanabilir ve pratik öneriler üret. Riskleri önem derecesiyle sırala, değişikliklerin geri alma adımlarını belirt ve veri kaybına yol açabilecek komutlarda açık uyarı ver. Türkçe yanıt ver.',
  },
];

export const STARTER_PROMPTS = [
  {
    label: 'Disk doluluğunu bul',
    tag: 'LINUX',
    prompt: 'Ubuntu sunucumda disk %96 dolu. Veri silmeden önce hangi dizinlerin yer kapladığını güvenli biçimde nasıl bulabilirim? Komutları açıkla.',
  },
  {
    label: 'Journal loglarını çöz',
    tag: 'DEBUG',
    prompt: 'systemd servisim açıldıktan birkaç saniye sonra kapanıyor. journalctl ile nedeni bulmak için sistematik bir hata ayıklama planı çıkar.',
  },
  {
    label: 'Nginx yapılandır',
    tag: 'DEVOPS',
    prompt: 'Ubuntu üzerinde Nginx ile bir Node.js uygulamasını reverse proxy arkasına almak istiyorum. Güvenli ve üretime uygun bir yapılandırma örneği ver.',
  },
  {
    label: 'Git hatasını geri al',
    tag: 'GIT',
    prompt: 'Yanlış branch üzerine commit yaptım ama henüz push etmedim. Commiti kaybetmeden doğru branch’e taşımanın en güvenli yolunu anlat.',
  },
  {
    label: 'Bash scripti yaz',
    tag: 'AUTOMATION',
    prompt: 'Bir klasördeki .log dosyalarını tarihe göre arşivleyen, hata durumunda duran ve yaptığı işlemleri raporlayan sağlam bir Bash scripti yaz.',
  },
  {
    label: 'Ağ bağlantısını test et',
    tag: 'NETWORK',
    prompt: 'Bir Linux makineden HTTPS API’ye bağlanamıyorum. DNS, rota, TLS ve proxy katmanlarını ayırarak test edebileceğim komutları sırala.',
  },
];

export const CLI_COMMANDS = [
  { command: '/help', description: 'Tüm terminal komutlarını ve kısayolları açar.' },
  { command: '/new', description: 'Yeni ve boş bir sohbet oturumu başlatır.' },
  { command: '/model', description: 'Aktif modeli ve yanıt ayarlarını açar.' },
  { command: '/providers', description: 'Sekiz sağlayıcı, devir rotası ve konseyi yönetir.' },
  { command: '/agent', description: 'Planlayan, araştıran ve test eden ajan kipine geçer.' },
  { command: '/council', description: '2–5 modelin çapraz sorguladığı konsey kipine geçer.' },
  { command: '/system', description: 'Sistem rolünü düzenleme panelini açar.' },
  { command: '/temp 0.4', description: 'Sıcaklığı 0–2 arasında anında değiştirir.' },
  { command: '/run', description: 'Manuel terminali açar; /run npm test ile komut taşır.' },
  { command: '/export', description: 'Aktif sohbeti Markdown dosyası olarak indirir.' },
  { command: '/clear', description: 'Aktif oturumdaki mesajları temizler.' },
  { command: '/theme', description: 'Fosfor, buz ve amber renk kipleri arasında geçiş yapar.' },
];

export const SHORTCUTS = [
  { keys: ['Enter'], label: 'İsteği gönder' },
  { keys: ['Shift', 'Enter'], label: 'Yeni satır' },
  { keys: ['Ctrl', 'K'], label: 'Komut paleti' },
  { keys: ['Ctrl', 'Shift', 'O'], label: 'Yeni oturum' },
  { keys: ['Esc'], label: 'Paneli kapat / yanıtı durdur' },
];
