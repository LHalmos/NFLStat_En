#!/bin/bash
# Start from a terminal (Mac, Linux)
cd "$(dirname "$0")" || exit 1
exec python3 launch.py "$@"
