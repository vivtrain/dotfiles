---
name: pin
description: Manage Vivek's session pins, the per-session bookmarks (files, URLs, click-to-copy commands, tmux panes) shown as a red 󰐃 count in the status line and in the alt+p tmux popup. Use when Vivek says "pin X", "pin that", "pin this file/link/command", "unpin #3", "what's pinned", "move pin 2 to the top", or otherwise refers to pins or pinning.
---

# Session pins

Use the `mcp__session-pins__pin` tool (load it with ToolSearch `select:mcp__session-pins__pin` if it is
deferred). Pass `summary` on every call: one short past-tense line such as `"pinned the depth plot"`. The
transcript shows only that line, as `󰐃 pin: <summary>`, so a Bash call to the CLI would clutter it.

"Pin X" means pinning here, not pinning a dependency version or a GitHub issue, unless he's
clearly talking about one of those.

| Vivek says | Tool call |
| --- | --- |
| pin a file or directory | `{"action": "add", "target": "<path>", "label"?: "..."}` (relative paths are fine; becomes `file://`) |
| pin a URL | `{"action": "add", "target": "https://example.com"}`: give the scheme; a bare domain is taken as a path |
| pin a command to copy later | `{"action": "add", "target": "<command>", "copy": true}` |
| pin another agent's pane | `{"action": "add", "target": "file:///tmux/<session>:<window>.<pane>"}` |
| "pin that" | pin the file, link or command you last showed him |
| list pins | `{"action": "list"}` |
| unpin #n | `{"action": "remove", "index": n}` |
| reorder | `{"action": "move", "index": n, "to": m}` |

Sessions started before the tool existed don't have it. There, run the CLI from Bash (`pin` on PATH,
`~/.local/bin/pin`): `pin add <target> [label]`, `pin add --copy '<command>'`, `pin ls`, `pin rm <n>`,
`pin mv <n> <m>`. It finds this session through `$TMUX_PANE` (pin's SessionStart hook maps pane → session id).

Labels are optional: with none, pin derives one with the same glyph a chat link uses (󰍽 path,
󰆏 command, 󰇧 web). After a change, tell him what was pinned or unpinned in one line.

If the CLI says "no session", Claude was started outside tmux or before the hook existed. Say so;
`pin --session <id> ...` works with this session's id. The tool always knows its session.

He opens the list himself with alt+p (or alt+shift+P) (enter opens, J/K reorder, x cuts, u undoes).
More detail: `pin --help`.
