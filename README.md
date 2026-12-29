# NFL Stat

A local web app for NFL team statistics, built on real play-by-play data (nflverse, from 2010 on).

Offense and defense separately: run/pass split and average gain on every down, distances, field position, score situations,
pass and run directions, drives. Plus points, penalties compared with the league average, players, special teams,
and a side-by-side comparison of up to six teams.

Hungarian version: https://github.com/LHalmos/NFLStat

## Getting started

You need Python 3.9 or newer (64-bit): https://www.python.org/downloads/
Download the app (green **Code** button → **Download ZIP**), extract it, then:

- **Windows:** double-click `start-windows.bat`. When installing Python, tick "Add python.exe to PATH".
  If Windows shows a warning: More info → Run anyway.
- **Mac:** double-click `start-mac.command`. If macOS blocks it: System Settings → Privacy & Security → Open Anyway.
  It also starts from a terminal: `bash start.sh`
- **Linux:** `bash start.sh`

The first start installs the packages into `.venv` inside the folder, then opens http://127.0.0.1:8766 and downloads
the season's data (about 20 MB). Keep the window open while you use the app. To stop it, press Ctrl+C or close the window.

Another port: `bash start.sh --port 9000` (on Windows: `start-windows.bat --port 9000`). To reach it from other devices on your
local network: `--host 0.0.0.0`, then open the computer's address on the other device. There is no login, so do this only on a network you trust.

## Single-file version

The app can build one HTML file that opens on any computer with a double-click, without Python or internet.
It needs an up-to-date Chrome, Edge, Firefox or Safari. Its data stays as it was on the day it was built. To build it (a few minutes):

    .venv/bin/python export_html.py          (Mac, Linux)
    .venv\Scripts\python export_html.py      (Windows)

It holds the last two seasons by default. For other seasons: `.venv/bin/python export_html.py 2026 2025 2024` (about 2 MB per season).

## Saving a PDF

The "Save as PDF" button (or Ctrl/Cmd+P) prepares the page you have open. Choose "Save as PDF" as the destination.

## How are the numbers calculated?

- **Pass play**: passes, sacks and scrambles together, that is, every called pass. The "Scrambles" filter can count scrambles as runs.
- **Run/pass split, yards/play**: kneel-downs, spikes, two-point attempts and plays nullified by a penalty are left out.
- **Yards/game**: official method, with sack yards deducted and kneel-downs included.
- **EPA/play**: how much an average play changed the team's expected points. **Successful play**: positive EPA.
- **Penalties**: enforced penalties. Declined and offsetting ones are shown separately.
- **Exclude garbage time**: only plays with a win probability between 5% and 95%. It affects play-based stats, not points, penalties, special teams or players.
- **League average**: pooled data of all teams with the same filters.

## Data

Current-season data is refreshed when you open the app if it is older than 6 hours, or at once with the "Update data" button.
All downloads go into the `data` folder, and seasons already downloaded also work offline.
Source: https://github.com/nflverse/nflverse-data

## Files

- `start-windows.bat`, `start-mac.command`, `start.sh`: launchers, all three call `launch.py`
- `app.py`: Flask server and API
- `nfl_data.py`: download and aggregation
- `export_html.py`: builds the single-file version
- `static/`: interface (no external libraries)
