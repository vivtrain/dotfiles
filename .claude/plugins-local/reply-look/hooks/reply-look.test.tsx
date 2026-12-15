import { expect, test } from 'claude-code/testing'

const MSG = { plugin: 'reply-look', surface: 'terminal', component: 'AssistantMessage' } as const

test('a tag colors its span and keeps the rest of the line', async $ => {
  const ui = await $.ui.mount({ ...MSG, props: { text: 'intro\n\nsee {#f38ba8|red} and {#000/#a6e3a1|**pill**} here', isFirstOfReply: true } })
  const line = await ui.find({ type: 'Text', text: 'see red and pill here' })
  expect(line?.children).toContainEqual(expect.objectContaining({ props: { color: '#f38ba8' }, children: ['red'] }))
  expect(line?.children).toContainEqual(expect.objectContaining({ props: { color: '#000', backgroundColor: '#a6e3a1', bold: true }, children: ['pill'] }))
  expect(await ui.find({ type: 'Markdown', text: 'intro' })).toBeDefined()
  await ui.unmount()
})

test('tags in code stay literal', async $ => {
  const ui = await $.ui.mount({ ...MSG, props: { text: '```\n{#f00|x}\n```\nuse `{#f00|y}`', isFirstOfReply: false } })
  expect(await ui.find({ type: 'Text', text: 'x' })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: 'y' })).toBeUndefined()
  await ui.unmount()
})

test('a pill draws its caps in the background color', async $ => {
  const ui = await $.ui.mount({ ...MSG, props: { text: 'x {pill #a6e3a1|ok} {#f00|\\ue0b0\\U000f037d}', isFirstOfReply: false } })
  const line = await ui.find({ type: 'Text', text: 'x \ue0b6ok\ue0b4 \ue0b0\u{f037d}' })
  expect(line?.children).toContainEqual(expect.objectContaining({ props: { color: '#a6e3a1' }, children: ['\ue0b6'] }))
  expect(line?.children).toContainEqual(expect.objectContaining({ props: { color: '#000000', backgroundColor: '#a6e3a1', bold: true }, children: ['ok'] }))
  expect(line?.children).toContainEqual(expect.objectContaining({ props: { color: '#f00' }, children: ['\ue0b0\u{f037d}'] }))
  await ui.unmount()
})

test('inline code on a tagged line keeps a valid color', async $ => {
  const ui = await $.ui.mount({ ...MSG, props: { text: '- `{#f00|raw}` → {#f00|red}', isFirstOfReply: true } })
  const line = await ui.find({ type: 'Text', text: '- {#f00|raw} → red' })
  expect(line?.children).toContainEqual(expect.objectContaining({ props: { color: 'blueBright' }, children: ['{#f00|raw}'] }))
  await ui.unmount()
})

test('a link on a tagged line stays a link', async $ => {
  const ui = await $.ui.mount({ ...MSG, props: { text: '- [repo](file:///tmp/x) is on {#ff4499|main}', isFirstOfReply: true } })
  expect(await ui.find({ type: 'Link' })).toMatchObject({ props: { href: 'file:///tmp/x', label: 'repo' } })
  await ui.unmount()
})

test('a closed fence in a tagged reply goes down the chain as its own text', async ($, on) => {
  const seen: string[] = []
  on('ui.render', { component: 'AssistantMessage' }, (_, e, next) => {
    seen.push(e.props.text)
    return next(e)
  })
  const ui = await $.ui.mount({ ...MSG, props: { text: 'see {#f00|red}\n\n```python\nx = 1  # {#f00|no}\n```\nafter', isFirstOfReply: true } })
  expect(seen).toEqual(['```python\nx = 1  # {#f00|no}\n```'])
  expect(await ui.find({ type: 'Markdown', text: 'after' })).toBeDefined()
  await ui.unmount()
})

const ok = { exitCode: 0, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false }

test('draws an orange bullet on the first block of a reply', async $ => {
  const first = await $.ui.mount({ ...MSG, props: { text: 'Hello **there**', isFirstOfReply: true } })
  expect(await first.drawn()).toMatchObject({ type: 'Box', props: { marginTop: 1 } })
  expect(await first.find({ type: 'Text', text: '●' })).toMatchObject({ props: { color: '#d97757' } })
  expect(await first.find({ type: 'Markdown' })).toMatchObject({ props: { text: 'Hello **there**' } })
  await first.unmount()
})

test('a later block with no tag is the engine\'s', async ($, on) => {
  const seen: string[] = []
  on('ui.render', { component: 'AssistantMessage' }, (_, e, next) => (seen.push(e.props.text), next(e)))
  await (await $.ui.mount({ ...MSG, props: { text: 'plain', isFirstOfReply: false } })).unmount()
  expect(seen).toEqual(['plain'])
})

