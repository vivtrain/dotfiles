#!/usr/bin/env bash
# Claude Code status line: model + cwd + current branch's PR.
# Vim mode badge and cursor shape are drawn by the vim-badge plugin instead.
# The built-in PR footer is off (prStatusFooterEnabled=false in ~/.claude.json).

input=$(cat)
IFS=$'\x1f' read -r model dir sid < <(jq -r '[.model.display_name // "", .workspace.current_dir // .cwd // "", .session_id // ""] | join("\u001f")' <<<"$input")

# Model in bold black on a rounded Anthropic orange (#D97757) bubble.
line=
[ -n "$model" ] && line+=$(printf '\e[38;2;217;119;87m\ue0b6\e[48;2;217;119;87;38;2;0;0;0;1m\U000f06a9 %s\e[22;49;38;2;217;119;87m\ue0b4\e[0m' "$model")
[ -n "$dir" ] && line+=$(printf ' \e[34m%s\e[0m' "${dir/#$HOME/\~}")
printf '%s' "$line"

# Right-aligned on the first line, each shown only when it applies:
# - hidden todo list (`H` in the alt+t popup, `todo hide`, `/todo hide`): yellow text-box-with-pencil icon (md-text_box_edit_outline) and the
#   count of items not yet checked, in place of the list under the status line;
# - session pins (~/.local/bin/pin): red pin, white count, once there is at least one.
# Claude Code passes the width as $COLUMNS but draws the line narrower (it ellipsizes at
# COLUMNS-2), so pin_margin columns stay spare; raise it if it cuts off.
pin_margin=6
right= right_w=0
todo_dir=$HOME/.cache/claude-todos
if [ -n "$sid" ] && [ -e "$todo_dir/$sid.hidden" ] && [ -s "$todo_dir/$sid.txt" ]; then
  todos=$(grep -v '^[[:space:]]*$' "$todo_dir/$sid.txt" | grep -cv '^[[:space:]]*\[[xX]\]')
  right+=$(printf '\e[33m\U000f1a7d\e[97m %s\e[0m' "$todos")
  right_w=$(( right_w + 2 + ${#todos} ))
fi
pins=$([ -n "$sid" ] && grep -c . "$HOME/.cache/claude-pins/$sid.tsv" 2>/dev/null)
if [ "${pins:-0}" -gt 0 ]; then
  [ -n "$right" ] && right+='  ' && right_w=$(( right_w + 2 ))
  right+=$(printf '\e[31m\U000f0403\e[97m %s\e[0m' "$pins")
  right_w=$(( right_w + 2 + ${#pins} ))
fi
if [ -n "$right" ]; then
  plain=$(sed 's/\x1b\[[0-9;]*m//g' <<<"$line")
  pad=$(( ${COLUMNS:-80} - pin_margin - $(LC_ALL=C.UTF-8 bash -c 'echo ${#1}' _ "$plain") - right_w ))
  printf '%*s%s' "$(( pad > 1 ? pad : 1 ))" '' "$right"
fi

# PR for the current branch, on its own line, as an OSC 8 hyperlink: the PR state icon and bold
# number in a pill colored by review status, then the title in muted lavender (256-color 146).
# Pill colors: dark grey draft; light grey ready, with no human review and no clean bot review yet;
# white dm-review-bot found no issues in the current head (its faux approval: a COMMENTED review
# whose body says "No issues found." of `<sha7>`), no human review yet; yellow a human's review is
# requested; green approved; red changes requested. The bot's own request and reviews never count
# as human. GitHub's APPROVED decision wins over reviews still requested (an extra reviewer doesn't
# un-green it).
# This runs every second, so gh is only called in the background, at most once a minute per branch.
pr_ttl=60
branch=$([ -n "$dir" ] && git -C "$dir" symbolic-ref --short -q HEAD 2>/dev/null)
if [ -n "$branch" ]; then
  # Review worktrees name their local branch after the PR (`pr214-review`), not its head, so find
  # the head: the upstream's name if one is set (origin/task_228_...); else the one remote branch
  # sitting on this commit.
  # With no upstream, rev-parse still echoes the literal '@{upstream}' (exit 128), so clear it on failure.
  upstream=$(git -C "$dir" rev-parse --abbrev-ref -q '@{upstream}' 2>/dev/null) || upstream=
  if [ -n "$upstream" ] && [ "$upstream" != "${upstream#*/}" ]; then
    branch=${upstream#*/}
  elif [ -z "$upstream" ]; then
    at=$(git -C "$dir" for-each-ref --points-at HEAD --format='%(refname:short)' refs/remotes 2>/dev/null | grep -v '/HEAD$')
    [ -n "$at" ] && [ "$(wc -l <<<"$at")" -eq 1 ] && branch=${at#*/}
  fi
  top=$(git -C "$dir" rev-parse --show-toplevel 2>/dev/null)
  cache_dir=${XDG_CACHE_HOME:-$HOME/.cache}/claude-statusline
  cache=$cache_dir/pr-$(printf '%s\n%s' "$top" "$branch" | md5sum | cut -c1-16)
  age=$([ -e "$cache" ] && echo $(( $(date +%s) - $(stat -c %Y "$cache") )))
  # A future mtime (clock change) gives a negative age that would never expire, so refresh then too.
  if [ -z "$age" ] || [ "$age" -ge $pr_ttl ] || [ "$age" -lt 0 ]; then
    mkdir -p "$cache_dir"
    touch "$cache"  # doubles as a lock so the next ticks don't spawn another gh
    ( cd "$top" && gh pr view "$branch" --json number,title,url,state,isDraft,reviewDecision,reviewRequests,latestReviews,headRefOid \
        -q '.headRefOid as $head
            | ([.latestReviews[] | select(.author.login != "dm-review-bot") | .state]) as $r
            | ([.reviewRequests[] | (.login // .slug // .name) | select(. != "dm-review-bot")]) as $req
            | ([.latestReviews[] | select(.author.login == "dm-review-bot") | .body // ""][0] // "") as $bot
            | (($bot | test("No issues found")) and
               ($head | startswith($bot | capture("of `(?<s>[0-9a-f]{7,40})`").s // "-"))) as $botok
            | (if .reviewDecision == "APPROVED" then "approved"
               elif ($req | length) > 0 then "pending"
               elif .reviewDecision == "CHANGES_REQUESTED" or ($r | index("CHANGES_REQUESTED")) then "changes"
               elif ($r | index("APPROVED")) then "approved"
               elif ($r | length) == 0 and $botok then "bot"
               else "none" end) as $review
            | (if .isDraft then "DRAFT" else .state end) as $state
            | [.number, .title, .url, $state, $review] | map(tostring) | join("\u001f")' >"$cache.tmp" 2>/dev/null \
        || : >"$cache.tmp"; mv "$cache.tmp" "$cache" ) </dev/null >/dev/null 2>&1 &
    disown
  fi
  IFS=$'\x1f' read -r num title url state review <"$cache"
  if [ -n "$num" ]; then
    case $state in  # octicons, plus fa-code_merge for merged
      DRAFT)  icon=$'\uf4dd' ;;
      CLOSED) icon=$'\uf4dc' ;;
      MERGED) icon=$'\uf17f' ;;
      *)      icon=$'\uf407' ;;
    esac
    case $state:$review in  # truecolor (kitty theme's hexes) so caps and body resolve to the same shade
      DRAFT:*)    rgb='108;112;134' ;;  # catppuccin overlay0
      *:pending)  rgb='249;226;175' ;;
      *:approved) rgb='166;227;161' ;;
      *:changes)  rgb='243;139;168' ;;
      *:bot)      rgb='255;255;255' ;;
      *)          rgb='186;194;222' ;;  # catppuccin subtext1
    esac
    printf '\n\e]8;;%s\e\\\e[38;2;%sm\ue0b6\e[48;2;%s;38;2;0;0;0;1m%s %s\e[22;49;38;2;%sm\ue0b4\e[38;5;146m %s\e[0m\e]8;;\e\\' \
      "$url" "$rgb" "$rgb" "$icon" "$num" "$rgb" "$title"
  fi
fi

# Session todo list (statusline-todo plugin, ~/.local/bin/todo, alt+t popup): one line per item,
# nested items indented, after everything above; nothing while hidden (see the icon above).
"$HOME/.claude/plugins-local/statusline-todo/statusline-segment.sh" "$sid"
exit 0
