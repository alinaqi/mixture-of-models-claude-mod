import { expect, test } from 'claude-code/testing'
import { DEFAULTS, parseConfig } from '../hooks/lib/config.js'
import { checkRoute, routeValue, splitRoute, targetFor } from '../hooks/lib/families.js'
import { tagText } from '../hooks/lib/ui.js'
import { vetAnswer } from '../hooks/lib/vet.js'
import { PALGU_INSTALL, missingPalgu, palguEnv, palguReady, palguUrl, palguVersion, parsePalguOutput, versionAtLeast } from '../hooks/lib/palgu-child.js'
import { exitStatus, flowFeed, flowResultText, flowStartedText, flowStatus, flowTask, safeFlowId } from '../hooks/lib/palgu-flow.js'

const FAM = DEFAULTS.families

test('the palgu block defaults to Palgu CLI 0.1.57 or newer and a 20 s wait for a Flow id, and merges', async () => {
  expect(DEFAULTS.palgu).toEqual({ minVersion: '0.1.57', startWaitMs: 20000 })
  expect(parseConfig('{"router":{"palgu":{"minVersion":"0.2.0"}}}').palgu).toEqual({ minVersion: '0.2.0', startWaitMs: 20000 })
})

test('no built-in route names palgu: it is off by default', async () => {
  for (const provider of ['palgu', 'openrouter', 'litellm', 'anthropic-compatible']) {
    const routes = parseConfig('{"router":{"provider":"' + provider + '"}}').routes
    expect(JSON.stringify(routes)).not.toContain('palgu')
  }
})

test('palgu and palgu/flow are routes with their own runners', async () => {
  expect(splitRoute('palgu')).toEqual({ family: 'palgu', member: '' })
  expect(splitRoute('palgu/flow')).toEqual({ family: 'palgu', member: 'flow' })
  const quick = targetFor('palgu', { label: 'coding' }, FAM, 'claude-opus-5')
  expect(quick.runner).toBe('palgu')
  expect(quick.model).toBe('palgu')
  const flow = targetFor('palgu/flow', { label: 'coding' }, FAM, 'claude-opus-5')
  expect(flow.runner).toBe('palgu-flow')
  expect(flow.model).toBe('palgu/flow')
})

test('checkRoute accepts palgu and palgu/flow and names what else is wrong', async () => {
  expect(checkRoute('palgu', FAM)).toBe('')
  expect(checkRoute('palgu/flow', FAM)).toBe('')
  expect(checkRoute('palgu/glm-5.3', FAM)).toContain('palgu has no member glm-5.3')
})

test('palgu may take the coding tier from config, but never a critical turn, by tier or by kind', async () => {
  const routes = { simple: 'glm-5.3', coding: 'palgu/flow', critical: 'palgu', kinds: { research: 'palgu' } }
  expect(routeValue({ label: 'coding', kind: 'code' }, routes)).toBe('palgu/flow')
  expect(routeValue({ label: 'coding', kind: 'research' }, routes)).toBe('palgu')
  expect(routeValue({ label: 'critical', kind: 'code' }, routes)).toBe('claude')
  const kindOnly = { simple: 'glm-5.3', coding: 'glm-5.3', critical: 'kimi-k3.1-pro', kinds: { code: 'palgu' } }
  expect(routeValue({ label: 'critical', kind: 'code' }, kindOnly)).toBe('claude')
})

test('palguVersion reads `palgu --version`, and versionAtLeast compares numerically', async () => {
  expect(palguVersion('palgu 0.1.57 (agent 0.1.130)\n')).toBe('0.1.57')
  expect(palguVersion('srooterctl 0.1.60')).toBe('0.1.60')
  expect(palguVersion('command not found')).toBe('')
  expect(versionAtLeast('0.1.57', '0.1.57')).toBe(true)
  expect(versionAtLeast('0.1.100', '0.1.57')).toBe(true)
  expect(versionAtLeast('0.2.0', '0.1.57')).toBe(true)
  expect(versionAtLeast('0.1.9', '0.1.57')).toBe(false)
  expect(versionAtLeast('', '0.1.57')).toBe(false)
})

test('palguUrl is the gateway origin: no /anthropic, no /v1, no trailing slash', async () => {
  expect(palguUrl('https://api.palgu.ai/anthropic')).toBe('https://api.palgu.ai')
  expect(palguUrl('https://api.palgu.ai/anthropic/')).toBe('https://api.palgu.ai')
  expect(palguUrl('https://api.palgu.ai/v1')).toBe('https://api.palgu.ai')
  expect(palguUrl('https://api.palgu.ai')).toBe('https://api.palgu.ai')
  expect(palguUrl('')).toBe('')
})

