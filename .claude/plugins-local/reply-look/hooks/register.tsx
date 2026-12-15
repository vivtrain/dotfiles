import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { TurnEnd } from '../types'

// reply-look owns how a reply draws in the terminal. It is the one mod that redraws
// AssistantMessage: two mods each replacing that row can't both win, so the color tags and the
// orange bullet live together here. Closed fences go back down the chain to the engine, whose
// drawing alone raises the CodeBlock hooks (clawd-noir); the Markdown element would highlight
// them itself.

// {#rrggbb|text} colors text; {#fg/#bg|text} also sets the background. 3- or 6-digit hex.
// {pill #bg|text} (or {pill #fg/#bg|text}, fg default black) draws a powerline pill: rounded caps
// U+E0B6/U+E0B4 in bg around bold text on bg. Models don't reliably emit private-use glyphs, so
// the plugin draws the caps; \uXXXX or \UXXXXXXXX (as bash printf) inside any tag's text
// decodes to that char.
// The renderer's Markdown takes only plain text, so a reply block holding a tag is split by
// line: lines with a tag draw as Text spans (only **bold** kept from their markdown, and it may
// span tags), the rest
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
type Piece =
  | { kind: 'md'; text: string }
  | { kind: 'line'; spans: Span[] }
  | { kind: 'blank' }
  | { kind: 'code'; language: string; source: string; raw: string }

// **bold** state for one line. A ** flips it, so bold opened before a tag carries into and past
// it; `left` counts the line's markers still to come, so an unpaired last ** stays literal.
type Bold = { on: boolean; left: number }
const MARK = /(\*\*)/

function boldSplit(text: string, base: Omit<Span, 'text'>, st: Bold): Span[] {
  const out: Span[] = []
  for (const s of text.split(MARK)) {
    if (s === '**') {
      st.left--
      if (st.on || st.left > 0) { st.on = !st.on; continue }
    }
    if (s) out.push({ ...base, text: s, ...(st.on && { bold: true }) })
  }
  return out
}

