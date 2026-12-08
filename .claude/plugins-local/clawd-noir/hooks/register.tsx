import type { Register } from 'claude-code'

import { toLines, tokenize, supports } from './lexer'
import { PALETTE } from './palette'

export const register: Register = on => {
  on('ui.render', { component: 'CodeBlock' }, ($, e, next) => {
    const { language, source, isClosed } = e.props
    // Let the fence stream normally, and leave unknown languages (diff, bare fences) alone.
    if (!isClosed || !supports(language)) return next(e)

    const { Box, Text } = $.ui.resolve(e)
    const lines = toLines(tokenize(source.replace(/\n$/, ''), language))
    return (
      <Box flexDirection="column">
        {lines.map(spans => (
          <Text color={PALETTE.text}>
            {spans.length === 0
              ? ' '
              : spans.map(t => (
                  <Text color={PALETTE[t.kind]} italic={t.kind === 'comment'}>
                    {t.text}
                  </Text>
                ))}
          </Text>
        ))}
      </Box>
    )
  })
}
