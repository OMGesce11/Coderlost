from __future__ import annotations

import argparse
import asyncio
import copy
import difflib
import json
import os
import re
import secrets
import threading
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

import uvicorn
from fastapi import FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from core.config import AppConfig, initialize_project, new_id
from core.handoff import HandoffManager
from core.models import AgentConfig, Credential, StatusNote
from core.pool import ProviderPool
from core.providers import ProviderAdapter
from core.runner import RunResult, Runner
from core.tools import ToolManager
from server_support import DEFAULT_UI_SETTINGS, SessionStore, load_ui_settings, save_ui_settings


ROOT = Path(__file__).resolve().parent


class AgentPayload(BaseModel):
    name: str
    role: str = "custom"
    provider_id: str = "arena-auto"
    model: str = ""
    system_prompt: str = ""
    permissions: list[str] = Field(default_factory=list)
    enabled: bool = True
    condition: str = "always"
    max_retries: int = 3


class ProviderPayload(BaseModel):
    id: str
    name: str
    base_url: str
    kind: str = "openai"


class CredentialPayload(BaseModel):
    api_key: str = ""
    model: str


class DiscoveryPayload(BaseModel):
    api_key: str = ""


class RunPayload(BaseModel):
    task: str
    mode: str = "fast"
    resume_id: str = ""
    agent_mode: str = "single"
    agent_ids: list[str] = Field(default_factory=list)
    provider_id: str = ""
    model: str = ""


class ApprovalPayload(BaseModel):
    approved: bool


class HandoffPayload(BaseModel):
    content: str


def resolve_model_selection(config, provider_id: str, model: str) -> tuple[str, str]:
    """Çalıştırma modeli seçimini havuzla doğrula; (provider_id, model) döndür."""
    provider_id = (provider_id or "").strip()
    model = (model or "").strip()
    if not model:
        return provider_id, ""
    providers = list(getattr(config, "providers", []) or [])
    target = next((p for p in providers if p.id == provider_id), None) if provider_id else None
    if target is None:
        target = next((p for p in providers if any(c.enabled and c.model == model for c in p.credentials)), None)
    if target is None or not any(c.enabled and c.model == model for c in target.credentials):
        raise HTTPException(422, "Seçilen model havuzda bulunamadı. Sağlayıcılar ekranından model ekleyin.")
    return target.id, model