test('palguReady needs a Palgu gateway, a key and a new enough palgu', async () => {
  const ok = { provider: 'palgu', key: 'KEY-SENTINEL', version: '0.1.57', minVersion: '0.1.57' }
  expect(palguReady(ok)).toBe(true)
  expect(palguReady({ ...ok, provider: 'openrouter' })).toBe(false)
  expect(palguReady({ ...ok, key: '' })).toBe(false)
  expect(palguReady({ ...ok, version: '0.1.50' })).toBe(false)
  expect(palguReady({ ...ok, version: '' })).toBe(false)
})

test('palguEnv marks the child and passes the key and gateway in the environment only', async () => {
  expect(palguEnv('KEY-SENTINEL', 'https://api.palgu.ai/anthropic')).toEqual({
    MAGGY_ROUTER_CHILD: '1', SROOTER_API_KEY: 'KEY-SENTINEL', SROOTER_URL: 'https://api.palgu.ai', SROOTER_GATEWAY_URL: 'https://api.palgu.ai',
  })
})

// What `palgu -p` printed in a live run (palgu 0.1.57, agent 0.1.130): the answer on stdout, diagnostics on stderr.
const STDERR = 'Rules: none found\n↻ model: gemini-3.6-flash (routing tier: trivial)\nRun facts (measured, session 518ed7e7-67d8-49be-94fc-30648e59a93f):\n  cost: $0.01 (gateway audit)\n'

test('parsePalguOutput: stdout is the answer, stderr names the session and the model that served', async () => {
  expect(parsePalguOutput('ok\n', 0, STDERR)).toEqual({ ok: true, answer: 'ok', sessionId: '518ed7e7-67d8-49be-94fc-30648e59a93f', served: 'gemini-3.6-flash', denials: [], turns: undefined, reason: '' })
})

test('parsePalguOutput treats a non-zero exit or an empty answer as a failed child, and says why', async () => {
  expect(parsePalguOutput('ok\n', 1, '').ok).toBe(false)
  expect(parsePalguOutput('ok\n', 1, '').answer).toBe('')
  expect(parsePalguOutput('ok\n', 1, '').reason).toBe('palgu exited 1')
  expect(parsePalguOutput('  \n', 0, '').ok).toBe(false)
  expect(parsePalguOutput('', 1, 'Not signed in to Palgu — run: palgu login').reason).toBe('palgu not signed in')
})

test('missingPalgu spots a binary that could not start, and the hint says what to do', async () => {
  expect(missingPalgu('palgu: $.process.run(palgu) failed to start: ENOENT')).toBe(true)
  expect(missingPalgu('timed out')).toBe(false)
  expect(PALGU_INSTALL).toContain('/palgu login')
})

test('tagText names a Palgu child and a Palgu Flow', async () => {
  expect(tagText('palgu', 'claude-opus-5', 'palgu')).toBe('⇢ palgu · Palgu child')
  expect(tagText('palgu/flow', 'claude-opus-5', 'palgu-flow')).toBe('⇢ palgu/flow · Palgu Flow')
})

test('flowTask keeps the prompt, and never lets it start like a flag', async () => {
  expect(flowTask('  add a --json flag to mom status ')).toBe('add a --json flag to mom status')
  expect(flowTask('--help me build it')).toBe('Task: --help me build it')
})

test('safeFlowId accepts only a Flow id', async () => {
  expect(safeFlowId('f-20261217-a1b2c3')).toBe(true)
  expect(safeFlowId('f-20261217-a1b2c3; rm -rf /')).toBe(false)
  expect(safeFlowId('--json')).toBe(false)
  expect(safeFlowId('')).toBe(false)
})

const started = JSON.stringify({ type: 'flow_started', flow_run_id: 'f-20261217-a1b2c3', pack: 'builtin@1', profile: 'standard' })
const doneOk = JSON.stringify({ type: 'flow_done', ok: true, pr_url: 'https://github.com/o/r/pull/7' })

