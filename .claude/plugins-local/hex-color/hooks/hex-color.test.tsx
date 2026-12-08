import { expect, test } from 'claude-code/testing'

const MSG = { plugin: 'hex-color', surface: 'terminal', component: 'AssistantMessage' } as const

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
