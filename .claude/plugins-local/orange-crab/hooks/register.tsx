import type { Register } from 'claude-code'

// Anthropic orange. Under the *-ansi themes the stock logo takes its color from the
// terminal palette (catppuccin here), so the header is redrawn with a fixed color.
const ORANGE = '#d77757'

const CRAB = [' ▐▛███▜▌ ', '▝▜█████▛▘', '  ▘▘ ▝▝  ']

export const register: Register = on => {
  on('ui.render', { component: 'Welcome' }, ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    const p = e.props
    const lines = [
      <Text>
        <Text bold>Claude Code</Text> <Text dimColor>v{p.version}</Text>
      </Text>,
      <Text dimColor>
        {p.model}
        {p.plan ? ` · ${p.plan}` : ''}
        {p.agent ? ` · ${p.agent}` : ''}
      </Text>,
      <Text dimColor>{p.cwd}</Text>,
    ]
    return (
      <Box flexDirection="row" gap={2}>
        <Box flexDirection="column">
          {CRAB.map(row => (
            <Text color={ORANGE}>{row}</Text>
          ))}
        </Box>
        <Box flexDirection="column">{lines}</Box>
      </Box>
    )
  })
}
