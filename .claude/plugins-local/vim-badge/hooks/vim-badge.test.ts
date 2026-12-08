import { expect, test } from 'claude-code/testing'

const HINT = { plugin: 'vim-badge', component: 'PromptHint' } as const
const props = (hint: string) => ({ isDraft: false, isWorking: false, hint })

const ok = { exitCode: 0, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false }
const styleOf = (argv: readonly string[]) => (argv[0] === 'sh' ? argv[4] : undefined)

test('badges the mode, drops the cycle hint, and sets the cursor once per change', async ($, on) => {
  const styles: (string | undefined)[] = []
  on('process.run', (_$, e) => { styles.push(styleOf(e.argv)); return { value: ok } })

  for (const surface of ['terminal', 'desktop'] as const) {
    styles.length = 0
    const ui = await $.ui.mount({ ...HINT, surface, props: props('-- INSERT -- (shift+tab to cycle) · ← for agents') })
    expect((await ui.find({ text: 'INSERT' }))).toBeDefined()
    expect((await ui.find({ text: '← for agents' }))).toBeDefined()
    expect(await ui.find({ text: '(shift+tab to cycle)' })).toBeUndefined()

    await ui.redraw(props('(shift+tab to cycle) · ← for agents'))
    expect(await ui.find({ text: 'NORMAL' })).toBeDefined()

    await ui.redraw(props('(shift+tab to cycle) · ← for agents'))
    await ui.unmount()

    // Module state carries across surfaces, so only the terminal pass starts from scratch.
    if (surface === 'terminal') expect(styles).toEqual(['bar', 'block'])
  }
})

test('retries the cursor after a failed set instead of going quiet', async ($, on) => {
  const styles: (string | undefined)[] = []
  on('process.run', (_$, e) => {
    styles.push(styleOf(e.argv))
    return { value: styles.length === 1 ? { ...ok, exitCode: 1 } : ok }
  })

  const ui = await $.ui.mount({ ...HINT, surface: 'terminal', props: props('-- INSERT -- (shift+tab to cycle)') })
  await ui.redraw(props('-- INSERT -- (shift+tab to cycle)'))
  await ui.redraw(props('(shift+tab to cycle)'))
  await ui.unmount()

  // The first INSERT set fails, so the same mode tries again on the next draw.
  expect(styles).toEqual(['bar', 'bar', 'block'])
})
