"""Serve the static site locally, including URLs without .html extensions."""

from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


SITE_DIRECTORY = Path(__file__).resolve().parent / "dist"


class PreviewHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(SITE_DIRECTORY), **kwargs)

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