test('flowFeed reads the Flow id and its end from --json lines, across chunk boundaries', async () => {
  let s = flowFeed(undefined, { stream: 'stdout', text: '{"type":"pack_source"}\n' + started.slice(0, 20) })
  expect(s.id).toBe('')
  s = flowFeed(s, { stream: 'stdout', text: started.slice(20) + '\n' })
  expect(s.id).toBe('f-20261217-a1b2c3')
  s = flowFeed(s, { stream: 'stderr', text: doneOk + '\n' })
  expect(s.done).toBeUndefined()
  s = flowFeed(s, { stream: 'stdout', text: doneOk + '\n' })
  expect(s.done).toEqual({ ok: true, prUrl: 'https://github.com/o/r/pull/7', reason: '' })
})

test('flowFeed ignores a flow_started whose id is not a Flow id', async () => {
  const s = flowFeed(undefined, { stream: 'stdout', text: JSON.stringify({ type: 'flow_started', flow_run_id: '$(whoami)' }) + '\n' })
  expect(s.id).toBe('')
})

test('flowStatus reads `palgu flow status <id> --json`, null for garbage', async () => {
  const out = JSON.stringify({ flowId: 'f-20261217-a1b2c3', status: 'paused', currentStage: 'checkpoint_plan', waiting: { stage: 'checkpoint_plan', kind: 'plan_checkpoint' }, approved: [] })
  expect(flowStatus(out)).toEqual({ status: 'paused', stage: 'checkpoint_plan', waiting: 'plan_checkpoint' })
  expect(flowStatus('{"flowId":"x","status":"done","approved":[]}')).toEqual({ status: 'done', stage: '', waiting: '' })
  expect(flowStatus('no flow')).toBe(null)
})

test('exitStatus maps the flow run exit code', async () => {
  expect([0, 1, 2, 3, 143, null].map(exitStatus)).toEqual(['done', 'failed', 'refused', 'paused', 'stopped', 'stopped'])
})

test('flowStartedText names the Flow, how to follow it, and passes vetting', async () => {
  const text = flowStartedText('f-20261217-a1b2c3')
  expect(text).toContain('Started Palgu Flow f-20261217-a1b2c3')
  expect(text).toContain('palgu flow status f-20261217-a1b2c3')
  expect(vetAnswer({ answer: text, turns: undefined }, new Map()).ok).toBe(true)
  expect(flowStartedText('')).toContain('Started a Palgu Flow')
})

test('flowResultText says how a Flow ended and what to do next', async () => {
  expect(flowResultText('f-1', { status: 'done', prUrl: 'https://github.com/o/r/pull/7' })).toBe('Palgu Flow f-1 done · PR https://github.com/o/r/pull/7')
  expect(flowResultText('f-1', { status: 'failed', reason: 'tests failed' })).toBe('Palgu Flow f-1 failed: tests failed · palgu flow resume f-1')
  expect(flowResultText('f-1', { status: 'paused', stage: 'checkpoint_plan' })).toBe('Palgu Flow f-1 paused at checkpoint_plan · palgu flow resume f-1')
  expect(flowResultText('f-1', { status: 'stopped' })).toBe('Palgu Flow f-1 stopped · palgu flow resume f-1')
})

// CodeRabbit on #53: a member alias of the palgu family must not slip past the critical guard.
test('a critical turn never resolves to a palgu member alias either', async () => {
  const families = { ...FAM, palgu: { members: { flow: 'custom/flow' }, auto: {} } }
  const routes = { simple: 'glm-5.3', coding: 'custom/flow', critical: 'custom/flow', kinds: {} }
  expect(targetFor('custom/flow', { label: 'coding' }, families, 'claude-opus-5').runner).toBe('palgu-flow')
  expect(routeValue({ label: 'critical', kind: 'code' }, routes, families)).toBe('claude')
  expect(routeValue({ label: 'coding', kind: 'code' }, routes, families)).toBe('custom/flow')
  expect(routeValue({ label: 'critical', kind: 'code' }, { ...routes, critical: 'palgu/flow' }, families)).toBe('claude')
})

test('a Flow started without an id is acknowledged distinctly per launch, so vetting never discards it as a repeat', async () => {
  const first = flowStartedText('', 'launch 1 at 04:21:07')
  const second = flowStartedText('', 'launch 2 at 04:21:09')
  expect(first).not.toBe(second)
  expect(first).toContain('launch 1 at 04:21:07')
  const seen = new Map([[first, {}]])
  expect(vetAnswer({ answer: second, turns: undefined }, seen).ok).toBe(true)
})

test('flowResultText reports a Flow that ended without an id', async () => {
  expect(flowResultText('', { status: 'failed' })).toBe('Palgu Flow (no id) failed: no reason given · palgu flow status lists it')
  expect(flowResultText('', { status: 'done' })).toBe('Palgu Flow (no id) done')
})
