#!/bin/bash
# Double-click to start on a Mac.
cd "$(dirname "$0")" || exit 1
if ! python3 -c "import sys" >/dev/null 2>&1; then
  echo "Python is required: https://www.python.org/downloads/"
  open "https://www.python.org/downloads/"
  exit 1
fi
exec python3 launch.py "$@"
