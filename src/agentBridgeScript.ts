export const AGENT_BRIDGE_SCRIPT = String.raw`#!/usr/bin/env python3
"""KABUK local command bridge. Explicit approval in the web UI is required."""

import argparse
import json
import os
import platform
import secrets
import signal
import subprocess
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

VERSION = "1.0"
MAX_OUTPUT = 64000


def clipped(value):
    if len(value) <= MAX_OUTPUT:
        return value
    half = MAX_OUTPUT // 2
    return value[:half] + "\n… ÇIKTI KABUK TARAFINDAN KISALTILDI …\n" + value[-half:]


class BridgeHandler(BaseHTTPRequestHandler):
    server_version = "KABUK-Bridge/" + VERSION

    def cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-KABUK-TOKEN")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Cache-Control", "no-store")

    def reply(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.cors()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def authorized(self):
        return secrets.compare_digest(self.headers.get("X-KABUK-TOKEN", ""), self.server.token)

    def do_OPTIONS(self):
        self.send_response(204)
        self.cors()
        self.end_headers()

    def do_GET(self):
        if self.path != "/health":
            return self.reply(404, {"error": "Endpoint bulunamadı."})
        if not self.authorized():
            return self.reply(401, {"error": "Token geçersiz."})
        return self.reply(200, {
            "ok": True,
            "version": VERSION,
            "workspace": str(self.server.workspace),
            "platform": platform.platform(),
            "python": platform.python_version(),
        })

    def do_POST(self):
        if self.path != "/execute":
            return self.reply(404, {"error": "Endpoint bulunamadı."})
        if not self.authorized():
            return self.reply(401, {"error": "Token geçersiz."})
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > 16384:
                raise ValueError("İstek boyutu geçersiz.")
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
            command = payload.get("command", "")
            if not isinstance(command, str) or not command.strip() or len(command) > 8000:
                raise ValueError("Komut boş veya çok uzun.")
            timeout = max(1, min(120, int(payload.get("timeout", 120))))
        except (ValueError, json.JSONDecodeError) as error:
            return self.reply(400, {"error": "Geçersiz istek: " + str(error)})

        started = time.monotonic()
        process = None
        timed_out = False
        try:
            process = subprocess.Popen(
                ["/bin/bash", "-lc", command],
                cwd=str(self.server.workspace),
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                errors="replace",
                start_new_session=True,
            )
            try:
                stdout, stderr = process.communicate(timeout=timeout)
            except subprocess.TimeoutExpired:
                timed_out = True
                os.killpg(process.pid, signal.SIGTERM)
                try:
                    stdout, stderr = process.communicate(timeout=3)
                except subprocess.TimeoutExpired:
                    os.killpg(process.pid, signal.SIGKILL)
                    stdout, stderr = process.communicate()
                stderr += "\nKABUK: Komut zaman aşımı nedeniyle sonlandırıldı."
            return self.reply(200, {
                "command": command,
                "exitCode": process.returncode if process.returncode is not None else -1,
                "stdout": clipped(stdout),
                "stderr": clipped(stderr),
                "durationMs": round((time.monotonic() - started) * 1000),
                "timedOut": timed_out,
                "workspace": str(self.server.workspace),
            })
        except (OSError, BrokenPipeError) as error:
            return self.reply(500, {"error": "Yürütme hatası: " + str(error)})

    def log_message(self, fmt, *args):
        print("[köprü] " + fmt % args)


def main():
    parser = argparse.ArgumentParser(description="KABUK onaylı yerel komut köprüsü")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--workspace", type=Path, default=Path.cwd())
    parser.add_argument("--token", default=os.environ.get("KABUK_BRIDGE_TOKEN", ""))
    args = parser.parse_args()
    workspace = args.workspace.expanduser().resolve()
    if not workspace.is_dir():
        parser.error("Çalışma dizini bulunamadı: " + str(workspace))
    token = args.token or secrets.token_urlsafe(24)
    server = ThreadingHTTPServer(("127.0.0.1", args.port), BridgeHandler)
    server.workspace = workspace
    server.token = token
    print("\nKABUK YEREL YÜRÜTÜCÜ HAZIR")
    print("Adres:     http://127.0.0.1:" + str(args.port))
    print("Token:     " + token)
    print("Çalışma:   " + str(workspace))
    print("\nBu köprü sandbox değildir. Web arayüzünde yalnızca incelediğiniz komutları onaylayın.")
    print("Durdurmak için Ctrl+C kullanın.\n")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nKöprü durduruldu.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
`;

export const AGENT_BRIDGE_FILENAME = 'kabuk-bridge.py';
