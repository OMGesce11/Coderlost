from __future__ import annotations

from dataclasses import asdict, dataclass, field
from typing import Any, Literal


AgentPermission = Literal["file", "terminal", "search", "test"]
RunMode = Literal["fast", "pipeline", "handoff"]


@dataclass
class AgentConfig:
    id: str
    name: str
    role: str
    provider_id: str
    model: str = ""
    system_prompt: str = ""
    permissions: list[str] = field(default_factory=list)
    enabled: bool = True
    condition: str = "always"  # always, on_error, on_success
    max_retries: int = 3

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "AgentConfig":
        known = {key: data[key] for key in cls.__dataclass_fields__ if key in data}
        agent = cls(**known)
        agent.max_retries = max(1, min(20, int(agent.max_retries)))
        agent.permissions = [str(item) for item in agent.permissions if item in {"file", "terminal", "search", "test"}]
        return agent

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class Credential:
    id: str
    api_key: str = ""
    model: str = ""
    enabled: bool = True
    cooldown_until: float = 0.0
    last_error: str = ""
    requests: int = 0

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "Credential":
        return cls(**{key: data[key] for key in cls.__dataclass_fields__ if key in data})

    def public_dict(self) -> dict[str, Any]:
        result = asdict(self)
        result.pop("api_key", None)
        return result


@dataclass
class ProviderConfig:
    id: str
    name: str
    kind: str = "openai"  # openai or anthropic
    base_url: str = ""
    enabled: bool = True
    offline: bool = False
    credentials: list[Credential] = field(default_factory=list)
    options: dict[str, Any] = field(default_factory=dict)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "ProviderConfig":
        values = {key: data[key] for key in cls.__dataclass_fields__ if key in data and key != "credentials"}
        values["credentials"] = [Credential.from_dict(item) for item in data.get("credentials", data.get("keys", []))]
        provider = cls(**values)
        provider.kind = "anthropic" if provider.kind == "anthropic" else "openai"
        return provider

    def to_dict(self, include_secrets: bool = True) -> dict[str, Any]:
        result = asdict(self)
        if not include_secrets:
            for credential in result["credentials"]:
                credential["api_key"] = ""
        return result


@dataclass
class StatusNote:
    agent_id: str
    agent_name: str
    durum: str
    komut: str = ""
    hata: str = ""
    dosya: list[dict[str, Any]] = field(default_factory=list)
    sonraki_adim: str = ""
    mesaj: str = ""
    arama: str = ""
    attempt: int = 0
    provider_id: str = ""
    model: str = ""
    created_at: float = 0.0

    @classmethod
    def from_payload(cls, agent: AgentConfig, payload: dict[str, Any], attempt: int, timestamp: float) -> "StatusNote":
        files = payload.get("dosya", [])
        if isinstance(files, str):
            files = [{"action": "inspect", "path": files}]
        if not isinstance(files, list):
            files = []
        return cls(
            agent_id=agent.id,
            agent_name=agent.name,
            durum=str(payload.get("durum", "blocked")).lower(),
            komut=str(payload.get("komut", "") or ""),
            hata=str(payload.get("hata", "") or ""),
            dosya=[item for item in files if isinstance(item, dict)],
            sonraki_adim=str(payload.get("sonraki_adim", payload.get("sonraki_adım", "")) or ""),
            mesaj=str(payload.get("mesaj", "") or ""),
            arama=str(payload.get("arama", "") or ""),
            attempt=attempt,
            created_at=timestamp,
        )

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class Completion:
    content: str
    provider_id: str
    credential_id: str
    model: str
    usage: dict[str, Any] = field(default_factory=dict)
    finish_reason: str = ""


@dataclass
class ToolResult:
    ok: bool
    kind: str
    summary: str
    output: str = ""
    command: str = ""
    exit_code: int | None = None
    changed_files: list[str] = field(default_factory=list)
    sources: list[dict[str, str]] = field(default_factory=list)

    def to_status_text(self) -> str:
        return (
            f"tool={self.kind}\nok={str(self.ok).lower()}\nexit_code={self.exit_code}\n"
            f"summary={self.summary}\nfiles={self.changed_files}\n{self.output}"
        )
