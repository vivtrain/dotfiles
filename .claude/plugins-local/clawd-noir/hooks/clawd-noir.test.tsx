import { expect, test } from 'claude-code/testing'

const CB = { plugin: 'clawd-noir', surface: 'terminal', component: 'CodeBlock' } as const

test('a closed python fence draws in the palette', async $ => {
  const ui = await $.ui.mount({ ...CB, props: { language: 'python', source: 'def f(x):\n    return x  # hi\n', isClosed: true } })
  const kw = await ui.find({ type: 'Text', text: 'def' })
  console.log(JSON.stringify(kw))
  expect(kw).toBeDefined()
  await ui.unmount()
})
