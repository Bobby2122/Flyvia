#!/bin/sh
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if [ -x .venv/bin/python ]; then
    exec .venv/bin/python bootstrap.py "$@"
fi
for python in python3.12 python3.13 python3.11 python3.10 python3; do
    if command -v "$python" >/dev/null && "$python" -c 'import sys; sys.exit(sys.version_info < (3, 9))' 2>/dev/null; then
        exec "$python" bootstrap.py "$@"
    fi
done
echo "Please install Python 3.12 from https://www.python.org/downloads/ and reopen Flyvia."
exit 1
