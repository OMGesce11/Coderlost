from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path


def main() -> None:
    desktop = Path(__file__).resolve().parent.parent
    project = desktop.parent
    dist = desktop / "dist-backend"
    work = desktop / ".pyinstaller"
    dist.mkdir(exist_ok=True)
    work.mkdir(exist_ok=True)
    command = [
        sys.executable, "-m", "PyInstaller",
        "--noconfirm", "--clean", "--onefile", "--noupx",
        "--name", "coderlost-core",
        "--distpath", str(dist),
        "--workpath", str(work / "work"),
        "--specpath", str(work / "spec"),
        "--paths", str(project),
        "--collect-submodules", "core",
        "--collect-all", "fastapi",
        "--collect-all", "uvicorn",
        "--collect-all", "pydantic",
        "--collect-all", "websockets",
        "--hidden-import", "uvicorn.lifespan.on",
        "--hidden-import", "uvicorn.lifespan.off",
        "--hidden-import", "uvicorn.protocols.websockets.auto",
        "--hidden-import", "uvicorn.protocols.http.auto",
        "--hidden-import", "uvicorn.protocols.websockets.websockets_impl",
        "--hidden-import", "uvicorn.protocols.http.h11_impl",
        "--hidden-import", "uvicorn.protocols.http.httptools_impl",
        str(project / "server.py"),
    ]
    env = os.environ.copy()
    env.setdefault("PYTHONUTF8", "1")
    subprocess.run(command, cwd=project, env=env, check=True)
    suffix = ".exe" if os.name == "nt" else ""
    binary = dist / f"coderlost-core{suffix}"
    if not binary.is_file():
        raise RuntimeError(f"Backend binary bulunamadı: {binary}")
    print(f"[backend] {binary} ({binary.stat().st_size / 1024 / 1024:.1f} MB)")


if __name__ == "__main__":
    main()
