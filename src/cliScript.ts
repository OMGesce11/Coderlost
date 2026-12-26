export const CLI_SCRIPT = String.raw`#!/usr/bin/env python3
"""KABUK — dependency-free Groq terminal client for Linux."""

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

API_ROOT = "https://api.groq.com/openai/v1"
DEFAULT_MODEL = "llama-3.3-70b-versatile"
DEFAULT_SYSTEM = (
    "Sen KABUK adlı uzman bir Linux terminal asistanısın. Türkçe, net ve "
    "pratik yanıt ver. Komutları kod bloklarında göster, riskli işlemleri uyar."
)
APP_DIR = Path.home() / ".local" / "share" / "kabuk"
SESSION_FILE = APP_DIR / "session.json"

class UI:
    def __init__(self):
        self.color = sys.stdout.isatty() and not os.environ.get("NO_COLOR")

    def paint(self, text, code):
        return "\033[" + code + "m" + text + "\033[0m" if self.color else text

    def green(self, text): return self.paint(text, "1;32")
    def dim(self, text): return self.paint(text, "2;37")
    def red(self, text): return self.paint(text, "1;31")
    def cyan(self, text): return self.paint(text, "1;36")

    def error(self, text):
        print(self.red("kabuk: ") + text, file=sys.stderr)


UI = UI()


def request_json(path, api_key, payload=None, timeout=90):
    body = None if payload is None else json.dumps(payload).encode("utf-8")
    request = urllib.request.Request(
        API_ROOT + path,
        data=body,
        headers={
            "Authorization": "Bearer " + api_key,
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": "kabuk-cli/1.0",
        },
        method="GET" if body is None else "POST",
    )
    try:
        return urllib.request.urlopen(request, timeout=timeout)
    except urllib.error.HTTPError as error:
        detail = error.read().decode("utf-8", "replace")
        try:
            detail = json.loads(detail).get("error", {}).get("message", detail)
        except (ValueError, AttributeError):
            pass
        hints = {
            401: "API anahtarı geçersiz. GROQ_API_KEY değerini kontrol edin.",
            429: "Kullanım sınırına ulaşıldı; kısa süre sonra tekrar deneyin.",
            413: "Bağlam çok uzun; /clear ile oturumu temizleyin.",
        }
        raise RuntimeError(hints.get(error.code, "HTTP " + str(error.code)) + " " + detail)
    except urllib.error.URLError as error:
        raise RuntimeError("Groq'a ulaşılamadı: " + str(error.reason))


def list_models(api_key):
    with request_json("/models", api_key) as response:
        data = json.load(response)
    models = []
    for model in data.get("data", []):
        model_id = model.get("id", "")
        if model.get("active", True) and not any(
            word in model_id.lower() for word in ("whisper", "playai", "tts", "safeguard")
        ):
            models.append(model_id)
    return sorted(models)


def save_session(messages, metadata, path=SESSION_FILE):
    path = Path(path).expanduser()
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(json.dumps({
        "metadata": metadata,
        "messages": messages,
        "saved_at": datetime.now(timezone.utc).isoformat(),
    }, ensure_ascii=False, indent=2), encoding="utf-8")
    temporary.replace(path)


def stream_completion(api_key, model, messages, system, temperature, max_tokens, stream=True):
    payload = {
        "model": model,
        "messages": ([{"role": "system", "content": system}] if system else []) + [
            {"role": item["role"], "content": item["content"]} for item in messages
        ],
        "temperature": temperature,
        "max_completion_tokens": max_tokens,
        "stream": stream,
    }
    if stream:
        payload["stream_options"] = {"include_usage": True}

    response = request_json("/chat/completions", api_key, payload)
    if not stream:
        with response:
            data = json.load(response)
        choice = data.get("choices", [{}])[0]
        return choice.get("message", {}).get("content", ""), data.get("usage", {})

    chunks = []
    usage = {}
    event_lines = []
    output_started = False
    with response:
        for raw_line in response:
            line = raw_line.decode("utf-8", "replace").rstrip("\r\n")
            if not line:
                if event_lines:
                    event = "\n".join(event_lines)
                    event_lines = []
                    if event == "[DONE]":
                        break
                    try:
                        data = json.loads(event)
                    except ValueError:
                        continue
                    if data.get("error"):
                        raise RuntimeError(data["error"].get("message", "Akış hatası"))
                    choices = data.get("choices") or []
                    token = choices[0].get("delta", {}).get("content", "") if choices else ""
                    if token:
                        if not output_started:
                            print(" " * 60, end="\r")
                            print(UI.green("groq") + UI.dim(" › "), end="", flush=True)
                            output_started = True
                        chunks.append(token)
                        print(token, end="", flush=True)
                    if data.get("usage"):
                        usage = data["usage"]
                continue
            if line.startswith("data:"):
                event_lines.append(line[5:].strip())
    return "".join(chunks), usage


def metadata_for(args):
    return {
        "model": args.model,
        "temperature": args.temperature,
        "max_tokens": args.max_tokens,
        "system": args.system,
    }


def print_help():
    print(UI.cyan("KABUK komutları"))
    rows = [
        ("/help", "Bu yardımı gösterir"),
        ("/model [ad]", "Modelleri listeler veya modeli değiştirir"),
        ("/temp [0-2]", "Sıcaklığı gösterir veya değiştirir"),
        ("/system [metin]", "Sistem rolünü gösterir veya değiştirir"),
        ("/clear", "Sohbet bağlamını temizler"),
        ("/save [dosya]", "Oturumu JSON olarak kaydeder"),
        ("/usage", "Bu oturumun token toplamını gösterir"),
        ("/quit", "Kaydedip çıkar"),
    ]
    for command, description in rows:
        print("  " + UI.green(command.ljust(18)) + description)
    print(UI.dim("  Ctrl+C yanıtı keser; Ctrl+D çıkar. Çok satır için istemi tırnak içinde verin."))


def run_completion(args, api_key, messages, totals):
    started = time.monotonic()
    print(UI.dim("groq/" + args.model) + " " + UI.dim("düşünüyor…"), end="\r", flush=True)
    try:
        answer, usage = stream_completion(
            api_key, args.model, messages, args.system,
            args.temperature, args.max_tokens, not args.no_stream,
        )
        if not answer:
            print(" " * 60, end="\r")
            raise RuntimeError("Model boş yanıt döndürdü; bağlam değiştirilmedi. Yeniden deneyin.")
        if args.no_stream:
            print(" " * 60, end="\r")
            print(UI.green("groq") + UI.dim(" › ") + answer)
        else:
            print()
        elapsed = max(time.monotonic() - started, 0.001)
        messages.append({"role": "assistant", "content": answer})
        for key in ("prompt_tokens", "completion_tokens", "total_tokens"):
            totals[key] = totals.get(key, 0) + int(usage.get(key, 0) or 0)
        tokens = int(usage.get("completion_tokens", 0) or 0)
        print(UI.dim("     " + str(tokens) + " çıktı tokenı · " + f"{elapsed:.1f}" + " sn" +
                     (" · " + f"{tokens / elapsed:.1f}" + " token/sn" if tokens else "")))
        return True
    except KeyboardInterrupt:
        print("\n" + UI.dim("Yanıt durduruldu. Kısmi metin bağlama eklenmedi."))
        return False
    except (RuntimeError, ValueError) as error:
        print(" " * 60, end="\r")
        UI.error(str(error))
        if messages and messages[-1]["role"] == "user":
            messages.pop()
        return False


def build_parser():
    parser = argparse.ArgumentParser(
        prog="kabuk",
        description="Groq için bağımlılıksız Linux terminal sohbeti",
    )
    parser.add_argument("prompt", nargs="*", help="Tek seferlik istem; verilmezse REPL açılır")
    parser.add_argument("-k", "--api-key", default=os.environ.get("GROQ_API_KEY", ""), help="Groq API anahtarı (tercih: GROQ_API_KEY)")
    parser.add_argument("-m", "--model", default=os.environ.get("KABUK_MODEL", DEFAULT_MODEL))
    parser.add_argument("-t", "--temperature", type=float, default=0.65)
    parser.add_argument("--max-tokens", type=int, default=2048)
    parser.add_argument("--system", default=DEFAULT_SYSTEM)
    parser.add_argument("--no-stream", action="store_true", help="Akış yerine tam yanıtı bekle")
    parser.add_argument("--load", type=Path, help="Daha önce kaydedilmiş JSON oturumunu yükle")
    return parser


def main():
    args = build_parser().parse_args()
    if not 0 <= args.temperature <= 2:
        UI.error("Sıcaklık 0 ile 2 arasında olmalı.")
        return 2
    if not args.api_key:
        UI.error("Önce anahtarı tanımlayın: export GROQ_API_KEY='gsk_...'")
        print(UI.dim("Anahtar: https://console.groq.com/keys"), file=sys.stderr)
        return 2

    try:
        import readline  # noqa: F401 — ok tuşları ve satır geçmişi için
    except ImportError:
        pass

    messages = []
    if args.load:
        try:
            loaded = json.loads(args.load.expanduser().read_text(encoding="utf-8"))
            if not isinstance(loaded, dict):
                raise ValueError("Oturum dosyasının kökü bir JSON nesnesi olmalı.")
            source = loaded.get("conversation", loaded)
            if not isinstance(source, dict):
                raise ValueError("Oturum nesnesi okunamadı.")
            messages = source.get("messages", [])
            if not isinstance(messages, list):
                raise ValueError("Geçerli bir mesaj listesi bulunamadı.")
            messages = [item for item in messages if isinstance(item, dict) and item.get("role") in ("user", "assistant") and isinstance(item.get("content"), str)]
            loaded_meta = source.get("metadata", source)
            args.model = source.get("model", loaded_meta.get("model", args.model))
            args.system = source.get("systemPrompt", loaded_meta.get("system", args.system))
            args.temperature = float(source.get("temperature", loaded_meta.get("temperature", args.temperature)))
            args.max_tokens = int(source.get("maxTokens", loaded_meta.get("max_tokens", args.max_tokens)))
            if not 0 <= args.temperature <= 2 or not 128 <= args.max_tokens <= 32768:
                raise ValueError("Oturumdaki sıcaklık veya token sınırı geçersiz.")
        except (OSError, ValueError) as error:
            UI.error("Oturum yüklenemedi: " + str(error))
            return 2

    totals = {"prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0}

    def persist():
        try:
            save_session(messages, metadata_for(args))
        except OSError as error:
            UI.error("Oturum kaydedilemedi: " + str(error))

    if args.prompt:
        messages.append({"role": "user", "content": " ".join(args.prompt)})
        success = run_completion(args, args.api_key, messages, totals)
        persist()
        return 0 if success else 1

    print(UI.green("KABUK") + UI.dim(" / Groq terminali · " + args.model))
    print(UI.dim("Yardım: /help · Çıkış: /quit · Bağlam otomatik kaydedilir."))
    while True:
        try:
            prompt = input("\n" + UI.green("you") + UI.dim(" › "))
        except (EOFError, KeyboardInterrupt):
            print()
            break
        prompt = prompt.strip()
        if not prompt:
            continue
        if prompt.startswith("/"):
            command, _, value = prompt.partition(" ")
            command = command.lower()
            value = value.strip()
            if command in ("/quit", "/exit", "/q"):
                break
            if command == "/help":
                print_help()
            elif command == "/clear":
                messages.clear()
                print(UI.dim("Bağlam temizlendi."))
            elif command == "/model":
                if value:
                    args.model = value
                    print(UI.dim("Model: " + value))
                else:
                    try:
                        models = list_models(args.api_key)
                        print("\n".join("  " + item for item in models) or "Model bulunamadı.")
                    except RuntimeError as error:
                        UI.error(str(error))
            elif command == "/temp":
                if value:
                    try:
                        temperature = float(value)
                        if not 0 <= temperature <= 2:
                            raise ValueError
                        args.temperature = temperature
                    except ValueError:
                        UI.error("Kullanım: /temp 0.7 (0–2 arası)")
                        continue
                print(UI.dim("Sıcaklık: " + str(args.temperature)))
            elif command == "/system":
                if value:
                    args.system = value
                print(UI.dim("Sistem rolü: " + args.system))
            elif command == "/save":
                target = Path(value).expanduser() if value else SESSION_FILE
                try:
                    save_session(messages, metadata_for(args), target)
                    print(UI.dim("Kaydedildi: " + str(target)))
                except OSError as error:
                    UI.error(str(error))
            elif command == "/usage":
                print(UI.dim(json.dumps(totals, ensure_ascii=False)))
            else:
                UI.error("Bilinmeyen komut. /help yazın.")
            persist()
            continue

        messages.append({"role": "user", "content": prompt})
        run_completion(args, args.api_key, messages, totals)
        persist()

    persist()
    print(UI.dim("Oturum kaydedildi: " + str(SESSION_FILE)))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        print()
        sys.exit(130)
`;

export const CLI_FILENAME = 'kabuk.py';
