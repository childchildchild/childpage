"""Serve the static site locally, including URLs without .html extensions."""

from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re
from urllib.parse import urlsplit, urlunsplit


SITE_DIRECTORY = Path(__file__).resolve().parent / "dist"


class PreviewHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(SITE_DIRECTORY), **kwargs)

    def send_head(self):
        url = urlsplit(self.path)
        if re.fullmatch(r'/assets/games/[a-z0-9-]+\.html', url.path):
            self.send_response(308)
            self.send_header('Location', urlunsplit(('', '', url.path[:-5], url.query, '')))
            self.end_headers()
            return None
        return super().send_head()

    def translate_path(self, path):
        translated = super().translate_path(path)
        target = Path(translated)
        if not target.exists() and not target.suffix:
            html_page = target.with_suffix(".html")
            if html_page.is_file():
                return str(html_page)
        return translated


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 4173), PreviewHandler) as server:
        print("Local preview: http://127.0.0.1:4173", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
