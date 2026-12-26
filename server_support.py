from __future__ import annotations

import time
from pathlib import Path
from typing import Any

from core.config import atomic_json_write, new_id


DEFAULT_UI_SETTINGS: dict[str, Any] = {
    "workspace": "",
    "theme": "graphite",
    "startup_mode": "single",
    "arena_auto_default": True,
    "default_agent_id": "coder",
    "fallback_provider": "ollama",
    "max_retries": 3,
    "note_limit": 4,
    "context_budget": 6000,
    "handoff_path": "HANDOFF.md",
    "auto_port": True,
    "max_rounds": 4,
    "max_wait": 20,
    "git_diff_priority": True,
}


def read_json(path: Path, fallback: Any) -> Any:
    try:
        import json
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return fallback


class SessionStore:
    def __init__(self, workspace: Path):
        self.path = workspace / ".kabuk" / "desktop-sessions.json"
        self.sessions: list[dict[str, Any]] = read_json(self.path, [])
        self.current_id = ""

    def create(self, task: str, config: dict[str, Any]) -> str:
        session_id = new_id("session")
        now = time.time()
        record = {
            "id": session_id, "task": task, "config": config, "status": "running",
            "created_at": now, "updated_at": now, "logs": [], "notes": [], "result": None,
        }
        self.sessions.insert(0, record)
        self.sessions = self.sessions[:24]
        self.current_id = session_id
        self.save()
        return session_id

    def current(self) -> dict[str, Any] | None:
        return next((item for item in self.sessions if item["id"] == self.current_id), None)

    def append_log(self, kind: str, text: str) -> None:
        record = self.current()
        if not record:
            return
        record["logs"].append({"kind": kind, "text": text[-12000:], "at": time.time()})
        record["logs"] = record["logs"][-200:]
        record["updated_at"] = time.time()
        self.save()

    def add_note(self, note: dict[str, Any]) -> None:
        record = self.current()
        if not record:
            return
        record["notes"].append(note)
        record["notes"] = record["notes"][-100:]
        record["updated_at"] = time.time()
        self.save()

    def finish(self, result: dict[str, Any]) -> None:
        record = self.current()
        if not record:
            return
        record["result"] = result
        record["status"] = "done" if result.get("ok") else "error"
        record["updated_at"] = time.time()
        self.save()

    def get(self, session_id: str) -> dict[str, Any] | None:
        return next((item for item in self.sessions if item["id"] == session_id), None)

    def summaries(self) -> list[dict[str, Any]]:
        return [
            {
                "id": item["id"], "task": item["task"], "status": item["status"],
                "updated_at": item["updated_at"], "config": item["config"], "result": item.get("result"),
            }
            for item in self.sessions
        ]

    def save(self) -> None:
        atomic_json_write(self.path, self.sessions)


def load_ui_settings(workspace: Path) -> dict[str, Any]:
    path = workspace / ".kabuk" / "desktop-settings.json"
    saved = read_json(path, {})
    return {**DEFAULT_UI_SETTINGS, "workspace": str(workspace), **saved}


def save_ui_settings(workspace: Path, settings: dict[str, Any]) -> None:
    clean = {**DEFAULT_UI_SETTINGS, **settings}
    clean["note_limit"] = max(1, min(4, int(clean["note_limit"])))
    clean["context_budget"] = max(2000, min(6000, int(clean["context_budget"])))
    clean["max_retries"] = max(1, min(20, int(clean["max_retries"])))
    clean["max_rounds"] = max(1, min(10, int(clean["max_rounds"])))
    clean["max_wait"] = max(0, min(300, int(clean["max_wait"])))
    clean["startup_mode"] = "multi" if clean["startup_mode"] == "multi" else "single"
    clean["theme"] = "midnight" if clean["theme"] == "midnight" else "graphite"
    clean["git_diff_priority"] = True
    atomic_json_write(workspace / ".kabuk" / "desktop-settings.json", clean)
