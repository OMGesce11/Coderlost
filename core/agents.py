from __future__ import annotations

import json
import time
from typing import Any, Callable

from .handoff import HandoffManager
from .models import AgentConfig, Completion, StatusNote
from .pool import ProviderPool


PROTOCOL = """Yalnızca tek bir geçerli JSON durum fişi döndür. Serbest sohbet, markdown veya açıklama ekleme.
Zorunlu alanlar: durum, komut, hata, dosya, sonraki_adim, mesaj, arama.
durum: done | working | need_tool | blocked | error
komut: Çalıştırılacak tek shell komutu veya boş string. Ajan bunu kendisi çalıştırmış gibi davranmaz; ToolManager çalıştırır.
hata: Gerçek hata/belirsizlik veya boş string.
dosya: [] veya işlem listesi. Tüm repoyu okuma; yalnızca ilgili diff/satır aralığı kullan. Örnek: [{"action":"diff","path":"src/app.py"}], [{"action":"read","path":"src/app.py","start_line":120,"end_line":220}], [{"action":"patch","path":"src/app.py","old":"tam eski metin","new":"yeni metin"}], [{"action":"write","path":"test.py","content":"tam içerik"}].
sonraki_adim: Kısa ve ölçülebilir bir sonraki eylem.
mesaj: Kullanıcıya/diğer ajana en fazla 80 kelimelik teknik özet.
arama: Gerekli gerçek web sorgusu veya boş string.
Araç sonucu dönmeden komut/test/dosya değişikliği/araştırma yapılmış gibi rapor verme. Bağlam için sohbet geçmişi değil yalnızca status/files/error/next fişleri kullanılır; diff ve satır aralığı dışında gereksiz içerik isteme.
Yalnızca izinli araçları kullan. done yalnızca sorumluluğun ve kanıtın tamamsa kullanılır.
"""


def parse_status_json(raw: str) -> dict[str, Any] | None:
    clean = raw.strip()
    if clean.startswith("```"):
        clean = clean.removeprefix("```json").removeprefix("```JSON").removeprefix("```").removesuffix("```").strip()
    try:
        value = json.loads(clean)
        return value if isinstance(value, dict) else None
    except ValueError:
        pass
    start, end = clean.find("{"), clean.rfind("}")
    if start >= 0 and end > start:
        try:
            value = json.loads(clean[start:end + 1])
            return value if isinstance(value, dict) else None
        except ValueError:
            return None
    return None


class AgentRuntime:
    def __init__(self, pool: ProviderPool, handoff: HandoffManager):
        self.pool = pool
        self.handoff = handoff

    def run_once(
        self,
        agent: AgentConfig,
        task: str,
        previous_notes: list[StatusNote],
        tool_feedback: str,
        attempt: int,
        on_token: Callable[[str], None] | None = None,
    ) -> tuple[StatusNote, Completion, str]:
        compact_notes = [
            {
                "status": note.durum,
                "files": [{"action": item.get("action"), "path": item.get("path")} for item in note.dosya[-4:]],
                "error": note.hata[:400],
                "next": note.sonraki_adim[:240],
            }
            for note in previous_notes[-self.handoff.note_limit:]
        ]
        system = f"{agent.system_prompt}\n\n{PROTOCOL}\nAjan: {agent.name}/{agent.role}\nAraç yetkileri: {agent.permissions}"
        user = (
            f"ANA HEDEF:\n{task}\n\nCANLI HANDOFF:\n{self.handoff.context_note()}\n\n"
            f"ÖNCEKİ KISA DURUM FİŞLERİ (status/files/error/next; sohbet geçmişi aktarılmaz):\n{json.dumps(compact_notes, ensure_ascii=False)}\n\n"
            f"GERÇEK ARAÇ GERİ BESLEMESİ:\n{tool_feedback or 'Henüz yok.'}\n\n"
            f"Deneme: {attempt}/{agent.max_retries}. Yalnızca durum fişi üret."
        )
        completion = self.pool.complete(
            [{"role": "user", "content": user}], system=system,
            preferred_provider=agent.provider_id, model=agent.model,
            temperature=0.2 if agent.role in {"tester", "debugger"} else 0.35,
            max_tokens=2048, stream=False, on_token=on_token,
        )
        payload = parse_status_json(completion.content)
        if payload is None:
            note = StatusNote(
                agent_id=agent.id, agent_name=agent.name, durum="error",
                hata="Model geçerli JSON durum fişi üretmedi. Ham çıktı başarılı iş sayılmadı.",
                mesaj=completion.content[:1200], sonraki_adim="JSON protokolüyle yeniden dene.", attempt=attempt,
                provider_id=completion.provider_id, model=completion.model, created_at=time.time(),
            )
        else:
            note = StatusNote.from_payload(agent, payload, attempt, time.time())
            note.provider_id = completion.provider_id
            note.model = completion.model
            if note.durum not in {"done", "working", "need_tool", "blocked", "error"}:
                note.durum = "error"
                note.hata = "Geçersiz durum değeri; beklenen done/working/need_tool/blocked/error."
        return note, completion, completion.content
