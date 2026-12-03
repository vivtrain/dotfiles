#!/usr/bin/env -S python3 -I -S
"""todo — per-session todo list for Claude Code sessions, shown in the status line.

Store: ~/.cache/claude-todos/<session-id>.txt, one item per line, `[s] text`, s one of:
  ` ` open 󰄱, `x` done 󰄵 (green), `!` failed 󰅘 (red), `~` partial/in progress 󰛲 (yellow).
  Two leading spaces (or a tab) per level nest an item under the item above it; `[s]+ text`
  marks a folded item, whose children the status line and popup leave out. <session-id>.hidden,
  when present, hides the list from the status line, which then shows only an icon and count.
  Glyphs: Nerd Font Material outline checkboxes (md-checkbox_blank_outline, _marked_outline,
  md-close_box_outline, md-minus_box_outline).
The statusline-todo plugin (~/.claude/plugins-local/statusline-todo: /todo and a tool for Claude)
edits the same file, and its statusline-segment.sh draws it under ~/.claude/statusline.sh.

Which session: --session ID, else $CLAUDE_TODO_SESSION, else the Claude session last started in
the tmux pane (--pane, else $TMUX_PANE), as pin's SessionStart hook records it.

  todo add [--at N | --under N] <text...>
                                  add an item (at position N, or as the last child of item N;
                                  default the end)
  todo edit <n> <text...>         replace item n's text, keeping its state and place
  todo mv <n>... <to>             move items (in list order, with their children) so the first
                                  lands at position <to>
  todo indent|outdent <n>...      nest one level deeper / shallower, children along
  todo fold|unfold <n>...         hide / show an item's children in the status line and popup
  todo hide|show                  hide the list from the status line (an icon and count stay) / show it
  todo ls                         numbered list
  todo done|fail|wip|undo <n>...  mark done 󰄵 (children too) / failed 󰅘 / partial 󰛲 / back to open 󰄱
  todo rm <n>...                  remove, children too
  todo clear [all]                remove checked items whose children are all checked (or everything)
  todo count | file               open items | path of the store
  todo popup <pane> <client> [n]  open the popup (tmux alt+t), row n selected; todo tui runs in it:
  todo tui [--pane %N]            v/space/enter toggle done, ! failed, ~ partial, a add, o/O add below/above, e edit, x/dd cut,
                                  p/P paste, J/K move, >/< or tab/shift+tab indent/outdent,
                                  h fold (or go to parent), l unfold (or go to first child),
                                  H hide/show in the status line, c clear checked, u undo, q/esc/alt+t close
"""
import os
import select
import sys
import termios
import tty

sys.dont_write_bytecode = True  # no __pycache__ in ~/.local/scripts (a dotfiles dir)
sys.path.insert(0, os.path.dirname(os.path.realpath(__file__)))  # floatlist and pin, beside this file
import floatlist  # noqa: E402
from floatlist import CLOSE, Row, Theme  # noqa: E402
from pin import resolve_session as pin_resolve_session  # noqa: E402

STORE = os.path.join(os.environ.get("XDG_CACHE_HOME") or os.path.expanduser("~/.cache"), "claude-todos")
# state char in the store -> (glyph, SGR colour)
MARKS = {" ": ("󰄱", "39"), "x": ("󰄵", "1;32"), "!": ("󰅘", "1;31"), "~": ("󰛲", "1;33")}
VERB_STATE = {"done": "x", "fail": "!", "wip": "~", "undo": " "}
BADGE_OPEN = {"badge_rgb": "88;91;112", "badge_fg": "255;255;255"}   # same as the status line's
BADGE_DONE = {"badge_rgb": "166;227;161", "badge_fg": "0;0;0"}
GLYPH_TODO = "\U000f1a7d"  # md-text_box_edit_outline, as the status line's hidden-list icon
# Yellow like that icon: the pins popup's muted pill turned yellow at the same lightness (#4d451e),
# a yellow border and title, item text in the terminal's regular colour.
THEME = Theme("77;69;30", "0", "yellow")
# The common keys only; the rest (space/enter, o/O, dd, p/P, J/K, q) are in the docstring above.
FOOTER = "  v/!/~ mark · a add · e edit · x cut · h/l fold · </> indent · H hide · u undo"
EMPTY = "  nothing to do (a adds)"


