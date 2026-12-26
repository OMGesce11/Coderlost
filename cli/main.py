from __future__ import annotations

import argparse
import getpass
import json
import sys
import threading
from pathlib import Path

from core.config import AppConfig, initialize_project, new_id
from core.handoff import HandoffManager
from core.models import AgentConfig
from core.pool import ProviderPool
from core.runner import Runner
from core.tools import ToolManager


def parser() -> argparse.ArgumentParser:
    result = argparse.ArgumentParser(prog="kabuk", description="Sınırsız dinamik çoklu ajan, API havuzu ve checkpoint terminali")
    result.add_argument("--config", default="config.json")
    result.add_argument("--keys", default="")
    result.add_argument("--yes", action="store_true", help="Tehlikeli/workspace dışı olmayan onayları kabul et")
    result.add_argument("--allow-dangerous", action="store_true", help="--yes ile tehlikeli işlemleri de onayla")
    sub = result.add_subparsers(dest="command", required=True)
    init = sub.add_parser("init", help="config.json, keys.json ve .gitignore oluştur")
    init.add_argument("--force", action="store_true")
    run = sub.add_parser("run", help="Görevi çalıştır")
    run.add_argument("task", nargs="*")
    run.add_argument("--mode", choices=["fast", "pipeline", "handoff"], default="fast")
    run.add_argument("--resume", metavar="CHECKPOINT_ID", default="")
    sub.add_parser("handoff", help="Canlı HANDOFF.md içeriğini göster")
    sub.add_parser("diff", help="Git diff özetini göster")
    agents = sub.add_parser("agents", help="Dinamik ajanları yönet")
    agents_sub = agents.add_subparsers(dest="action", required=True)
    agents_sub.add_parser("list")
    add = agents_sub.add_parser("add")
    add.add_argument("--id", default="")
    add.add_argument("--name", required=True)
    add.add_argument("--role", default="custom")
    add.add_argument("--provider", required=True)
    add.add_argument("--model", default="")
    add.add_argument("--permissions", nargs="*", default=[], choices=["file", "terminal", "search", "test"])
    add.add_argument("--condition", choices=["always", "on_error", "on_success"], default="always")
    add.add_argument("--max-retries", type=int, default=3)
    add.add_argument("--prompt", default="")
    remove = agents_sub.add_parser("remove")
    remove.add_argument("id")
    providers = sub.add_parser("providers", help="Sağlayıcı ve sınırsız anahtar havuzunu yönet")
    provider_sub = providers.add_subparsers(dest="action", required=True)
    provider_sub.add_parser("list")
    custom = provider_sub.add_parser("add-custom")
    custom.add_argument("--id", required=True)
    custom.add_argument("--name", required=True)
    custom.add_argument("--base-url", required=True)
    custom.add_argument("--kind", choices=["openai", "anthropic"], default="openai")
    key = provider_sub.add_parser("add-key")
    key.add_argument("provider")
    key.add_argument("api_key", nargs="?", default="", help="Anahtar veya gizli giriş için '-'")
    key.add_argument("--model", required=True)
    pool = sub.add_parser("pool", help="Cooldown tablosu ve model testi")
    pool_sub = pool.add_subparsers(dest="action", required=True)
    pool_sub.add_parser("list")
    pool_sub.add_parser("reset")
    test = pool_sub.add_parser("test")
    test.add_argument("provider")
    checkpoint = sub.add_parser("checkpoint", help="Checkpoint oluştur/yükle/geri al")
    checkpoint_sub = checkpoint.add_subparsers(dest="action", required=True)
    create = checkpoint_sub.add_parser("create")
    create.add_argument("--label", default="manual")
    checkpoint_sub.add_parser("list")
    for name in ("load", "rollback"):
        item = checkpoint_sub.add_parser(name)
        item.add_argument("id")
    sub.add_parser("desktop", help="Tkinter Desktop arayüzünü aç")
    return result


def print_agents(config: AppConfig) -> None:
    for agent in config.agents:
        print(f"{agent.id:22} {agent.name:18} {agent.role:10} {agent.provider_id:14} {agent.model or '(credential model)':36} {','.join(agent.permissions):28} retries={agent.max_retries} enabled={agent.enabled}")


def print_pool(pool: ProviderPool) -> None:
    rows = pool.cooldown_table()
    if not rows:
        print("Etkin credential yok. providers add-key veya Desktop kullanın.")
    for row in rows:
        print(f"{row['provider_id']:15} {row['credential_id']:22} {row['model']:38} wait={row['waiting']:4}s requests={row['requests']:4} {row['last_error'][:100]}")


