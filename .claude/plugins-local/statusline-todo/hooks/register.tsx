import type { EngineInterface as Engine, Register } from 'claude-code'

// Per-session todo list kept in ~/.cache/claude-todos/<session id>.txt, one item per line, two
// spaces of indent per nesting level, `[s]+ text` when folded:
//   [ ] open      󰄱
//   [x] done      󰄵 green
//   [!] failed    󰅘 red   (blocked, rejected, didn't work)
//   [~] partial   󰛲 yellow (in progress, waiting, half done)
// The plugin only edits the file. statusline-segment.sh (next to this folder) draws it, called
// from ~/.claude/statusline.sh, so it appends to whatever else the status line prints.
// ~/.local/scripts/todo.py (CLI and alt+t popup) reads and writes the same format: keep the two in step.

type State = ' ' | 'x' | '!' | '~'
// depth: nesting level, two spaces of indent each in the file. folded: `[s]+ text` in the file;
// the status line and popup leave a folded item's children out.
type Item = { state: State; text: string; depth: number; folded: boolean }

const GLYPH: Record<State, string> = { ' ': '󰄱', x: '󰄵', '!': '󰅘', '~': '󰛲' }
// action -> state it sets
const MARK: Record<string, State> = { done: 'x', fail: '!', wip: '~', undo: ' ' }

const VERBS = ['add', 'edit', 'move', 'mv', 'done', 'fail', 'wip', 'undo', 'rm', 'remove', 'clear', 'list',
  'indent', 'outdent', 'fold', 'unfold', 'hide', 'show'] as const

async function todoPath($: Engine) {
  const home = (await $.env.get('HOME')) ?? ''
  const dir = (await $.env.get('XDG_CACHE_HOME')) || `${home}/.cache`
  return `${dir}/claude-todos/${await $.session.id()}.txt`
}
// Present while the list is hidden from the status line (an icon and count show instead).
const hiddenPath = (path: string) => path.replace(/\.txt$/, '.hidden')

function parse(text: string): Item[] {
  const items = text
    .split('\n')
    .filter(line => line.trim())
    .map(raw => {
      const ws = raw.match(/^[ \t]*/)![0]
      const depth = Math.floor((ws.replace(/\t/g, '  ').length) / 2)
      const line = raw.trim()
      const m = line.match(/^\[([ xX!~]?)\](\+(?=\s|$))?\s*(.*)$/)
      const c = (m?.[1] ?? ' ').toLowerCase() || ' '
      return m
        ? { state: c as State, text: m[3] ?? '', depth, folded: !!m[2] }
        : { state: ' ' as State, text: line, depth, folded: false }
    })
  return normalize(items)
}

// Each item at most one level below the one above it; only items with children folded.
function normalize(items: Item[]): Item[] {
  let prev = -1
  const out = items.map(i => {
    const depth = Math.min(Math.max(i.depth, 0), prev + 1)
    prev = depth
    return { ...i, depth }
  })
  return out.map((i, n) => ({ ...i, folded: i.folded && hasChildren(out, n) }))
}

const serialize = (items: Item[]) =>
  normalize(items).map(i => `${'  '.repeat(i.depth)}[${i.state}]${i.folded ? '+' : ''} ${i.text}`).join('\n') +
  (items.length ? '\n' : '')

// ---- tree: the list stays flat; an item's subtree is it plus the items right after it that sit deeper.
function end(items: Item[], i: number) {
  let j = i + 1
  while (j < items.length && items[j]!.depth > items[i]!.depth) j++
  return j
}
const hasChildren = (items: Item[], i: number) => i + 1 < items.length && items[i + 1]!.depth > items[i]!.depth
function parentOf(items: Item[], i: number) {
  for (let j = i - 1; j >= 0; j--) if (items[j]!.depth < items[i]!.depth) return j
  return -1
}
function tally(items: Item[], i: number) {
  const sub = items.slice(i + 1, end(items, i))
  return { done: sub.filter(x => x.state === 'x').length, total: sub.length }
}
// 0-based indices less any inside another one's subtree, ascending.
function roots(items: Item[], idx: number[]) {
  const out: number[] = []
  for (const i of [...new Set(idx)].sort((a, b) => a - b))
    if (!out.length || i >= end(items, out[out.length - 1]!)) out.push(i)
  return out
}
function withSubtrees(items: Item[], idx: number[]) {
  const s = new Set<number>()
  for (const i of idx) for (let j = i; j < end(items, i); j++) s.add(j)
  return [...s].sort((a, b) => a - b)
}
function place(items: Item[], at: number, blk: Item[], depth: number) {
  const shift = blk.length ? depth - blk[0]!.depth : 0
  return [...items.slice(0, at), ...blk.map(i => ({ ...i, depth: Math.max(i.depth + shift, 0) })), ...items.slice(at)]
}

