"""Command line interface for the installed application."""

import argparse
import logging
import threading
import webbrowser

from . import __version__
from .server import HOST, make_server


def main(argv=None):
    parser = argparse.ArgumentParser(prog="flyvia", description="Start Flyvia on this computer.")
    parser.add_argument("--version", action="version", version=f"Flyvia {__version__}")
    parser.add_argument("--port", type=int, help="Port (default: 4178 or a free port)")
    parser.add_argument(
        "--no-browser", action="store_true", help="Print the URL without opening it"
    )
    parser.add_argument(
        "--debug", action="store_true", help="Show search diagnostics and tracebacks"
    )
    args = parser.parse_args(argv)
    if args.port is not None and not 0 <= args.port <= 65535:
        parser.error("Use a port from 0 through 65535")
    logging.basicConfig(level=logging.DEBUG if args.debug else logging.WARNING)
    try:
        server = make_server(args.port)
    except OSError as exc:
        parser.error(f"Cannot start server ({exc}). Try --port 0.")
    with server:
        url = f"http://{HOST}:{server.server_port}/"
        print(f"Flyvia {__version__}  {url}  (Ctrl+C to stop)", flush=True)
        if not args.no_browser:
            threading.Thread(target=webbrowser.open, args=(url,), daemon=True).start()
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print("\nFlyvia stopped.")
    return 0
