from __future__ import annotations

import json
import os
import shutil
import tempfile
import uuid
from pathlib import Path
from typing import Any

from .models import AgentConfig, Credential, ProviderConfig


PROVIDER_CATALOG: dict[str, dict[str, Any]] = {
    "groq": {"name": "Groq", "base_url": "https://api.groq.com/openai/v1"},
    "openrouter": {"name": "OpenRouter", "base_url": "https://openrouter.ai/api/v1"},
    "gemini": {"name": "Google Gemini", "base_url": "https://generativelanguage.googleapis.com/v1beta/openai"},
    "openai": {"name": "OpenAI", "base_url": "https://api.openai.com/v1"},
    "anthropic": {"name": "Anthropic", "base_url": "https://api.anthropic.com/v1", "kind": "anthropic"},
    "deepseek": {"name": "DeepSeek", "base_url": "https://api.deepseek.com/v1"},
    "mistral": {"name": "Mistral AI", "base_url": "https://api.mistral.ai/v1"},
    "cohere": {"name": "Cohere", "base_url": "https://api.cohere.ai/compatibility/v1"},
    "together": {"name": "Together AI", "base_url": "https://api.together.xyz/v1"},
    "fireworks": {"name": "Fireworks AI", "base_url": "https://api.fireworks.ai/inference/v1"},
    "huggingface": {"name": "Hugging Face", "base_url": "https://router.huggingface.co/v1"},
    "nvidia": {"name": "NVIDIA NIM", "base_url": "https://integrate.api.nvidia.com/v1"},
    "ollama": {"name": "Ollama", "base_url": "http://127.0.0.1:11434/v1", "offline": True},
    "lmstudio": {"name": "LM Studio", "base_url": "http://127.0.0.1:1234/v1", "offline": True},
}

AGENT_TEMPLATES: list[dict[str, Any]] = [
    {
        "id": "coder", "name": "Coder", "role": "coder", "provider_id": "groq",
        "permissions": ["file", "terminal", "search"],
        "system_prompt": "Kod tabanını önce incele. Küçük ve geri alınabilir yamalar üret. Dosya değişikliklerini yalnızca dosya fişiyle iste; okumadığın dosyayı değiştirdiğini iddia etme. Test kanıtı yoksa başarı iddiasında bulunma.",
    },
    {
        "id": "tester", "name": "Tester", "role": "tester", "provider_id": "groq",
        "permissions": ["terminal", "test", "search"],
        "system_prompt": "Uygulamayı veya siteyi uygun komutla ayağa kaldır, test/build/lint/akış komutlarını çalıştır. Komut, exit code, log ve hata kanıtını kısa durum fişinde raporla. Testleri yazmadıysan veya çalıştırmadıysan geçti deme.",
    },
    {
        "id": "debugger", "name": "Debugger", "role": "debugger", "provider_id": "groq",
        "permissions": ["file", "terminal", "test", "search"], "condition": "on_error",
        "system_prompt": "Loglardan kök nedeni ayır. Önce hipotezi doğrulayan küçük bir komut iste, sonra minimal düzeltme yamasını dosya fişiyle uygula ve ilgili testi yeniden çalıştır. Belirsizliği hata alanında açıkla.",
    },
    {
        "id": "helper", "name": "Helper", "role": "helper", "provider_id": "groq",
        "permissions": ["search"], "condition": "on_error",
        "system_prompt": "Coder veya Debugger takıldığında güncel dokümantasyon, bağlam ve tasarım desteği ver. Kısa araştırma fişleri ve kaynak URL'leri üret. Uygulama yapılmış gibi davranma; sonraki uygulanabilir adımı netleştir.",
    },
]


def new_id(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:10]}"


def default_config() -> dict[str, Any]:
    providers = []
    for provider_id, item in PROVIDER_CATALOG.items():
        providers.append({
            "id": provider_id,
            "name": item["name"],
            "kind": item.get("kind", "openai"),
            "base_url": item["base_url"],
            "enabled": provider_id in {"groq", "ollama", "lmstudio"},
            "offline": item.get("offline", False),
            "credentials": [],
            "options": {},
        })
    return {
        "version": 2,
        "workspace": ".",
        "runner": {"max_retries": 3, "max_rounds": 4, "max_wait": 20, "request_timeout": 120},
        "tools": {"tavily_key_id": "tavily", "max_output": 60000, "command_timeout": 120},
        "agents": [dict(template) for template in AGENT_TEMPLATES],
        "providers": providers,
    }


