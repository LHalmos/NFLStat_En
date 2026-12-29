"""Shared launcher for Windows, Mac and Linux: prepares the environment, then starts the app."""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
VENV = HERE / ".venv"
PY = VENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
READY = VENV / ".ready"
CHECK = ("import importlib.util as u, sys; "
         "sys.exit(any(u.find_spec(m) is None for m in ('flask', 'pandas', 'pyarrow', 'requests')))")


def usable() -> bool:
    """Do not use an environment copied from another computer or left half-installed."""
    if not (PY.exists() and READY.exists()):
        return False
    try:
        return subprocess.run([str(PY), "-c", CHECK], capture_output=True).returncode == 0
    except OSError:
        return False


def main() -> int:
    for s in (sys.stdout, sys.stderr):
        try:
            s.reconfigure(encoding="utf-8", errors="replace")
        except (AttributeError, ValueError):
            pass
    os.chdir(HERE)
    if sys.version_info < (3, 9):
        print("Python 3.9 or newer is required. Download: https://www.python.org/downloads/")
        return 1
    if not usable():
        print("First start: installing packages. This can take a few minutes and needs an internet connection...", flush=True)
        shutil.rmtree(VENV, ignore_errors=True)
        try:
            subprocess.run([sys.executable, "-m", "venv", str(VENV)], check=True)
            subprocess.run([str(PY), "-m", "pip", "install", "-q", "--disable-pip-version-check",
                            "-r", "requirements.txt"], check=True)
        except subprocess.CalledProcessError:
            print("\nThe installation failed. Check your internet connection, then start again.")
            return 1
        READY.touch()
    return subprocess.call([str(PY), "app.py", *sys.argv[1:]])


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        print("\nStopped.")
