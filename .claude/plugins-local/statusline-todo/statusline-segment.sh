#!/usr/bin/env bash
# Status-line segment for the statusline-todo plugin.
# Usage: statusline-segment.sh <session_id>
# Prints the session's todo list, one item per line, each line starting with "\n" so it can be
# appended to whatever the status line has printed so far. Prints nothing when the list is empty,
# or when <session_id>.hidden exists (~/.claude/statusline.sh then shows an icon and count).
# Glyphs are the Nerd Font Material outline checkbox set:
#   [x] done:    green bold 󰄵 (md-checkbox_marked_outline U+F0135)
#   [!] failed:  red bold 󰅘 (md-close_box_outline U+F0158)
#   [~] partial: yellow bold 󰛲 (md-minus_box_outline U+F06F2)
#   [ ] open:    󰄱 (md-checkbox_blank_outline U+F0131)
# Two spaces (or a tab) of indent per level nest an item under the one above; it is drawn indented
# the same. `[s]+ text` is folded: its children are left out and a done/total pill follows it
# (grey, green once all are done).
# Text stays in the terminal's regular style. A markdown link [text](url) in an item renders as
# an OSC 8 hyperlink showing only its text.

sid=$1
[ -n "$sid" ] || exit 0
dir=${XDG_CACHE_HOME:-$HOME/.cache}/claude-todos
file=$dir/$sid.txt
[ -s "$file" ] && [ ! -e "$dir/$sid.hidden" ] || exit 0

# [text](url) -> OSC 8 hyperlink.
linkify() { sed -E 's/\[([^][]*)\]\(([^)]*)\)/\x1b]8;;\2\x1b\\\1\x1b]8;;\x1b\\/g'; }

awk '
  function ltrim(s) { sub(/^[ \t]+/, "", s); return s }
  /^[ \t]*$/ { next }
  {
    ws = $0; sub(/[^ \t].*$/, "", ws)
    tabs = gsub(/\t/, "", ws)
    d = int((length(ws) + 2 * tabs) / 2)
    if (d > prev + 1) d = prev + 1   # at most one level below the item above
    prev = d
    line = ltrim($0); st = " "; fold = 0
    if (line ~ /^\[[ xX!~]\]/) { st = tolower(substr(line, 2, 1)); line = substr(line, 4) }
    else if (line ~ /^\[\]/) line = substr(line, 3)
    else { n++; depth[n] = d; state[n] = st; folded[n] = 0; text[n] = line; next }
    if (line ~ /^\+([ \t]|$)/) { fold = 1; line = substr(line, 2) }
    n++; depth[n] = d; state[n] = st; folded[n] = fold; text[n] = ltrim(line)
  }
  END {
    glyph[" "] = "󰄱"; glyph["x"] = "\033[1;32m󰄵\033[0m"
    glyph["!"] = "\033[1;31m󰅘\033[0m"; glyph["~"] = "\033[1;33m󰛲\033[0m"
    for (i = 1; i <= n; i++) {
      # Claude Code trims leading whitespace off each row, so the indent starts with a braille blank
      # (U+2800: blank, one column, not whitespace).
      ind = ""; for (k = 0; k < depth[i]; k++) ind = ind (k ? "  " : "\342\240\200 ")
      extra = ""
      e = i + 1; done = 0
      while (e <= n && depth[e] > depth[i]) { if (state[e] == "x") done++; e++ }
      if (folded[i] && e > i + 1) {
        # done/total pill: grey while any child is open, green once all are done
        rgb = (done == e - i - 1) ? "166;227;161" : "88;91;112"; fg = (done == e - i - 1) ? "0;0;0" : "255;255;255"
        extra = sprintf(" \033[38;2;%sm\356\202\266\033[48;2;%s;38;2;%sm%d/%d\033[49;38;2;%sm\356\202\264\033[0m", rgb, rgb, fg, done, e - i - 1, rgb)
      }
      printf "\n%s%s %s%s", ind, glyph[state[i]], text[i], extra
      if (extra != "") i = e - 1   # skip the folded children
    }
  }' prev=-1 "$file" | linkify
exit 0
