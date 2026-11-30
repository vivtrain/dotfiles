# eog 42's Copy offers both image targets and the file URI as text (text/uri-list, UTF8_STRING).
# Apps that prefer text (Slack, Chrome text boxes, terminals) then paste the path instead of the
# picture. This swaps the window's "copy" action for one that offers image targets only.
# Enable: gsettings set org.gnome.eog.plugins active-plugins "['fullscreen', 'vimnav', 'copyimage']"
from gi.repository import GObject, Gio, Gdk, Gtk, Eog


class CopyImage(GObject.Object, Eog.WindowActivatable):
    window = GObject.Property(type=Eog.Window)

    def do_activate(self):
        self._orig = self.window.lookup_action('copy')
        action = Gio.SimpleAction.new('copy', None)
        action.connect('activate', self._copy)
        self.window.add_action(action)

    def do_deactivate(self):
        self.window.remove_action('copy')
        if self._orig is not None:
            self.window.add_action(self._orig)

    def _copy(self, *_):
        img = self.window.get_image()
        pixbuf = img.get_pixbuf() if img else None
        if pixbuf is None:
            return
        cb = Gtk.Clipboard.get(Gdk.SELECTION_CLIPBOARD)
        cb.set_image(pixbuf)
        cb.store()
