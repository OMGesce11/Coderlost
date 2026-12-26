from __future__ import annotations

import http.client
import json
import socket
import threading
import urllib.error
import urllib.request
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from typing import Any, Callable

from .models import Completion, Credential, ProviderConfig


TokenCallback = Callable[[str], None]
MODERN_TOKEN_FIELD = {"groq", "openrouter", "gemini", "openai", "anthropic"}


class ProviderError(RuntimeError):
    def __init__(self, message: str, status: int = 0, retry_after: float = 0, partial: str = ""):
        super().__init__(message)
        self.status = status
        self.retry_after = retry_after
        self.partial = partial
        self.retryable = status in {0, 200, 401, 402, 403, 404, 408, 409, 413, 422, 429, 500, 502, 503, 504}


def _content_text(value: Any) -> str:
    if isinstance(value, str):
        return value
    if isinstance(value, list):
        parts = []
        for item in value:
            if isinstance(item, str):
                parts.append(item)
            elif isinstance(item, dict):
                parts.append(str(item.get("text", item.get("content", ""))))
        return "".join(parts)
    return ""


class ProviderAdapter:
    def __init__(self, provider: ProviderConfig, timeout: int = 120, stop_event: threading.Event | None = None):
        self.provider = provider
        self.timeout = timeout
        self.stop_event = stop_event or threading.Event()

    def _headers(self, credential: Credential, json_body: bool = True) -> dict[str, str]:
        headers = {"Accept": "application/json", "User-Agent": "kabuk-core/2.0"}
        if json_body:
            headers["Content-Type"] = "application/json"
        if self.provider.kind == "anthropic":
            headers["x-api-key"] = credential.api_key
            headers["anthropic-version"] = "2023-06-01"
        elif credential.api_key:
            headers["Authorization"] = f"Bearer {credential.api_key}"
        if self.provider.id == "openrouter":
            headers["X-Title"] = "KABUK Multi-Agent"
        return headers

    def _open(self, request: urllib.request.Request, credential: Credential, model: str):
        try:
            return urllib.request.urlopen(request, timeout=self.timeout)
        except urllib.error.HTTPError as error:
            raw = error.read().decode("utf-8", "replace")
            try:
                body = json.loads(raw)
                detail = body.get("error", {}).get("message") or body.get("message") or body.get("detail") or raw
            except (ValueError, AttributeError):
                detail = raw
            retry = error.headers.get("Retry-After", "0")
            try:
                retry_after = float(retry)
            except ValueError:
                try:
                    retry_after = max(0.0, parsedate_to_datetime(retry).timestamp() - datetime.now(timezone.utc).timestamp())
                except (TypeError, ValueError):
                    retry_after = 0.0
            raise ProviderError(f"{self.provider.name}/{model}: HTTP {error.code} — {str(detail)[:1000]}", error.code, retry_after) from error
        except (urllib.error.URLError, socket.timeout, TimeoutError, ConnectionError) as error:
            reason = getattr(error, "reason", error)
            raise ProviderError(f"{self.provider.name}/{model}: ağ hatası — {reason}", 0) from error

    def list_models(self, credential: Credential) -> list[str]:
        path = "/models"
        request = urllib.request.Request(self.provider.base_url.rstrip("/") + path, headers=self._headers(credential, False), method="GET")
        with self._open(request, credential, "models") as response:
            data = json.load(response)
        items = data.get("data", data.get("models", [])) if isinstance(data, dict) else data
        if not isinstance(items, list):
            raise ProviderError(f"{self.provider.name}: model listesi beklenmeyen biçimde", 0)
        return sorted({str(item.get("id", item.get("name", ""))) for item in items if isinstance(item, dict) and item.get("id", item.get("name"))})

    def complete(
        self,
        credential: Credential,
        model: str,
        messages: list[dict[str, str]],
        system: str,
        temperature: float,
        max_tokens: int,
        stream: bool,
        on_token: TokenCallback | None,
    ) -> Completion:
        try:
            if self.provider.kind == "anthropic":
                return self._anthropic(credential, model, messages, system, temperature, max_tokens, stream, on_token)
            return self._openai(credential, model, messages, system, temperature, max_tokens, stream, on_token)
        except ProviderError:
            raise
        except (urllib.error.URLError, http.client.IncompleteRead, socket.timeout, ConnectionError) as error:
            raise ProviderError(f"{self.provider.name}/{model}: akış/bağlantı kesildi — {error}", 0) from error

    def _openai(self, credential: Credential, model: str, messages: list[dict[str, str]], system: str, temperature: float, max_tokens: int, stream: bool, on_token: TokenCallback | None) -> Completion:
        system_role = "developer" if self.provider.id == "cohere" else "system"
        payload: dict[str, Any] = {
            "model": model,
            "messages": ([{"role": system_role, "content": system}] if system else []) + messages,
            "temperature": temperature,
            "stream": stream,
        }
        token_field = "max_completion_tokens" if self.provider.id in MODERN_TOKEN_FIELD else "max_tokens"
        if self.provider.options.get("token_field") in {"max_tokens", "max_completion_tokens"}:
            token_field = self.provider.options["token_field"]
        payload[token_field] = max_tokens
        if stream and self.provider.id in {"groq", "openrouter", "openai"}:
            payload["stream_options"] = {"include_usage": True}
        if self.provider.id == "openrouter":
            payload["usage"] = {"include": True}
        request = urllib.request.Request(
            self.provider.base_url.rstrip("/") + "/chat/completions",
            data=json.dumps(payload).encode("utf-8"), headers=self._headers(credential), method="POST",
        )
        with self._open(request, credential, model) as response:
            if not stream:
                data = json.load(response)
                choice = (data.get("choices") or [{}])[0]
                content = _content_text(choice.get("message", {}).get("content", ""))
                if on_token and content:
                    on_token(content)
                return Completion(content, self.provider.id, credential.id, str(data.get("model", model)), data.get("usage", {}), str(choice.get("finish_reason", "")))
            return self._openai_stream(response, credential, model, on_token)

    def _openai_stream(self, response: Any, credential: Credential, model: str, on_token: TokenCallback | None) -> Completion:
        chunks: list[str] = []
        usage: dict[str, int] = {}
        finish = ""
        actual_model = model
        event_lines: list[str] = []

        def consume() -> None:
            nonlocal usage, finish, actual_model
            if not event_lines:
                return
            raw = "\n".join(event_lines)
            event_lines.clear()
            if raw == "[DONE]":
                return
            try:
                data = json.loads(raw)
            except ValueError:
                return
            if data.get("error"):
                error = data["error"]
                raise ProviderError(str(error.get("message", error)), int(error.get("code", 200)) if str(error.get("code", "")).isdigit() else 200, partial="".join(chunks))
            actual_model = str(data.get("model", actual_model))
            choice = (data.get("choices") or [{}])[0]
            token = _content_text(choice.get("delta", {}).get("content", ""))
            if token:
                if self.stop_event.is_set():
                    raise InterruptedError("Akış kullanıcı tarafından durduruldu.")
                chunks.append(token)
                if on_token:
                    on_token(token)
            finish = str(choice.get("finish_reason") or finish)
            if data.get("usage"):
                usage = data["usage"]

        for raw_line in response:
            if self.stop_event.is_set():
                raise InterruptedError("Akış kullanıcı tarafından durduruldu.")
            line = raw_line.decode("utf-8", "replace").rstrip("\r\n")
            if not line:
                consume()
            elif line.startswith("data:"):
                event_lines.append(line[5:].strip())
        consume()
        return Completion("".join(chunks), self.provider.id, credential.id, actual_model, usage, finish)

    def _anthropic(self, credential: Credential, model: str, messages: list[dict[str, str]], system: str, temperature: float, max_tokens: int, stream: bool, on_token: TokenCallback | None) -> Completion:
        native_messages = [item for item in messages if item.get("role") in {"user", "assistant"}]
        payload = {
            "model": model, "messages": native_messages, "system": system,
            "temperature": temperature, "max_tokens": max_tokens, "stream": stream,
        }
        request = urllib.request.Request(
            self.provider.base_url.rstrip("/") + "/messages", data=json.dumps(payload).encode("utf-8"),
            headers=self._headers(credential), method="POST",
        )
        with self._open(request, credential, model) as response:
            if not stream:
                data = json.load(response)
                content = _content_text(data.get("content", []))
                if on_token and content:
                    on_token(content)
                usage = {**data.get("usage", {})}
                if "input_tokens" in usage:
                    usage["prompt_tokens"] = usage["input_tokens"]
                if "output_tokens" in usage:
                    usage["completion_tokens"] = usage["output_tokens"]
                return Completion(content, self.provider.id, credential.id, model, usage, str(data.get("stop_reason", "")))
            chunks: list[str] = []
            usage: dict[str, int] = {}
            finish = ""
            for raw_line in response:
                if self.stop_event.is_set():
                    raise InterruptedError("Akış kullanıcı tarafından durduruldu.")
                line = raw_line.decode("utf-8", "replace").strip()
                if not line.startswith("data:"):
                    continue
                raw = line[5:].strip()
                try:
                    data = json.loads(raw)
                except ValueError:
                    continue
                kind = data.get("type")
                if kind == "error":
                    raise ProviderError(str(data.get("error", {}).get("message", "Anthropic akış hatası")), 200, partial="".join(chunks))
                if kind == "content_block_delta" and data.get("delta", {}).get("type") == "text_delta":
                    token = str(data["delta"].get("text", ""))
                    chunks.append(token)
                    if on_token:
                        on_token(token)
                if kind == "message_delta":
                    finish = str(data.get("delta", {}).get("stop_reason", ""))
                    usage.update(data.get("usage", {}))
                if kind == "message_start":
                    usage.update(data.get("message", {}).get("usage", {}))
            usage["prompt_tokens"] = int(usage.get("input_tokens", usage.get("prompt_tokens", 0)))
            usage["completion_tokens"] = int(usage.get("output_tokens", usage.get("completion_tokens", 0)))
            return Completion("".join(chunks), self.provider.id, credential.id, model, usage, finish)
