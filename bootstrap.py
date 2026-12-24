"""Install, validate and launch an isolated Flyvia environment."""

import hashlib
import os
import subprocess
import sys
import time
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ENV = ROOT / ".venv"
TOOLS = ROOT / ".bootstrap"
BIN = "Scripts" if os.name == "nt" else "bin"
PYTHON = "python.exe" if os.name == "nt" else "python"
APP_PY = ENV / BIN / PYTHON
STAMP = ENV / ".flyvia-installed"

# Also isolate children of a shell with a previously activated environment.
for name in ("PYTHONHOME", "PYTHONPATH", "__PYVENV_LAUNCHER__", "VIRTUAL_ENV"):
    os.environ.pop(name, None)

# Run this in a child: Python can fail before importing the bootstrap itself.
PROBE = """
import encodings, json, os, ssl, sys, sysconfig, venv, zipfile
from pathlib import Path
prefix = Path(sys.prefix).resolve()
stdlib = Path(sysconfig.get_path("stdlib"))
if sys.version_info < (3, 10) or sys.base_prefix == "/install":
    raise RuntimeError("Invalid Python version or base prefix")
if not (stdlib / "encodings" / "__init__.py").is_file() or not (stdlib / "os.py").is_file():
    raise RuntimeError(f"Incomplete standard library at {stdlib}")
if sys.argv[1]:
    if prefix != Path(sys.argv[1]).resolve() or prefix == Path(sys.base_prefix).resolve():
        raise RuntimeError(f"Unexpected virtual environment: {prefix}")
    import pip
    if sys.argv[2] == "app":
        import flyvia.cli
        if prefix not in Path(flyvia.cli.__file__).resolve().parents:
            raise RuntimeError("Flyvia is not installed in this environment")
else:
    import ensurepip
"""


def run(*args, **kwargs):
    return subprocess.run([str(a) for a in args], check=True, cwd=ROOT, **kwargs)


def healthy(python, prefix="", app=False):
    if not python.is_file():
        return False
    try:
        run(
            python,
            "-I",
            "-B",
            "-c",
            PROBE,
            prefix,
            "app" if app else "base",
            capture_output=True,
            timeout=20,
        )
        return True
    except (OSError, subprocess.SubprocessError):
        return False


def backup(path):
    if not os.path.lexists(path):
        return
    folder = ROOT / ".flyvia-backups"
    folder.mkdir(exist_ok=True)
    suffix = time.strftime("%Y%m%d-%H%M%S") + "-" + uuid.uuid4().hex[:8]
    dest = folder / (path.name + "-" + suffix)
    path.rename(dest)
    print(f"Previous {path.name} saved to {dest}", flush=True)


def base_python():
    # uv exposes ~/.local/bin/python3.12 as a link. Using its parent as the
    # venv home breaks relocatable CPython builds, especially with --copies.
    return Path(getattr(sys, "_base_executable", None) or sys.executable).resolve(
        strict=True
    )


def managed_python(host):
    """Install a complete, private CPython for older system Python versions."""
    backup(TOOLS)
    run(host, "-I", "-m", "venv", TOOLS)
    tools_python = TOOLS / BIN / PYTHON
    run(
        tools_python,
        "-I",
        "-m",
        "pip",
        "install",
        "--disable-pip-version-check",
        "uv>=0.9,<1",
    )
    uv = TOOLS / BIN / ("uv.exe" if os.name == "nt" else "uv")
    settings = dict(
        os.environ,
        UV_PYTHON_INSTALL_DIR=str(TOOLS / "python"),
        UV_CACHE_DIR=str(TOOLS / "cache"),
    )
    run(uv, "--no-config", "python", "install", "3.12", "--no-bin", env=settings)
    found = run(
        uv,
        "--no-config",
        "python",
        "find",
        "3.12",
        "--managed-python",
        "--no-project",
        "--system",
        env=settings,
        stdout=subprocess.PIPE,
        text=True,
    )
    interpreter = Path(found.stdout.strip()).resolve(strict=True)
    if (TOOLS / "python").resolve() not in interpreter.parents or not healthy(
        interpreter
    ):
        raise RuntimeError(
            f"Managed Python has no usable standard library: {interpreter}"
        )
    return interpreter


def prepare():
    if healthy(APP_PY, ENV, app=True):
        return
    host = base_python()
    backup(ENV)
    print("Preparing a private Python environment...", flush=True)
    if not healthy(host):
        host = managed_python(host)
    # Use the resolved base interpreter and the platform's default venv
    # strategy (symlinks on POSIX, native launchers on Windows).
    run(host, "-I", "-m", "venv", ENV)
    if not healthy(APP_PY, ENV):
        raise RuntimeError(
            f"New environment failed the standard library and pip checks: {ENV}"
        )


def main():
    prepare()
    digest = hashlib.sha256()
    for path in [
        ROOT / "pyproject.toml",
        *sorted((ROOT / "src" / "flyvia").rglob("*")),
    ]:
        if path.is_file() and "__pycache__" not in path.parts:
            digest.update(str(path.relative_to(ROOT)).encode())
            digest.update(path.read_bytes())
    if not STAMP.is_file() or STAMP.read_bytes() != digest.hexdigest().encode():
        print("Installing Flyvia and its dependencies...", flush=True)
        run(APP_PY, "-I", "-m", "pip", "install", "--disable-pip-version-check", ".")
        if not healthy(APP_PY, ENV, app=True):
            raise RuntimeError("Flyvia failed its post-install import check")
        STAMP.write_text(digest.hexdigest())
    if sys.argv[1:] != ["--install-only"]:
        args = [str(APP_PY), "-I", "-m", "flyvia", *sys.argv[1:]]
        if os.name != "nt":
            os.execv(args[0], args)
        run(*args)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
    except (OSError, RuntimeError, subprocess.SubprocessError) as exc:
        print(
            "Flyvia could not start. Check Python, network and directory permissions.",
            file=sys.stderr,
        )
        print(exc, file=sys.stderr)
        sys.exit(1)
