from __future__ import annotations

import json
import os
import re
import signal
import subprocess
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Callable

from .config import AppConfig
from .handoff import HandoffManager
from .models import AgentConfig, StatusNote, ToolResult


ApprovalCallback = Callable[[str, dict[str, Any]], bool]
EventCallback = Callable[[str, str], None]
TEST_PATTERN = re.compile(r"\b(pytest|unittest|vitest|jest|cargo\s+test|go\s+test|mvn\s+test|gradle\s+test|ruff|mypy|tsc)\b|\b(npm|pnpm|yarn|bun)\s+(run\s+)?(test|build|lint|typecheck)|python3?\s+-m\s+(py_compile|pytest)|bash\s+-n", re.I)
DANGEROUS_PATTERN = re.compile(r"\brm\s+(-[a-z]*r[a-z]*f|-[a-z]*f[a-z]*r)|\bmkfs\b|\bdd\s+.*\bof=|\bshutdown\b|\breboot\b|\bsudo\b|git\s+reset\s+--hard|git\s+clean\s+-[a-z]*f|curl[^\n|]*\|\s*(ba|z|k)?sh|wget[^\n|]*\|\s*(ba|z|k)?sh|chmod\s+-R\s+/|\brmdir\s+/s|\bdel\s+/[sq]|\bformat\s+[a-z]:|Remove-Item[^\n]*-Recurse|Stop-Computer|takeown\b|icacls\b", re.I)


def clip(text: str, limit: int) -> str:
    if len(text) <= limit:
        return text
    half = limit // 2
    return text[:half] + "\n…[KABUK çıktıyı kısalttı]…\n" + text[-half:]