async function load($: Engine) {
  const path = await todoPath($)
  const text = await $.fs.read(path).catch(() => '')
  return { path, items: parse(typeof text === 'string' ? text : '') }
}

function render(items: Item[], hidden = false) {
  if (!items.length) return 'Todo list is empty.' + (hidden ? ' (Hidden from the status line.)' : '')
  const lines = items.map((i, n) => {
    let fold = ''
    if (i.folded) {
      const { done, total } = tally(items, n)
      fold = ` [folded: ${done}/${total} done]`
    }
    return `${'   '.repeat(i.depth)}${n + 1}. ${GLYPH[i.state]} ${i.text}${fold}`
  })
  return (hidden ? '(Hidden from the status line: only an icon and count show.)\n' : '') + lines.join('\n')
}

// 1-based indices; out-of-range ones are reported, not fatal. ok comes back 0-based.
function pick(items: Item[], indices: number[]) {
  const good = [...new Set(indices)].filter(n => Number.isInteger(n) && n >= 1 && n <= items.length)
  const bad = indices.filter(n => !good.includes(n))
  return { ok: good.map(n => n - 1), bad }
}

type Action = { action: string; items?: string[]; indices?: number[]; to?: number; under?: number; all?: boolean; summary?: string }

// 1-based insert position -> 0-based, clamped; anything not a number appends.
const slot = (to: number | undefined, len: number) =>
  Number.isInteger(to) ? Math.min(Math.max(to! - 1, 0), len) : len