test('a closed fence in the first block goes to the engine, not Markdown', async ($, on) => {
  const seen: { text: string; first: boolean }[] = []
  on('ui.render', { component: 'AssistantMessage' }, (_, e, next) => {
    seen.push({ text: e.props.text, first: e.props.isFirstOfReply })
    return next(e)
  })
  const ui = await $.ui.mount({ ...MSG, props: { text: 'intro\n\n```python\nx = 1\n```\n\nafter', isFirstOfReply: true } })
  expect(seen).toEqual([{ text: '```python\nx = 1\n```', first: false }])
  expect(await ui.find({ type: 'Markdown', text: 'intro' })).toBeDefined()
  expect(await ui.find({ type: 'Markdown', text: 'after' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: '●' })).toBeDefined()
  await ui.unmount()
})

test('a reply opening with a fence keeps the engine\'s bullet on it', async ($, on) => {
  const seen: { text: string; first: boolean }[] = []
  on('ui.render', { component: 'AssistantMessage' }, (_, e, next) => (seen.push({ text: e.props.text, first: e.props.isFirstOfReply }), next(e)))
  await (await $.ui.mount({ ...MSG, props: { text: '```sh\nls\n```', isFirstOfReply: true } })).unmount()
  await (await $.ui.mount({ ...MSG, props: { text: '```sh\nls\n```\nsee {#f00|red}', isFirstOfReply: true } })).unmount()
  expect(seen).toEqual([{ text: '```sh\nls\n```', first: true }, { text: '```sh\nls\n```', first: true }])
})

test('an unclosed fence stays in the Markdown', async ($, on) => {
  const seen: string[] = []
  on('ui.render', { component: 'AssistantMessage' }, (_, e, next) => (seen.push(e.props.text), next(e)))
  const ui = await $.ui.mount({ ...MSG, props: { text: 'intro\n```py\nx = 1', isFirstOfReply: true } })
  expect(seen).toEqual([])
  expect(await ui.find({ type: 'Markdown', text: 'intro\n```py\nx = 1' })).toBeDefined()
  await ui.unmount()
})

const TURN = { plugin: 'reply-look', component: 'TurnDuration', surface: 'terminal' } as const

test('draws the end-of-turn line: orange flower, omp-teal text', async $ => {
  const ui = await $.ui.mount({ ...TURN, props: { word: 'Baked', durationMs: 64_000 } })
  expect(await ui.drawn()).toMatchObject({ type: 'Box', props: { marginTop: 1 } })
  expect(await ui.find({ type: 'Text', text: '✻' })).toMatchObject({ props: { color: '#d97757' } })
  expect(await ui.find({ type: 'Text', text: 'Baked for 1m 4s' })).toMatchObject({ props: { color: '#73a7a7' } })
})

test('stamps the end-of-turn line with the time its turn ended, omp-style', async ($, on) => {
  on('process.run', (_$, e) => ({ value: { ...ok, stdout: e.argv[0] === 'date' ? '10:29:30 am\n' : '' } }))
  on('turn.complete', () => ({ text: '' }))
  await $.turn.complete({ answer: '', durationMs: 12_000, isAborted: false, turnId: 't1', reason: 'end_turn' } as never)
  const ui = await $.ui.mount({ ...TURN, props: { word: 'Cooked', durationMs: 12_000 } })
  expect(await ui.find({ type: 'Text', text: 'Cooked for 12s' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: ' 10:29:30 am' })).toMatchObject({ props: { color: '#00ffff' } })
})

test('draws no timestamp for a line with no recorded turn', async $ => {
  const ui = await $.ui.mount({ ...TURN, props: { word: 'Baked', durationMs: 99_000 } })
  expect(await ui.find({ type: 'Text', text: ' at ' })).toBeUndefined()
})

test('bold carries across a tag', async $ => {
  const ui = await $.ui.mount({ ...MSG, props: { text: '**bold that gets {#f00|colored}** then plain', isFirstOfReply: true } })
  const line = await ui.find({ type: 'Text', text: 'bold that gets colored then plain' })
  expect(line?.children).toContainEqual(expect.objectContaining({ props: { bold: true }, children: ['bold that gets '] }))
  expect(line?.children).toContainEqual(expect.objectContaining({ props: { color: '#f00', bold: true }, children: ['colored'] }))
  expect(line?.children).toContainEqual({ type: 'Text', children: [' then plain'] })
  await ui.unmount()
})

test('an unpaired ** on a tagged line stays literal', async $ => {
  const ui = await $.ui.mount({ ...MSG, props: { text: 'a ** b {#f00|c}', isFirstOfReply: true } })
  expect(await ui.find({ type: 'Text', text: 'a ** b c' })).toBeDefined()
  await ui.unmount()
})
