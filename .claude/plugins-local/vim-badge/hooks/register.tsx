import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { TurnEnd } from '../types'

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

// Matches the engine's own formatting: 3s, 1m 4s, 1h 2m 3s.
function formatDuration(ms: number) {
  const total = Math.max(0, Math.round(ms / 1000))
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), sec = total % 60
  return [h && `${h}h`, (h || m) && `${m}m`, `${sec}s`].filter(Boolean).join(' ')
}

// Wall-clock end of each turn, in the omp prompt's time format ("3:04:05 pm", ~/.think.omp.json).
// The line itself carries no timestamp, so turn.complete records one and the line looks it
// up by duration. Lines drawn before this session (a resume) have none and draw without it.
const turnEnds = atom({ plugin: 'vim-badge', key: 'turnEnds' } as const, [] as TurnEnd[])
const MAX_TURN_ENDS = 500

function endOf(ends: TurnEnd[], durationMs: number) {
  const exact = ends.find(t => t.durationMs === durationMs)
  if (exact) return exact.at
  const near = ends
    .filter(t => Math.abs(t.durationMs - durationMs) < 1000)
    .sort((a, b) => Math.abs(a.durationMs - durationMs) - Math.abs(b.durationMs - durationMs))
  return near[0]?.at ?? null
}

export const register: Register = on => {
  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    if (e.agentId) return result
    const r = await $.process.run(['date', '+%-I:%M:%S %P']).catch(() => null)
    const at = r?.exitCode === 0 ? r.stdout.trim() : ''
    if (at) await update($, turnEnds, ends => [...(ends ?? []), { durationMs: e.durationMs, at }].slice(-MAX_TURN_ENDS))
    return result
  })

  // The bullet opening each reply, in Anthropic orange. ● (U+25CF), not ⏺: JetBrainsMono
  // lacks U+23FA, so it falls back to Noto Color Emoji, which ignores the text color. Only the first block of a reply
  // carries it; the rest (and other surfaces) draw as the engine does.
  on('ui.render', { component: 'AssistantMessage' }, ($, e, next) => {
    if (e.surface !== 'terminal' || !e.props.isFirstOfReply) return next(e)
    const { Box, Text, Markdown } = $.ui.resolve(e)
    return (
      <Box flexDirection="row" marginTop={1}>
        <Box width={2} flexShrink={0}>
          <Text color="#d97757">●</Text>
        </Box>
        <Box flexDirection="column" flexGrow={1}>
          <Markdown text={e.props.text} />
        </Box>
      </Box>
    )
  })

  // The end-of-turn line ("✻ Baked for 3s at  10:29:30 am"): Anthropic orange flower (#D97757,
  // as the statusline model name), then the text, nerd-font clock (U+F017) and end time colored
  // as the omp time segment.
  on('ui.render', { component: 'TurnDuration' }, async ($, e) => {
    const at = endOf(await read($, turnEnds), e.props.durationMs)
    const { Box, Text } = $.ui.resolve(e)
    return (
      <Box marginTop={1}>
        <Text color="#d97757">✻ </Text>
        <Text color="#73a7a7">{e.props.word} for {formatDuration(e.props.durationMs)}</Text>
        {at ? <Text color="#73a7a7"> at </Text> : null}
        {at ? <Text color="#00ffff">{'\uf017'} {at}</Text> : null}
      </Box>
    )
  })

  on('ui.render', { component: 'PromptHint' }, async ($, e, next) => {
    const m = e.props.hint.match(LABEL)
    const mode = m ? m[1] : 'NORMAL'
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
