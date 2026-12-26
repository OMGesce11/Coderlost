from __future__ import annotations

import json
import threading
import time
from pathlib import Path
from typing import Any, Callable

from .config import AppConfig, atomic_json_write
from .handoff import HandoffManager
from .models import Completion, Credential, ProviderConfig
from .providers import ProviderAdapter, ProviderError


PoolEvent = Callable[[str, str], None]


class PoolExhausted(RuntimeError):
    pass


class ProviderPool:
    def __init__(self, config: AppConfig, handoff: HandoffManager, stop_event: threading.Event | None = None, on_event: PoolEvent | None = None):
        self.config = config
        self.handoff = handoff
        self.stop_event = stop_event or threading.Event()
        self.on_event = on_event or (lambda kind, text: None)
        self.timeout = int(config.runner.get("request_timeout", 120))
        self.max_wait = max(0, float(config.runner.get("max_wait", 20)))
        self._cursor = 0
        self.pool_state_path = config.workspace / ".kabuk" / "pool-state.json"
        self._load_state()

    def _load_state(self) -> None:
        try:
            data = json.loads(self.pool_state_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            data = {}
        for provider in self.config.providers:
            for credential in provider.credentials:
                saved = data.get(credential.id, {})
                credential.cooldown_until = float(saved.get("cooldown_until", 0))
                credential.last_error = str(saved.get("last_error", ""))
                credential.requests = int(saved.get("requests", 0))

    def save_state(self) -> None:
        data = {}
        for provider in self.config.providers:
            for credential in provider.credentials:
                data[credential.id] = {
                    "cooldown_until": credential.cooldown_until,
                    "last_error": credential.last_error,
                    "requests": credential.requests,
                }
        atomic_json_write(self.pool_state_path, data)

    def _entries(self, offline: bool | None = None) -> list[tuple[ProviderConfig, Credential]]:
        entries = []
        for provider in self.config.providers:
            if not provider.enabled or (offline is not None and provider.offline != offline):
                continue
            for credential in provider.credentials:
                if not credential.enabled:
                    continue
                if not provider.offline and not credential.api_key.strip():
                    continue
                entries.append((provider, credential))
        return entries

    def _ordered(self, entries: list[tuple[ProviderConfig, Credential]], preferred_provider: str = "") -> list[tuple[ProviderConfig, Credential]]:
        if not entries:
            return []
        preferred = [item for item in entries if item[0].id == preferred_provider]
        remaining = [item for item in entries if item[0].id != preferred_provider]
        if remaining:
            start = self._cursor % len(remaining)
            remaining = remaining[start:] + remaining[:start]
            self._cursor = (self._cursor + 1) % max(1, len(entries))
        return preferred + remaining

    def cooldown_table(self) -> list[dict[str, Any]]:
        now = time.time()
        table = []
        for provider, credential in self._entries():
            table.append({
                "provider_id": provider.id,
                "provider": provider.name,
                "credential_id": credential.id,
                "model": credential.model,
                "offline": provider.offline,
                "cooldown_until": credential.cooldown_until,
                "waiting": max(0, int(credential.cooldown_until - now)),
                "last_error": credential.last_error,
                "requests": credential.requests,
            })
        return table

    def reset_cooldowns(self) -> None:
        for provider in self.config.providers:
            for credential in provider.credentials:
                credential.cooldown_until = 0
                credential.last_error = ""
        self.save_state()

    def _mark_error(self, credential: Credential, error: ProviderError) -> None:
        if error.status == 429:
            delay = error.retry_after or 60
        elif error.status in {401, 402, 403}:
            delay = error.retry_after or 300
        elif error.status == 0:
            delay = error.retry_after or 20
        else:
            delay = error.retry_after or 15
        credential.cooldown_until = time.time() + min(900, max(1, delay))
        credential.last_error = str(error)[:1600]
        self.save_state()

    def _wait_for_cloud(self, earliest: float) -> bool:
        if not self._entries(offline=False):
            return False
        if self.max_wait <= 0:
            return False
        remaining = max(0, earliest - time.time()) if earliest else self.max_wait
        wait = min(self.max_wait, remaining)
        if wait <= 0:
            return True
        self.on_event("pool", f"Bulut anahtarları beklemede; offline yedek öncesi en fazla {wait:.0f} sn beklenecek.")
        interrupted = self.stop_event.wait(wait)
        if interrupted:
            raise InterruptedError("Bekleme kullanıcı tarafından durduruldu.")
        now = time.time()
        return any(credential.cooldown_until <= now for _, credential in self._entries(offline=False))

    def complete(
        self,
        messages: list[dict[str, str]],
        system: str = "",
        preferred_provider: str = "",
        model: str = "",
        temperature: float = 0.4,
        max_tokens: int = 2048,
        stream: bool = False,
        on_token: Callable[[str], None] | None = None,
        failover: bool = True,
    ) -> Completion:
        cloud_entries = self._entries(offline=False)
        offline_entries = self._entries(offline=True)
        preferred_is_offline = any(provider.id == preferred_provider and provider.offline for provider in self.config.providers)
        if preferred_is_offline:
            cloud_entries = []
        else:
            offline_entries = self._ordered(offline_entries)
        cloud_entries = self._ordered(cloud_entries, preferred_provider)
        if not failover:
            if preferred_is_offline:
                offline_entries = [item for item in offline_entries if item[0].id == preferred_provider][:1]
                cloud_entries = []
            else:
                cloud_entries = [item for item in cloud_entries if item[0].id == preferred_provider][:1]
                offline_entries = []
        errors: list[str] = []
        earliest = 0.0
        source = "Başlangıç"
        partial = ""
        system_with_handoff = system
        allow_cloud_retry = True

        while True:
            attempted = False
            now = time.time()
            for provider, credential in cloud_entries:
                if self.stop_event.is_set():
                    raise InterruptedError("Havuz durduruldu.")
                if credential.cooldown_until > now:
                    earliest = min(earliest, credential.cooldown_until) if earliest else credential.cooldown_until
                    continue
                selected_model = (model if provider.id == preferred_provider else "") or credential.model or str(provider.options.get("default_model", ""))
                if not selected_model:
                    errors.append(f"{provider.name}/{credential.id}: model tanımlı değil")
                    continue
                attempted = True
                if source != "Başlangıç":
                    system_with_handoff = system + "\n\nCANLI CHECKPOINT / HANDOFF:\n" + self.handoff.context_note()
                    if partial:
                        system_with_handoff += "\n\nÖnceki modelin kesilen son çıktısı:\n" + partial[-12000:]
                    system_with_handoff += "\nKalan işi sürdür; kanıtlanmamış test veya değişiklikleri yapılmış sayma."
                    self.handoff.provider_switch(source, f"{provider.name}/{selected_model}", errors[-1] if errors else "Devir", partial)
                self.on_event("model", f"{provider.name}/{selected_model} · key={credential.id}")
                self.handoff.update(active_model=f"{provider.name}/{selected_model}")
                adapter = ProviderAdapter(provider, self.timeout, self.stop_event)
                observed_tokens: list[str] = []
                def tracked_token(token: str) -> None:
                    observed_tokens.append(token)
                    if on_token:
                        on_token(token)
                try:
                    completion = adapter.complete(credential, selected_model, messages, system_with_handoff, temperature, max_tokens, stream, tracked_token)
                    if not completion.content.strip():
                        raise ProviderError(f"{provider.name}/{selected_model}: boş yanıt", 200)
                    credential.cooldown_until = 0
                    credential.last_error = ""
                    credential.requests += 1
                    self.save_state()
                    return completion
                except InterruptedError:
                    raise
                except ProviderError as error:
                    partial = error.partial or "".join(observed_tokens) or partial
                    errors.append(str(error))
                    source = f"{provider.name}/{selected_model}"
                    self._mark_error(credential, error)
                    self.on_event("error", str(error))
                    if not error.retryable:
                        raise
            if preferred_is_offline or not failover or (not attempted and not earliest and errors):
                break
            if self.stop_event.is_set():
                raise InterruptedError("Havuz durduruldu.")
            can_retry = self._wait_for_cloud(earliest)
            if can_retry and (attempted or cloud_entries) and allow_cloud_retry:
                allow_cloud_retry = False
                earliest = 0
                continue
            break

        # Offline fallback is attempted only after the bounded cloud wait.
        for provider, credential in offline_entries:
            if credential.cooldown_until > time.time():
                continue
            if self.stop_event.is_set():
                raise InterruptedError("Offline yedek durduruldu.")
            selected_model = model if preferred_is_offline else (credential.model or str(provider.options.get("default_model", "")))
            selected_model = selected_model or credential.model
            if not selected_model:
                errors.append(f"{provider.name}: offline model tanımlı değil")
                continue
            if source != "Başlangıç" or errors:
                self.handoff.provider_switch(source, f"OFFLINE {provider.name}/{selected_model}", errors[-1] if errors else "Bulut havuzu uygun değil", partial)
            self.on_event("offline", f"Yerel yedek: {provider.name}/{selected_model}")
            adapter = ProviderAdapter(provider, self.timeout, self.stop_event)
            try:
                local_system = system_with_handoff + ("\n\n" + self.handoff.context_note() if errors else "")
                completion = adapter.complete(credential, selected_model, messages, local_system, temperature, max_tokens, stream, on_token)
                if not completion.content.strip():
                    raise ProviderError(f"{provider.name}: boş offline yanıt", 200)
                credential.requests += 1
                credential.last_error = ""
                self.save_state()
                return completion
            except InterruptedError:
                raise
            except ProviderError as error:
                errors.append(str(error))
                self._mark_error(credential, error)
                self.on_event("error", str(error))

        report = "\n".join(errors[-12:]) or "Yapılandırılmış kullanılabilir bulut veya offline credential yok."
        self.handoff.block("API havuzu tükendi veya erişilemez.\n" + report)
        raise PoolExhausted(report)

    def test_models(self, provider_id: str) -> list[str]:
        provider = self.config.provider(provider_id)
        entries = [credential for item, credential in self._entries() if item.id == provider_id]
        if not entries:
            raise PoolExhausted(f"{provider.name}: etkin credential yok.")
        adapter = ProviderAdapter(provider, self.timeout, self.stop_event)
        return adapter.list_models(entries[0])
