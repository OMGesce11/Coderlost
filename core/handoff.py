from __future__ import annotations

import json
import os
import shutil
import subprocess
import time
import uuid
from pathlib import Path
from typing import Any

from .config import atomic_json_write, ensure_gitignore


CONTEXT_BUDGET = 6000
DOCUMENT_BUDGET = 24000


def clip(value: str, limit: int) -> str:
    text = str(value or "")
    if len(text) <= limit:
        return text
    return text[: max(0, limit - 32)] + "\n…[token bütçesi kesildi]"


class HandoffManager:
    def __init__(self, workspace: Path, context_budget: int = CONTEXT_BUDGET, note_limit: int = 4):
        self.context_budget = max(2000, min(CONTEXT_BUDGET, int(context_budget)))
        self.note_limit = max(1, min(4, int(note_limit)))
        self.workspace = workspace.resolve()
        self.root = workspace / ".kabuk"
        self.root.mkdir(parents=True, exist_ok=True)
        ensure_gitignore(self.workspace)
        self.state_path = self.root / "state.json"
        self.markdown_path = workspace / "HANDOFF.md"
        self.state: dict[str, Any] = {
            "version": 2,
            "task": "",
            "status": "idle",
            "mode": "fast",
            "current_agent": "",
            "active_model": "",
            "completed": [],
            "open_errors": [],
            "changed_files": [],
            "next_step": "Görev bekleniyor.",
            "notes": [],
            "tool_results": [],
            "provider_switches": [],
            "checkpoints": [],
            "token_usage": {"prompt": 0, "completion": 0, "total": 0, "cost_usd": 0.0, "cost_reported": False},
            "updated_at": time.time(),
        }
        if self.state_path.exists():
            try:
                saved = json.loads(self.state_path.read_text(encoding="utf-8"))
                self.state.update(saved)
            except (ValueError, OSError):
                pass

    def start(self, task: str, mode: str, resume: bool = False) -> None:
        previous_notes = self.state.get("notes", [])[-30:]
        checkpoints = self.state.get("checkpoints", [])
        resumed = {
            "completed": self.state.get("completed", []), "open_errors": self.state.get("open_errors", []),
            "changed_files": self.state.get("changed_files", []), "tool_results": self.state.get("tool_results", []),
            "provider_switches": self.state.get("provider_switches", []),
            "token_usage": self.state.get("token_usage", {"prompt": 0, "completion": 0, "total": 0, "cost_usd": 0.0, "cost_reported": False}),
        } if resume else {"completed": [], "open_errors": [], "changed_files": [], "tool_results": [], "provider_switches": [], "token_usage": {"prompt": 0, "completion": 0, "total": 0, "cost_usd": 0.0, "cost_reported": False}}
        self.state = {
            **self.state, **resumed, "task": task, "status": "running", "mode": mode,
            "current_agent": "", "active_model": "", "next_step": "Checkpointten devam ediliyor." if resume else "Plan başlatılıyor.", "notes": previous_notes,
            "checkpoints": checkpoints, "updated_at": time.time(),
        }
        self.save()

    def update(self, **values: Any) -> None:
        self.state.update(values)
        self.state["updated_at"] = time.time()
        self.save()

    def complete_step(self, text: str, next_step: str = "") -> None:
        completed = self.state.get("completed", [])
        completed.append({"text": text, "at": time.time()})
        self.update(completed=completed[-100:], next_step=next_step or self.state.get("next_step", ""))

    def add_error(self, text: str) -> None:
        errors = self.state.get("open_errors", [])
        errors.append({"text": text, "at": time.time()})
        self.update(open_errors=errors[-50:], status="degraded")

    def clear_error(self, text: str = "") -> None:
        errors = self.state.get("open_errors", [])
        if text:
            errors = [item for item in errors if text not in item.get("text", "")]
        else:
            errors = []
        self.update(open_errors=errors)

    def add_changed_files(self, files: list[str]) -> None:
        changed = list(dict.fromkeys(self.state.get("changed_files", []) + files))
        self.update(changed_files=changed)

    def add_note(self, note: dict[str, Any]) -> None:
        notes = self.state.get("notes", [])
        notes.append(note)
        self.update(notes=notes[-200:], current_agent=note.get("agent_name", ""), active_model=note.get("model", ""), next_step=note.get("sonraki_adim", ""))
        if note.get("hata"):
            self.add_error(note["hata"])

    def add_tool_result(self, result: dict[str, Any]) -> None:
        results = self.state.get("tool_results", [])
        results.append({"at": time.time(), **result})
        if result.get("kind") == "test" and result.get("ok"):
            for previous in results[:-1]:
                if previous.get("kind") == "test" and previous.get("ok") and previous.get("output"):
                    previous["output"] = "[Eski başarılı test logu token tasarrufu için budandı. Son güncel test logu korunuyor.]"
        self.update(tool_results=results[-60:])
        files = result.get("changed_files", [])
        if files:
            self.add_changed_files(files)

    def add_usage(self, usage: dict[str, Any] | None) -> None:
        if not usage:
            return
        current = self.state.get("token_usage", {"prompt": 0, "completion": 0, "total": 0, "cost_usd": 0.0, "cost_reported": False})
        prompt = int(usage.get("prompt_tokens", usage.get("input_tokens", 0)) or 0)
        completion = int(usage.get("completion_tokens", usage.get("output_tokens", 0)) or 0)
        total = int(usage.get("total_tokens", prompt + completion) or (prompt + completion))
        current["prompt"] = int(current.get("prompt", 0)) + prompt
        current["completion"] = int(current.get("completion", 0)) + completion
        current["total"] = int(current.get("total", 0)) + total
        raw_cost = usage.get("cost", usage.get("total_cost", usage.get("cost_usd")))
        try:
            if raw_cost is not None:
                current["cost_usd"] = float(current.get("cost_usd", 0.0)) + float(raw_cost)
                current["cost_reported"] = True
        except (TypeError, ValueError):
            pass
        self.update(token_usage=current)

    def provider_switch(self, source: str, target: str, reason: str, partial: str = "") -> None:
        switches = self.state.get("provider_switches", [])
        switches.append({"from": source, "to": target, "reason": reason, "partial": partial[-12000:], "at": time.time()})
        self.update(provider_switches=switches[-100:], active_model=target)

    def context_note(self) -> str:
        completed = [clip(item.get("text", ""), 420) for item in self.state.get("completed", [])[-3:]]
        errors = [clip(item.get("text", ""), 480) for item in self.state.get("open_errors", [])[-3:]]
        note = (
            f"Hedef: {clip(self.state.get('task', ''), 1600)}\n"
            f"Bitenler: {json.dumps(completed, ensure_ascii=False)}\n"
            f"Değişen Dosyalar: {self.state.get('changed_files', [])[-12:]}\n"
            f"Açık Hatalar: {json.dumps(errors, ensure_ascii=False)}\n"
            f"Sıradaki Adım: {clip(self.state.get('next_step', ''), 420)}"
        )
        return clip(note, self.context_budget)

    def block(self, reason: str) -> None:
        self.add_error(reason)
        self.update(status="blocked", next_step="Max retries/tur doldu. HANDOFF.md ve checkpoint incelenip manuel veya yeni modelle devam edilmeli.")
        self.save()

    def finish(self) -> None:
        self.update(status="completed", next_step="Tamamlandı.")

    def save(self) -> None:
        atomic_json_write(self.state_path, self.state)
        self.markdown_path.write_text(self.to_markdown(), encoding="utf-8")

    def to_markdown(self) -> str:
        state = self.state
        def bullets(items: list[Any], empty: str = "—") -> str:
            if not items:
                return empty
            lines = []
            for item in items:
                if isinstance(item, dict):
                    text = item.get("text") or item.get("mesaj") or json.dumps(item, ensure_ascii=False)
                else:
                    text = str(item)
                lines.append(f"- {text}")
            return "\n".join(lines)
        switches = [f"{item.get('from')} → {item.get('to')}: {clip(item.get('reason'), 260)}" for item in state.get("provider_switches", [])[-8:]]
        notes = state.get("notes", [])[-8:]
        note_lines = [f"[{item.get('agent_name')}] durum={item.get('durum')} komut={item.get('komut') or '—'} hata={item.get('hata') or '—'} sonraki={item.get('sonraki_adim') or '—'}" for item in notes]
        document = f"""# Coderlost Canlı Handoff

- **Durum:** {state.get('status')}
- **Mod:** {state.get('mode')}
- **Aktif ajan:** {state.get('current_agent') or '—'}
- **Aktif model:** {state.get('active_model') or '—'}
- **Güncelleme:** {time.strftime('%Y-%m-%d %H:%M:%S', time.localtime(state.get('updated_at', time.time())))}

## Hedef
{state.get('task') or '—'}

## Bitenler
{bullets(state.get('completed', []))}

## Değişen Dosyalar
{bullets(state.get('changed_files', []))}

## Açık Hatalar
{bullets(state.get('open_errors', []))}

## Sıradaki Adım
{state.get('next_step') or '—'}

## Son Durum Fişleri
{bullets(note_lines)}

## Sağlayıcı Devirleri
{bullets(switches)}

## Devam Talimatı
Bu dosya ve `.kabuk/state.json` birlikte checkpoint bağlamıdır. Test veya dosya değişikliği yalnızca `tool_results` içindeki gerçek kanıta dayanarak değerlendirilmelidir. Kota havuzu sınırsız kullanım sağlamaz; yalnızca kesintiyi azaltır.
"""
        if len(document) > DOCUMENT_BUDGET:
            document = clip(document, DOCUMENT_BUDGET)
        return document

    def create_checkpoint(self, label: str = "manual") -> str:
        checkpoint_id = time.strftime("%Y%m%d-%H%M%S") + "-" + uuid.uuid4().hex[:6]
        target = self.root / "checkpoints" / checkpoint_id
        target.mkdir(parents=True, exist_ok=True)
        self.save()
        shutil.copy2(self.state_path, target / "state.json")
        shutil.copy2(self.markdown_path, target / "HANDOFF.md")
        diff = subprocess.run(["git", "diff", "--binary", "HEAD"], cwd=self.workspace, capture_output=True, text=True, errors="replace")
        status = subprocess.run(["git", "status", "--porcelain"], cwd=self.workspace, capture_output=True, text=True, errors="replace")
        (target / "git.diff").write_text(diff.stdout if diff.returncode == 0 else "", encoding="utf-8")
        (target / "git-status.txt").write_text(status.stdout, encoding="utf-8")
        (target / "meta.json").write_text(json.dumps({"id": checkpoint_id, "label": label, "git": diff.returncode == 0, "created_at": time.time()}, ensure_ascii=False, indent=2), encoding="utf-8")
        checkpoints = self.state.get("checkpoints", [])
        checkpoints.append({"id": checkpoint_id, "label": label, "created_at": time.time()})
        self.update(checkpoints=checkpoints[-100:])
        return checkpoint_id

    def list_checkpoints(self) -> list[dict[str, Any]]:
        root = self.root / "checkpoints"
        if not root.exists():
            return []
        result = []
        for path in root.iterdir():
            meta = path / "meta.json"
            if meta.exists():
                result.append(json.loads(meta.read_text(encoding="utf-8")))
        return sorted(result, key=lambda item: item.get("created_at", 0), reverse=True)

    def load_checkpoint(self, checkpoint_id: str) -> dict[str, Any]:
        safe_id = Path(checkpoint_id).name
        path = self.root / "checkpoints" / safe_id / "state.json"
        if not path.exists():
            raise FileNotFoundError(f"Checkpoint bulunamadı: {safe_id}")
        self.state = json.loads(path.read_text(encoding="utf-8"))
        self.save()
        return self.state

    def rollback(self, checkpoint_id: str) -> tuple[bool, str]:
        safe_id = Path(checkpoint_id).name
        target = self.root / "checkpoints" / safe_id
        patch = target / "git.diff"
        if not patch.exists() or not patch.read_text(encoding="utf-8").strip():
            return False, "Bu checkpointte geri alınabilir git diff yok. Dosyalar değiştirilmedi."
        process = subprocess.run(["git", "apply", "--reverse", "--check", str(patch)], cwd=self.workspace, capture_output=True, text=True, errors="replace")
        if process.returncode != 0:
            return False, "Patch mevcut dosyalara temiz uygulanamıyor; hiçbir değişiklik yapılmadı.\n" + process.stderr
        process = subprocess.run(["git", "apply", "--reverse", str(patch)], cwd=self.workspace, capture_output=True, text=True, errors="replace")
        if process.returncode == 0:
            self.load_checkpoint(safe_id)
            return True, "Checkpoint patch'i geri alındı ve state.json yüklendi."
        return False, process.stderr

    def git_diff(self) -> str:
        process = subprocess.run(["git", "diff", "--stat", "HEAD"], cwd=self.workspace, capture_output=True, text=True, errors="replace")
        if process.returncode != 0:
            return "Git deposu yok veya HEAD okunamadı."
        return process.stdout or "İzlenen dosyalarda fark yok."
