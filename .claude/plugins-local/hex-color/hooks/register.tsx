import type { Register } from 'claude-code'

// {#rrggbb|text} colors text; {#fg/#bg|text} also sets the background. 3- or 6-digit hex.
// {pill #bg|text} (or {pill #fg/#bg|text}, fg default black) draws a powerline pill: rounded caps
// U+E0B6/U+E0B4 in bg around bold text on bg. Models don't reliably emit private-use glyphs, so
// the plugin draws the caps; \uXXXX or \UXXXXXXXX (as bash printf) inside any tag's text
// decodes to that char.
// The renderer's Markdown takes only plain text, so a reply block holding a tag is split by
// line: lines with a tag draw as Text spans (only **bold** kept from their markdown), the rest
// as Markdown. Tags inside ``` fences or `inline code` stay literal.
const HEX = '#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})'
const TAG = new RegExp(`\\{(pill )?(${HEX})(?:/(${HEX}))?\\|([^{}\\n]+)\\}`, 'g')
const CAP_L = '\ue0b6', CAP_R = '\ue0b4'

const unescape = (t: string) =>
  t.replace(/\\U([0-9a-fA-F]{8})|\\u([0-9a-fA-F]{4})/g, (_, a, b) => String.fromCodePoint(parseInt(a ?? b, 16)))
const FENCE = /^\s*(```|~~~)/

type Span = { text: string; color?: string; bg?: string; bold?: boolean; href?: string }

// [label](target), drawn as a Link so a tagged line keeps its links clickable.
const LINK = /(\[[^\]\n]+\]\([^)\s]+\))/
type Piece = { kind: 'md'; text: string } | { kind: 'line'; spans: Span[] } | { kind: 'blank' }

// **bold** within a stretch of text.
function boldSplit(text: string, base: Omit<Span, 'text'>): Span[] {
  return text
    .split(/(\*\*[^*]+\*\*)/)
    .filter(Boolean)
    .map(s => (s.startsWith('**') && s.endsWith('**') && s.length > 4 ? { ...base, text: s.slice(2, -2), bold: true } : { ...base, text: s }))
}

// A line's spans, or null when no tag sits outside inline code.
export function lineSpans(line: string): Span[] | null {
  const spans: Span[] = []
  let tagged = false
  for (const part of line.split(/(`[^`]*`)/)) {
    if (part.startsWith('`') && part.endsWith('`') && part.length > 1) {
      spans.push({ text: part.slice(1, -1), color: 'blueBright' })  // inline code, as the engine's Markdown draws it
      continue
    }
    for (const seg of part.split(LINK)) {
      const l = seg.match(/^\[([^\]\n]+)\]\(([^)\s]+)\)$/)
      if (l) spans.push({ text: l[1]!, href: l[2]! })
      else tagged = tagSpans(seg, spans) || tagged
    }
  }
  return tagged ? spans.filter(s => s.text) : null
}

// Push a stretch of plain text's spans, tags colored; true if it held a tag.
function tagSpans(part: string, spans: Span[]): boolean {
  let tagged = false
  let at = 0
  for (const m of part.matchAll(TAG)) {
    tagged = true
    spans.push(...boldSplit(part.slice(at, m.index), {}))
    const [, pill, c1, c2, body] = m
    if (pill) {
      const bg = c2 ?? c1, fg = c2 ? c1 : '#000000'
      spans.push({ text: CAP_L, color: bg })
      spans.push(...boldSplit(unescape(body!), { color: fg, bg }).map(sp => ({ ...sp, bold: true })))
      spans.push({ text: CAP_R, color: bg })
    } else {
      spans.push(...boldSplit(unescape(body!), { color: c1, bg: c2 }))
    }
    at = m.index! + m[0].length
  }
  spans.push(...boldSplit(part.slice(at), {}))
  return tagged
}

export function pieces(text: string): Piece[] | null {
  const out: Piece[] = []
  let md: string[] = []
  let inFence = false, any = false
  const flush = () => {
    // Blank lines at a chunk's edges would be eaten by Markdown; keep them as blank rows.
    let s = 0, e = md.length
    while (s < e && !md[s]!.trim()) s++
    while (e > s && !md[e - 1]!.trim()) e--
    for (let i = 0; i < s; i++) out.push({ kind: 'blank' })
    if (e > s) out.push({ kind: 'md', text: md.slice(s, e).join('\n') })
    for (let i = e; i < md.length; i++) out.push({ kind: 'blank' })
    md = []
  }
  for (const line of text.split('\n')) {
    if (FENCE.test(line)) inFence = !inFence
    const spans = inFence ? null : lineSpans(line)
    if (!spans) { md.push(line); continue }
    any = true
    flush()
    out.push({ kind: 'line', spans })
  }
  flush()
  return any ? out : null
}

export const register: Register = on => {
  on('ui.render', { component: 'AssistantMessage' }, ($, e, next) => {
    const parts = e.surface === 'terminal' && !e.props.isSummary ? pieces(e.props.text) : null
    if (!parts) return next(e)
    const { Box, Text, Link, Markdown } = $.ui.resolve(e)
    return (
      <Box flexDirection="row" marginTop={1}>
        <Box width={2} flexShrink={0}>
          {e.props.isFirstOfReply ? <Text color="#d97757">●</Text> : <Text> </Text>}
        </Box>
        <Box flexDirection="column" flexGrow={1}>
          {parts.map(p =>
            p.kind === 'md' ? <Markdown text={p.text} />
            : p.kind === 'blank' ? <Box height={1} />
            : (
              <Text>
                {p.spans.map(s => (s.href
                  ? <Link href={s.href} label={s.text} />
                  : <Text color={s.color} backgroundColor={s.bg} bold={s.bold}>{s.text}</Text>))}
              </Text>
            ))}
        </Box>
      </Box>
    )
  })
}