def main(argv: list[str] | None = None) -> int:
    args = parser().parse_args(argv)
    config_path = Path(args.config).resolve()
    keys_path = Path(args.keys).resolve() if args.keys else config_path.with_name("keys.json")
    if args.command == "init":
        initialize_project(config_path, keys_path, args.force)
        print(f"Hazır: {config_path}\nAnahtar dosyası: {keys_path}\nSonraki: providers add-key veya keys.json düzenleyin.")
        return 0
    try:
        config = AppConfig(config_path, keys_path)
    except (OSError, ValueError) as error:
        print(f"Yapılandırma hatası: {error}", file=sys.stderr)
        return 2
    handoff = HandoffManager(config.workspace)

    if args.command == "agents":
        if args.action == "list":
            print_agents(config)
        elif args.action == "add":
            agent = AgentConfig(id=args.id or new_id("agent"), name=args.name, role=args.role, provider_id=args.provider, model=args.model, permissions=args.permissions, condition=args.condition, max_retries=args.max_retries, system_prompt=args.prompt)
            config.provider(agent.provider_id)
            config.add_agent(agent)
            print(f"Ajan eklendi: {agent.id}")
        elif args.action == "remove":
            config.remove_agent(args.id)
            print(f"Ajan kaldırıldı: {args.id}")
        return 0
    if args.command == "providers":
        if args.action == "list":
            for provider in config.providers:
                print(f"{provider.id:16} {provider.name:20} {provider.kind:10} offline={provider.offline!s:5} enabled={provider.enabled!s:5} credentials={len(provider.credentials)} {provider.base_url}")
        elif args.action == "add-custom":
            provider = config.add_custom_provider(args.id, args.name, args.base_url, args.kind)
            print(f"Özel sağlayıcı eklendi: {provider.id}")
        elif args.action == "add-key":
            api_key = args.api_key
            provider = config.provider(args.provider)
            if not provider.offline and (not api_key or api_key == "-"):
                api_key = getpass.getpass(f"{provider.name} API anahtarı (görünmez): ")
            if not provider.offline and not api_key.strip():
                print("API anahtarı boş olamaz.", file=sys.stderr)
                return 2
            credential = config.add_credential(args.provider, api_key, args.model)
            print(f"Credential eklendi: {credential.id}. keys.json Git dışında tutulur.")
        return 0

    stop_event = threading.Event()
    def event(kind: str, text: str) -> None:
        prefix = "agent" if kind in {"agent", "round", "note"} else "tool" if kind == "tool" else "pool"
        print(f"[{prefix}] {text}", flush=True)
    pool = ProviderPool(config, handoff, stop_event, event)
    if args.command == "pool":
        if args.action == "list":
            print_pool(pool)
        elif args.action == "reset":
            pool.reset_cooldowns()
            print("Cooldown kayıtları sıfırlandı.")
        elif args.action == "test":
            models = pool.test_models(args.provider)
            print("\n".join(models) if models else "Model bulunamadı.")
        return 0
    if args.command == "handoff":
        print(handoff.to_markdown())
        return 0
    if args.command == "diff":
        print(handoff.git_diff())
        return 0
    if args.command == "checkpoint":
        if args.action == "create":
            print(handoff.create_checkpoint(args.label))
        elif args.action == "list":
            for item in handoff.list_checkpoints():
                print(f"{item['id']} · {item.get('label')} · git={item.get('git')}")
        elif args.action == "load":
            state = handoff.load_checkpoint(args.id)
            print(f"Checkpoint yüklendi: {args.id}\nGörev: {state.get('task')}")
        elif args.action == "rollback":
            ok, message = handoff.rollback(args.id)
            print(message)
            return 0 if ok else 1
        return 0
    if args.command == "desktop":
        from desktop.app import launch
        launch(config_path, keys_path)
        return 0

    def approval(kind: str, data: dict) -> bool:
        dangerous = bool(data.get("dangerous") or data.get("outside_workspace"))
        print("\n--- ONAY ---")
        print(json.dumps({key: value for key, value in data.items() if key != "content_preview"}, ensure_ascii=False, indent=2))
        if data.get("content_preview"):
            print("İçerik önizleme:\n" + data["content_preview"][:1800])
        if args.yes and (not dangerous or args.allow_dangerous):
            return True
        if dangerous:
            print("UYARI: Tehlikeli veya çalışma klasörü dışı işlem. --yes bunu kendiliğinden kabul etmez.")
        try:
            return input("Onaylıyor musunuz? [y/N] ").strip().lower() in {"y", "yes", "e", "evet"}
        except EOFError:
            return False

    tools = ToolManager(config, handoff, stop_event, approval, event)
    resume = bool(args.resume)
    if resume:
        state = handoff.load_checkpoint(args.resume)
        checkpoint_task = str(state.get("task", ""))
    else:
        checkpoint_task = ""
    task = " ".join(args.task).strip() or checkpoint_task
    if resume and checkpoint_task and " ".join(args.task).strip():
        task = checkpoint_task + "\n\nDevam talimatı:\n" + " ".join(args.task).strip()
    runner = Runner(config, pool, handoff, tools, stop_event, event, on_token=lambda text: print(text, end="", flush=True))
    try:
        result = runner.run(task, args.mode, resume=resume)
        if args.mode == "pipeline" or not result.ok:
            print("\n" + result.report)
        print(f"\n[agent] HANDOFF: {result.handoff_path}")
        return 0 if result.ok else 1
    except (KeyboardInterrupt, InterruptedError):
        tools.cancel()
        handoff.update(status="stopped", next_step="Ctrl+C ile güvenli durduruldu; checkpointten devam edilebilir.")
        print("\n[agent] Güvenli iptal; mevcut süreç sonlandırıldı.", file=sys.stderr)
        return 130


if __name__ == "__main__":
    raise SystemExit(main())
