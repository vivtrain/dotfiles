#!/usr/bin/env bash
# sessions: open one tmux session per argument, laid out like a normal claude window
# (claude on the left, plain bash split on the right).
#
#   sessions robocore lander ~/sandbox/mask-upscale
#
# Each arg is a key in PATHS below (session is named after the key) or a raw directory
# path (session is named after its basename). Existing sessions are left alone.
# Outside tmux it attaches to the first session it made; inside tmux it stays put.

set -euo pipefail

declare -A PATHS=(
  [dotfiles]=~
  [robocore]=~/DavisMechatronics/robocore
  [robofab]=~/DavisMechatronics/terabase/robofab
  [lander]=~/DavisMechatronics/terabase/lander
)

usage() {
  echo "usage: sessions <name|path>..." >&2
  echo "names: $(printf '%s\n' "${!PATHS[@]}" | sort | tr '\n' ' ')" >&2
  exit "${1:-1}"
}

[[ $# -eq 0 ]] && usage
[[ $1 == -h || $1 == --help ]] && usage 0

# Resolve every arg before touching tmux, so one bad arg creates nothing.
names=() dirs=() bad=0
for arg in "$@"; do
  if [[ -n ${PATHS[$arg]+x} ]]; then
    names+=("$arg"); dirs+=("${PATHS[$arg]}")
  elif [[ -d $arg ]]; then
    dir=$(realpath "$arg")
    names+=("$(basename "$dir")"); dirs+=("$dir")
  else
    echo "sessions: '$arg' is not a known name or a directory" >&2
    bad=1
  fi
done
(( bad )) && usage

# Create sessions at the size they'll be shown at. Detached, tmux would use default-size
# (80x24): the split lands at 40|39, and stretching that to the real width leaves the
# left pane two columns wider than the right.
if [[ -n ${TMUX:-} ]]; then
  read -r cols rows < <(tmux display -p '#{client_width} #{client_height}')
else
  read -r rows cols < <(stty size 2>/dev/null)
fi
size=()
[[ ${cols:-0} -gt 0 && ${rows:-0} -gt 0 ]] && size=(-x "$cols" -y "$rows")

first=""
for i in "${!names[@]}"; do
  name=${names[i]//[.:]/_}   # tmux session names can't contain . or :
  dir=${dirs[i]}

  if tmux has-session -t "=$name" 2>/dev/null; then
    echo "sessions: '$name' already exists, skipping" >&2
    [[ -z $first ]] && first=$name
    continue
  fi

  # WELCOMED=1 up front: otherwise .bashrc runs welcome.sh in the first shell, which cd's to ~.
  left=$(tmux new-session -d -s "$name" "${size[@]}" -c "$dir" -e WELCOMED=1 -P -F '#{pane_id}')
  tmux split-window -h -d -t "$left" -c "$dir"
  # Typed into the interactive bash (not run as the pane command) so .bashrc env applies
  # and the pane survives claude exiting.
  tmux send-keys -t "$left" claude Enter
  echo "$name -> $dir"
  [[ -z $first ]] && first=$name
done

if [[ -n $first && -z ${TMUX:-} ]]; then
  exec tmux attach -t "=$first"
fi
