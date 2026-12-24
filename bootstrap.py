"""Install Flyvia into an isolated project environment on first launch."""

import hashlib
import os
import subprocess
import sys
import venv
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ENV = ROOT / ".venv"
BIN = "Scripts" if os.name == "nt" else "bin"
PYTHON = "python.exe" if os.name == "nt" else "python"
APP_PY = ENV / BIN / PYTHON


def run(*parts, **kwargs):
    subprocess.run([str(part) for part in parts], check=True, cwd=ROOT, **kwargs)


def prepare():
    if APP_PY.is_file():
        return
    print("Preparing a private Python environment...", flush=True)
    if sys.version_info >= (3, 10):
        venv.create(ENV, with_pip=True)
        return
    # Older system Python can run this installer, but not Fast Flights.
    tools = ROOT / ".bootstrap"
    venv.create(tools, with_pip=True)
    run(tools / BIN / PYTHON, "-m", "pip", "install", "uv>=0.9,<1")
    settings = dict(
        os.environ, UV_PYTHON_INSTALL_DIR=str(tools / "python"), UV_CACHE_DIR=str(tools / "cache")
    )
    run(
        tools / BIN / ("uv.exe" if os.name == "nt" else "uv"),
        "venv",
        "--python",
        "3.12",
        "--seed",
        ENV,
        env=settings,
    )


def main():
    prepare()
    # Refresh only when packaging metadata or application files change.
    stamp = ENV / ".flyvia-installed"
    digest = hashlib.sha256()
    for path in [ROOT / "pyproject.toml", *sorted((ROOT / "src" / "flyvia").rglob("*"))]:
        if path.is_file() and "__pycache__" not in path.parts:
            digest.update(str(path.relative_to(ROOT)).encode())
            digest.update(path.read_bytes())
    if not stamp.exists() or stamp.read_text() != digest.hexdigest():
        print("Installing Flyvia and its dependencies...", flush=True)
        run(APP_PY, "-m", "pip", "install", "--disable-pip-version-check", ".")
        run(APP_PY, "-m", "flyvia", "--version")
        stamp.write_text(digest.hexdigest())
    if sys.argv[1:] != ["--install-only"]:
        if os.name != "nt":
            os.execv(str(APP_PY), [str(APP_PY), "-m", "flyvia", *sys.argv[1:]])
        run(APP_PY, "-m", "flyvia", *sys.argv[1:])


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
    except (OSError, subprocess.CalledProcessError) as exc:
        print(
            "Flyvia could not start. Check Python, network and directory permissions.",
            file=sys.stderr,
        )
        print(exc, file=sys.stderr)
        sys.exit(1)
