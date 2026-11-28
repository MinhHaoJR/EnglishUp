"""Tutor Tom's voice: a small local HTTP server around VieNeu-TTS v3 Turbo (Apache-2.0).

The ASP.NET API starts this script with the Python of server/tools/vieneu/.venv and talks to it on 127.0.0.1 only.
One voice reads a whole answer, Vietnamese and English alike, so there is no switch of voice between languages.

    GET  /health  -> {"ready": true, "voices": ["Hải Đăng", "Quỳnh Anh"], "sampleRate": 24000}
    POST /warm    -> 202; reads a short phrase in the background so the model is in memory for the next reading
    POST /speak   {"text": "...", "voice": "Hải Đăng"}
                  -> raw 16-bit little-endian mono PCM at sampleRate, streamed as it is made

The audio exists only in memory while it streams; nothing is written to disk. Every request must carry the
X-Tts-Token header the API passes in VIENEU_TOKEN, so other programs on the machine cannot use it.
"""

from __future__ import annotations

import hmac
import json
import logging
import os
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import numpy as np
import soxr

PORT = int(os.environ.get("VIENEU_PORT", "5091"))
TOKEN = os.environ.get("VIENEU_TOKEN", "")
OUT_RATE = 24_000
MAX_TEXT = 8_000
VOICE_FOLDER = Path(os.environ.get("VIENEU_VOICES", Path(__file__).with_name("voices")))

logging.basicConfig(level=logging.INFO, format="vieneu: %(message)s", stream=sys.stderr)
log = logging.getLogger("vieneu")


def run_first_on_this_computer() -> None:
    """On Windows, keep this server out of power-saving (EcoQoS) and above normal priority.

    Windows treats a windowless background process as low priority and may run it on slow efficiency cores; the voice
    then makes audio slower than it is spoken and the learner hears it stutter."""
    if os.name != "nt":
        return
    import ctypes
    from ctypes import wintypes

    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel32.GetCurrentProcess.restype = wintypes.HANDLE
    kernel32.SetProcessInformation.argtypes = [wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p, wintypes.DWORD]
    kernel32.SetPriorityClass.argtypes = [wintypes.HANDLE, wintypes.DWORD]

    class PowerThrottling(ctypes.Structure):
        _fields_ = [("Version", wintypes.ULONG), ("ControlMask", wintypes.ULONG), ("StateMask", wintypes.ULONG)]

    me = kernel32.GetCurrentProcess()
    # ProcessPowerThrottling = 4; control EXECUTION_SPEED (1) and set its state to 0: never throttle.
    state = PowerThrottling(1, 1, 0)
    throttling_off = kernel32.SetProcessInformation(me, 4, ctypes.byref(state), ctypes.sizeof(state))
    above_normal = kernel32.SetPriorityClass(me, 0x00008000)
    log.info("power throttling off: %s, above normal priority: %s", bool(throttling_off), bool(above_normal))


# Preset files from the project (speaker embedding + reference codes), keyed by voice name.
presets: dict[str, dict] = {}
for path in sorted(VOICE_FOLDER.glob("*.json")):
    data = json.loads(path.read_text(encoding="utf-8"))
    for name, preset in data.get("presets", {}).items():
        presets[name] = preset
VOICES = list(presets) or ["Hải Đăng", "Quỳnh Anh"]

run_first_on_this_computer()
log.info("loading VieNeu-TTS v3 Turbo")
from vieneu import Vieneu  # noqa: E402  (slow import, after logging is set up)

tts = Vieneu()
MODEL_RATE = tts.sample_rate
# The CPU engine runs one synthesis at a time.
engine = threading.Lock()
log.info("ready on 127.0.0.1:%s with %s", PORT, ", ".join(VOICES))


def warm() -> None:
    """Reads a short phrase and drops the audio, so the model is back in memory before a real reading.

    Skipped when a reading is running: then the model is in memory already."""
    if not engine.acquire(blocking=False):
        return
    try:
        for _ in tts.infer_stream("Xin chào.", voice=presets.get(VOICES[0], VOICES[0]), apply_watermark=False):
            pass
    except Exception:  # noqa: BLE001  a failed warm-up only loses its head start
        log.exception("warm-up failed")
    finally:
        engine.release()