def die(msg):
    sys.exit(f"todo: {msg}")


# ---------- store ----------

def resolve_session(session=None, pane=None):
    return session or os.environ.get("CLAUDE_TODO_SESSION") or pin_resolve_session(pane=pane)


def store_file(session):
    return os.path.join(STORE, f"{session}.txt")


def parse(line):
    """-> [state, text, depth, folded]: state one of MARKS' keys; depth from the indent (two
    spaces or a tab a level); folded from a `+` right after the brackets."""
    ws = line[: len(line) - len(line.lstrip(" \t"))]
    depth = (ws.count(" ") + 2 * ws.count("\t")) // 2
    line = line.strip()
    if len(line) >= 3 and line[0] == "[" and line[2] == "]" and line[1].lower() in MARKS:
        state, rest = line[1].lower(), line[3:]
    elif line.startswith("[]"):
        state, rest = " ", line[2:]
    else:
        return [" ", line, depth, False]
    folded = rest[:1] == "+" and (len(rest) == 1 or rest[1].isspace())
    return [state, (rest[1:] if folded else rest).strip(), depth, folded]


def normalize(items):
    """Each item at most one level below the one above it; only items with children folded."""
    prev = -1
    for it in items:
        it[2] = min(max(it[2], 0), prev + 1)
        prev = it[2]
    for i, it in enumerate(items):
        it[3] = bool(it[3]) and has_children(items, i)
    return items


def load(session):
    try:
        with open(store_file(session)) as f:
            return normalize([parse(line) for line in f if line.strip()])
    except OSError:
        return []


def save(session, items):
    os.makedirs(STORE, exist_ok=True)
    path = store_file(session)
    tmp = f"{path}.tmp{os.getpid()}"
    with open(tmp, "w") as f:
        for state, text, depth, folded in normalize([list(x) for x in items]):
            f.write(f"{'  ' * depth}[{state}]{'+' if folded else ''} {text}\n")
    os.replace(tmp, path)  # atomic: the status line never reads half a file


def hidden_file(session):
    return os.path.join(STORE, f"{session}.hidden")


def is_hidden(session):
    return os.path.exists(hidden_file(session))


def set_hidden(session, hide):
    if hide:
        os.makedirs(STORE, exist_ok=True)
        open(hidden_file(session), "w").close()
    else:
        try:
            os.remove(hidden_file(session))
        except FileNotFoundError:
            pass


# ---------- tree ----------
# The list stays flat; an item's subtree is it plus the items right after it that sit deeper.

def end(items, i):
    """Index just past item i's subtree."""
    j = i + 1
    while j < len(items) and items[j][2] > items[i][2]:
        j += 1
    return j


def has_children(items, i):
    return i + 1 < len(items) and items[i + 1][2] > items[i][2]


def parent(items, i):
    for j in range(i - 1, -1, -1):
        if items[j][2] < items[i][2]:
            return j
    return None


def visible(items):
    """Indices not inside a folded item."""
    out, below = [], None
    for i, it in enumerate(items):
        if below is not None and it[2] > below:
            continue
        below = it[2] if it[3] else None
        out.append(i)
    return out


def tally(items, i):
    """(done, total) among item i's descendants."""
    sub = items[i + 1: end(items, i)]
    return sum(x[0] == "x" for x in sub), len(sub)


def roots(items, idx):
    """`idx` less any index inside another one's subtree, ascending."""
    out = []
    for i in sorted(set(idx)):
        if not out or i >= end(items, out[-1]):
            out.append(i)
    return out


def with_subtrees(items, idx):
    return sorted({j for i in idx for j in range(i, end(items, i))})


def block(items, i):
    """Copy of item i's subtree, depths kept."""
    return [list(x) for x in items[i: end(items, i)]]


def place(items, at, blk, depth):
    """items with `blk` inserted at `at`, shifted so its first item sits at `depth`."""
    shift = depth - blk[0][2] if blk else 0
    return items[:at] + [[s, t, max(d + shift, 0), f] for s, t, d, f in blk] + items[at:]