class ToolManager:
    def __init__(
        self,
        config: AppConfig,
        handoff: HandoffManager,
        stop_event: threading.Event | None = None,
        approval: ApprovalCallback | None = None,
        on_event: EventCallback | None = None,
    ):
        self.config = config
        self.workspace = config.workspace.resolve()
        self.handoff = handoff
        self.stop_event = stop_event or threading.Event()
        self.approval = approval or (lambda kind, data: False)
        self.on_event = on_event or (lambda kind, text: None)
        self.max_output = int(config.tools.get("max_output", 60000))
        self.command_timeout = int(config.tools.get("command_timeout", 120))
        self.current_process: subprocess.Popen[str] | None = None

    def cancel(self) -> None:
        self.stop_event.set()
        process = self.current_process
        if process and process.poll() is None:
            try:
                if os.name == "posix":
                    os.killpg(process.pid, signal.SIGTERM)
                else:
                    process.terminate()
            except OSError:
                pass

    def _is_outside_command(self, command: str) -> bool:
        if re.search(r"(?:^|\s)\.\.(?:/|\\)", command):
            return True
        paths = list(re.finditer(r"(?<![\w:.])/(?:home|Users|etc|var|root|tmp|opt|mnt|media|boot|usr)(?:/|\\)[\w./\\-]+", command))
        paths += list(re.finditer(r"[A-Za-z]:\\[\w .\\-]+", command))
        for match in paths:
            try:
                Path(match.group(0)).resolve().relative_to(self.workspace)
            except ValueError:
                return True
        return False

    def _git_changes(self) -> set[str]:
        process = subprocess.run(["git", "status", "--porcelain"], cwd=self.workspace, capture_output=True, text=True, errors="replace")
        if process.returncode != 0:
            return set()
        return {line[3:].strip().split(" -> ")[-1] for line in process.stdout.splitlines() if len(line) > 3}

    def execute_command(self, command: str, agent: AgentConfig, force_test: bool = False) -> ToolResult:
        is_test = force_test or bool(TEST_PATTERN.search(command))
        permission = "test" if is_test else "terminal"
        allowed = permission in agent.permissions
        if not allowed:
            return ToolResult(False, "command", f"{agent.name} için {permission} yetkisi yok; komut çalıştırılmadı.", command=command)
        dangerous = bool(DANGEROUS_PATTERN.search(command))
        outside = self._is_outside_command(command)
        approved = self.approval("command", {
            "agent": agent.name, "command": command, "dangerous": dangerous,
            "outside_workspace": outside, "test": is_test, "workspace": str(self.workspace),
        })
        if not approved:
            result = ToolResult(False, "test" if is_test else "command", "Kullanıcı komutu reddetti; süreç başlatılmadı.", "Doğrulama veya değişiklik yapılmış sayılamaz.", command)
            self.on_event("tool", result.summary)
            self.handoff.add_tool_result(result.__dict__)
            return result

        before = self._git_changes()
        started = time.monotonic()
        shell = True
        kwargs: dict[str, Any] = {}
        executable = None
        if os.name == "posix":
            kwargs["start_new_session"] = True
            executable = "/bin/bash"
        else:
            kwargs["creationflags"] = subprocess.CREATE_NEW_PROCESS_GROUP
        self.on_event("tool", f"$ {command}")
        try:
            process = subprocess.Popen(
                command, shell=shell, executable=executable, cwd=self.workspace,
                stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, errors="replace", **kwargs,
            )
            self.current_process = process
            deadline = started + self.command_timeout
            timed_out = False
            while True:
                try:
                    stdout, stderr = process.communicate(timeout=0.25)
                    break
                except subprocess.TimeoutExpired:
                    if self.stop_event.is_set() or time.monotonic() > deadline:
                        timed_out = time.monotonic() > deadline
                        if os.name == "posix":
                            os.killpg(process.pid, signal.SIGTERM)
                        else:
                            process.terminate()
                        try:
                            stdout, stderr = process.communicate(timeout=3)
                        except subprocess.TimeoutExpired:
                            process.kill()
                            stdout, stderr = process.communicate()
                        break
            duration = time.monotonic() - started
            after = self._git_changes()
            changed = sorted(after - before)
            ok = process.returncode == 0 and not timed_out and not self.stop_event.is_set()
            output = f"$ {command}\nexit={process.returncode} · {duration:.2f}s" + (" · TIMEOUT" if timed_out else "") + f"\n\n[stdout]\n{stdout or '(boş)'}\n\n[stderr]\n{stderr or '(boş)'}"
            result = ToolResult(ok, "test" if is_test else "command", f"exit={process.returncode} · {duration:.1f}s" + (" · zaman aşımı" if timed_out else ""), clip(output, self.max_output), command, process.returncode, changed)
        except OSError as error:
            result = ToolResult(False, "test" if is_test else "command", "Süreç başlatılamadı", str(error), command)
        finally:
            self.current_process = None
        self.on_event("tool", result.summary)
        self.handoff.add_tool_result(result.__dict__)
        return result

    def _resolve_path(self, raw_path: str) -> tuple[Path, bool]:
        path = Path(raw_path).expanduser()
        resolved = (self.workspace / path).resolve() if not path.is_absolute() else path.resolve()
        try:
            resolved.relative_to(self.workspace)
            return resolved, False
        except ValueError:
            return resolved, True

    def apply_file_operations(self, operations: list[dict[str, Any]], agent: AgentConfig) -> ToolResult:
        if "file" not in agent.permissions:
            return ToolResult(False, "file", f"{agent.name} dosya yetkisine sahip değil.")
        outputs = []
        changed = []
        all_ok = True
        for operation in operations:
            action = str(operation.get("action", "read")).lower()
            raw_path = str(operation.get("path", ""))
            if not raw_path:
                outputs.append("Dosya yolu boş; işlem atlandı.")
                all_ok = False
                continue
            path, outside = self._resolve_path(raw_path)
            write = action in {"write", "create", "patch", "delete"}
            needs_approval = write or outside
            if needs_approval:
                approved = self.approval("file", {
                    "agent": agent.name, "action": action, "path": str(path),
                    "outside_workspace": outside, "dangerous": action == "delete" or outside,
                    "content_preview": str(operation.get("content", operation.get("new", "")))[:3000],
                })
                if not approved:
                    outputs.append(f"Onay reddedildi: {path}")
                    all_ok = False
                    continue
            try:
                if action == "diff":
                    relative = str(path.relative_to(self.workspace)) if not outside else str(path)
                    process = subprocess.run(["git", "diff", "--", relative], cwd=self.workspace, capture_output=True, text=True, errors="replace")
                    if process.returncode != 0:
                        raise ValueError(process.stderr.strip() or "git diff alınamadı")
                    outputs.append(f"[git diff {relative}]\n" + clip(process.stdout or "Fark yok.", 12000))
                elif action in {"read", "inspect"}:
                    if not path.is_file():
                        raise FileNotFoundError(path)
                    lines = path.read_text(encoding="utf-8").splitlines()
                    start = max(1, int(operation.get("start_line", 1)))
                    end = min(len(lines), int(operation.get("end_line", start + 249)))
                    if end < start:
                        raise ValueError("end_line, start_line değerinden küçük olamaz.")
                    selected = lines[start - 1:end]
                    numbered = "\n".join(f"{number:5d} | {line}" for number, line in enumerate(selected, start=start))
                    outputs.append(f"[{path} · satır {start}-{end}]\n" + clip(numbered, 12000))
                elif action in {"write", "create"}:
                    path.parent.mkdir(parents=True, exist_ok=True)
                    temporary = path.with_name(path.name + ".kabuk.tmp")
                    temporary.write_text(str(operation.get("content", "")), encoding="utf-8")
                    os.replace(temporary, path)
                    changed.append(str(path.relative_to(self.workspace)) if not outside else str(path))
                    outputs.append(f"Yazıldı: {path}")
                elif action == "patch":
                    original = path.read_text(encoding="utf-8")
                    old, new = str(operation.get("old", "")), str(operation.get("new", ""))
                    if not old or original.count(old) != 1:
                        raise ValueError("Patch hedefi tam bir kez bulunmalı; dosya değiştirilmedi.")
                    temporary = path.with_name(path.name + ".kabuk.tmp")
                    temporary.write_text(original.replace(old, new, 1), encoding="utf-8")
                    os.replace(temporary, path)
                    changed.append(str(path.relative_to(self.workspace)) if not outside else str(path))
                    outputs.append(f"Yama uygulandı: {path}")
                elif action == "delete":
                    if not path.is_file():
                        raise FileNotFoundError(path)
                    path.unlink()
                    changed.append(str(path.relative_to(self.workspace)) if not outside else str(path))
                    outputs.append(f"Silindi: {path}")
                else:
                    raise ValueError(f"Desteklenmeyen dosya işlemi: {action}")
            except (OSError, ValueError) as error:
                all_ok = False
                outputs.append(f"Hata ({path}): {error}")
        result = ToolResult(all_ok, "file", f"{len(changed)} dosya değişti" if changed else "Dosya işlemi tamamlanmadı/değişiklik yok", clip("\n\n".join(outputs), self.max_output), changed_files=changed)
        self.on_event("tool", result.summary)
        self.handoff.add_tool_result(result.__dict__)
        return result

    def search(self, query: str, agent: AgentConfig) -> ToolResult:
        if "search" not in agent.permissions:
            return ToolResult(False, "search", f"{agent.name} arama yetkisine sahip değil.")
        key_id = str(self.config.tools.get("tavily_key_id", "tavily"))
        api_key = str(self.config.keys.get("tools", {}).get(key_id, ""))
        if not api_key.strip():
            result = ToolResult(False, "search", "Tavily anahtarı yapılandırılmadı; web araştırması yapılmadı.")
            self.handoff.add_tool_result(result.__dict__)
            return result
        payload = json.dumps({"query": query[:400], "search_depth": "advanced", "max_results": 5, "include_answer": True}).encode("utf-8")
        request = urllib.request.Request("https://api.tavily.com/search", data=payload, headers={"Content-Type": "application/json", "Authorization": f"Bearer {api_key}"}, method="POST")
        self.on_event("tool", f"web: {query}")
        try:
            with urllib.request.urlopen(request, timeout=45) as response:
                data = json.load(response)
            sources = [{"title": str(item.get("title", item.get("url"))), "url": str(item.get("url", "")), "content": str(item.get("content", ""))[:4000]} for item in data.get("results", [])]
            output = str(data.get("answer", "")) + "\n\n" + "\n\n".join(f"{item['title']}\n{item['url']}\n{item['content']}" for item in sources)
            result = ToolResult(True, "search", f"{len(sources)} gerçek kaynak", clip(output, self.max_output), sources=sources)
        except (urllib.error.URLError, ValueError, TimeoutError) as error:
            result = ToolResult(False, "search", "Web araması başarısız", str(error))
        self.on_event("tool", result.summary)
        self.handoff.add_tool_result(result.__dict__)
        return result

    def handle_note(self, note: StatusNote, agent: AgentConfig) -> list[ToolResult]:
        results = []
        if note.dosya:
            results.append(self.apply_file_operations(note.dosya, agent))
        if note.arama:
            results.append(self.search(note.arama, agent))
        if note.komut:
            results.append(self.execute_command(note.komut, agent))
        return results
