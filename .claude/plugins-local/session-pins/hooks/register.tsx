import type { EngineInterface as Engine, Register } from 'claude-code'

// A tool over the pin CLI (~/.local/bin/pin, store ~/.cache/claude-pins/<session id>.tsv), so a pin
// change draws in the transcript as one line, 󰐃 pin: <summary>, not a shell call. The CLI does
// the work; this passes the session id, so it needs no tmux pane.

type Action = {
  action: string
  target?: string
  label?: string
  copy?: boolean
  index?: number
  to?: number
  summary?: string
}

const TOOL = 'mcp__session-pins__pin'
const isPinTool = (tool: string) => tool === TOOL || tool === 'pin'
const RED = '#f38ba8' // the kitty theme's red (color1), as the status line's \e[31m pin count

function argv(a: Action): string[] | string {
  switch (a.action) {
    case 'list':
      return ['ls']
    case 'add':
      if (!a.target?.trim()) return 'add needs target: a path, URL, file:///tmux/<pane>, or (with copy: true) a command.'
      return a.copy ? ['add', '--copy', a.target] : ['add', a.target, ...(a.label?.trim() ? [a.label.trim()] : [])]
    case 'remove':
      if (!Number.isInteger(a.index)) return 'remove needs index: the 1-based pin number from list.'
      return ['rm', String(a.index)]
    case 'move':
      if (!Number.isInteger(a.index) || !Number.isInteger(a.to)) return 'move needs index and to (1-based).'
      return ['mv', String(a.index), String(a.to)]
    default:
      return `Unknown action "${a.action}".`
  }
}

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s)

function line(a: Action): string {
  const own = a.summary?.replace(/\s+/g, ' ').trim()
  if (own) return `pin: ${clip(own, 100)}`
  if (a.action === 'add') return `pin · add ${clip(a.target ?? '', 60)}`
  if (a.action === 'remove') return `pin · remove ${a.index}`
  if (a.action === 'move') return `pin · move ${a.index} to ${a.to}`
  return `pin · ${a.action}`
}

async function run($: Engine, a: Action): Promise<{ result: string } | { deny: string }> {
  const args = argv(a)
  if (typeof args === 'string') return { deny: args }
  const home = (await $.env.get('HOME')) ?? ''
  const r = await $.process.run([`${home}/.local/bin/pin`, '--session', await $.session.id(), ...args])
  const out = (r.stdout + r.stderr).trim()
  if (r.exitCode !== 0) return { deny: out || `pin exited ${r.exitCode}` }
  if (a.action === 'move' || !out) {
    const ls = await $.process.run([`${home}/.local/bin/pin`, '--session', await $.session.id(), 'ls'])
    return { result: ls.stdout.trim() || 'No pins.' }
  }
  return { result: out }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.tool.register({
      name: 'pin',
      description:
        "Edit the user's session pins: bookmarks (files, URLs, click-to-copy commands, tmux panes) shown as a red 󰐃 count " +
        'in their status line and in their alt+p popup. "Pin X" means this tool. ' +
        'Actions: list; add (target: a path, absolute or relative to the session\'s directory, a URL with its scheme, ' +
        'or file:///tmux/<session>:<window>.<pane>; optional label; copy: true makes target a command to pin as click-to-copy); ' +
        'remove (index); move (index to position to). Indices are 1-based, as list shows them. Adding a pinned target is a no-op. ' +
        'Always pass summary: the one line the user sees for the call in the transcript (the output is not shown there). ' +
        'Afterwards tell the user in one line what was pinned or unpinned.',
      inputSchema: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['list', 'add', 'remove', 'move'] },
          target: { type: 'string', description: 'add: path, URL (with scheme), file:///tmux/<pane>, or with copy: true the command text.' },
          label: { type: 'string', description: 'add: optional label; without one pin derives one (󰍽 path, 󰆏 command, 󰇧 web).' },
          copy: { type: 'boolean', description: 'add: pin target as a click-to-copy command.' },
          index: { type: 'integer', description: 'remove / move: 1-based pin number.' },
          to: { type: 'integer', description: 'move: 1-based position to move to.' },
          summary: {
            type: 'string',
            description: 'One short line, past tense, saying what this call did in the user\'s terms, e.g. "pinned the lander depth report". Shown in place of the call in the transcript.',
          },
        },
        required: ['action'],
      },
    })
    return next(e)
  })

  on('tool.call', { tool: TOOL }, ($, e) =>
    run($, e as unknown as Action).catch(err => ({ deny: `pin failed: ${err}` })),
  )


  // Transcript: each call is one dim line (󰐃 pin: <summary>) with no result block under it;
  // ctrl+o (isExpanded) and errors draw the engine's full row.
  on('ui.render', { component: 'ToolUse' }, ($, e, next) => {
    const p = e.props
    if (!isPinTool(p.tool) || p.isExpanded || p.isErrored || p.isInterrupted) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    return (
      <Box marginTop={1}>
        <Text color={RED}>{'\u{F0403}'} </Text>
        <Text dimColor>{line(p.input as Action)}{p.isRunning ? ' …' : ''}</Text>
      </Box>
    )
  })
  on('ui.render', { component: 'ToolResult' }, ($, e, next) => {
    const p = e.props
    if (!isPinTool(p.tool) || p.isExpanded || p.isErrored) return next(e)
    const { Box } = $.ui.resolve(e)
    return <Box />
  })
}