async function apply($: Engine, a: Action): Promise<{ text: string; isError?: boolean }> {
  const { path, items } = await load($)
  const hidden = async () => (await $.fs.read(hiddenPath(path)).then(() => true, () => false))
  let note = ''
  let next = items
  const under = a.under === undefined ? undefined : pick(items, [a.under])
  if (under && under.bad.length) return { text: `No such item: ${a.under}.\n${render(items)}`, isError: true }

  switch (a.action) {
    case 'list':
      return { text: render(items, await hidden()) }
    case 'hide':
    case 'show':
      if (a.action === 'hide') await $.fs.write(hiddenPath(path), '')
      else await $.fs.remove(hiddenPath(path)).catch(() => {})
      return { text: a.action === 'hide' ? 'Hidden from the status line (an icon and count stay).' : 'Shown in the status line.' }
    case 'add': {
      const add = (a.items ?? []).map(s => s.trim()).filter(Boolean)
      if (!add.length) return { text: 'Nothing to add.', isError: true }
      let at: number, depth: number
      if (under) {
        const u = under.ok[0]!
        ;[at, depth] = [end(items, u), items[u]!.depth + 1]
      } else {
        at = slot(a.to, items.length)
        depth = at < items.length ? items[at]!.depth : 0
      }
      next = [...items.slice(0, at), ...add.map(text => ({ state: ' ' as State, text, depth, folded: false })), ...items.slice(at)]
      break
    }
    case 'edit': {
      // indices[k] gets items[k] as its new text; state and position stay.
      const idx = a.indices ?? []
      const texts = (a.items ?? []).map(s => s.trim())
      if (!idx.length || idx.length !== texts.length || texts.some(t => !t))
        return { text: 'edit takes indices and items of the same length, one new text per index.', isError: true }
      const { bad } = pick(items, idx)
      if (bad.length) return { text: `No such item: ${bad.join(', ')}.\n${render(items)}`, isError: true }
      next = items.map((i, n) => {
        const k = idx.lastIndexOf(n + 1)
        return k < 0 ? i : { ...i, text: texts[k]! }
      })
      break
    }
    case 'mv':
    case 'move': {
      // The picked items with their children, in list order, go to position `to` of the result
      // (as siblings of what is there), or become the last children of item `under`.
      const { ok, bad } = pick(items, a.indices ?? [])
      if (!ok.length || (!Number.isInteger(a.to) && !under))
        return { text: `move takes indices and to (1-based position) or under (new parent).${bad.length ? ` No such item: ${bad.join(', ')}.` : ''}\n${render(items)}`, isError: true }
      if (bad.length) note = `Skipped out-of-range: ${bad.join(', ')}\n`
      const moving = withSubtrees(items, ok)
      if (under && moving.includes(under.ok[0]!))
        return { text: `Can't move an item under itself or its own children.\n${render(items)}`, isError: true }
      const blk = moving.map(n => items[n]!)
      const rest = items.filter((_, n) => !moving.includes(n))
      let at: number, depth: number
      if (under) {
        const u = under.ok[0]! - moving.filter(m => m < under.ok[0]!).length
        ;[at, depth] = [end(rest, u), rest[u]!.depth + 1]
      } else {
        at = slot(a.to, rest.length)
        depth = at < rest.length ? rest[at]!.depth : 0
      }
      next = place(rest, at, blk, depth)
      break
    }
    case 'indent':
    case 'outdent': {
      // One level deeper / shallower, children along. An item can sit at most one level below
      // the item above it. Indenting unfolds the new parent so the item stays in view.
      const { ok, bad } = pick(items, a.indices ?? [])
      if (!ok.length) return { text: `No such item${bad.length ? `: ${bad.join(', ')}` : ''}.\n${render(items)}`, isError: true }
      const delta = a.action === 'indent' ? 1 : -1
      next = items.map(i => ({ ...i }))
      const skipped: number[] = []
      for (const i of roots(next, ok)) {
        const d = next[i]!.depth
        if (delta > 0 ? i === 0 || d > next[i - 1]!.depth : d === 0) { skipped.push(i + 1); continue }
        for (let j = i, e = end(next, i); j < e; j++) next[j]!.depth += delta  // end before the shift
        if (delta > 0) next[parentOf(next, i)]!.folded = false
      }
      if (bad.length || skipped.length)
        note = `Skipped ${[...bad, ...skipped].join(', ')}: ${delta > 0 ? 'no item above to nest under at that level' : 'already at the top level'} or out of range\n`
      break
    }
    case 'fold':
    case 'unfold': {
      const { ok, bad } = pick(items, a.indices ?? [])
      if (!ok.length) return { text: `No such item${bad.length ? `: ${bad.join(', ')}` : ''}.\n${render(items)}`, isError: true }
      const leaves = ok.filter(n => !hasChildren(items, n)).map(n => n + 1)
      if (bad.length || leaves.length) note = `Skipped ${[...bad, ...leaves].join(', ')}: no children or out of range\n`
      next = items.map((i, n) => (ok.includes(n) && hasChildren(items, n) ? { ...i, folded: a.action === 'fold' } : i))
      break
    }
    case 'done':
    case 'fail':
    case 'wip':
    case 'undo':
    case 'rm':
    case 'remove': {
      const { ok, bad } = pick(items, a.indices ?? [])
      if (!ok.length) return { text: `No such item${bad.length ? `: ${bad.join(', ')}` : ''}.\n${render(items)}`, isError: true }
      if (bad.length) note = `Skipped out-of-range: ${bad.join(', ')}\n`
      if (a.action in MARK) {
        // done checks off the item's children too; the other states touch only the item.
        const hit = a.action === 'done' ? withSubtrees(items, ok) : ok
        next = items.map((i, n) => (hit.includes(n) ? { ...i, state: MARK[a.action]! } : i))
      } else {
        const drop = withSubtrees(items, ok)
        next = items.filter((_, n) => !drop.includes(n))
      }
      break
    }
    case 'clear':
      if (a.all) next = []
      else {
        // Drop checked items whose whole subtree is checked.
        next = []
        for (let i = 0; i < items.length; ) {
          const e = end(items, i)
          if (items.slice(i, e).every(x => x.state === 'x')) i = e
          else next.push(items[i++]!)
        }
      }
      break
    default:
      return { text: `Unknown action "${a.action}".`, isError: true }
  }

  await $.fs.write(path, serialize(next))
  return { text: note + render(parse(serialize(next)), await hidden()) }
}