class BridgeState:
    def __init__(self):
        self.loop: asyncio.AbstractEventLoop | None = None
        self.config_path = Path(os.environ.get("KABUK_CONFIG", ROOT / "config.json")).resolve()
        self.keys_path = Path(os.environ.get("KABUK_KEYS", self.config_path.with_name("keys.json"))).resolve()
        if not self.config_path.exists():
            initialize_project(self.config_path, self.keys_path)
        self.config = AppConfig(self.config_path, self.keys_path)
        self.ui_settings = load_ui_settings(self.config.workspace)
        self.handoff = HandoffManager(self.config.workspace, self.ui_settings["context_budget"], self.ui_settings["note_limit"])
        self.sessions = SessionStore(self.config.workspace)
        self.run_config: dict[str, Any] = {"agent_mode": "single", "agent_ids": [], "mode": "fast"}
        self.stop_event = threading.Event()
        self.pool = ProviderPool(self.config, self.handoff, self.stop_event, self.on_event)
        self.runner_thread: threading.Thread | None = None
        self.subscribers: set[asyncio.Queue] = set()
        self.approvals: dict[str, dict[str, Any]] = {}
        self.active_credential = ""
        self.active_model = ""
        self.last_result: dict[str, Any] | None = None
        self.lock = threading.RLock()

    @property
    def running(self) -> bool:
        return bool(self.runner_thread and self.runner_thread.is_alive())

    def publish(self, event: dict[str, Any]) -> None:
        if not self.loop:
            return
        event.setdefault("at", time.time())
        def offer(subscriber: asyncio.Queue) -> None:
            try:
                subscriber.put_nowait(event)
            except asyncio.QueueFull:
                try:
                    subscriber.get_nowait()
                    subscriber.put_nowait({"type": "log", "kind": "bridge", "text": "Yoğun olay akışında eski bir kayıt düşürüldü; core çalışması etkilenmedi.", "at": time.time()})
                except (asyncio.QueueEmpty, asyncio.QueueFull):
                    pass
        for subscriber in list(self.subscribers):
            self.loop.call_soon_threadsafe(offer, subscriber)

    def on_event(self, kind: str, text: str) -> None:
        if kind == "model":
            match = re.search(r"key=([^\s]+)", text)
            self.active_credential = match.group(1) if match else ""
            self.active_model = text
            self.publish({"type": "active", "credential": self.active_credential, "model": text})
        elif kind == "offline":
            self.active_model = text
            self.active_credential = ""
            for provider in self.config.providers:
                for credential in provider.credentials:
                    if provider.offline and f"{provider.name}/{credential.model}" in text:
                        self.active_credential = credential.id
            self.publish({"type": "active", "credential": self.active_credential, "model": text})
        self.publish({"type": "log", "kind": kind, "text": text})
        self.sessions.append_log(kind, text)

    def on_note(self, note: StatusNote) -> None:
        self.sessions.add_note(note.to_dict())
        self.publish({"type": "note", "note": note.to_dict()})

    def request_approval(self, kind: str, data: dict[str, Any]) -> bool:
        request_id = new_id("approval")
        wait_event = threading.Event()
        enriched = dict(data)
        path_value = data.get("path")
        if kind == "file" and path_value:
            path = Path(path_value)
            current = ""
            try:
                current = path.read_text(encoding="utf-8") if path.is_file() else ""
            except OSError:
                pass
            proposed = str(data.get("content_preview", ""))
            enriched["current_content"] = current[:30000]
            if data.get("action") in {"write", "create"}:
                enriched["diff"] = "\n".join(difflib.unified_diff(
                    current.splitlines(), proposed.splitlines(),
                    fromfile=f"a/{path.name}", tofile=f"b/{path.name}", lineterm="",
                ))[:40000]
            else:
                enriched["diff"] = "@@ Core dosya işlemi önizlemesi @@\n" + "\n".join("+ " + line for line in proposed.splitlines())[:40000]
        self.approvals[request_id] = {"id": request_id, "kind": kind, "data": enriched, "event": wait_event, "approved": False, "created_at": time.time()}
        self.publish({"type": "approval", "approval": self.public_approval(self.approvals[request_id])})
        wait_event.wait()
        approved = bool(self.approvals.get(request_id, {}).get("approved", False))
        self.approvals.pop(request_id, None)
        self.publish({"type": "approval_closed", "id": request_id, "approved": approved})
        return approved

    @staticmethod
    def public_approval(approval: dict[str, Any]) -> dict[str, Any]:
        return {"id": approval["id"], "kind": approval["kind"], "data": approval["data"], "created_at": approval["created_at"]}

    def resolve_approval(self, request_id: str, approved: bool) -> None:
        approval = self.approvals.get(request_id)
        if not approval:
            raise HTTPException(404, "Onay isteği bulunamadı veya kapandı.")
        approval["approved"] = approved
        approval["event"].set()

    def ensure_editable(self) -> None:
        if self.running:
            raise HTTPException(409, "Çalışma sürerken yapılandırma değiştirilemez; önce durdurun.")

    def update_ui_settings(self, patch: dict[str, Any]) -> dict[str, Any]:
        self.ensure_editable()
        merged = {**self.ui_settings, **patch}
        workspace = Path(merged["workspace"]).expanduser().resolve()
        workspace.mkdir(parents=True, exist_ok=True)
        workspace_changed = workspace != self.config.workspace
        self.config.data["workspace"] = str(workspace)
        self.config.workspace = workspace
        self.config.runner["max_rounds"] = int(merged["max_rounds"])
        self.config.runner["max_wait"] = int(merged["max_wait"])
        self.config.data["runner"] = self.config.runner
        for agent in self.config.agents:
            agent.max_retries = int(merged["max_retries"])
        fallback = str(merged["fallback_provider"])
        self.config.providers.sort(key=lambda provider: 0 if provider.id == fallback else 1 if provider.offline else 2)
        self.config.save()
        save_ui_settings(workspace, merged)
        self.ui_settings = load_ui_settings(workspace)
        self.handoff = HandoffManager(workspace, self.ui_settings["context_budget"], self.ui_settings["note_limit"])
        if workspace_changed:
            self.sessions = SessionStore(workspace)
        self.pool = ProviderPool(self.config, self.handoff, self.stop_event, self.on_event)
        return self.ui_settings

    def snapshot(self) -> dict[str, Any]:
        handoff_text = self.handoff.markdown_path.read_text(encoding="utf-8") if self.handoff.markdown_path.exists() else self.handoff.to_markdown()
        return {
            "running": self.running,
            "active_credential": self.active_credential,
            "last_result": self.last_result,
            "agents": [agent.to_dict() for agent in self.config.agents],
            "providers": [
                {
                    "id": provider.id, "name": provider.name, "kind": provider.kind,
                    "base_url": provider.base_url, "enabled": provider.enabled, "offline": provider.offline,
                    "credentials": [
                        {**credential.public_dict(), "waiting": max(0, int(credential.cooldown_until - time.time())), "api_key_configured": bool(credential.api_key)}
                        for credential in provider.credentials
                    ],
                }
                for provider in self.config.providers
            ],
            "handoff": handoff_text,
            "state": {**self.handoff.state, "active_model": self.active_model},
            "checkpoints": self.handoff.list_checkpoints(),
            "approvals": [self.public_approval(item) for item in list(self.approvals.values())],
            "config_path": str(self.config_path),
            "workspace": str(self.config.workspace),
            "sessions": self.sessions.summaries(),
            "current_session_id": self.sessions.current_id,
            "run_config": self.run_config,
            "ui_settings": self.ui_settings,
        }

    def start_run(self, payload: RunPayload) -> None:
        if self.running:
            raise HTTPException(409, "Zaten çalışan bir görev var.")
        task = payload.task.strip()
        if not task:
            raise HTTPException(422, "Görev boş olamaz.")
        enabled_ids = [agent.id for agent in self.config.agents if agent.enabled]
        if payload.agent_mode == "single":
            selected = payload.agent_ids[:1] or [self.ui_settings.get("default_agent_id", "coder")]
            selected = [agent_id for agent_id in selected if agent_id in enabled_ids]
            if not selected:
                selected = enabled_ids[:1]
            payload.mode = "fast"
        else:
            selected = [agent_id for agent_id in payload.agent_ids if agent_id in enabled_ids] or enabled_ids
        if not selected:
            raise HTTPException(422, "Etkin ajan yok.")
        chosen_provider, chosen_model = resolve_model_selection(self.config, payload.provider_id, payload.model)
        self.run_config = {"agent_mode": payload.agent_mode, "agent_ids": selected, "mode": payload.mode, "provider_id": chosen_provider, "model": chosen_model}
        self.sessions.create(task, self.run_config)
        if payload.mode not in {"fast", "pipeline", "handoff"}:
            raise HTTPException(422, "Mod fast/pipeline/handoff olmalı.")
        if payload.resume_id:
            state = self.handoff.load_checkpoint(payload.resume_id)
            original = str(state.get("task", ""))
            if task != original:
                task = original + "\n\nDevam talimatı:\n" + task
        self.stop_event = threading.Event()
        self.pool = ProviderPool(self.config, self.handoff, self.stop_event, self.on_event)
        tools = ToolManager(self.config, self.handoff, self.stop_event, self.request_approval, self.on_event)
        runtime_config = copy.copy(self.config)
        runtime_config.agents = [copy.copy(agent) for agent in self.config.agents]
        if self.ui_settings.get("arena_auto_default", True):
            for agent in runtime_config.agents:
                agent.provider_id = "arena-auto"
                agent.model = ""
        if chosen_model:
            for agent in runtime_config.agents:
                agent.provider_id = chosen_provider
                agent.model = chosen_model
        runner = Runner(runtime_config, self.pool, self.handoff, tools, self.stop_event, self.on_event, self.on_note, lambda text: self.publish({"type": "token", "text": text}))
        self.last_result = None
        self.active_credential = ""
        self.active_model = ""

        def work() -> None:
            try:
                result = runner.run(task, payload.mode, resume=bool(payload.resume_id), agent_ids=selected)
            except (InterruptedError, KeyboardInterrupt):
                tools.cancel()
                result = RunResult(False, "Kullanıcı tarafından güvenli biçimde durduruldu.", str(self.handoff.markdown_path))
            except Exception as error:
                self.handoff.block(str(error))
                result = RunResult(False, str(error), str(self.handoff.markdown_path))
            self.last_result = {"ok": result.ok, "report": result.report, "handoff_path": result.handoff_path, "at": time.time()}
            self.active_credential = ""
            self.active_model = ""
            self.sessions.finish(self.last_result)
            self.publish({"type": "done", "result": self.last_result, "run_config": self.run_config})

        self.runner_thread = threading.Thread(target=work, daemon=True, name="kabuk-runner")
        self.runner_thread.start()
        self.publish({"type": "run_started", "mode": payload.mode})

    def stop(self) -> None:
        self.stop_event.set()
        for approval in list(self.approvals.values()):
            approval["approved"] = False
            approval["event"].set()


