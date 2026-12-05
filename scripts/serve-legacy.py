"""Serve the local handoff demo, with gzip for text assets."""
import gzip
import io
import sys
from functools import lru_cache, partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


@lru_cache(maxsize=16)
def compressed(path, version):
    return gzip.compress(path.read_bytes(), compresslevel=6)


class PreviewHandler(SimpleHTTPRequestHandler):
    def send_head(self):
        path = Path(self.translate_path(self.path))
        if path.is_dir() and (path / "index.html").is_file():
            path = path / "index.html"
        encoding = self.headers.get("Accept-Encoding", "")
        gzip_enabled = any(
            item.strip() == "gzip" for item in encoding.split(",")
        )
        if (not gzip_enabled or not path.is_file()
                or path.suffix not in {".html", ".css", ".js"}):
            return super().send_head()

        version = path.stat().st_mtime_ns
        tag = f'"{version:x}-gzip"'
        fresh = self.headers.get("If-None-Match") != tag
        content = compressed(path, version) if fresh else b""
        self.send_response(200 if fresh else 304)
        self.send_header("Cache-Control", "no-cache")
        self.send_header("ETag", tag)
        self.send_header("Vary", "Accept-Encoding")
        if fresh:
            self.send_header("Content-Type", self.guess_type(str(path)))
            self.send_header("Content-Encoding", "gzip")
            self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        return io.BytesIO(content) if fresh else None


class PreviewServer(ThreadingHTTPServer):
    request_queue_size = 32


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8910
    directory = Path(__file__).resolve().parent.parent / "app"
    handler = partial(PreviewHandler, directory=str(directory))
    print(f"Furniture handoffs preview at http://127.0.0.1:{port}/", flush=True)
    PreviewServer(("127.0.0.1", port), handler).serve_forever()
