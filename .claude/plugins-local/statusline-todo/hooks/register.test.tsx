import { expect, test } from 'claude-code/testing'

const TOOL = 'mcp__statusline-todo__todo'
const use = (input: object, extra: object = {}) => ({
  tool_use_id: 't1', tool: TOOL, input, isRunning: false, isErrored: false, isInterrupted: false, ...extra,
})

test('a todo call draws as one dim line with no result block', async $ => {
  const row = await $.ui.mount({ plugin: 'statusline-todo', component: 'ToolUse', surface: 'terminal', props: use({ action: 'done', indices: [5] }) })
  expect(await row.find({ text: 'todo · done 5' })).toBeDefined()
  await row.redraw(use({ action: 'add', items: ['[󰇧 #412 fix](https://x.y/412)'], under: 2 }))
  expect(await row.find({ text: 'todo · add "󰇧 #412 fix" under 2' })).toBeDefined()
  await row.redraw(use({ action: 'edit', indices: [3, 4], items: ['a', 'b'] }))
  expect(await row.find({ text: 'todo · edit 3, 4' })).toBeDefined()
  await row.unmount()

  const res = await $.ui.mount({ plugin: 'statusline-todo', component: 'ToolResult', surface: 'terminal',
    props: { tool_use_id: 't1', tool: TOOL, output: '1. 󰄱 a', isErrored: false } })
  expect(await res.find({ text: '1. 󰄱 a' })).toBeUndefined()
  await res.unmount()
})

test('ctrl+o and errors keep the full row', async $ => {
  const row = await $.ui.mount({ plugin: 'statusline-todo', component: 'ToolUse', surface: 'terminal', props: use({ action: 'list' }, { isExpanded: true }) })
  expect(await row.find({ text: 'todo · list' })).toBeUndefined()
  await row.redraw(use({ action: 'list' }, { isErrored: true }))
  expect(await row.find({ text: 'todo · list' })).toBeUndefined()
  await row.unmount()
})

test("Claude's summary replaces the generated line", async $ => {
  const row = await $.ui.mount({ plugin: 'statusline-todo', component: 'ToolUse', surface: 'terminal',
    props: use({ action: 'done', indices: [2, 3], summary: 'marked row localization tasks done' }) })
  expect(await row.find({ text: 'todo: marked row localization tasks done' })).toBeDefined()
  expect(await row.find({ text: 'todo · done 2, 3' })).toBeUndefined()
  await row.unmount()
})