const isTodoTool = (tool: string) => tool === 'mcp__statusline-todo__todo' || tool === 'todo'

// The transcript line: Claude's own summary when it gave one, else the action and its targets.
function line(a: Action): string {
  const own = a.summary?.replace(/\s+/g, ' ').trim()
  return own ? `todo: ${clip(own, 100)}` : `todo · ${summarize(a)}`
}

// The action and what it acted on.
function summarize(a: Action): string {
  const nums = (a.indices ?? []).join(', ')
  const texts = (a.items ?? []).map(t => t.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1'))
  const quoted = texts.length === 1 ? `"${clip(texts[0]!, 50)}"` : `${texts.length} items`
  switch (a.action) {
    case 'add':
      return `add ${quoted}${a.under !== undefined ? ` under ${a.under}` : a.to !== undefined ? ` at ${a.to}` : ''}`
    case 'edit':
      return texts.length === 1 ? `edit ${nums}: ${quoted}` : `edit ${nums}`
    case 'move':
      return `move ${nums} ${a.under !== undefined ? `under ${a.under}` : `to ${a.to}`}`
    case 'clear':
      return a.all ? 'clear all' : 'clear done'
    case 'list':
    case 'hide':
    case 'show':
      return a.action
    default:
      return `${a.action} ${nums}`.trim()
  }
}
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s)

const USAGE = [
  '/todo                 list',
  '/todo <text>          add an item (same as /todo add <text>)',
  '/todo add <text>      add an item; separate several with " ; "',
  '/todo add -u <n> <text> add as the last child of item n',
  '/todo edit <n> <text> replace item n\'s text, keeping its state and place',
  '/todo mv <n> [n…] <to> move items (with their children) so the first lands at position <to>',
  '/todo indent|outdent <n> [n…]  nest one level deeper / shallower',
  '/todo fold|unfold <n> [n…]     hide / show an item\'s children in the status line',
  '/todo hide|show       hide the list from the status line (icon and count stay) / show it',
  '/todo done <n> [n…]   check off (green 󰄵), children too',
  '/todo fail <n> [n…]   mark failed (red 󰅘)',
  '/todo wip <n> [n…]    mark partial / in progress (yellow 󰛲)',
  '/todo undo <n> [n…]   back to open 󰄱',
  '/todo rm <n> [n…]     remove, children too',
  '/todo clear [all]     remove checked items (or everything)',
].join('\n')

