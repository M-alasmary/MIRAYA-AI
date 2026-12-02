"""Python client for the Node MIRAYA engine bridge (the JS engine remains the single authoritative implementation)."""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import threading
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
NODE = os.environ.get("MIRAYA_NODE") or shutil.which("node") or r"C:\Program Files\nodejs\node.exe"


class EngineError(RuntimeError):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


class EngineBridge:
    """Thread-safe JSON-lines RPC to services/engine/bridge.mjs. Restarts the subprocess if it dies."""

    def __init__(self, timeout: float = 300.0):
        self.timeout = timeout
        self._lock = threading.Lock()
        self._id = 0
        self._proc: subprocess.Popen | None = None
        self._start()

    def _start(self):
        self._proc = subprocess.Popen([NODE, str(REPO / "services" / "engine" / "bridge.mjs")], cwd=str(REPO), stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                      stderr=subprocess.DEVNULL, text=True, encoding="utf-8", bufsize=1)
        ready = json.loads(self._proc.stdout.readline())
        if not ready.get("ready"):
            raise EngineError("BRIDGE_START", "engine bridge did not start")
        self.versions = {"core": ready.get("core"), "tools": ready.get("tools")}

    def request(self, method: str, **kw) -> dict:
        with self._lock:
            if self._proc is None or self._proc.poll() is not None:
                self._start()
            self._id += 1
            self._proc.stdin.write(json.dumps({"id": self._id, "method": method, **kw}) + "\n")
            self._proc.stdin.flush()
            line = self._proc.stdout.readline()
            if not line:
                raise EngineError("BRIDGE_DIED", "engine bridge exited unexpectedly")
            return json.loads(line)

    def call(self, session: str, tool: str, args: dict) -> dict:
        return self.request("call", session=session, tool=tool, args=args)

    def validate_args(self, tool: str, args) -> list[str]:
        r = self.request("validate_args", tool=tool, args=args)
        return r["result"]["errors"]

    def system_prompt(self) -> str:
        return self.request("system_prompt")["result"]["text"]

    def close(self):
        if self._proc and self._proc.poll() is None:
            self._proc.stdin.close()
            self._proc.terminate()