def mark(items, idx, state):
    """Set the state of items `idx`; done checks off their children too."""
    new = [list(x) for x in items]
    for i in idx:
        for j in (range(i, end(new, i)) if state == "x" else (i,)):
            new[j][0] = state
    return new


def remove(items, idx):
    drop = set(with_subtrees(items, idx))
    return [x for i, x in enumerate(items) if i not in drop]


def clear_done(items):
    """Drop checked items whose whole subtree is checked."""
    out, i = [], 0
    while i < len(items):
        e = end(items, i)
        if all(x[0] == "x" for x in items[i:e]):
            i = e
        else:
            out.append(items[i])
            i += 1
    return out


def indent(items, idx, delta):
    """Move items `idx`, with their children, one level deeper (+1) or shallower (-1). Returns
    (items, skipped): an item can only go one level below the item above it, never above level 0.
    The new parent of an indented item unfolds so it stays in view."""
    new, skipped = [list(x) for x in items], []
    for i in roots(new, idx):
        d = new[i][2]
        if (delta > 0 and (i == 0 or d > new[i - 1][2])) or (delta < 0 and d == 0):
            skipped.append(i)
            continue
        for j in range(i, end(new, i)):
            new[j][2] += delta
        if delta > 0:
            new[parent(new, i)][3] = False
    return new, skipped


def move(items, idx, to=None, under=None):
    """Items `idx` with their children, in list order, land at 0-based position `to` of the rest
    (as siblings of what is there), or as the last children of item `under`."""
    moving = with_subtrees(items, idx)
    if under is not None and under in moving:
        return None
    blk = [list(items[i]) for i in moving]
    rest = [list(x) for i, x in enumerate(items) if i not in set(moving)]
    if under is not None:
        u = under - sum(m < under for m in moving)
        at, depth = end(rest, u), rest[u][2] + 1
    else:
        at = min(max(to, 0), len(rest))
        depth = rest[at][2] if at < len(rest) else 0
    return place(rest, at, blk, depth)


def swap(items, i, delta):
    """Item i's subtree swapped with its next (+1) or previous (-1) sibling's. -> (items, new i)."""
    d, e = items[i][2], end(items, i)
    if delta > 0:
        if e >= len(items) or items[e][2] != d:
            return None
        e2 = end(items, e)
        return items[:i] + items[e:e2] + items[i:e] + items[e2:], i + (e2 - e)
    j = i - 1
    while j >= 0 and items[j][2] > d:
        j -= 1
    if j < 0 or items[j][2] != d:
        return None
    return items[:j] + items[i:e] + items[j:i] + items[e:], j


def popup_state_file(session):
    """Undo history and cut register, handed from a popup to the bigger one that replaces it."""
    return os.path.join(STORE, f".popup-{session}.json")


def indices(items, args):
    out = []
    for a in (s for arg in args for s in arg.split(",") if s):
        try:
            i = int(a) - 1
        except ValueError:
            die(f"not an item number: {a}")
        if not 0 <= i < len(items):
            die(f"no item #{a} (have {len(items)})")
        out.append(i)
    if not out:
        die("which item? (todo ls)")
    return sorted(set(out))


def show(items):
    if not items:
        print("nothing to do")
    tty_out = sys.stdout.isatty()
    for i, (state, text, depth, folded) in enumerate(items, 1):
        glyph, sgr = MARKS[state]
        mark_ = f"\033[{sgr}m{glyph}\033[0m" if tty_out else glyph
        fold = ""
        if folded:
            done, total = tally(items, i - 1)
            fold = f"  (folded, {done}/{total} done)"
            fold = f"\033[2m{fold}\033[0m" if tty_out else fold
        print(f"{i:>3}  {'  ' * depth}{mark_} {text}{fold}")


# ---------- popup ----------