bridge_state: BridgeState | None = None


def bridge() -> BridgeState:
    if bridge_state is None:
        raise HTTPException(503, "Köprü henüz hazır değil.")
    return bridge_state


def authorize(request: Request) -> None:
    expected = os.environ.get("KABUK_TOKEN", "")
    supplied = request.headers.get("x-kabuk-token", "") or request.query_params.get("token", "")
    if not expected or not secrets.compare_digest(expected, supplied):
        raise HTTPException(401, "Yerel API tokenı geçersiz.")


@asynccontextmanager
async def lifespan(app: FastAPI):
    global bridge_state
    bridge_state = BridgeState()
    bridge_state.loop = asyncio.get_running_loop()
    yield
    bridge_state.stop()


app = FastAPI(title="Coderlost Desktop Bridge", version="1.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=False, allow_methods=["*"], allow_headers=["*"])


@app.get("/api/health")
def health(request: Request):
    authorize(request)
    return {"ok": True, "version": 1}


@app.get("/api/state")
def get_state(request: Request):
    authorize(request)
    return bridge().snapshot()


@app.post("/api/run")
def run_task(payload: RunPayload, request: Request):
    authorize(request)
    bridge().start_run(payload)
    return {"ok": True}


@app.post("/api/stop")
def stop_task(request: Request):
    authorize(request)
    bridge().stop()
    return {"ok": True}


@app.post("/api/agents")
def create_agent(payload: AgentPayload, request: Request):
    authorize(request)
    state = bridge()
    state.ensure_editable()
    agent = AgentConfig(id=new_id("agent"), **payload.model_dump())
    if agent.provider_id != "arena-auto":
        state.config.provider(agent.provider_id)
    state.config.add_agent(agent)
    return agent.to_dict()


@app.post("/api/agents/arena-auto")
def enable_arena_auto(request: Request):
    authorize(request)
    state = bridge()
    state.ensure_editable()
    for agent in state.config.agents:
        agent.provider_id = "arena-auto"
        agent.model = ""
    state.config.save()
    return {"ok": True, "count": len(state.config.agents)}


@app.put("/api/agents/{agent_id}")
def update_agent(agent_id: str, payload: AgentPayload, request: Request):
    authorize(request)
    state = bridge()
    state.ensure_editable()
    for index, existing in enumerate(state.config.agents):
        if existing.id == agent_id:
            if payload.provider_id != "arena-auto":
                state.config.provider(payload.provider_id)
            agent = AgentConfig(id=agent_id, **payload.model_dump())
            state.config.agents[index] = agent
            state.config.save()
            return agent.to_dict()
    raise HTTPException(404, "Ajan bulunamadı.")


@app.delete("/api/agents/{agent_id}")
def delete_agent(agent_id: str, request: Request):
    authorize(request)
    state = bridge()
    state.ensure_editable()
    state.config.remove_agent(agent_id)
    return {"ok": True}


@app.post("/api/providers/custom")
def add_provider(payload: ProviderPayload, request: Request):
    authorize(request)
    state = bridge()
    state.ensure_editable()
    provider = state.config.add_custom_provider(payload.id, payload.name, payload.base_url, payload.kind)
    return {"id": provider.id, "name": provider.name}


MODEL_PRIORITY: dict[str, tuple[str, ...]] = {
    "groq": ("llama-3.3-70b-versatile", "llama-3.1-8b-instant", "openai/gpt-oss-120b"),
    "openrouter": ("openai/gpt-4o-mini", "google/gemini-2.5-flash", "anthropic/claude-sonnet-4"),
    "gemini": ("gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.5-flash-lite"),
    "openai": ("gpt-4o-mini", "gpt-4.1-mini", "gpt-4o"),
    "anthropic": ("claude-sonnet", "claude-opus", "claude-haiku"),
    "deepseek": ("deepseek-chat", "deepseek-reasoner"),
    "mistral": ("mistral-small-latest", "mistral-large-latest", "codestral-latest"),
    "cohere": ("command-a", "command-r"),
    "together": ("meta-llama/Llama-3.3", "Qwen/", "openai/gpt-oss"),
    "ollama": ("llama3.1", "llama3.2", "qwen", "gpt-oss"),
    "lmstudio": ("qwen", "llama", "gpt-oss"),
}
MODEL_EXCLUDE = re.compile(r"whisper|tts|speech|audio|embedding|embed-|rerank|moderation|dall-e|image|transcribe", re.I)


def select_chat_model(provider_id: str, models: list[str]) -> str:
    for prefix in MODEL_PRIORITY.get(provider_id, ()):
        match = next((model for model in models if model.startswith(prefix)), None)
        if match:
            return match
    return models[0] if models else ""


@app.post("/api/providers/{provider_id}/discover")
def discover_models(provider_id: str, payload: DiscoveryPayload, request: Request):
    authorize(request)
    state = bridge()
    try:
        provider = state.config.provider(provider_id)
    except KeyError as error:
        raise HTTPException(404, str(error)) from error
    if not provider.offline and not payload.api_key.strip():
        raise HTTPException(422, "Model listesi için API anahtarı gerekli.")
    credential = Credential(id="discovery", api_key=payload.api_key.strip(), model="")
    adapter = ProviderAdapter(provider, int(state.config.runner.get("request_timeout", 120)), state.stop_event)
    try:
        models = sorted({model for model in adapter.list_models(credential) if model and not MODEL_EXCLUDE.search(model)})
    except Exception as error:
        raise HTTPException(502, f"Model listesi alınamadı: {error}") from error
    if not models:
        raise HTTPException(502, "Sağlayıcı kullanılabilir sohbet modeli döndürmedi.")
    return {"models": models, "selected_model": select_chat_model(provider_id, models)}


@app.post("/api/providers/{provider_id}/credentials")
def add_credential(provider_id: str, payload: CredentialPayload, request: Request):
    authorize(request)
    state = bridge()
    state.ensure_editable()
    provider = state.config.provider(provider_id)
    if not provider.offline and not payload.api_key.strip():
        raise HTTPException(422, "Bulut sağlayıcısı için API anahtarı gerekli.")
    if not payload.model.strip():
        raise HTTPException(422, "Model gerekli.")
    credential = state.config.add_credential(provider_id, payload.api_key, payload.model.strip())
    return credential.public_dict()


@app.delete("/api/providers/{provider_id}/credentials/{credential_id}")
def delete_credential(provider_id: str, credential_id: str, request: Request):
    authorize(request)
    state = bridge()
    state.ensure_editable()
    provider = state.config.provider(provider_id)
    before = len(provider.credentials)
    provider.credentials = [credential for credential in provider.credentials if credential.id != credential_id]
    if len(provider.credentials) == before:
        raise HTTPException(404, "Credential bulunamadı.")
    state.config.save()
    return {"ok": True}


@app.post("/api/providers/{provider_id}/test")
def test_provider(provider_id: str, request: Request):
    authorize(request)
    try:
        models = bridge().pool.test_models(provider_id)
        return {"ok": True, "models": models}
    except Exception as error:
        raise HTTPException(502, str(error)) from error


@app.post("/api/pool/reset")
def reset_pool(request: Request):
    authorize(request)
    bridge().pool.reset_cooldowns()
    return {"ok": True}


@app.put("/api/handoff")
def edit_handoff(payload: HandoffPayload, request: Request):
    authorize(request)
    state = bridge()
    state.handoff.markdown_path.write_text(payload.content, encoding="utf-8")
    return {"ok": True, "content": payload.content}


@app.post("/api/checkpoints")
def create_checkpoint(request: Request):
    authorize(request)
    checkpoint_id = bridge().handoff.create_checkpoint("desktop-api")
    return {"id": checkpoint_id}


@app.post("/api/checkpoints/{checkpoint_id}/load")
def load_checkpoint(checkpoint_id: str, request: Request):
    authorize(request)
    state = bridge()
    state.ensure_editable()
    state.handoff.load_checkpoint(checkpoint_id)
    return {"ok": True, "state": state.handoff.state}


@app.post("/api/checkpoints/{checkpoint_id}/rollback")
def rollback_checkpoint(checkpoint_id: str, request: Request):
    authorize(request)
    state = bridge()
    state.ensure_editable()
    ok, message = state.handoff.rollback(checkpoint_id)
    if not ok:
        raise HTTPException(409, message)
    return {"ok": ok, "message": message}


@app.post("/api/approvals/{request_id}")
def resolve_approval(request_id: str, payload: ApprovalPayload, request: Request):
    authorize(request)
    bridge().resolve_approval(request_id, payload.approved)
    return {"ok": True}


@app.get("/api/diff")
def git_diff(request: Request):
    authorize(request)
    return {"diff": bridge().handoff.git_diff()}


@app.get("/api/sessions/{session_id}")
def get_session(session_id: str, request: Request):
    authorize(request)
    session = bridge().sessions.get(session_id)
    if not session:
        raise HTTPException(404, "Session bulunamadı.")
    return session


@app.get("/api/workspace/tree")
def workspace_tree(request: Request):
    authorize(request)
    root = bridge().config.workspace
    skipped = {".git", ".venv", "node_modules", "dist", "release", "__pycache__", ".kabuk", ".pyinstaller"}
    result = []
    def walk(path: Path, depth: int) -> None:
        if depth > 2 or len(result) >= 100:
            return
        try:
            entries = sorted(path.iterdir(), key=lambda item: (item.is_file(), item.name.lower()))
        except OSError:
            return
        for entry in entries:
            if entry.name in skipped or entry.name.startswith("."):
                continue
            relative = str(entry.relative_to(root))
            result.append({"name": entry.name, "path": relative, "type": "dir" if entry.is_dir() else "file", "depth": depth})
            if entry.is_dir():
                walk(entry, depth + 1)
            if len(result) >= 100:
                break
    walk(root, 0)
    return {"root": str(root), "entries": result}


@app.get("/api/ui-settings")
def get_ui_settings(request: Request):
    authorize(request)
    return bridge().ui_settings


@app.put("/api/ui-settings")
def put_ui_settings(payload: dict[str, Any], request: Request):
    authorize(request)
    allowed = set(DEFAULT_UI_SETTINGS)
    return bridge().update_ui_settings({key: value for key, value in payload.items() if key in allowed})


@app.post("/api/ui-settings/reset")
def reset_ui_settings(request: Request):
    authorize(request)
    state = bridge()
    return state.update_ui_settings({**DEFAULT_UI_SETTINGS, "workspace": str(state.config.workspace)})


@app.get("/api/system/log")
def system_log(request: Request):
    authorize(request)
    configured = os.environ.get("CODERLOST_LOG", "")
    path = Path(configured) if configured else bridge().config.workspace / ".kabuk" / "coderlost.log"
    content = path.read_text(encoding="utf-8")[-30000:] if path.exists() else ""
    return {"path": str(path), "content": content}


@app.websocket("/ws")
async def websocket_events(socket: WebSocket):
    expected = os.environ.get("KABUK_TOKEN", "")
    supplied = socket.query_params.get("token", "")
    if not expected or not secrets.compare_digest(expected, supplied):
        await socket.close(code=4401)
        return
    await socket.accept()
    state = bridge()
    subscriber: asyncio.Queue = asyncio.Queue(maxsize=1000)
    state.subscribers.add(subscriber)
    await socket.send_json({"type": "snapshot", "snapshot": state.snapshot()})
    try:
        while True:
            event = await subscriber.get()
            await socket.send_json(event)
    except (WebSocketDisconnect, RuntimeError):
        pass
    finally:
        state.subscribers.discard(subscriber)


def main() -> None:
    parser = argparse.ArgumentParser(description="KABUK Desktop localhost API/WebSocket bridge")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8767)
    parser.add_argument("--config", default=str(ROOT / "config.json"))
    parser.add_argument("--keys", default="")
    parser.add_argument("--token", default="")
    args = parser.parse_args()
    os.environ["KABUK_CONFIG"] = str(Path(args.config).resolve())
    os.environ["KABUK_KEYS"] = str(Path(args.keys).resolve()) if args.keys else str(Path(args.config).resolve().with_name("keys.json"))
    token = args.token or os.environ.get("KABUK_TOKEN") or secrets.token_urlsafe(32)
    os.environ["KABUK_TOKEN"] = token
    print(f"Coderlost Desktop API: http://{args.host}:{args.port}\nToken: {token}", flush=True)
    uvicorn.run(app, host=args.host, port=args.port, log_level="warning", ws="websockets")


if __name__ == "__main__":
    main()
