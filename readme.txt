NFL STAT - INSTALLATION AND START
=================================

NFL Stat is a program that runs on your own computer and shows
NFL team statistics in your browser. No account is needed.


WHAT YOU NEED
-------------

- Windows 10 or 11, or macOS
- Python 3.9 or newer, 64-bit (free)
- internet for the first start and for updating the data
- about 1 GB of free space


INSTALLING ON WINDOWS
---------------------

1. Download and install Python:
   https://www.python.org/downloads/
   IMPORTANT: on the first screen of the installer, tick
   "Add python.exe to PATH".

2. Extract the downloaded zip file:
   right-click the file -> Extract All.
   The app does not start from inside the zip file.

3. In the extracted folder, double-click:
   start-windows.bat

4. If Windows shows a warning:
   More info -> Run anyway.


INSTALLING ON A MAC
-------------------

1. Download and install Python:
   https://www.python.org/downloads/

2. Extract the downloaded zip file with a double-click.

3. In the extracted folder, double-click:
   start-mac.command

4. If macOS blocks it:
   System Settings -> Privacy & Security -> Open Anyway,
   then start it again.

   If that does not work, open Terminal, type
   bash
   and a space, drag the start.sh file into the window,
   and press Enter.


THE FIRST START
---------------

The first start can take a few minutes, because the required
packages are installed. Then the browser opens by itself and
the season's data is downloaded (about 20 MB).

If the browser does not open, enter this address:
http://127.0.0.1:8766


EVERYDAY USE
------------

Start:   the same file as the first time.
Running: keep the window that opens for as long as you use
         the app.
Stop:    close that window, or press Ctrl+C in it.
Update:  current-season data is refreshed when you open the
         app if it is older than 6 hours. To update at once,
         use the "Update data" button.
PDF:     the "Save as PDF" button saves the page you have
         open. Choose "Save as PDF" as the destination in
         the window that appears.


IF SOMETHING DOES NOT WORK
--------------------------

"Python is required", although it is installed
   On Windows, run the Python installer again and tick
   "Add python.exe to PATH".

"The installation failed"
   Check your internet connection and start again. On a work
   computer, a firewall may block the download.

"This site can't be reached" in the browser
   The app is not running. Start it and keep its window open.

"Something is already running on port 8766"
   The app is probably running in another window. Use that one.

Anything else
   Delete the (hidden) folder named .venv from the app's folder
   and start again. The packages will be installed again.


UNINSTALLING
------------

Stop the app and delete its folder. All its files are in there.
Python can be uninstalled separately.


Data source: nflverse
https://github.com/nflverse/nflverse-data
