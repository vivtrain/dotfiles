# Preferences
alias vim='nvim'
alias nv='nvim'
alias view='nvim -R'
alias vb='vim ~/.bashrc'
alias sb='source ~/.bashrc'
alias vba='vim ~/.bash_aliases'
alias vc='vim ~/.vimrc'
alias tc='vim ~/.tmux.conf'
alias st='tmux source-file ~/.tmux.conf'
alias nvssh='nvim ~/.ssh/config'


# File system/shell navigation
alias ll='ls -lhXv'
alias la='ls -A'
alias lla='ll -A'
alias l='ll'
alias tree='tree -vC -I "venv|.venv|__pycache__|*.pyc|.git|node_modules|.mypy_cache|.pytest_cache"'
alias treeg='tree --gitignore'

# lts [-n N] [dir...]: `l`, newest mtime first, top N (default 10), colors kept
lts() {
  local n=10
  if [[ $1 == -n ]]; then n=$2; shift 2; fi
  command ls -lht --color=always "$@" | tail -n +2 | head -n "$n"
}

alias ppd='popd'
alias pd=pushd $1
alias bd='cd -'
alias ..='cd ..'

alias c='clear'
alias x='exit'

alias mkdir='mkdir -m u=rwx,g=r,o=r'

alias please='sudo'


# # Shortcuts
alias tm='tmux new-session -A -s tmux'
alias mk='make'
alias km='make'
alias mkr='make && echo "" && ./run'
alias mrk=mkr
alias krm=mkr
alias rmk=mkr
alias mkc='make clean'
alias vs='vim -S'
alias nvs='nvim -S'
alias omp='oh-my-posh'
alias open='xdg-open'
alias cld='claude'
alias teams='teams-for-linux'
alias outlook='(google-chrome --profile-directory="Profile 2" --app-id=eoficlgicibekocmfdomjbfnjmehnhcd &>/dev/null &)'
alias powerpoint='(google-chrome --profile-directory="Profile 2" --app-id=jimecdbnpjejallggikbmbppgahfmedd &>/dev/null &)'
# markdown viewer
function md {
    if [[ -z "$1" ]]; then
        echo "Usage: md <file.md>"
        return 1
    fi

    if [[ ! -f "$1" ]]; then
        echo "Error: File '$1' not found"
        return 1
    fi

    (retext-vim --preview "`realpath $1`" &>/dev/null &) 2>/dev/null
}
# basename of a file
function bn {
  if [ $# -eq 1 ]; then
    basename `realpath $1`
  elif [ $# -eq 0 ]; then
    basename `realpath .`
  fi
}
# mount an orin as a file system over ssh
function sfs {
  if [ -z "$1" ]; then
    echo "USAGE: $0 TARGET"
    return
  fi
  umount ~/orin/ 2>/dev/null
  sshfs "$1":/ ~/orin/
}
# today's date, easy for logs and lex sort
alias today='date +%Y%m%d'
alias ts='tailscale'
# like ~/.bashrc's `alert`, but critical urgency so it shows through Do Not Disturb (stays until dismissed)
alias alertc='notify-send --urgency=critical -i "$([ $? = 0 ] && echo terminal || echo error)" "$(history|tail -n1|sed -e '\''s/^\s*[0-9]\+\s*//;s/[;&|]\s*alertc$//'\'')"'


# # Python
alias py='python'
alias py3='python3'
alias prettyjson='python -m json.tool'
alias mkvenv='python -m venv venv'


# # Git
alias gs='git status'
alias gl='git log --graph'
alias gt='git log --graph --all --oneline --decorate --topo-order'
alias ga='git add'
alias gap='git add --patch'
alias gc='git commit'
alias gcm='git commit -m'
alias gca='git commit --amend'
alias gcan='git commit --amend --no-edit'
gcf() { git commit --fixup="$1"; }
alias gp='git push'
alias gd='git diff'
alias gds='git diff --staged'
alias gf='git fetch origin --prune'
alias gfa='git fetch --all --prune'
alias gr='cd $(git rev-parse --show-toplevel)'
alias grd='git rev-parse --show-toplevel'
alias gsw='git switch'
gg() {
  git-graph --style round --model minimal --color always "$@" 2>/dev/null \
    | GGW_COLS="$(tput cols)" python3 ~/.local/scripts/ggwrap.py \
    | less -RS --shift 8
}

# tab-completion for `git rmb` (~/.local/scripts/git-rmb.sh): delete branches locally
# + on their upstream. git's completion calls _git_<subcommand> if it exists.
# Completes at every position (rmb takes many branches), skipping ones already typed.
_git_rmb() {
  local def excl i
  def=$(git symbolic-ref --quiet --short refs/remotes/origin/HEAD 2>/dev/null)
  def="${def#origin/}"
  excl="HEAD main master $def"
  for ((i = 2; i < cword; i++)); do excl+=" ${words[i]}"; done
  __gitcomp_nl "$( { git for-each-ref --format='%(refname:strip=2)' refs/heads
                     git for-each-ref --format='%(refname:strip=3)' refs/remotes
                   } | sort -u | grep -vxF "$(printf '%s\n' $excl)" )"
}