class TodoKeys:
    """floatlist key handlers. x / dd cut an item and its children into a register, p / P paste;
    u undoes any change. Rows are the visible items; a row's id is its item's index."""

    def __init__(self, session, pane=None, client=None):
        self.session, self.reg, self.history = session, None, []
        self.pane, self.client = pane, client

    def restore(self):
        path = popup_state_file(self.session)
        if not os.path.exists(path):
            return
        import json
        try:
            with open(path) as f:
                state = json.load(f)
            self.history, self.reg = state.get("history", []), state.get("reg")
            self.history = [normalize([parse_old(x) for x in h]) for h in self.history]
            if self.reg and isinstance(self.reg[0], str):  # an item from before nesting
                self.reg = [self.reg]
            self.reg = [parse_old(x) for x in self.reg] if self.reg else None
        except (OSError, ValueError, TypeError, IndexError):
            self.history, self.reg = [], None
        finally:
            try:
                os.remove(path)
            except OSError:
                pass

    def regrow(self, ui, sel, refit=False):
        """tmux can't resize an open popup, so reopen it (same selection, undo history and register)
        at the size the list now needs: only when it outgrew this one, or with `refit` (folding)
        whenever the size differs, smaller too."""
        if not (self.pane and self.client):
            return None
        import json
        import subprocess
        cols, lines = ui.size()
        try:
            pw, ph = (int(x) for x in subprocess.run(
                ["tmux", "display-message", "-p", "-t", self.pane, "#{pane_width} #{pane_height}"],
                capture_output=True, text=True).stdout.split())
        except ValueError:
            return None
        w, h = floatlist.popup_size(self.rows(), FOOTER, pw, ph)
        if (w - 2, h - 2) == (cols, lines) if refit else h - 2 <= lines:
            return None
        with open(popup_state_file(self.session), "w") as f:
            json.dump({"history": self.history, "reg": self.reg}, f)
        # One popup per client: the new one opens once this process (and so its popup) is gone.
        wait = 'while kill -0 "$1" 2>/dev/null; do sleep 0.01; done; sleep 0.03; shift; exec "$@"'
        subprocess.Popen(["sh", "-c", wait, "sh", str(os.getpid()), os.path.realpath(__file__),
                          "popup", self.pane, self.client, str(sel)],
                         stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                         start_new_session=True)
        return CLOSE

    def rows(self):
        items = load(self.session)
        rows = []
        for i in visible(items):
            state, text, depth, folded = items[i]
            pill = {}
            if folded:  # done/total pill: grey while any child is open, green once all are done
                done, total = tally(items, i)
                pill = dict(badge=f"{done}/{total}", **(BADGE_DONE if done == total else BADGE_OPEN))
            rows.append(Row(text, mark="  " * depth + MARKS[state][0], mark_color=MARKS[state][1], id=str(i), **pill))
        return rows

    def keys(self):
        return {" ": self.toggle, "v": self.toggle, "enter": self.toggle,
                "!": lambda ui: self.toggle(ui, "!"), "~": lambda ui: self.toggle(ui, "~"),
                "a": lambda ui: self.add(ui, None), "o": lambda ui: self.add(ui, 1), "O": lambda ui: self.add(ui, 0),
                "e": self.edit, "i": self.edit, "x": self.cut, "dd": self.cut, "D": self.cut,
                "p": lambda ui: self.paste(ui, 1), "P": lambda ui: self.paste(ui, 0),
                "J": lambda ui: self.move(ui, 1), "K": lambda ui: self.move(ui, -1),
                ">": lambda ui: self.indent(ui, 1), "\t": lambda ui: self.indent(ui, 1),
                "<": lambda ui: self.indent(ui, -1), "\033[Z": lambda ui: self.indent(ui, -1),
                "h": self.fold, "l": self.unfold, "H": self.hide,
                "c": self.clear, "u": self.undo}

    @staticmethod
    def cur(ui):
        """Item index of the selected row, or None on an empty list."""
        return int(ui.rows[ui.sel].id) if ui.rows else None

    def change(self, items, new, ui=None, sel=None):
        self.history.append([list(x) for x in items])
        save(self.session, new)
        if ui is not None and sel is not None:
            ui.select(str(sel))

    def toggle(self, ui, state="x"):
        """Set the selected item to `state` (done checks off its children too), or back to open if
        it already is."""
        items, i = load(self.session), self.cur(ui)
        if i is not None and i < len(items):
            self.change(items, mark(items, [i], " " if items[i][0] == state else state))

    def add(self, ui, offset):
        """a: at the end. o: below the selected item: its first child if it has unfolded children,
        else its next sibling. O: above it, as its sibling."""
        text = ui.prompt("add")
        if not text or not text.strip():
            return
        items, i = load(self.session), self.cur(ui)
        if offset is None or i is None or i >= len(items):
            at, depth = len(items), 0
        elif offset == 0:
            at, depth = i, items[i][2]
        elif has_children(items, i) and not items[i][3]:
            at, depth = i + 1, items[i][2] + 1
        else:
            at, depth = end(items, i), items[i][2]
        self.change(items, items[:at] + [[" ", text.strip(), depth, False]] + items[at:], ui, at)
        return self.regrow(ui, at)

    def edit(self, ui):
        items, i = load(self.session), self.cur(ui)
        if i is None or i >= len(items):
            return
        text = ui.prompt("edit", items[i][1])
        if text and text.strip() and text.strip() != items[i][1]:
            new = [list(x) for x in items]
            new[i][1] = text.strip()
            self.change(items, new)

    def cut(self, ui):
        items, i = load(self.session), self.cur(ui)
        if i is not None and i < len(items):
            self.reg = block(items, i)
            self.change(items, remove(items, [i]))

    def paste(self, ui, offset):
        """p: after the selected item and its children, P: before it; as its sibling either way."""
        if not self.reg:
            return
        items, i = load(self.session), self.cur(ui)
        if i is None or i >= len(items):
            at, depth = len(items), 0
        else:
            at, depth = (end(items, i) if offset else i), items[i][2]
        self.change(items, place(items, at, self.reg, depth), ui, at)
        return self.regrow(ui, at)

    def move(self, ui, delta):
        """J / K: swap the selected item (with its children) with its next / previous sibling."""
        items, i = load(self.session), self.cur(ui)
        if i is None or i >= len(items):
            return
        res = swap(items, i, delta)
        if res:
            self.change(items, res[0], ui, res[1])

    def indent(self, ui, delta):
        items, i = load(self.session), self.cur(ui)
        if i is None or i >= len(items):
            return
        new, skipped = indent(items, [i], delta)
        if skipped:
            ui.flash("  can't go deeper than one level under the item above" if delta > 0 else "  already at the top level")
        else:
            self.change(items, new, ui, i)

    def fold(self, ui):
        """h: fold an unfolded parent; on anything else, go to its parent."""
        items, i = load(self.session), self.cur(ui)
        if i is None or i >= len(items):
            return
        if has_children(items, i) and not items[i][3]:
            new = [list(x) for x in items]
            new[i][3] = True
            self.change(items, new, ui, i)
            return self.regrow(ui, i, refit=True)
        elif (p := parent(items, i)) is not None:
            ui.select(str(p))

    def unfold(self, ui):
        """l: unfold a folded parent; on an unfolded one, go to its first child."""
        items, i = load(self.session), self.cur(ui)
        if i is None or i >= len(items) or not has_children(items, i):
            return
        if items[i][3]:
            new = [list(x) for x in items]
            new[i][3] = False
            self.change(items, new, ui, i)
            return self.regrow(ui, i, refit=True)
        else:
            ui.select(str(i + 1))

    def hide(self, ui):
        hide = not is_hidden(self.session)
        set_hidden(self.session, hide)
        ui.flash("  hidden from the status line (H shows it)" if hide else "  shown in the status line")

    def clear(self, ui):
        items = load(self.session)
        new = clear_done(items)
        if len(new) != len(items):
            self.change(items, new)
            ui.flash("  cleared checked items (u undoes)")

    def undo(self, ui):
        if self.history:
            save(self.session, self.history.pop())


