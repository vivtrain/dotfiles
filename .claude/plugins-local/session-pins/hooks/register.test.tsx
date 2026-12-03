import { expect, test } from 'claude-code/testing'

const TOOL = 'mcp__session-pins__pin'
const use = (input: object, extra: object = {}) => ({
  tool_use_id: 't1', tool: TOOL, input, isRunning: false, isErrored: false, isInterrupted: false, ...extra,
})
const mount = ($: any, component: string, props: object) =>
  $.ui.mount({ plugin: 'session-pins', component, surface: 'terminal', props })

test('a pin call draws as one line: the summary, else the action', async $ => {
  const row = await mount($, 'ToolUse', use({ action: 'add', target: '/tmp/x.png', summary: 'pinned the depth plot' }))
  expect(await row.find({ text: 'pin: pinned the depth plot' })).toBeDefined()
  await row.redraw(use({ action: 'remove', index: 2 }))
  expect(await row.find({ text: 'pin · remove 2' })).toBeDefined()
  await row.unmount()
  const res = await mount($, 'ToolResult', { tool_use_id: 't1', tool: TOOL, output: 'pinned #3: 󰍽 /tmp/x.png', isErrored: false })
  expect(await res.find({ text: 'pinned #3: 󰍽 /tmp/x.png' })).toBeUndefined()
  await res.unmount()
})

test('ctrl+o and errors keep the full row', async $ => {
  const row = await mount($, 'ToolUse', use({ action: 'list', summary: 'listed pins' }, { isExpanded: true }))
  expect(await row.find({ text: 'pin: listed pins' })).toBeUndefined()
  await row.unmount()
})
