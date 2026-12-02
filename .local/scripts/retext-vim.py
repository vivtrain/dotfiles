#!/usr/bin/python3
"""ReText with vim-style navigation in the preview.

Same as /usr/bin/retext, but first patches the preview widgets' keyPressEvent:
  j/k        line down/up          h/l       scroll left/right
  d/u        half page down/up     f/b/space page down/up (also ctrl+d/u/f/b)
  gg/G       top/bottom            /         open ReText's search bar
  n/N        next/previous match   q/Esc     close the window
Enter in the search bar jumps back to the preview, like leaving vim's / prompt.
Any other key goes to ReText as usual. Nothing in /usr/share/retext is modified.
"""
import sys

sys.path.insert(0, '/usr/share/retext')

from PyQt5.QtCore import Qt

LINE_PX = 40

# Each binding is JS run in the page, so WebKit and WebEngine previews behave the same.
SCROLL = {
    'j': f'window.scrollBy(0, {LINE_PX})',
    'k': f'window.scrollBy(0, -{LINE_PX})',
    'l': f'window.scrollBy({LINE_PX}, 0)',
    'h': f'window.scrollBy(-{LINE_PX}, 0)',
    'd': 'window.scrollBy(0, window.innerHeight / 2)',
    'u': 'window.scrollBy(0, -window.innerHeight / 2)',
    'f': 'window.scrollBy(0, window.innerHeight * 0.9)',
    'b': 'window.scrollBy(0, -window.innerHeight * 0.9)',
    ' ': 'window.scrollBy(0, window.innerHeight * 0.9)',
    'G': 'window.scrollTo(window.scrollX, document.body.scrollHeight)',
    'gg': 'window.scrollTo(window.scrollX, 0)',
}
CTRL = {Qt.Key.Key_D: 'd', Qt.Key.Key_U: 'u', Qt.Key.Key_F: 'f', Qt.Key.Key_B: 'b'}


def _key(event):
    """The binding name for a key event, or None to pass it through."""
    mods = event.modifiers() & ~Qt.KeyboardModifier.KeypadModifier
    if mods == Qt.KeyboardModifier.ControlModifier:
        return CTRL.get(event.key())
    if mods & ~Qt.KeyboardModifier.ShiftModifier:
        return None
    text = event.text()
    return text if len(text) == 1 else None


def patch(cls, run_js):
    original = cls.keyPressEvent

    def keyPressEvent(self, event):
        key = _key(event)
        pending = getattr(self, '_vim_pending', '')
        self._vim_pending = ''
        if key is None:
            return original(self, event)
        if pending == 'g' and key == 'g':
            key = 'gg'
        elif key == 'g':
            self._vim_pending = 'g'
            return
        window = self.window()
        if key in SCROLL:
            run_js(self, SCROLL[key])
        elif key == '/':
            window.search()
        elif key == 'n':
            window.find()
        elif key == 'N':
            window.find(back=True)
        elif key in ('q', '\x1b'):
            window.close()
        else:
            return original(self, event)

    cls.keyPressEvent = keyPressEvent


def _focus_preview_after_search(window):
    """Enter in the search bar returns to the preview when the tab is in preview mode."""
    def back_to_preview():
        tab = window.currentTab
        preview = getattr(tab, 'previewBox', None)
        if tab is not None and tab.previewState and preview is not None:
            window.searchBar.setVisible(False)
            preview.setFocus(Qt.FocusReason.OtherFocusReason)
    window.searchEdit.returnPressed.connect(back_to_preview)


try:
    from ReText.webkitpreview import ReTextWebKitPreview
    patch(ReTextWebKitPreview, lambda w, js: w.page().mainFrame().evaluateJavaScript(js))
except ImportError:
    pass
try:
    from ReText.webenginepreview import ReTextWebEnginePreview
    patch(ReTextWebEnginePreview, lambda w, js: w.page().runJavaScript(js))
except ImportError:
    pass

from ReText import window as _window

_init = _window.ReTextWindow.__init__


def _window_init(self, *args, **kwargs):
    _init(self, *args, **kwargs)
    _focus_preview_after_search(self)


_window.ReTextWindow.__init__ = _window_init

from ReText.__main__ import main

if __name__ == '__main__':
    main()
