#!/usr/bin/env python3
"""clip-files PATH...: put files on the clipboard as a file manager does, to paste into Nautilus
(a copy), Slack, a browser upload box, or as text (the paths).

Offers x-special/gnome-copied-files (Nautilus), text/uri-list (most apps) and plain text at once,
which a single xclip call can't. Forks into the background and holds the clipboard until something
else takes it (X11 has no clipboard store for file lists)."""
import os
import sys
from pathlib import Path
from urllib.parse import quote

paths = [Path(p).expanduser().resolve() for p in sys.argv[1:]]
if not paths or any(not p.exists() for p in paths):
    sys.exit("clip-files: give existing paths" + "".join(f"\n  missing: {p}" for p in paths if not p.exists()))
uris = ["file://" + quote(str(p)) for p in paths]

if os.fork():  # parent returns at once; the child owns the clipboard
    sys.exit(0)
os.setsid()
devnull = os.open(os.devnull, os.O_RDWR)
for fd in (0, 1, 2):
    os.dup2(devnull, fd)

from PyQt5.QtCore import QMimeData, QUrl  # noqa: E402
from PyQt5.QtWidgets import QApplication  # noqa: E402

app = QApplication(["clip-files"])
data = QMimeData()
data.setUrls([QUrl.fromLocalFile(str(p)) for p in paths])  # text/uri-list
data.setData("x-special/gnome-copied-files", ("copy\n" + "\n".join(uris)).encode())
data.setText("\n".join(map(str, paths)))
clip = app.clipboard()
clip.setMimeData(data)
# Quit once another app takes the clipboard.
clip.dataChanged.connect(lambda: None if clip.ownsClipboard() else app.quit())
app.exec_()