def parse_old(x):
    """An item from saved popup state, padded if it predates nesting."""
    return (list(x) + [0, False])[:4]


def popup(pane, client, select=None):
    """Open the todo popup over `pane` on `client` (tmux binding, through run-shell), sized to the
    list; `select` is the row (0-based) to start on."""
    session = resolve_session(pane=pane)
    rows = TodoKeys(session).rows() if session else []
    title = f"{GLYPH_TODO} Todo" + (" (hidden)" if session and is_hidden(session) else "")
    floatlist.open_popup(client, os.path.realpath(__file__) + f" --pane {pane} --client {client} tui", rows,
                         FOOTER, title, pane=pane, empty=EMPTY, theme=THEME, select_id=select)


def tui(pane, session=None, client=None):
    session = resolve_session(session, pane)
    if not session:
        print(f"todo: no Claude session recorded for tmux pane {pane or '?'} (it registers on Claude's next start).\r\nAny key closes.")
        fd = sys.stdin.fileno()
        old = termios.tcgetattr(fd)
        try:
            tty.setcbreak(fd)
            select.select([fd], [], [], 30)
        finally:
            termios.tcsetattr(fd, termios.TCSADRAIN, old)
        return
    k = TodoKeys(session, pane, client)
    k.restore()
    # refresh every 2 s, so Claude's or /todo's edits show while it is open; alt+t toggles it
    floatlist.FloatList(k.rows, k.keys(), FOOTER, EMPTY, refresh_s=2, close_keys=("\033t", "\033T"),
                        theme=THEME).run()


