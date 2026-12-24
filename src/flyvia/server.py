"""Loopback-only server. Never serve files from the working directory."""

import json
import logging
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from importlib.resources import files
from urllib.parse import urlsplit

from . import __version__
from .planner import plan

HOST = "127.0.0.1"
STATIC = files("flyvia").joinpath("static")
TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".webp": "image/webp",
    ".txt": "text/plain; charset=utf-8",
}
ASSETS = {
    "/" + item.name: item
    for item in STATIC.iterdir()
    if item.is_file() and item.name.endswith(tuple(TYPES))
}
ASSETS["/"] = ASSETS["/index.html"]


class Handler(BaseHTTPRequestHandler):
    timeout = 15

    def log_message(self, fmt, *args):
        logging.debug("HTTP %s", fmt % args)

    def respond(self, status, data, content_type="application/json; charset=utf-8"):
        if not isinstance(data, bytes):
            data = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header(
            "Content-Security-Policy",
            "frame-ancestors 'none'; base-uri 'none'; connect-src 'self'; object-src 'none'",
        )
        self.end_headers()
        self.wfile.write(data)

    def allowed(self):
        port = self.server.server_port
        host = self.headers.get("Host", "")
        return (
            host in (f"{HOST}:{port}", f"localhost:{port}")
            and self.headers.get("Origin") in (None, "http://" + host)
            and self.headers.get("Sec-Fetch-Site") != "cross-site"
        )

    def do_GET(self):
        if not self.allowed():
            return self.respond(403, {})
        path = urlsplit(self.path).path
        if path == "/api/search":
            return self.respond(
                200, {"live": True, "version": __version__, "provider": "Fast Flights"}
            )
        asset = ASSETS.get(path)
        if asset is None:
            return self.respond(404, {})
        self.respond(200, asset.read_bytes(), TYPES["." + asset.name.rsplit(".", 1)[1]])

    def do_POST(self):
        if not self.allowed():
            return self.respond(403, {})
        if self.path != "/api/search":
            return self.respond(404, {})
        if self.headers.get_content_type() != "application/json":
            return self.respond(415, {})
        try:
            size = int(self.headers.get("Content-Length", 0))
            if not 0 < size <= 2048:
                return self.respond(413, {})
            query = json.loads(self.rfile.read(size))
            result = plan(query)
        except (TypeError, KeyError, ValueError, RecursionError):
            return self.respond(400, {"error": "Invalid search parameters"})
        except Exception:
            logging.exception("Search failed")
            return self.respond(500, {"error": "Search failed"})
        self.respond(200, result)


def make_server(port=None):
    if port is not None:
        return ThreadingHTTPServer((HOST, port), Handler)
    try:
        return ThreadingHTTPServer((HOST, 4178), Handler)
    except OSError:
        return ThreadingHTTPServer((HOST, 0), Handler)