function parseArgs(raw: string): Action | null {
  const args = raw.trim()
  if (!args) return { action: 'list' }
  if (args === 'help' || args === '-h' || args === '--help') return null
  const [head = '', ...rest] = args.split(/\s+/)
  const verb = head.toLowerCase()
  const tail = args.slice(head.length).trim()
  if (!(VERBS as readonly string[]).includes(verb)) return { action: 'add', items: args.split(/\s+;\s+/) }
  if (verb === 'add') {
    const m = tail.match(/^(?:-u|--under)\s+(\d+)\s+(.*)$/)
    return m ? { action: 'add', under: Number(m[1]), items: m[2]!.split(/\s+;\s+/) } : { action: 'add', items: tail.split(/\s+;\s+/) }
  }
  if (verb === 'hide' || verb === 'show') return { action: verb }
  if (verb === 'clear') return { action: 'clear', all: rest[0]?.toLowerCase() === 'all' }
  if (verb === 'list') return { action: 'list' }
  if (verb === 'edit') return { action: 'edit', indices: [Number(rest[0])], items: [tail.slice((rest[0] ?? '').length).trim()] }
  if (verb === 'move' || verb === 'mv') {
    const nums = rest.flatMap(s => s.split(',')).filter(Boolean).map(Number)
    return { action: 'move', indices: nums.slice(0, -1), to: nums[nums.length - 1] }
  }
  return { action: verb, indices: rest.flatMap(s => s.split(',')).filter(Boolean).map(Number) }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'todo',
      description: 'Status-line todo list: add, edit, mv, indent, fold, done, fail, wip, undo, rm, clear, hide',
      argumentHint: '[add|edit|mv|indent|outdent|fold|unfold|done|fail|wip|undo|rm|clear|hide|show] …',
    })
    await $.tool.register({
      name: 'todo',
      description:
        "Edit the user's personal todo list shown in their status line (one per session). " +
        'Use only when the user asks about their todo list / status-line todos, not for your own task tracking. ' +
        'Items can nest: list shows children indented under their parent, numbered straight through (1-based). ' +
        'Actions: list; add (items: strings; optional to: 1-based position to insert at, default the end; ' +
        'or under: an item number, to add as its last children); ' +
        'edit (indices + items paired one-to-one: new text, keeping state and position); ' +
        'move (indices + to: the items with their children, in list order, land at position to; or under: become its last children); ' +
        'indent / outdent (indices: one level deeper, under the item above / one level shallower, children along); ' +
        'fold / unfold (indices: hide / show an item\'s children in the status line); ' +
        'done (green 󰄵, checks off children too), fail (red 󰅘: failed/blocked), ' +
        'wip (yellow 󰛲: in progress/partial), undo (back to open 󰄱), remove (children too) — all take indices: 1-based numbers as shown by list; ' +
        'clear (removes done items whose children are all done, or everything with all: true); ' +
        'hide / show (the whole list in the status line; hidden leaves an icon and count). Returns the list after the change: ' +
        'numbers shift when items are added, moved or removed, so take indices from the latest result. ' +
        'To update an item use edit, not remove + add (that moves it to the end and resets its state). ' +
        'To break a task into steps, add the steps with under: <the task\'s number>. ' +
        'Fold, unfold, hide and show change only what the user sees: use them when the user asks. ' +
        'Always pass summary: the one line the user sees for the call in the transcript (the list itself is not shown there).',
      inputSchema: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['list', 'add', 'edit', 'move', 'indent', 'outdent', 'fold', 'unfold', 'done', 'fail', 'wip', 'undo', 'remove', 'clear', 'hide', 'show'] },
          items: { type: 'array', items: { type: 'string' }, description: 'add: one string per new item. edit: the new texts, paired with indices.' },
          indices: { type: 'array', items: { type: 'integer' }, description: '1-based item numbers as list shows them (children are numbered too).' },
          to: { type: 'integer', description: 'add / move: 1-based position to land at, as a sibling of the item there.' },
          under: { type: 'integer', description: 'add / move: item number of the new parent; the items become its last children.' },
          all: { type: 'boolean', description: 'clear: remove everything, not just done items.' },
          summary: {
            type: 'string',
            description: 'One short line, past tense, saying what this call did in the user\'s terms, e.g. "marked row localization tasks done" or "added the 3 PR follow-ups under #412". Shown in place of the call in the transcript.',
          },
        },
        required: ['action'],
      },
    })
    return next(e)
  })

  on('command.run', { command: 'todo' }, async ($, e) => {
    const action = parseArgs(e.args)
    if (!action) return { text: USAGE }
    const { text } = await apply($, action)
    return { text }
  })

  // Transcript (icon in the kitty theme's yellow, #f9e2af, as the status line's \e[33m): each call is one dim line (󱩽 todo · done 5) with no result block under it; ctrl+o
  // (isExpanded) and errors draw the engine's full row.
  on('ui.render', { component: 'ToolUse' }, ($, e, next) => {
    const p = e.props
    if (!isTodoTool(p.tool) || p.isExpanded || p.isErrored || p.isInterrupted) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    return (
      <Box marginTop={1}>
        <Text color="#f9e2af">{'\u{F1A7D}'} </Text>
        <Text dimColor>{line(p.input as Action)}{p.isRunning ? ' …' : ''}</Text>
      </Box>
    )
  })
  on('ui.render', { component: 'ToolResult' }, ($, e, next) => {
    const p = e.props
    if (!isTodoTool(p.tool) || p.isExpanded || p.isErrored) return next(e)
    const { Box } = $.ui.resolve(e)
    return <Box />
  })

  on('tool.call', { tool: 'mcp__statusline-todo__todo' }, async ($, e) => {
    const { text, isError } = await apply($, e as unknown as Action)
    return isError ? { deny: text } : { result: text }
  })
}