# ---------- cli ----------

def main():
    args = sys.argv[1:]
    opts = {"--session": None, "--pane": None, "--client": None}
    while args and args[0] in opts:
        if len(args) < 2:
            die(f"{args[0]} needs a value")
        opts[args[0]] = args[1]
        args = args[2:]
    session, pane, client = opts["--session"], opts["--pane"], opts["--client"]
    cmd, rest = (args[0], args[1:]) if args else ("ls", [])
    if cmd in ("-h", "--help", "help"):
        print(__doc__.strip())
        return
    if cmd == "tui":
        return tui(pane or os.environ.get("TMUX_PANE"), session, client)
    if cmd == "popup":
        if len(rest) not in (2, 3):
            die("popup takes <pane> <client> [row] (the tmux binding passes the first two)")
        return popup(*rest)

    sid = resolve_session(session, pane)
    if not sid:
        die("no session: pass --session, set CLAUDE_TODO_SESSION, or run inside a Claude tmux pane")
    items = load(sid)
    if cmd == "add":
        at, depth = len(items), 0
        if rest[:1] in (["--at"], ["--under"]):
            if len(rest) < 2 or not rest[1].isdigit():
                die(f"{rest[0]} needs an item number")
            if rest[0] == "--at":
                at = min(max(int(rest[1]) - 1, 0), len(items))
                depth = items[at][2] if at < len(items) else 0
            else:
                u = indices(items, rest[1:2])[0]
                at, depth = end(items, u), items[u][2] + 1
            rest = rest[2:]
        text = " ".join(rest).strip()
        if not text:
            die("add needs text")
        items.insert(at, [" ", text, depth, False])
    elif cmd == "edit":
        if len(rest) < 2:
            die("edit takes <n> <text...>")
        i = indices(items, rest[:1])[0]
        items[i][1] = " ".join(rest[1:]).strip()
    elif cmd in ("mv", "move"):
        if len(rest) < 2 or not rest[-1].isdigit():
            die("mv takes <n>... <to>")
        items = move(items, indices(items, rest[:-1]), to=int(rest[-1]) - 1)
    elif cmd in ("indent", "outdent"):
        items, skipped = indent(items, indices(items, rest), 1 if cmd == "indent" else -1)
        if skipped:
            print(f"todo: skipped {', '.join(str(i + 1) for i in skipped)}: "
                  + ("can't nest deeper than one level under the item above" if cmd == "indent" else "already at the top level"),
                  file=sys.stderr)
    elif cmd in ("fold", "unfold"):
        for i in indices(items, rest):
            items[i][3] = cmd == "fold"
    elif cmd in ("hide", "show"):
        set_hidden(sid, cmd == "hide")
        print("hidden from the status line" if cmd == "hide" else "shown in the status line")
        return
    elif cmd == "ls":
        show(items)
        return
    elif cmd in VERB_STATE:
        items = mark(items, indices(items, rest), VERB_STATE[cmd])
    elif cmd in ("rm", "remove"):
        items = remove(items, indices(items, rest))
    elif cmd == "clear":
        items = [] if rest[:1] == ["all"] else clear_done(items)
    elif cmd == "count":
        print(sum(x[0] != "x" for x in items))
        return
    elif cmd == "file":
        print(store_file(sid))
        return
    else:
        die(f"unknown command: {cmd} (todo --help)")
    save(sid, items)
    show(load(sid))


if __name__ == "__main__":
    main()