# # Colors and highlights
export    NORMAL_COLOR='\e[0m'
export           BLACK='\e[30m'
export             RED='\e[31m'
export           GREEN='\e[32m'
export          YELLOW='\e[33m'
export            BLUE='\e[34m'
export          PURPLE='\e[35m'
export            CYAN='\e[36m'
export      LIGHT_GRAY='\e[37m'
export            GRAY='\e[90m'
export       LIGHT_RED='\e[91m'
export     LIGHT_GREEN='\e[92m'
export    LIGHT_YELLOW='\e[93m'
export      LIGHT_BLUE='\e[94m'
export    LIGHT_PURPLE='\e[95m'
export      LIGHT_CYAN='\e[96m'
export           WHITE='\e[97m'
export        BG_BLACK='\e[97;40m'
export          BG_RED='\e[30;41m'
export        BG_GREEN='\e[30;42m'
export       BG_YELLOW='\e[30;43m'
export         BG_BLUE='\e[97;44m'
export       BG_PURPLE='\e[30;45m'
export         BG_CYAN='\e[30;46m'
export   BG_LIGHT_GRAY='\e[30;47m'
export         BG_GRAY='\e[30;100m'
export    BG_LIGHT_RED='\e[30;101m'
export  BG_LIGHT_GREEN='\e[30;102m'
export BG_LIGHT_YELLOW='\e[30;103m'
export   BG_LIGHT_BLUE='\e[30;104m'
export BG_LIGHT_PURPLE='\e[30;105m'
export   BG_LIGHT_CYAN='\e[30;106m'
export        BG_WHITE='\e[30;107m'
# Note on modes ################
# normal:    \e[0;${COLOR_CODE}m
# bold:      \e[1;${COLOR_CODE}m
# faint:     \e[2;${COLOR_CODE}m
# italics:   \e[3;${COLOR_CODE}m
# underline: \e[4;${COLOR_CODE}m

function color {
  echo -ne $1
  ${@:2}
  echo -ne $NO_COLOR
}