// A line's spans, or null when no tag sits outside inline code.
export function lineSpans(line: string): Span[] | null {
  const spans: Span[] = []
  let tagged = false
  const parts = line.split(/(`[^`]*`)/)
  const isCode = (p: string) => p.startsWith('`') && p.endsWith('`') && p.length > 1
  const st: Bold = { on: false, left: 0 }
  for (const part of parts) {
    if (isCode(part)) continue
    for (const seg of part.split(LINK)) if (!LINK.test(seg)) st.left += seg.split(MARK).length >> 1
  }
  for (const part of parts) {
    if (isCode(part)) {
      spans.push({ text: part.slice(1, -1), color: 'blueBright' })  // inline code, as the engine's Markdown draws it
      continue
    }
    for (const seg of part.split(LINK)) {
      const l = seg.match(/^\[([^\]\n]+)\]\(([^)\s]+)\)$/)
      if (l) spans.push({ text: l[1]!, href: l[2]! })
      else tagged = tagSpans(seg, spans, st) || tagged
    }
  }
  return tagged ? spans.filter(s => s.text) : null
}

// Push a stretch of plain text's spans, tags colored; true if it held a tag.
function tagSpans(part: string, spans: Span[], st: Bold): boolean {
  let tagged = false
  let at = 0
  for (const m of part.matchAll(TAG)) {
    tagged = true
    spans.push(...boldSplit(part.slice(at, m.index), {}, st))
    const [, pill, c1, c2, body] = m
    if (pill) {
      const bg = c2 ?? c1, fg = c2 ? c1 : '#000000'
      spans.push({ text: CAP_L, color: bg })
      spans.push(...boldSplit(unescape(body!), { color: fg, bg }, st).map(sp => ({ ...sp, bold: true })))
      spans.push({ text: CAP_R, color: bg })
    } else {
      spans.push(...boldSplit(unescape(body!), { color: c1, bg: c2 }, st))
    }
    at = m.index! + m[0].length
  }
  spans.push(...boldSplit(part.slice(at), {}, st))
  return tagged
}

export function pieces(text: string): { parts: Piece[]; tagged: boolean } {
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
  // A closed fence becomes its own piece, drawn through the CodeBlock chain (so a
  // highlighting mod such as clawd-noir still colors it); the Markdown element would
  // draw it with the stock highlighter.
  let fence: { open: string; language: string; lines: string[] } | null = null
  for (const line of text.split('\n')) {
    if (fence) {
      if (line.trim().startsWith(fence.open)) {
        flush()
        const raw = [fence.lines[0]!, ...fence.lines.slice(1), line].join('\n')
        out.push({ kind: 'code', language: fence.language, source: fence.lines.slice(1).join('\n'), raw })
        fence = null
        inFence = false
      } else fence.lines.push(line)
      continue
    }
    const open = line.match(/^\s{0,3}(```+|~~~+)\s*([^\s`]*)/)
    if (open && !inFence) {
      fence = { open: open[1]!, language: (open[2] ?? '').toLowerCase(), lines: [line] }
      inFence = true
      continue
    }
    const spans = inFence ? null : lineSpans(line)
    if (!spans) { md.push(line); continue }
    any = true
    flush()
    out.push({ kind: 'line', spans })
  }
  if (fence) md.push(...fence.lines) // still streaming: leave it to Markdown
  flush()
  return { parts: out, tagged: any }
}

const ORANGE = '#d97757' // Anthropic orange, as the statusline model name

// Wall-clock end of each turn, in the omp prompt's time format ("3:04:05 pm", ~/.think.omp.json).
// The end-of-turn line carries no timestamp, so turn.complete records one and the line looks it
// up by duration. Lines drawn before this session (a resume) have none and draw without it.
const turnEnds = atom({ plugin: 'reply-look', key: 'turnEnds' } as const, [] as TurnEnd[])
const MAX_TURN_ENDS = 500

function endOf(ends: TurnEnd[], durationMs: number) {
  const exact = ends.find(t => t.durationMs === durationMs)
  if (exact) return exact.at
  const near = ends
    .filter(t => Math.abs(t.durationMs - durationMs) < 1000)
    .sort((a, b) => Math.abs(a.durationMs - durationMs) - Math.abs(b.durationMs - durationMs))
  return near[0]?.at ?? null
}

// Matches the engine's own formatting: 3s, 1m 4s, 1h 2m 3s.
function formatDuration(ms: number) {
  const total = Math.max(0, Math.round(ms / 1000))
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), sec = total % 60
  return [h && `${h}h`, (h || m) && `${m}m`, `${sec}s`].filter(Boolean).join(' ')
}

type Code = Extract<Piece, { kind: 'code' }>
type Group = { code: Code } | { rows: Exclude<Piece, { kind: 'code' }>[] }

export const register: Register = on => {
  // A reply block. Drawn here when it holds a tag, or opens a reply (for the orange bullet:
  // ● U+25CF, not ⏺, which JetBrainsMono lacks and Noto Color Emoji draws uncolored).
  // Anything else, and other surfaces, draw as the engine does.
  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    if (e.surface !== 'terminal' || e.props.isSummary) return next(e)
    const { parts, tagged } = pieces(e.props.text)
    const first = e.props.isFirstOfReply
    if (!tagged && !first) return next(e)

    // Consecutive non-code pieces share one gutter block; each closed fence is its own group.
    const groups: Group[] = []
    for (const p of parts) {
      const last = groups[groups.length - 1]
      if (p.kind === 'code') groups.push({ code: p })
      else if (last && 'rows' in last) last.rows.push(p)
      else groups.push({ rows: [p] })
    }
    // Nothing of ours to draw: the engine's own row (a reply that is all one fence).
    if (groups.length === 1 && 'code' in groups[0]!) return next(e)

    const { Box, Text, Link, Markdown } = $.ui.resolve(e)
    const drawn = await Promise.all(
      groups.map(async (g, k) => {
        // A reply opening with a fence keeps the engine's own bullet on it.
        if ('code' in g) return next({ ...e, props: { ...e.props, text: g.code.raw, isFirstOfReply: first && k === 0 } })
        return (
          <Box flexDirection="row" marginTop={1}>
            <Box width={2} flexShrink={0}>
              {first && k === 0 ? <Text color={ORANGE}>●</Text> : <Text> </Text>}
            </Box>
            <Box flexDirection="column" flexGrow={1}>
              {g.rows.map(p =>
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
      }),
    )
    return drawn.length === 1 ? drawn[0]! : <Box flexDirection="column">{drawn}</Box>
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    if (e.agentId) return result
    const r = await $.process.run(['date', '+%-I:%M:%S %P']).catch(() => null)
    const at = r?.exitCode === 0 ? r.stdout.trim() : ''
    if (at) await update($, turnEnds, ends => [...(ends ?? []), { durationMs: e.durationMs, at }].slice(-MAX_TURN_ENDS))
    return result
  })

  // The end-of-turn line ("✻ Baked for 3s at  10:29:30 am"): orange flower, then the text,
  // nerd-font clock (U+F017) and end time colored as the omp time segment.
  on('ui.render', { component: 'TurnDuration' }, async ($, e) => {
    const at = endOf(await read($, turnEnds), e.props.durationMs)
    const { Box, Text } = $.ui.resolve(e)
    return (
      <Box marginTop={1}>
        <Text color={ORANGE}>✻ </Text>
        <Text color="#73a7a7">{e.props.word} for {formatDuration(e.props.durationMs)}</Text>
        {at ? <Text color="#73a7a7"> at </Text> : null}
        {at ? <Text color="#00ffff">{'\uf017'} {at}</Text> : null}
      </Box>
    )
  })
}