def atomic_json_write(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    handle, temporary = tempfile.mkstemp(prefix=path.name + ".", dir=str(path.parent))
    try:
        with os.fdopen(handle, "w", encoding="utf-8") as stream:
            json.dump(data, stream, ensure_ascii=False, indent=2)
            stream.write("\n")
        os.replace(temporary, path)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def ensure_gitignore(workspace: Path) -> None:
    path = workspace / ".gitignore"
    required = ["keys.json", ".kabuk/", "__pycache__/"]
    existing = path.read_text(encoding="utf-8").splitlines() if path.exists() else []
    updated = existing + [item for item in required if item not in existing]
    path.write_text("\n".join(updated).rstrip() + "\n", encoding="utf-8")


def initialize_project(config_path: Path, keys_path: Path, force: bool = False) -> None:
    if force or not config_path.exists():
        atomic_json_write(config_path, default_config())
    # --force may reset public config, but never destroys an existing secret store.
    if not keys_path.exists():
        atomic_json_write(keys_path, {"version": 2, "providers": {}, "tools": {"tavily": ""}})
    ensure_gitignore(config_path.parent.resolve())


class AppConfig:
    def __init__(self, config_path: Path, keys_path: Path):
        self.config_path = config_path
        self.keys_path = keys_path
        if not config_path.exists():
            raise FileNotFoundError(f"Yapılandırma yok: {config_path}. Önce 'python -m cli.main init' çalıştırın.")
        self.data = json.loads(config_path.read_text(encoding="utf-8"))
        self.keys = json.loads(keys_path.read_text(encoding="utf-8")) if keys_path.exists() else {"providers": {}, "tools": {}}
        self.runner = {"max_retries": 3, "max_rounds": 4, "max_wait": 20, "request_timeout": 120, **self.data.get("runner", {})}
        self.tools = self.data.get("tools", {})
        self.providers = [ProviderConfig.from_dict(item) for item in self.data.get("providers", [])]
        known_providers = {provider.id for provider in self.providers}
        for provider_id, item in PROVIDER_CATALOG.items():
            if provider_id not in known_providers:
                self.providers.append(ProviderConfig(
                    id=provider_id, name=item["name"], kind=item.get("kind", "openai"),
                    base_url=item["base_url"], enabled=provider_id in {"groq", "ollama", "lmstudio"},
                    offline=item.get("offline", False), credentials=[], options={},
                ))
        secret_providers = self.keys.get("providers", {})
        for provider in self.providers:
            secret_credentials = secret_providers.get(provider.id, [])
            secrets_by_id = {str(item.get("id", "")): item for item in secret_credentials}
            for index, credential in enumerate(provider.credentials):
                secret = secrets_by_id.get(credential.id, secret_credentials[index] if index < len(secret_credentials) and not secret_credentials[index].get("id") else {})
                credential.api_key = secret.get("api_key", credential.api_key)
                credential.cooldown_until = 0.0
            existing_ids = {credential.id for credential in provider.credentials}
            # keys.json can contain unlimited additional credentials in any order.
            for index, secret in enumerate(secret_credentials):
                credential_id = str(secret.get("id", f"{provider.id}-{index + 1}"))
                if credential_id not in existing_ids:
                    provider.credentials.append(Credential(id=credential_id, api_key=secret.get("api_key", ""), model=secret.get("model", ""), enabled=secret.get("enabled", True)))
                    existing_ids.add(credential_id)
        self.agents = [AgentConfig.from_dict(item) for item in self.data.get("agents", [])]
        self.workspace = (config_path.parent / self.data.get("workspace", ".")).resolve()

    def provider(self, provider_id: str) -> ProviderConfig:
        for provider in self.providers:
            if provider.id == provider_id:
                return provider
        raise KeyError(f"Sağlayıcı bulunamadı: {provider_id}")

    def save(self) -> None:
        self.data["agents"] = [agent.to_dict() for agent in self.agents]
        public_providers = []
        secret_providers: dict[str, list[dict[str, Any]]] = {}
        for provider in self.providers:
            public = provider.to_dict(include_secrets=False)
            secrets = []
            for credential in provider.credentials:
                secrets.append({"id": credential.id, "api_key": credential.api_key, "model": credential.model, "enabled": credential.enabled})
            secret_providers[provider.id] = secrets
            public["credentials"] = [{"id": item["id"], "model": item["model"], "enabled": item["enabled"]} for item in secrets]
            public_providers.append(public)
        self.data["providers"] = public_providers
        self.keys["providers"] = secret_providers
        atomic_json_write(self.config_path, self.data)
        atomic_json_write(self.keys_path, self.keys)
        ensure_gitignore(self.config_path.parent.resolve())

    def add_agent(self, agent: AgentConfig) -> None:
        if any(item.id == agent.id for item in self.agents):
            raise ValueError(f"Ajan kimliği zaten var: {agent.id}")
        self.agents.append(agent)
        self.save()

    def remove_agent(self, agent_id: str) -> None:
        self.agents = [agent for agent in self.agents if agent.id != agent_id]
        self.save()

    def add_custom_provider(self, provider_id: str, name: str, base_url: str, kind: str = "openai") -> ProviderConfig:
        if any(item.id == provider_id for item in self.providers):
            raise ValueError(f"Sağlayıcı kimliği zaten var: {provider_id}")
        provider = ProviderConfig(id=provider_id, name=name, kind=kind, base_url=base_url.rstrip("/"), enabled=True)
        self.providers.append(provider)
        self.save()
        return provider

    def add_credential(self, provider_id: str, api_key: str, model: str) -> Credential:
        provider = self.provider(provider_id)
        credential = Credential(id=new_id("key"), api_key=api_key, model=model, enabled=True)
        provider.credentials.append(credential)
        provider.enabled = True
        self.save()
        return credential


def copy_examples(destination: Path) -> None:
    destination.mkdir(parents=True, exist_ok=True)
    source = Path(__file__).resolve().parent.parent
    for name in ("config.example.json", "keys.example.json"):
        if (source / name).exists():
            shutil.copy2(source / name, destination / name)