# Davis Mechatronics logs
dml() {
  local pattern="${1:-}"
  local logdir="/opt/dm/logs"
  if [[ -z "$pattern" ]]; then
      echo "Usage: dml <pattern>"
      echo "Example: dml vision"
      return 1
  fi
  local logfile=$(ls -1 "$logdir"/*"$pattern"* 2>/dev/null | sort | tail -1)
  if [[ -z "$logfile" ]]; then
      echo "No log file matching '$pattern' found in $logdir"
      return 1
  fi
  less +G "$logfile"
}

# Dictionary: `define` = fuzzy-pick a word with live definition; `define <word>` = look it up,
# falling back to near-miss suggestions. Needs dict + dictd (+ dict-gcide, dict-wn).
define() {
  if [[ -n "$1" ]]; then
    local out
    if out=$(dict "$*" 2>/dev/null); then
      less -FX <<< "$out"
    else
      echo "No match for '$*'. Did you mean:"
      dict -m -s lev "$*" 2>/dev/null || echo "  (nothing close)"
    fi
  else
    # List gets 29 cols (longest word is 23 + fzf's pointer); preview starts at col 30
    local cols=${COLUMNS:-$(tput cols)}
    fzf < /usr/share/dict/words --preview 'dict {} 2>/dev/null' \
      --preview-window="right,$(( cols - 29 )),wrap"
  fi
}

# Calculator: `= 2 * 3`, `= 5.125 in to mm`, `= {tomorrow 9am} - now to h`; bare `=` opens interactive qalc.
# Reads the raw command line from history so * and ? are never globbed and no quotes are needed.
# Parentheses still need quotes (`= '(3+4)*2'`): bash rejects them before `=` even runs.
=() {
  local expr
  expr=$(HISTTIMEFORMAT= history 1 | sed -E 's/^ *[0-9]+\*? *//')
  if [[ $expr == =* && $expr != *[\|\;\&\'\"]* ]]; then
    expr=${expr#=}
  else
    expr="$*"   # quoted by hand, part of a pipeline/list, or not run straight from the prompt
  fi
  if [[ -z ${expr// } ]]; then qalc; return; fi
  # Fuzzy dates in braces go through GNU date: `= {tomorrow 9am} - {5pm today} to h`.
  # A lone {date} just prints it (qalc reads a bare quoted datetime as arithmetic).
  if [[ $expr =~ ^[[:space:]]*\{([^}]*)\}[[:space:]]*$ ]]; then date -d "${BASH_REMATCH[1]}"; return; fi
  local d
  while [[ $expr =~ \{([^}]*)\} ]]; do
    d=$(date -d "${BASH_REMATCH[1]}" +%Y-%m-%dT%H:%M:%S) || return 1
    expr=${expr/"${BASH_REMATCH[0]}"/\"$d\"}
  done
  qalc -t "$expr"
}

# fan [0-7|auto|full|disengaged]: set the ThinkPad fan level (thinkpad_acpi fan_control=1).
# No arg prints status. full = full-speed; disengaged = unregulated max, use with care.
fan() {
  local f=/proc/acpi/ibm/fan
  if [[ -n $1 ]]; then
    local lvl=$1
    [[ $lvl == full || $lvl == max ]] && lvl=full-speed
    if [[ ! $lvl =~ ^([0-7]|auto|full-speed|disengaged)$ ]]; then
      echo "usage: fan [0-7|auto|full|disengaged]" >&2; return 1
    fi
    echo "level $lvl" | sudo tee "$f" >/dev/null || return
    sleep 0.3
  fi
  # level is 0-7 (or auto/full-speed/disengaged); pwm1 is the same duty on a 0-255 scale.
  local h level pwm rpm=()
  for h in /sys/class/hwmon/hwmon*; do [[ $(<"$h/name") == thinkpad ]] && break; done
  level=$(awk '/^level:/ {print $2}' "$f")
  pwm=$(<"$h/pwm1")
  for f in "$h"/fan*_input; do rpm+=("$(<"$f")"); done
  [[ $level =~ ^[0-7]$ ]] && level+=/7
  printf 'level %s  (%d%% duty, pwm %d/255)\n' "$level" $(( (pwm * 100 + 127) / 255 )) "$pwm"
  printf 'fans  %s rpm\n' "${rpm[*]}" | sed 's/ \([0-9]\)/, \1/2g'
}

# svi() {
#   set -o vi
#   export EDITOR=vim
# }
#
# alias start-master='sudo systemctl start master-monitor'
# alias stop-master='sudo systemctl stop master-monitor'
# alias enable-master='sudo systemctl enable master-monitor'
# alias disable-master='sudo systemctl disable master-monitor'
# alias restart-master='sudo systemctl restart master-monitor'
# alias status-master='sudo systemctl status master-monitor'
# alias restart-zed='sudo systemctl restart zed_x_daemon'
#
# >>> robocore blender >>>
export BLENDER="/home/vivtrain/.local/opt/blender-5.2.3-linux-x64/blender"
# <<< robocore blender <<<
