import type { EngineInterface, Register } from 'claude-code'

// Claude Code only labels INSERT and VISUAL in the hint line; NORMAL has no label,
// so a hint without one is read as NORMAL.
const LABEL = /-- (INSERT|VISUAL(?: LINE| BLOCK)?) --\s*/

// The permission-mode pill's "(shift+tab to cycle)" reminder, and the separator after it.
const CYCLE_HINT = /\(shift\+tab to cycle\)(\s*·\s*)?/

// Pinned 256-color indexes: what tmux sessions drew before CLAUDE_CODE_TMUX_TRUECOLOR, when
// Claude Code quantized its theme blue/green and the omp branch pink (#ff4499) to 256 colors.
// Truecolor renders the theme colors more saturated, so the old indexes are kept deliberately.
// NORMAL 68 (#5f87d7), INSERT 72 (#5faf87), VISUAL 205 (#ff5faf).
const COLORS: Record<string, string> = { NORMAL: 'ansi256(68)', INSERT: 'ansi256(72)' }
const colorFor = (mode: string) => COLORS[mode] ?? (mode.startsWith('VISUAL') ? 'ansi256(205)' : 'white')

// Steady block for NORMAL/VISUAL, steady bar for INSERT, as tmux cursor-style values.
const cursorFor = (mode: string) => (mode === 'INSERT' ? 'bar' : 'block')

// Claude Code 2.1.334+ refuses $.fs.write to its own tty ("it names this process"), so the
// DECSCUSR write can't go out. Every session runs in tmux instead, so set the pane's
// cursor-style option, which tmux applies while the pane's app hasn't picked a shape itself.
const SET_STYLE = '[ -n "$TMUX_PANE" ] && exec tmux set -p -t "$TMUX_PANE" cursor-style "$1"'

let lastMode = ''

// lastMode only records a set that landed, so a failure retries on the next mode change.
async function setCursor($: EngineInterface, mode: string) {
  if (mode === lastMode) return
  lastMode = mode
  const ok = await $.process
    .run(['sh', '-c', SET_STYLE, 'sh', cursorFor(mode)])
    .then(r => r.exitCode === 0, () => false)
  if (!ok && lastMode === mode) lastMode = ''
}

export const register: Register = on => {
  on('ui.render', { component: 'PromptHint' }, async ($, e, next) => {
    const m = e.props.hint.match(LABEL)
    const mode = m?.[1] ?? 'NORMAL'
    const rest = (m ? e.props.hint.replace(m[0], '') : e.props.hint).replace(CYCLE_HINT, '').trim()
    await setCursor($, mode)

    const color = colorFor(mode)
    const { Box, Text } = $.ui.resolve(e)
    return (
      <Box>
        <Text color={color}>{'\ue0b6'}</Text>
        <Text color="black" backgroundColor={color} bold>{mode}</Text>
        <Text color={color}>{'\ue0b4'}</Text>
        {rest ? <Text dimColor> {rest}</Text> : null}
      </Box>
    )
  })
}
