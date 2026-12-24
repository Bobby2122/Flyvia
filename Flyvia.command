#!/bin/sh
cd "$(dirname "$0")" || exit 1
unset PYTHONHOME PYTHONPATH __PYVENV_LAUNCHER__ VIRTUAL_ENV
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:$PATH"

# A broken project interpreter may die before bootstrap.py can repair it.
# Start from an independent Python, including when .venv is activated.
for python in python3.12 python3.13 python3.11 python3.10 python3 /usr/bin/python3; do
    if command -v "$python" >/dev/null && "$python" -I -B -c '
import encodings, ssl, sys, venv
from pathlib import Path
sys.exit(sys.version_info < (3, 9) or Path(sys.prefix).resolve() == Path(".venv").resolve())
' 2>/dev/null; then
        exec "$python" -I bootstrap.py "$@"
    fi
done
# A working standalone project can still start without the original host.
if .venv/bin/python -I -B -c 'import encodings, ssl, pip, flyvia.cli' 2>/dev/null; then
    exec .venv/bin/python -I bootstrap.py "$@"
fi
echo "Please install Python 3.12 from https://www.python.org/downloads/ and reopen Flyvia."
exit 1