def pcm16(samples: np.ndarray) -> bytes:
    clipped = np.clip(samples, -1.0, 1.0)
    return (clipped * 32767.0).astype("<i2").tobytes()


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt: str, *args) -> None:  # quiet access log
        pass

    def _allowed(self) -> bool:
        if TOKEN and hmac.compare_digest(self.headers.get("X-Tts-Token", ""), TOKEN):
            return True
        self._json(403, {"error": "forbidden"})
        return False

    def _json(self, status: int, body: dict) -> None:
        data = json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self) -> None:
        if not self._allowed():
            return
        if self.path == "/health":
            self._json(200, {"ready": True, "voices": VOICES, "sampleRate": OUT_RATE})
        else:
            self._json(404, {"error": "not found"})

    def do_POST(self) -> None:
        if not self._allowed():
            return
        if self.path == "/warm":
            self._json(202, {"warming": True})
            threading.Thread(target=warm, daemon=True).start()
            return
        if self.path != "/speak":
            self._json(404, {"error": "not found"})
            return
        try:
            body = json.loads(self._body().decode("utf-8"))
            text = str(body.get("text", "")).strip()
            voice = str(body.get("voice") or VOICES[0])
        except (ValueError, UnicodeDecodeError):
            self._json(400, {"error": "bad request"})
            return
        if not text or len(text) > MAX_TEXT or voice not in VOICES:
            self._json(400, {"error": "text or voice"})
            return

        self.send_response(200)
        self.send_header("Content-Type", "audio/pcm")
        self.send_header("X-Sample-Rate", str(OUT_RATE))
        self.send_header("Transfer-Encoding", "chunked")
        self.end_headers()
        resampler = soxr.ResampleStream(MODEL_RATE, OUT_RATE, 1, dtype="float32")
        with engine:
            try:
                for chunk in tts.infer_stream(text, voice=presets.get(voice, voice), apply_watermark=False):
                    out = resampler.resample_chunk(np.asarray(chunk, dtype=np.float32))
                    self._send(pcm16(out))
                self._send(pcm16(resampler.resample_chunk(np.zeros(0, dtype=np.float32), last=True)))
                self.wfile.write(b"0\r\n\r\n")
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                # The learner pressed stop: the API closed the stream, so the rest is not made.
                log.info("stream closed by the client")

    def _body(self, limit: int = 64_000) -> bytes:
        """The request body, sent with a Content-Length or chunked."""
        if "chunked" in self.headers.get("Transfer-Encoding", "").lower():
            data = b""
            while len(data) <= limit:
                size = int(self.rfile.readline().split(b";")[0].strip() or b"0", 16)
                if size == 0:
                    self.rfile.readline()
                    break
                data += self.rfile.read(size)
                self.rfile.readline()
            return data[:limit]
        return self.rfile.read(min(int(self.headers.get("Content-Length", "0")), limit))

    def _send(self, data: bytes) -> None:
        if data:
            self.wfile.write(f"{len(data):X}\r\n".encode("ascii") + data + b"\r\n")
            self.wfile.flush()


def exit_with_parent() -> None:
    """Stop when the API that started this server stops, even if it was killed without cleaning up."""
    try:
        parent = int(os.environ.get("VIENEU_PARENT_PID", "0"))
    except ValueError:
        return
    if parent <= 0:
        return
    if os.name == "nt":
        import ctypes

        kernel32 = ctypes.windll.kernel32
        handle = kernel32.OpenProcess(0x00100000, False, parent)  # SYNCHRONIZE
        if handle:
            kernel32.WaitForSingleObject(handle, 0xFFFFFFFF)  # INFINITE
    else:
        import time

        while os.getppid() == parent:
            time.sleep(2)
    log.info("the API stopped; stopping too")
    os._exit(0)


if __name__ == "__main__":
    if not TOKEN:
        sys.exit("VIENEU_TOKEN is required")
    threading.Thread(target=exit_with_parent, daemon=True).start()
    server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    server.daemon_threads = True
    server.serve_forever()
