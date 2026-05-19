from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import os
import traceback


os.chdir(Path(__file__).resolve().parent)

log_path = Path(__file__).resolve().parent / "server-runtime.log"

try:
  log_path.write_text("Starting server...\n", encoding="utf-8")
  server = ThreadingHTTPServer(("127.0.0.1", 5173), SimpleHTTPRequestHandler)
  with log_path.open("a", encoding="utf-8") as log:
    log.write("Serving AI Life System at http://127.0.0.1:5173/\n")
  server.serve_forever()
except Exception:
  with log_path.open("a", encoding="utf-8") as log:
    log.write(traceback.format_exc())
  raise
