import { expect, mock, test } from 'claude-code/testing'
import { VERSION } from '../hooks/lib/version.js'

const CONFIG = '{"primary":"claude"}'
// The plugin's userConfig values, as a configured install stores them.
const GW = { options: { gateway_url: 'https://api.palgu.ai/anthropic', gateway_key: 'test-key' } }

// Everything a session.start needs answered in Claude Code's place.
function stubSession(on, opts: { childEnv?: string; customHeaders?: string; score?: string; offline?: boolean; scores?: string[]; messages?: any[]; config?: string; logs?: string[]; fetch?: (url: string, init: any) => any; opened?: any[]; files?: Record<string, string>; ownFetch?: boolean; submits?: string[]; contexts?: string[][] } = {}) {
  const store = new Map<string, unknown>()
  on('session.start', () => ({ cwd: '/work' }))
  on('session.model', () => ({ value: 'claude-opus-5' }))
  on('session.cwd', () => ({ value: '/work' }))
  on('env.get', ($, e) => ({ value: e.name === 'HOME' ? '/home/me' : e.name === 'MAGGY_ROUTER_CHILD' ? opts.childEnv : e.name === 'ANTHROPIC_CUSTOM_HEADERS' ? opts.customHeaders : undefined }))
  on('fs.read', ($, e) => (opts.files && e.path in opts.files ? { value: opts.files[e.path] } : { value: opts.config ?? CONFIG }))
  on('fs.list', ($, e) => ({ value: Object.keys(opts.files ?? {}).filter((p) => p.startsWith(e.path + '/')).map((p) => ({ name: p.slice(e.path.length + 1), kind: 'file', size: 1, mtimeMs: 0, isLink: false })) }))
  on('store.get', ($, e) => ({ value: store.get(e.key) }))
  on('store.set', ($, e) => { store.set(e.key, e.value); return { value: undefined } })
  on('command.register', () => ({ value: undefined }))
  on('ui.log', ($, e) => { opts.logs?.push(e.text ?? e.message ?? JSON.stringify(e)); return { value: undefined } })
  on('session.messages', () => ({ value: opts.messages ?? [] }))
  on('prompt.submit', ($, e) => { if (e.origin?.kind === 'plugin') opts.submits?.push(e.text); else opts.contexts?.push([...(e.context ?? [])]); return { text: e.text } })
  on('turn.start', ($, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  on('ui.render', () => ({ type: 'Text', props: {}, children: ['drawn by Claude Code'] }))
  on('ui.open', ($, e) => { opts.opened?.push(e); return { value: { isPlaced: true } } })
  on('store.delete', () => ({ value: undefined }))
  // The local classifier's replies, in order: "<score> <kind>" verdicts the test wants, or no Ollama at all.
  const replies = opts.scores ?? [opts.score ?? '2 code']
  let n = 0
  if (opts.ownFetch) { /* the test answers http.fetch itself */ }
  else if (opts.fetch) on('http.fetch', ($, e) => ({ value: opts.fetch!(e.url, e.init ?? e) }))
  else if (opts.offline) on('http.fetch', () => ({ deny: 'ollama down' }))
  else on('http.fetch', ($, e) => ({ value: !e.url.includes('localhost:11434') ? { ok: false, status: 404, headers: {}, text: '' } : { ok: true, status: 200, headers: {}, text: '{"message":{"content":"' + replies[Math.min(n++, replies.length - 1)] + '"}}' } }))
  return store
}

// Records which model the MAIN session's request would carry, if the mod lets it through.
function recordSteps(on, seen: string[]) {
  on('turn.step', async function* ($, e) {
    seen.push(e.model)
    yield { kind: 'text', index: 0, text: 'main answer' }
    return { turnId: e.turnId, index: e.index, answer: 'main answer', toolUses: [], stopReason: 'end_turn', usage: null }
  })
}

// What a headless child prints with --output-format json.
function childJson(text: string, extra: Record<string, unknown> = {}) {
  return JSON.stringify({ type: 'result', subtype: 'success', is_error: false, session_id: 'sid-1', result: text, permission_denials: [], ...extra }) + '\n'
}

async function drain(stream) {
  let step = await stream.next()
  while (step.done !== true) step = await stream.next()
  return step.value
}

async function routedTurn($, text: string) {
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await $.prompt.submit({ text })
  await $.turn.start({ turnId: 't1' })
  return drain($.turn.step({ turnId: 't1', index: 0, model: 'claude-opus-5', messageCount: 1 }))
}

test('a simple prompt is answered by a child claude on the gateway, not the main session', GW, async ($, on) => {
  stubSession(on)
  const runs: any[] = []
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: childJson('child answer'), stderr: '' } } })
  const seen: string[] = []
  recordSteps(on, seen)

  const result = await routedTurn($, 'grep the repo for TODO comments and list the files')

  expect(seen).toEqual([])
  expect(result.answer).toBe('child answer')
  expect(result.stopReason).toBe('end_turn')
  expect(runs.length).toBe(1)
  expect(runs[0].argv[0]).toBe('claude')
  expect(runs[0].argv).toContain('glm-5.3')
  expect(runs[0].argv).toContain('-p')
  expect(runs[0].argv).toContain('--bare')
  expect(runs[0].argv.join(' ')).toContain('--add-dir /work')
  expect(runs[0].argv.join(' ')).toContain('--disallowedTools Read(**/.env)')
  expect(runs[0].init.env.ANTHROPIC_BASE_URL).toBe('https://api.palgu.ai/anthropic')
  expect(runs[0].init.env.ANTHROPIC_API_KEY).toBe('test-key')
  expect(runs[0].init.env.MAGGY_ROUTER_CHILD).toBe('1')
  expect(runs[0].init.stdin).toContain('grep the repo for TODO comments')
})

test('the child tells the gateway it is the mod, and which project, keeping the user\'s own headers', GW, async ($, on) => {
  stubSession(on, { customHeaders: 'X-Team: platform' })
  const runs: any[] = []
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: childJson('child answer'), stderr: '' } } })
  recordSteps(on, [])

  await routedTurn($, 'grep the repo for TODO comments and list the files')

  const headers = runs[0].init.env.ANTHROPIC_CUSTOM_HEADERS.split('\n')
  expect(headers[0]).toBe('X-Team: platform')
  expect(headers[1]).toMatch(/^x-srooter-client: mixture-of-models\/\d+\.\d+\.\d+$/)
  expect(headers[2]).toBe('x-srooter-project: work')
})

test('a critical prompt never starts a child', GW, async ($, on) => {
  stubSession(on, { score: '9 code' })
  let runs = 0
  on('process.run', () => { runs += 1; return { value: { exitCode: 0, stdout: childJson('x'), stderr: '' } } })
  const seen: string[] = []
  recordSteps(on, seen)

  const result = await routedTurn($, 'redesign the auth service boundaries and write the ADR')

  expect(runs).toBe(0)
  expect(seen).toEqual(['claude-opus-5'])
  expect(result.answer).toBe('main answer')
})

test('a failed child hands the step to the main model', GW, async ($, on) => {
  stubSession(on)
  on('process.run', () => ({ value: { exitCode: 1, stdout: '', stderr: 'auth error' } }))
  const seen: string[] = []
  recordSteps(on, seen)

  const result = await routedTurn($, 'grep the repo for TODO comments and list the files')

  expect(seen).toEqual(['claude-opus-5'])
  expect(result.answer).toBe('main answer')
})

// A child the gateway refused: what claude -p prints for an API error.
function childError(status: number | null, text: string) {
  return JSON.stringify({ type: 'result', subtype: 'success', is_error: true, api_error_status: status, result: text, session_id: 's' }) + '\n'
}

test('an overloaded child moves to the next equivalent model before the main model takes the turn', GW, async ($, on) => {
  stubSession(on)
  const runs: any[] = []
  on('process.run', ($, e) => { runs.push(e); return { value: runs.length === 1 ? { exitCode: 0, stdout: childError(429, 'API Error: 429 rate limited'), stderr: '' } : { exitCode: 0, stdout: childJson('second answer'), stderr: '' } } })
  const seen: string[] = []
  recordSteps(on, seen)

  const result = await routedTurn($, 'grep the repo for TODO comments and list the files')
  const done = await $.turn.complete({ turnId: 't1', answer: 'second answer', durationMs: 10, isAborted: false, usage: null })

  expect(seen).toEqual([])
  expect(result.answer).toBe('second answer')
  expect(runs.length).toBe(2)
  expect(runs[0].argv).toContain('glm-5.3')
  expect(runs[1].argv).toContain('deepseek-v4-pro')
  expect(runs[1].init.env.ANTHROPIC_CUSTOM_HEADERS).toContain('x-srooter-pin: deepseek-v4-pro')
  expect(runs[1].init.env.ANTHROPIC_CUSTOM_HEADERS).toContain('x-palgu-fallback: auto')
  expect(done.text).toContain('route: deepseek-v4-pro')
  expect(done.text).toContain('child: glm-5.3 failed (429) → served by deepseek-v4-pro')
})

test('a child that gives up instead of answering is discarded and the next equivalent model takes the turn', GW, async ($, on) => {
  stubSession(on)
  const runs: any[] = []
  const gaveUp = "I'm sorry, but I encountered an error. Could you please review the status of your Git repository? Once that's done, we can continue."
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: childJson(runs.length === 1 ? gaveUp : 'second answer'), stderr: '' } } })
  const seen: string[] = []
  recordSteps(on, seen)

  const result = await routedTurn($, 'grep the repo for TODO comments and list the files')
  const done = await $.turn.complete({ turnId: 't1', answer: 'second answer', durationMs: 10, isAborted: false, usage: null })

  expect(seen).toEqual([])
  expect(result.answer).toBe('second answer')
  expect(runs.map((r) => r.argv[r.argv.indexOf('--model') + 1])).toEqual(['glm-5.3', 'deepseek-v4-pro'])
  expect(done.text).toContain('route: deepseek-v4-pro')
  expect(done.text).toContain('child: glm-5.3 failed (gave up) → served by deepseek-v4-pro')
})

test('when every equivalent gives up, the main model takes the turn and the route line lists them', GW, async ($, on) => {
  const logs: string[] = []
  stubSession(on, { logs })
  const runs: any[] = []
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: childJson("I'm sorry, but I can't do that right now. (" + runs.length + ')'), stderr: '' } } })
  const seen: string[] = []
  recordSteps(on, seen)

  await routedTurn($, 'grep the repo for TODO comments and list the files')
  const done = await $.turn.complete({ turnId: 't1', answer: 'main answer', durationMs: 10, isAborted: false, usage: null })

  expect(seen).toEqual(['claude-opus-5'])
  expect(runs.length).toBe(4)
  expect(logs.join('\n')).toContain('all equivalents failed: glm-5.3 (gave up), deepseek-v4-pro (gave up), gemini-3.8-flash (gave up), minimax-m3 (gave up); main model takes this turn')
  expect(done.text).toContain('all equivalents failed: glm-5.3 (gave up)')
})

test('a HANDBACK is not walked: the child asked for the main session, so the main model takes it at once', GW, async ($, on) => {
  stubSession(on)
  const runs: any[] = []
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: childJson('HANDBACK\nneeds the PR state from the main session'), stderr: '' } } })
  const seen: string[] = []
  recordSteps(on, seen)

  await routedTurn($, 'grep the repo for TODO comments and list the files')
  const done = await $.turn.complete({ turnId: 't1', answer: 'main answer', durationMs: 10, isAborted: false, usage: null })

  expect(seen).toEqual(['claude-opus-5'])
  expect(runs.length).toBe(1)
  expect(done.text).toContain('child answer discarded (handback), main model answered')
})

test('the main model takes the turn only after every equivalent failed, and the log lists them', GW, async ($, on) => {
  const logs: string[] = []
  stubSession(on, { logs })
  const runs: any[] = []
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: childError(529, 'Overloaded'), stderr: '' } } })
  const seen: string[] = []
  recordSteps(on, seen)

  await routedTurn($, 'grep the repo for TODO comments and list the files')
  const done = await $.turn.complete({ turnId: 't1', answer: 'main answer', durationMs: 10, isAborted: false, usage: null })

  expect(seen).toEqual(['claude-opus-5'])
  // The routed model and three equivalents (router.child.fallbacks, 3 by default).
  expect(runs.map((r) => r.argv[r.argv.indexOf('--model') + 1])).toEqual(['glm-5.3', 'deepseek-v4-pro', 'gemini-3.8-flash', 'minimax-m3'])
  expect(logs.join('\n')).toContain('all equivalents failed: glm-5.3 (529), deepseek-v4-pro (529), gemini-3.8-flash (529), minimax-m3 (529); main model takes this turn')
  expect(done.text).toContain('route: glm-5.3')
  expect(done.text).toContain('all equivalents failed')
})

test('a turn whose child failed is counted under the model that answered it, not the routed one', GW, async ($, on) => {
  const store = stubSession(on)
  on('process.run', () => ({ value: { exitCode: 0, stdout: childError(400, 'API Error: 400 invalid_request_error'), stderr: '' } }))
  recordSteps(on, [])
  await routedTurn($, 'grep the repo for TODO comments and list the files')
  await $.turn.complete({ turnId: 't1', answer: 'main answer', durationMs: 10, isAborted: false, usage: null })
  const day = new Date().toISOString().slice(0, 10)
  expect((store.get('stats') as any)[day]).toEqual({ 'claude-opus-5': 1 })
  const log = store.get('log') as any[]
  expect(log[0].model).toBe('claude-opus-5')
  expect(log[0].routed).toBe('glm-5.3')
})

test('a bad request is not walked across models: the main model takes it at once', GW, async ($, on) => {
  stubSession(on)
  const runs: any[] = []
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: childError(400, 'API Error: 400 invalid_request_error'), stderr: '' } } })
  const seen: string[] = []
  recordSteps(on, seen)

  await routedTurn($, 'grep the repo for TODO comments and list the files')
  expect(runs.length).toBe(1)
  expect(seen).toEqual(['claude-opus-5'])
})

test('a context that does not fit moves to the largest healthy window Palgu reports, not along the class', GW, async ($, on) => {
  const store = stubSession(on)
  store.set('palgu-models', { at: '', served: ['glm-5.3', 'deepseek-v4-pro', 'gemini-3.8-flash', 'minimax-m3'], down: [], classes: {}, windows: { 'glm-5.3': 200000, 'deepseek-v4-pro': 128000, 'gemini-3.8-flash': 1048576, 'minimax-m3': 188000 } })
  const runs: any[] = []
  on('process.run', ($, e) => { runs.push(e); return { value: runs.length === 1 ? { exitCode: 0, stdout: childError(400, 'API Error: 400 prompt is too long: 210000 tokens > 200000 maximum'), stderr: '' } : { exitCode: 0, stdout: childJson('long answer'), stderr: '' } } })
  recordSteps(on, [])

  const result = await routedTurn($, 'grep the repo for TODO comments and list the files')
  expect(result.answer).toBe('long answer')
  expect(runs.length).toBe(2)
  expect(runs[1].argv).toContain('gemini-3.8-flash')
})

test('with no window known and no router.child.longContext, a context error goes to the main model', GW, async ($, on) => {
  stubSession(on)
  const runs: any[] = []
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: childError(400, 'prompt is too long'), stderr: '' } } })
  const seen: string[] = []
  recordSteps(on, seen)

  await routedTurn($, 'grep the repo for TODO comments and list the files')
  expect(runs.length).toBe(1)
  expect(seen).toEqual(['claude-opus-5'])
})

test('a fallback Palgu made itself shows on the route line, and the turn counts for the model that served it', GW, async ($, on) => {
  const store = stubSession(on)
  const events = [{ type: 'assistant', message: { model: 'deepseek-v4-pro', content: [{ type: 'text', text: 'served answer' }] } }]
  on('process.run', () => ({ value: { exitCode: 0, stdout: events.map((x) => JSON.stringify(x)).join('\n') + '\n' + childJson('served answer'), stderr: '' } }))
  recordSteps(on, [])

  await routedTurn($, 'grep the repo for TODO comments and list the files')
  const done = await $.turn.complete({ turnId: 't1', answer: 'served answer', durationMs: 10, isAborted: false, usage: null })
  expect(done.text).toContain('route: deepseek-v4-pro')
  expect(done.text).toContain('child: glm-5.3 → served by deepseek-v4-pro (gateway fallback)')
  expect(JSON.stringify(store.get('stats'))).toContain('deepseek-v4-pro')
})

test('router.child.fallbacks 0 turns the mod-side walk off', GW, async ($, on) => {
  stubSession(on, { config: '{"router":{"child":{"fallbacks":0}}}' })
  const runs: any[] = []
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: childError(429, 'rate limited'), stderr: '' } } })
  recordSteps(on, [])

  await routedTurn($, 'grep the repo for TODO comments and list the files')
  expect(runs.length).toBe(1)
})

test('without a gateway key the mod observes only', async ($, on) => {
  stubSession(on)
  let runs = 0
  on('process.run', () => { runs += 1; return { value: { exitCode: 0, stdout: childJson('x'), stderr: '' } } })
  const seen: string[] = []
  recordSteps(on, seen)

  await routedTurn($, 'grep the repo for TODO comments and list the files')

  expect(runs).toBe(0)
  expect(seen).toEqual(['claude-opus-5'])
})

test('inside a child session the mod does nothing', GW, async ($, on) => {
  stubSession(on, { childEnv: '1' })
  let runs = 0
  on('process.run', () => { runs += 1; return { value: { exitCode: 0, stdout: childJson('x'), stderr: '' } } })
  const seen: string[] = []
  recordSteps(on, seen)

  await routedTurn($, 'grep the repo for TODO comments and list the files')

  expect(runs).toBe(0)
  expect(seen).toEqual(['claude-opus-5'])
})

test('/route off keeps everything on the main session and /route shows the state', GW, async ($, on) => {
  stubSession(on)
  let runs = 0
  on('process.run', () => { runs += 1; return { value: { exitCode: 0, stdout: childJson('x'), stderr: '' } } })
  const seen: string[] = []
  recordSteps(on, seen)

  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  const off = await $.command.run({ command: 'route', args: 'off' })
  expect(off.text).toContain('off')
  await $.prompt.submit({ text: 'list the files in src and summarize them briefly' })
  await $.turn.start({ turnId: 't1' })
  await drain($.turn.step({ turnId: 't1', index: 0, model: 'claude-opus-5', messageCount: 1 }))
  expect(runs).toBe(0)
  expect(seen).toEqual(['claude-opus-5'])

  const shown = await $.command.run({ command: 'route', args: '' })
  expect(shown.text).toContain('off')
})

test('/route kimi pins the next routed turn to Kimi', GW, async ($, on) => {
  stubSession(on)
  const runs: any[] = []
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: childJson('kimi says hi'), stderr: '' } } })
  recordSteps(on, [])

  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  const pinned = await $.command.run({ command: 'route', args: 'kimi' })
  expect(pinned.text).toContain('kimi-k3.1-pro')
  await $.prompt.submit({ text: 'grep the repo for TODO comments and list the files' })
  await $.turn.start({ turnId: 't1' })
  const result = await drain($.turn.step({ turnId: 't1', index: 0, model: 'claude-opus-5', messageCount: 1 }))

  expect(runs[0].argv).toContain('kimi-k3.1-pro')
  expect(result.answer).toBe('kimi says hi')
})

const BAND = {
  plugin: 'mixture-of-models',
  component: 'AbovePrompt',
  requestId: 'above-prompt',
  viewport: { columns: 120, rows: 40 },
  props: { hasSurvey: false, isWorking: false, maxRows: 3, bodyColumns: 110, scroll: { offset: 0, bodyRows: 3 }, view: {} },
} as const

function message(text: string) {
  return { plugin: 'mixture-of-models', component: 'AssistantMessage', requestId: 'm-' + text.length, surface: 'terminal', props: { text, isFirstOfReply: true } } as const
}

test('the band shows the mode and its buttons pin a model', GW, async ($, on) => {
  const store = stubSession(on)
  on('process.run', () => ({ value: { exitCode: 0, stdout: childJson('x'), stderr: '' } }))
  recordSteps(on, [])

  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /auto · no prompt yet/ })).toBeDefined()
  await ui.press({ key: 'pin-kimi' })
  expect(store.get('pin')).toEqual({ mode: 'model', model: 'kimi-k3.1-pro' })
  expect(await ui.find({ type: 'Text', text: /pinned kimi-k3\.1-pro/ })).toBeDefined()
  await ui.press({ key: 'pin-auto' })
  expect(store.get('pin')).toEqual({ mode: 'auto' })
  await ui.unmount()
})

test('a routed reply gets a provenance tag and a main-session reply does not', GW, async ($, on) => {
  stubSession(on)
  on('process.run', () => ({ value: { exitCode: 0, stdout: childJson('child answer'), stderr: '' } }))
  recordSteps(on, [])

  await routedTurn($, 'grep the repo for TODO comments and list the files')
  const tagged = await $.ui.mount(message('child answer'))
  expect(await tagged.find({ type: 'Text', text: /glm-5\.3 · child on gateway/ })).toBeDefined()
  expect(await tagged.find({ type: 'Text', text: 'drawn by Claude Code' })).toBeDefined()
  await tagged.unmount()

  const plain = await $.ui.mount(message('something Claude wrote'))
  expect(await plain.find({ type: 'Text', text: /child on gateway/ })).toBeUndefined()
  expect(await plain.find({ type: 'Text', text: 'drawn by Claude Code' })).toBeDefined()
  await plain.unmount()
})

test('every turn gets a route line, main-session turns included', GW, async ($, on) => {
  stubSession(on, { score: '9 code' })
  recordSteps(on, [])

  await routedTurn($, 'redesign the auth service boundaries and write the ADR')
  const done = await $.turn.complete({ turnId: 't1', answer: 'main answer', durationMs: 10, isAborted: false, usage: null })
  expect(done.text).toContain('claude-opus-5')
  expect(done.text).toContain('main session')
  expect(done.text).toContain('today: 1 turn, 0 off Claude')
})

test('a long multi-service integration task scores mid-range and goes to the coding tier', GW, async ($, on) => {
  stubSession(on, { score: '6 code' })
  const runs: any[] = []
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: childJson('wired up'), stderr: '' } } })
  recordSteps(on, [])

  const result = await routedTurn($, 'i want to give grokbot local access to apify, gemini, claude and gpt as localhost tools, take educlaude from github, make it reachable from grokbot for research and document creation, all env keys are in render, fix it')

  expect(runs[0].argv).toContain('glm-5.3')
  expect(result.answer).toBe('wired up')
  const done = await $.turn.complete({ turnId: 't1', answer: 'wired up', durationMs: 10, isAborted: false, usage: null })
  expect(done.text).toContain('coding 6/10')
})

test('when the classifier is unreachable the last verdict is reused', GW, async ($, on) => {
  const store = stubSession(on, { offline: true })
  store.set('last-verdict', { score: 2, kind: 'code' })
  on('model.classify', () => ({ deny: 'no network' }))
  const runs: any[] = []
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: childJson('ok'), stderr: '' } } })
  recordSteps(on, [])

  await routedTurn($, 'grep the repo for TODO comments and list the files')
  expect(runs.length).toBe(1)
})

test('the kind picks the model: research at a coding score goes to DeepSeek', GW, async ($, on) => {
  stubSession(on, { score: '5 research' })
  const runs: any[] = []
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: childJson('findings'), stderr: '' } } })
  recordSteps(on, [])

  await routedTurn($, 'research how other teams do blue-green deploys on render and compare three approaches')
  expect(runs[0].argv).toContain('deepseek-v4-pro')
})

test('a borderline score is sampled twice and the higher one wins', GW, async ($, on) => {
  stubSession(on, { scores: ['7 code', '8 code'] })
  let runs = 0
  on('process.run', () => { runs += 1; return { value: { exitCode: 0, stdout: childJson('x'), stderr: '' } } })
  const seen: string[] = []
  recordSteps(on, seen)

  await routedTurn($, 'debug why the checkout flow double-charges some users under load')
  expect(runs).toBe(0)
  expect(seen).toEqual(['claude-opus-5'])
})

test('two child failures for a kind lower its threshold, so the next borderline task stays on Claude', GW, async ($, on) => {
  const store = stubSession(on, { score: '7 code' })
  store.set('failures', { code: 2 })
  let runs = 0
  on('process.run', () => { runs += 1; return { value: { exitCode: 0, stdout: childJson('x'), stderr: '' } } })
  const seen: string[] = []
  recordSteps(on, seen)

  await routedTurn($, 'write the migration that splits the users table into accounts and profiles')
  expect(runs).toBe(0)
  expect(seen).toEqual(['claude-opus-5'])
})

test('a failed child is counted against its kind', GW, async ($, on) => {
  const store = stubSession(on, { score: '5 docs' })
  on('process.run', () => ({ value: { exitCode: 1, stdout: '', stderr: 'boom' } }))
  recordSteps(on, [])

  await routedTurn($, 'write the changelog entry for this release and the upgrade notes')
  expect(store.get('failures')).toEqual({ docs: 1 })
})

const PANE = {
  plugin: 'mixture-of-models',
  component: 'Pane',
  requestId: 'routing-stats',
  viewport: { columns: 120, rows: 40 },
  props: { title: 'Mixture of models', isFocused: true, bodyColumns: 70, placement: 'inline', scroll: { offset: 0, bodyRows: 14 }, view: {} },
} as const

test('/route stats opens the pane, which charts the turns the session routed', GW, async ($, on) => {
  stubSession(on, { scores: ['5 code', '5 research'] })
  // Two different answers: a repeated one is discarded, and the main model would answer that turn.
  let n = 0
  on('process.run', () => ({ value: { exitCode: 0, stdout: childJson('answer ' + ++n), stderr: '' } }))
  recordSteps(on, [])

  await routedTurn($, 'add a unit test for the parseVerdict helper and run it')
  await $.turn.complete({ turnId: 't1', answer: 'ok', durationMs: 10, isAborted: false, usage: null })
  await $.prompt.submit({ text: 'research how other routers pick a model and compare three of them' })
  await $.turn.start({ turnId: 't2' })
  await drain($.turn.step({ turnId: 't2', index: 0, model: 'claude-opus-5', messageCount: 3 }))
  await $.turn.complete({ turnId: 't2', answer: 'ok', durationMs: 10, isAborted: false, usage: null })

  const opened = await $.command.run({ command: 'route', args: 'stats' })
  expect(opened).toEqual({})
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /2 of 2 turns off Claude/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /glm-5\.3/ })).toBeDefined()
  await ui.press({ key: 'tab-kinds' })
  expect(await ui.find({ type: 'Text', text: /research/ })).toBeDefined()
  await ui.press({ key: 'tab-recent' })
  expect(await ui.find({ type: 'Text', text: /5\/10 research/ })).toBeDefined()
  await ui.unmount()
})

test('after a child-answered turn, "continue" goes to the main session instead of a memoryless child', GW, async ($, on) => {
  stubSession(on, { score: '3 code' })
  let runs = 0
  on('process.run', () => { runs += 1; return { value: { exitCode: 0, stdout: childJson('child did step one'), stderr: '' } } })
  const seen: string[] = []
  recordSteps(on, seen)

  await routedTurn($, 'scaffold the invoices module with a model, a repository and a first test')
  expect(runs).toBe(1)
  await $.prompt.submit({ text: 'continue' })
  await $.turn.start({ turnId: 't2' })
  await drain($.turn.step({ turnId: 't2', index: 0, model: 'claude-opus-5', messageCount: 3 }))
  expect(runs).toBe(1)
  expect(seen).toEqual(['claude-opus-5'])
})

test('while the main session is mid-task, a coding-score follow-up stays on it', GW, async ($, on) => {
  const working = [{ role: 'user', text: 'refactor the auth module', toolUses: [] }, { role: 'assistant', text: 'Edited three files.', toolUses: [{ name: 'Edit' }, { name: 'Bash' }] }]
  stubSession(on, { score: '5 code', messages: working })
  let runs = 0
  on('process.run', () => { runs += 1; return { value: { exitCode: 0, stdout: childJson('x'), stderr: '' } } })
  const seen: string[] = []
  recordSteps(on, seen)

  await routedTurn($, 'now also update the README and fix the failing test in the auth module please')
  expect(runs).toBe(0)
  expect(seen).toEqual(['claude-opus-5'])
  const done = await $.turn.complete({ turnId: 't1', answer: 'main answer', durationMs: 10, isAborted: false, usage: null })
  expect(done.text).toContain('mid-task guard')
})

test('while the main session is mid-task, a lookup can still go to the child', GW, async ($, on) => {
  const working = [{ role: 'assistant', text: 'Edited three files.', toolUses: [{ name: 'Edit' }] }]
  stubSession(on, { score: '1 research', messages: working })
  let runs = 0
  on('process.run', () => { runs += 1; return { value: { exitCode: 0, stdout: childJson('x'), stderr: '' } } })
  recordSteps(on, [])

  await routedTurn($, 'what does the --bare flag of claude do, in one line, do not touch any files')
  expect(runs).toBe(1)
})

const DENIED = { result: 'I need approval to run git pull --ff-only', permission_denials: [{ tool_name: 'Bash', tool_input: { command: 'git pull --ff-only' } }] }

test('a command the child cannot run is relayed to the user; on approval the same child resumes with it allowed', GW, async ($, on) => {
  stubSession(on, { score: '4 code' })
  const runs: any[] = []
  on('process.run', ($, e) => {
    runs.push(e)
    const resumed = e.argv.includes('--resume')
    return { value: { exitCode: 0, stdout: resumed ? childJson('pulled and finished') : childJson('I need approval', DENIED), stderr: '' } }
  })
  const asked: string[] = []
  on('tool.call', ($, e) => { asked.push(e.questions[0].question); return { result: { answers: { [e.questions[0].question]: 'Allow and continue' } } } })
  recordSteps(on, [])

  const result = await routedTurn($, 'update the working copy from origin and tell me what changed in the last commit')
  expect(asked.length).toBe(1)
  expect(asked[0]).toContain('git pull --ff-only')
  expect(runs.length).toBe(2)
  expect(runs[1].argv.join(' ')).toContain('--resume sid-1')
  expect(runs[1].argv.join(' ')).toContain('--allowedTools Bash(git pull --ff-only)')
  expect(runs[1].init.stdin).toContain('git pull --ff-only')
  expect(result.answer).toBe('pulled and finished')
})

test('a denied relay does not resume, and the child\'s "needs approval" prose goes to the main model instead', GW, async ($, on) => {
  stubSession(on, { score: '4 code' })
  let runs = 0
  on('process.run', () => { runs += 1; return { value: { exitCode: 0, stdout: childJson('I need approval', DENIED), stderr: '' } } })
  on('tool.call', ($, e) => ({ result: { answers: { [e.questions[0].question]: 'Deny' } } }))
  recordSteps(on, [])

  const result = await routedTurn($, 'update the working copy from origin and tell me what changed in the last commit')
  expect(runs).toBe(1)
  expect(result.answer).toBe('main answer')
})

test('when nobody can answer the question, the relay counts as denied', GW, async ($, on) => {
  stubSession(on, { score: '4 code' })
  let runs = 0
  on('process.run', () => { runs += 1; return { value: { exitCode: 0, stdout: childJson('I need approval', DENIED), stderr: '' } } })
  on('tool.call', () => ({ deny: 'no one to ask' }))
  recordSteps(on, [])

  const result = await routedTurn($, 'update the working copy from origin and tell me what changed in the last commit')
  expect(runs).toBe(1)
  expect(result.answer).toBe('main answer')
})

test('a teammate notification never starts a child, even at a low score', GW, async ($, on) => {
  stubSession(on, { score: '1 code' })
  let runs = 0
  on('process.run', () => { runs += 1; return { value: { exitCode: 0, stdout: childJson('Verdict: ...'), stderr: '' } } })
  const seen: string[] = []
  recordSteps(on, seen)

  await routedTurn($, '<teammate-message teammate_id="worker-1">{"type":"idle_notification","from":"worker-1"}</teammate-message>')
  expect(runs).toBe(0)
  expect(seen).toEqual(['claude-opus-5'])
  const done = await $.turn.complete({ turnId: 't1', answer: 'main answer', durationMs: 10, isAborted: false, usage: null })
  expect(done.text).toContain('main session · notification')
})

test('an operator command stays on the main session even when a model is pinned', GW, async ($, on) => {
  stubSession(on)
  let runs = 0
  on('process.run', () => { runs += 1; return { value: { exitCode: 0, stdout: childJson('x'), stderr: '' } } })
  const seen: string[] = []
  recordSteps(on, seen)

  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await $.command.run({ command: 'route', args: 'glm' })
  await $.prompt.submit({ text: 'approve git pull --ff-only' })
  await $.turn.start({ turnId: 't1' })
  await drain($.turn.step({ turnId: 't1', index: 0, model: 'claude-opus-5', messageCount: 1 }))
  expect(runs).toBe(0)
  expect(seen).toEqual(['claude-opus-5'])
})

test('a child that replies HANDBACK hands the turn to the main model', GW, async ($, on) => {
  stubSession(on)
  on('process.run', () => ({ value: { exitCode: 0, stdout: childJson('HANDBACK\nneeds the session PR list', { num_turns: 1 }), stderr: '' } }))
  const seen: string[] = []
  recordSteps(on, seen)

  const result = await routedTurn($, 'grep the repo for TODO comments and list the files')
  expect(seen).toEqual(['claude-opus-5'])
  expect(result.answer).toBe('main answer')
  const done = await $.turn.complete({ turnId: 't1', answer: 'main answer', durationMs: 10, isAborted: false, usage: null })
  expect(done.text).toContain('discarded (handback)')
})

test('a child that claims a change it never made is discarded for the main model', GW, async ($, on) => {
  stubSession(on)
  on('process.run', () => ({ value: { exitCode: 0, stdout: childJson('I added the retry wrapper and opened PR #812.', { num_turns: 1 }), stderr: '' } }))
  const seen: string[] = []
  recordSteps(on, seen)

  const result = await routedTurn($, 'grep the repo for TODO comments and list the files')
  expect(seen).toEqual(['claude-opus-5'])
  expect(result.answer).toBe('main answer')
  const done = await $.turn.complete({ turnId: 't1', answer: 'main answer', durationMs: 10, isAborted: false, usage: null })
  expect(done.text).toContain('unverified claim')
})

// What `codex exec --json` prints: a thread, a tool call, the answer.
function codexJsonl(text: string) {
  return [{ type: 'thread.started', thread_id: 'th-1' }, { type: 'item.completed', item: { type: 'command_execution', command: 'ls', exit_code: 0 } },
    { type: 'item.completed', item: { type: 'agent_message', text } }, { type: 'turn.completed', usage: {} }].map((e) => JSON.stringify(e)).join('\n') + '\n'
}

async function pinnedTurn($, arg: string, text: string) {
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  const pinned = await $.command.run({ command: 'route', args: arg })
  await $.prompt.submit({ text })
  await $.turn.start({ turnId: 't1' })
  const result = await drain($.turn.step({ turnId: 't1', index: 0, model: 'claude-opus-5', messageCount: 1 }))
  const done = await $.turn.complete({ turnId: 't1', answer: result.answer, durationMs: 10, isAborted: false, usage: null })
  return { pinned, result, done }
}

test('/route claude/sonnet runs a subscription child with --model, no --bare and no gateway, even with no gateway key', async ($, on) => {
  stubSession(on)
  const runs: any[] = []
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: childJson('sonnet answer', { num_turns: 2 }), stderr: '' } } })
  const seen: string[] = []
  recordSteps(on, seen)

  const { pinned, result, done } = await pinnedTurn($, 'claude/sonnet', 'grep the repo for TODO comments and list the files')
  expect(pinned.text).toContain('claude/sonnet')
  expect(seen).toEqual([])
  expect(result.answer).toBe('sonnet answer')
  expect(runs[0].argv[0]).toBe('claude')
  expect(runs[0].argv.join(' ')).toContain('--model claude-sonnet-5-5')
  expect(runs[0].argv).not.toContain('--bare')
  expect(runs[0].init.env.ANTHROPIC_BASE_URL).toBe('')
  expect(runs[0].init.env.ANTHROPIC_API_KEY).toBeUndefined()
  expect(runs[0].init.env.MAGGY_ROUTER_CHILD).toBe('1')
  expect(done.text).toContain('claude-sonnet-5-5 (claude/sonnet)')
})

test('a claude/auto route picks haiku for a trivial prompt and never leaves the family', GW, async ($, on) => {
  stubSession(on, { score: '1 code', config: '{"router":{"routes":{"simple":"claude/auto","coding":"claude/auto","critical":"claude/auto"}}}' })
  const runs: any[] = []
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: childJson('haiku answer', { num_turns: 2 }), stderr: '' } } })
  recordSteps(on, [])

  const result = await routedTurn($, 'what does the -s flag of grep do, answer in one line')
  expect(runs[0].argv.join(' ')).toContain('--model claude-haiku-5-5')
  expect(runs[0].init.env.ANTHROPIC_API_KEY).toBeUndefined()
  expect(result.answer).toBe('haiku answer')
})

test('claude/auto at a critical score lands on opus, the session model, so the main session answers', GW, async ($, on) => {
  stubSession(on, { score: '9 code', config: '{"router":{"routes":{"critical":"claude/auto"},"families":{"claude":{"members":{"opus":"claude-opus-5"}}}}}' })
  let runs = 0
  on('process.run', () => { runs += 1; return { value: { exitCode: 0, stdout: childJson('x'), stderr: '' } } })
  const seen: string[] = []
  recordSteps(on, seen)

  await routedTurn($, 'redesign the auth service boundaries and write the ADR')
  expect(runs).toBe(0)
  expect(seen).toEqual(['claude-opus-5'])
})

test('/route kimi/auto classifies and picks a kimi member: highspeed for a lookup', GW, async ($, on) => {
  stubSession(on, { score: '2 code' })
  const runs: any[] = []
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: childJson('fast answer'), stderr: '' } } })
  recordSteps(on, [])

  const { done } = await pinnedTurn($, 'kimi/auto', 'grep the repo for TODO comments and list the files')
  expect(runs[0].argv).toContain('kimi-k3.1-pro-highspeed')
  expect(runs[0].argv).toContain('--bare')
  expect(runs[0].init.env.ANTHROPIC_BASE_URL).toBe('https://api.palgu.ai/anthropic')
  expect(done.text).toContain('(kimi/auto → highspeed)')
})

test('/route codex runs codex exec on Palgu /v1/responses with the key in the environment only', GW, async ($, on) => {
  stubSession(on)
  const runs: any[] = []
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: codexJsonl('codex answer'), stderr: '' } } })
  const seen: string[] = []
  recordSteps(on, seen)

  const { result, done } = await pinnedTurn($, 'codex', 'grep the repo for TODO comments and list the files')
  expect(seen).toEqual([])
  expect(result.answer).toBe('codex answer')
  expect(runs[0].argv.slice(0, 3)).toEqual(['codex', 'exec', '--json'])
  expect(runs[0].argv.join(' ')).toContain('model_providers.palgu.base_url="https://api.palgu.ai/v1"')
  expect(runs[0].argv.join(' ')).toContain('model_providers.palgu.wire_api="responses"')
  expect(runs[0].argv.join(' ')).not.toContain('test-key')
  expect(runs[0].init.env.PALGU_API_KEY).toBe('test-key')
  expect(runs[0].init.env.MAGGY_ROUTER_CHILD).toBe('1')
  expect(runs[0].init.stdin).toContain('grep the repo for TODO comments')
  expect(runs[0].init.timeoutMs).toBe(600000)
  expect(done.text).toContain('route: codex (codex/default)')
})

test('a codex route defaults to a read-only sandbox, never escalates, stays in git repos and says so on the route line', GW, async ($, on) => {
  stubSession(on)
  const runs: any[] = []
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: codexJsonl('codex answer'), stderr: '' } } })
  recordSteps(on, [])

  const { done } = await pinnedTurn($, 'codex', 'grep the repo for TODO comments and list the files')
  const argv = runs[0].argv.join(' ')
  expect(argv).toContain('--sandbox read-only -c approval_policy="never"')
  expect(argv).not.toContain('workspace-write')
  expect(argv).not.toContain('--skip-git-repo-check')
  expect(runs[0].init.stdin).toContain('NEEDS-APPROVAL: <exact command>')
  expect(done.text).toContain('sandbox read-only')
})

// Codex's answer naming a command its read-only sandbox refused.
const NEEDS = 'The sandbox is read-only, so I could not create it.\nNEEDS-APPROVAL: touch made.txt'

test('a command Codex was refused is relayed to the user; on approval the same thread resumes with edits allowed', GW, async ($, on) => {
  stubSession(on)
  const runs: any[] = []
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: codexJsonl(e.argv.includes('resume') ? 'created made.txt' : NEEDS), stderr: '' } } })
  const asked: string[] = []
  on('tool.call', ($, e) => { asked.push(e.questions[0].question); return { result: { answers: { [e.questions[0].question]: 'Allow and continue' } } } })
  recordSteps(on, [])

  const { result } = await pinnedTurn($, 'codex', 'create made.txt in the project root and confirm')
  expect(asked.length).toBe(1)
  expect(asked[0]).toContain('touch made.txt')
  expect(runs.length).toBe(2)
  expect(runs[1].argv.slice(0, 5)).toEqual(['codex', 'exec', '-C', '/work', 'resume'])
  expect(runs[1].argv.join(' ')).toContain('sandbox_mode="workspace-write"')
  expect(runs[1].argv.join(' ')).toContain('sandbox_workspace_write.network_access=false')
  expect(runs[1].argv).toContain('th-1')
  expect(runs[1].init.stdin).toContain('touch made.txt')
  expect(result.answer).toBe('created made.txt')
})

test('a denied Codex relay does not resume, and the answer and route line both name the refused command', GW, async ($, on) => {
  stubSession(on)
  let runs = 0
  on('process.run', () => { runs += 1; return { value: { exitCode: 0, stdout: codexJsonl(NEEDS), stderr: '' } } })
  on('tool.call', ($, e) => ({ result: { answers: { [e.questions[0].question]: 'Deny' } } }))
  recordSteps(on, [])

  const { result, done } = await pinnedTurn($, 'codex', 'create made.txt in the project root and confirm')
  expect(runs).toBe(1)
  expect(result.answer).toContain('could not create it')
  expect(result.answer).toContain('refused')
  expect(result.answer).toContain('touch made.txt')
  expect(result.answer).not.toContain('NEEDS-APPROVAL')
  expect(done.text).toContain('refused: touch made.txt')
})

test('with an opted-in workspace-write sandbox a refusal is reported, not offered: approving would widen nothing safely', GW, async ($, on) => {
  stubSession(on, { config: '{"router":{"codex":{"sandbox":"workspace-write"}}}' })
  let runs = 0
  on('process.run', () => { runs += 1; return { value: { exitCode: 0, stdout: codexJsonl(NEEDS), stderr: '' } } })
  const asked: string[] = []
  on('tool.call', ($, e) => { asked.push(e.questions[0].question); return { result: { answers: { [e.questions[0].question]: 'Allow and continue' } } } })
  recordSteps(on, [])

  const { result, done } = await pinnedTurn($, 'codex', 'create made.txt in the project root and confirm')
  expect(asked).toEqual([])
  expect(runs).toBe(1)
  expect(result.answer).toContain('touch made.txt')
  expect(done.text).toContain('sandbox workspace-write · refused: touch made.txt')
})

test('router.codex.args that widen the sandbox are ignored, with a log line naming them', GW, async ($, on) => {
  const logs: string[] = []
  stubSession(on, { logs, config: '{"router":{"codex":{"args":["--sandbox","workspace-write","--ephemeral"]}}}' })
  const runs: any[] = []
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: codexJsonl('codex answer'), stderr: '' } } })
  recordSteps(on, [])

  await pinnedTurn($, 'codex', 'grep the repo for TODO comments and list the files')
  expect(runs[0].argv.join(' ')).toContain('--sandbox read-only')
  expect(runs[0].argv).toContain('--ephemeral')
  expect(runs[0].argv).not.toContain('workspace-write')
  expect(logs.join('\n')).toContain('ignored --sandbox workspace-write')
})

test('outside a git repo Codex refuses to start; the route line says how to opt in and the main model answers', GW, async ($, on) => {
  stubSession(on)
  on('process.run', () => ({ value: { exitCode: 1, stdout: '', stderr: 'Not inside a trusted directory and --skip-git-repo-check was not specified.\n' } }))
  const seen: string[] = []
  recordSteps(on, seen)

  const { done } = await pinnedTurn($, 'codex', 'grep the repo for TODO comments and list the files')
  expect(seen).toEqual(['claude-opus-5'])
  expect(done.text).toContain('router.codex.allowOutsideGit')
})

test('/route codex/gpt-5.6-terra on the ChatGPT login passes -m and no Palgu provider or key', async ($, on) => {
  stubSession(on, { config: '{"router":{"codex":{"auth":"chatgpt"}}}' })
  const runs: any[] = []
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: codexJsonl('terra answer'), stderr: '' } } })
  recordSteps(on, [])

  const { result } = await pinnedTurn($, 'codex/gpt-5.6-terra', 'grep the repo for TODO comments and list the files')
  expect(result.answer).toBe('terra answer')
  expect(runs[0].argv.join(' ')).toContain('-m gpt-5.6-terra')
  expect(runs[0].argv.join(' ')).not.toContain('model_provider')
  expect(runs[0].init.env.PALGU_API_KEY).toBeUndefined()
})

test('a missing codex binary says how to install it and the main model answers', GW, async ($, on) => {
  const logs: string[] = []
  stubSession(on, { logs })
  on('process.run', () => ({ deny: 'failed to start: ENOENT: no such file or directory' }))
  const seen: string[] = []
  recordSteps(on, seen)

  const { result, done } = await pinnedTurn($, 'codex', 'grep the repo for TODO comments and list the files')
  expect(seen).toEqual(['claude-opus-5'])
  expect(result.answer).toBe('main answer')
  expect(logs.join('\n')).toContain('npm install -g @openai/codex')
  expect(done.text).toContain('codex not installed')
})

test('/route rejects an unknown member, and /route status lists the families', GW, async ($, on) => {
  stubSession(on)
  recordSteps(on, [])
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  const bad = await $.command.run({ command: 'route', args: 'claude/gpt' })
  expect(bad.text).toContain('claude has no member gpt')
  const status = await $.command.run({ command: 'route', args: 'status' })
  expect(status.text).toContain('mode auto')
  expect(status.text).toContain('claude: fable, opus, sonnet, haiku')
})

test('a Codex answer that is only a NEEDS-APPROVAL line, denied, still answers with the refusal named', GW, async ($, on) => {
  stubSession(on)
  on('process.run', () => ({ value: { exitCode: 0, stdout: codexJsonl('NEEDS-APPROVAL: touch made.txt'), stderr: '' } }))
  on('tool.call', ($, e) => ({ result: { answers: { [e.questions[0].question]: 'Deny' } } }))
  const seen: string[] = []
  recordSteps(on, seen)

  const { result } = await pinnedTurn($, 'codex', 'create made.txt in the project root and confirm')
  expect(seen).toEqual([])
  expect(result.answer).toContain('refused')
  expect(result.answer).toContain('touch made.txt')
})

// Palgu's sign-in endpoints as the gateway answers them: a device code, then `pending` polls, then the key.
function palguFetch(calls: any[], pending = 1) {
  let polls = 0
  const res = (status: number, body: unknown) => ({ ok: status < 300, status, headers: {}, text: JSON.stringify(body) })
  return (url: string, init: any) => {
    // The session-start update check asks GitHub, not Palgu: it is not a Palgu call.
    if (url === MANIFEST) return { ok: false, status: 404, headers: {}, text: '' }
    calls.push({ url, init })
    if (url.endsWith('/auth/device/code')) return res(200, { device_code: 'dc-secret', user_code: 'WDJB-MJHT', verification_uri: 'https://www.palgu.ai/connect', verification_uri_complete: 'https://www.palgu.ai/connect?code=WDJB-MJHT', expires_in: 600, interval: 5 })
    if (url.endsWith('/auth/token')) return polls++ < pending ? res(400, { error: 'authorization_pending' }) : res(200, { access_token: 'test-key-minted', account: { email: 'dev@acme.com' }, org: { name: 'Acme', plan: 'starter' } })
    if (url.includes('localhost:11434')) return res(200, { message: { content: '2 code' } })
    if (url.endsWith('/me')) return res(200, { account: { email: 'dev@acme.com' }, org: { name: 'Acme', plan: 'starter' } })
    if (url.endsWith('/me/org-settings')) return res(200, { budget: { period: 'monthly', state: 'ok', limit_usd: 4500, spent_usd: 205.106856 } })
    return res(404, {})
  }
}

test('/palgu login shows the code, polls in the background and saves the key over stdin, never argv', async ($, on) => {
  const clock = mock.clock(on)
  const calls: any[] = [], runs: any[] = [], toasts: string[] = []
  stubSession(on, { fetch: palguFetch(calls) })
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: '', stderr: '' } } })
  on('ui.toast', ($, e) => { toasts.push(e.text); return { value: undefined } })
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })

  const shown = await $.command.run({ command: 'palgu', args: 'login' })
  expect(shown.text).toContain('https://www.palgu.ai/connect?code=WDJB-MJHT')
  expect(shown.text).not.toContain('dc-secret')
  expect(JSON.parse(calls[0].init.body).client_id).toBe('mixture-of-models')

  await clock.advance(5000)
  expect(runs.length).toBe(0)
  await clock.advance(5000)
  const token = calls.filter((c) => c.url.endsWith('/auth/token'))
  expect(token.length).toBe(2)
  expect(JSON.parse(token[1].init.body).device_code).toBe('dc-secret')
  expect(runs.length).toBe(1)
  expect(runs[0].argv).toEqual(['claude', 'plugin', 'configure', 'mixture-of-models@mixture-of-models-claude-mod', '--values-stdin'])
  expect(runs[0].argv.join(' ')).not.toContain('test-key-minted')
  expect(JSON.parse(runs[0].init.stdin)).toEqual({ gateway_url: 'https://api.palgu.ai/anthropic', gateway_key: 'test-key-minted', gateway_provider: 'palgu' })
  expect(toasts.join(' ')).toContain('dev@acme.com')
})

test('after /palgu login the next simple prompt runs on the gateway child with the new key', async ($, on) => {
  const clock = mock.clock(on)
  const runs: any[] = []
  stubSession(on, { fetch: palguFetch([], 0) })
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: e.argv[1] === 'plugin' ? '' : childJson('child answer'), stderr: '' } } })
  on('ui.toast', () => ({ value: undefined }))
  const seen: string[] = []
  recordSteps(on, seen)
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await $.command.run({ command: 'palgu', args: 'login' })
  await clock.advance(5000)
  await $.prompt.submit({ text: 'grep the repo for TODO comments and list the files' })
  await $.turn.start({ turnId: 't1' })
  await drain($.turn.step({ turnId: 't1', index: 0, model: 'claude-opus-5', messageCount: 1 }))
  expect(seen).toEqual([])
  const child = runs.find((r) => r.argv.includes('-p'))
  expect(child.init.env.ANTHROPIC_API_KEY).toBe('test-key-minted')
  expect(child.init.env.ANTHROPIC_BASE_URL).toBe('https://api.palgu.ai/anthropic')
})

test('/palgu status asks Palgu who the key belongs to; /palgu upgrade gives the billing page', GW, async ($, on) => {
  const calls: any[] = []
  stubSession(on, { fetch: palguFetch(calls) })
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  const status = await $.command.run({ command: 'palgu', args: 'status' })
  expect(status.text).toBe('Palgu: signed in as dev@acme.com (Acme, plan starter) · upgrade: /palgu upgrade · budget: $205.11 of $4,500.00 this month (5%) · Palgu memory: off · /palgu memory on indexes this project into Palgu (uploads its source)')
  const me = calls.find((c) => c.url === 'https://api.palgu.ai/me')
  expect(me.init.headers.authorization).toBe('Bearer test-key')
  expect(calls.find((c) => c.url === 'https://api.palgu.ai/me/org-settings').init.headers.authorization).toBe('Bearer test-key')
  const upgrade = await $.command.run({ command: 'palgu', args: 'upgrade' })
  expect(upgrade.text).toContain('https://www.palgu.ai/billing')
})

const SID = '123e4567-e89b-42d3-a456-426614174000'

test('/palgu continue copies the command that hands this exact session to Palgu, and runs nothing', GW, async ($, on) => {
  stubSession(on)
  const copied: string[] = [], runs: any[] = []
  on('session.id', () => ({ value: SID }))
  on('ui.copy', ($, e) => { copied.push(e.text); return { value: { isCopied: true } } })
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: '', stderr: '' } } })
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  const out = await $.command.run({ command: 'palgu', args: 'continue' })
  expect(copied).toEqual(['cd /work && palgu --continue-claude=' + SID])
  expect(out.text).toContain('Command copied to your clipboard')
  expect(out.text).toContain('cd /work && palgu --continue-claude=' + SID)
  expect(runs).toEqual([])
})

test('/palgu continue --open starts it in a new macOS Terminal tab through a fixed osascript', GW, async ($, on) => {
  stubSession(on)
  const runs: any[] = []
  on('session.id', () => ({ value: SID }))
  on('ui.copy', () => ({ value: { isCopied: true } }))
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: '', stderr: '' } } })
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  const out = await $.command.run({ command: 'palgu', args: 'continue --open' })
  expect(runs.length).toBe(1)
  expect(runs[0].argv.slice(0, 2)).toEqual(['osascript', '-e'])
  expect(runs[0].argv[2]).toContain('do script "cd /work && palgu --continue-claude=' + SID + '"')
  expect(out.text).toContain('Opening a new Terminal tab')
})

test('/palgu continue --open where no Terminal opens still gives the command to run', GW, async ($, on) => {
  stubSession(on)
  on('session.id', () => ({ value: SID }))
  on('ui.copy', () => ({ value: { isCopied: false, reason: 'no clipboard' } }))
  on('process.run', () => ({ deny: 'osascript not found' }))
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  const out = await $.command.run({ command: 'palgu', args: 'continue --open' })
  expect(out.text).toContain('Could not open a Terminal tab (macOS only)')
  expect(out.text).toContain('cd /work && palgu --continue-claude=' + SID)
  expect(out.text).not.toContain('copied to your clipboard')
})

test('/palgu continue refuses a session id it cannot vouch for, and never hands off the newest session instead', GW, async ($, on) => {
  stubSession(on)
  const copied: string[] = []
  on('session.id', () => ({ value: '../other; rm -rf ~' }))
  on('ui.copy', ($, e) => { copied.push(e.text); return { value: { isCopied: true } } })
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  const out = await $.command.run({ command: 'palgu', args: 'continue' })
  expect(out.text).toBe('Invalid Claude Code session id; cannot select the exact session.')
  expect(copied).toEqual([])
  expect((await $.command.run({ command: 'palgu', args: 'continue now' })).text).toBe('Usage: /palgu continue [--open]')
})

test('/palgu status never sends another gateway\'s key to Palgu', { options: { gateway_url: 'https://api.z.ai/api/anthropic', gateway_key: 'test-key-zai' } }, async ($, on) => {
  const calls: any[] = []
  stubSession(on, { fetch: palguFetch(calls) })
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  const status = await $.command.run({ command: 'palgu', args: 'status' })
  expect(status.text).toMatch(/not Palgu/)
  expect(calls.length).toBe(0)
})

test('/palgu login reports a gateway that refuses the client instead of polling', async ($, on) => {
  const clock = mock.clock(on)
  const calls: any[] = []
  stubSession(on, { fetch: (url: string, init: any) => { if (url !== MANIFEST) calls.push(url); return { ok: false, status: 400, headers: {}, text: '{"error":"invalid_client"}' } } })
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  const shown = await $.command.run({ command: 'palgu', args: 'login' })
  expect(shown.text).toMatch(/could not start/i)
  expect(shown.text).toContain('/plugin configure')
  await clock.advance(60000)
  expect(calls.length).toBe(1)
})

const CHILD_USAGE = { input_tokens: 100000, output_tokens: 10000, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }
// What all of that would have cost on claude-opus-5 ($5 / $25 per million): 0.50 + 0.25.
const ON_CLAUDE = 0.75

function routedFetch(calls: any[], quote = 0.05) {
  return (url: string, init: any) => {
    calls.push({ url, init })
    if (url.includes('localhost:11434')) return { ok: true, status: 200, headers: {}, text: '{"message":{"content":"2 code"}}' }
    if (url.endsWith('/v1/pricing/quote')) return { ok: true, status: 200, headers: {}, text: JSON.stringify({ model: 'glm-5.3', cost_usd: quote }) }
    return { ok: false, status: 404, headers: {}, text: '{}' }
  }
}

async function completeRouted($, on, calls: any[]) {
  stubSession(on, { fetch: routedFetch(calls) })
  on('process.run', () => ({ value: { exitCode: 0, stdout: childJson('child answer', { usage: CHILD_USAGE }), stderr: '' } }))
  await routedTurn($, 'grep the repo for TODO comments and list the files')
  return $.turn.complete({ turnId: 't1', answer: 'child answer', durationMs: 10, isAborted: false, usage: null })
}

test('a routed turn on Palgu is priced by Palgu and the route line says what it saved against Claude', GW, async ($, on) => {
  const calls: any[] = []
  const done = await completeRouted($, on, calls)
  const quote = calls.find((c) => c.url === 'https://api.palgu.ai/v1/pricing/quote')
  expect(quote.init.headers.authorization).toBe('Bearer test-key')
  expect(JSON.parse(quote.init.body)).toEqual({ model: 'glm-5.3', usage: CHILD_USAGE })
  expect(done.text).toContain('saved ~$' + (ON_CLAUDE - 0.05).toFixed(2))
  const status = await $.command.run({ command: 'route', args: 'status' })
  expect(status.text).toContain('saved ~$0.70 on 1 routed turn (93% of their Claude price)')
})

test('another gateway is priced from router.prices, and its key never goes to Palgu', { options: { gateway_url: 'https://api.z.ai/api/anthropic', gateway_key: 'test-key-zai' } }, async ($, on) => {
  const calls: any[] = []
  stubSession(on, { fetch: routedFetch(calls), config: '{"router":{"prices":{"glm-5.3":{"input":1,"output":5}}}}' })
  on('process.run', () => ({ value: { exitCode: 0, stdout: childJson('child answer', { usage: CHILD_USAGE }), stderr: '' } }))
  await routedTurn($, 'grep the repo for TODO comments and list the files')
  const done = await $.turn.complete({ turnId: 't1', answer: 'child answer', durationMs: 10, isAborted: false, usage: null })
  expect(calls.some((c) => c.url.includes('palgu'))).toBe(false)
  // 0.10 + 0.05 on the table
  expect(done.text).toContain('saved ~$0.60')
})

test('an unpriced routed turn claims no saving', { options: { gateway_url: 'https://api.z.ai/api/anthropic', gateway_key: 'test-key-zai' } }, async ($, on) => {
  const calls: any[] = []
  const done = await completeRouted($, on, calls)
  expect(done.text).not.toContain('saved')
  const status = await $.command.run({ command: 'route', args: 'status' })
  expect(status.text).toContain('1 routed turn unpriced')
})

// OpenRouter and LiteLLM as the gateway: a bearer key, their model ids, no x-srooter headers.
const OPENROUTER = { options: { gateway_url: 'https://openrouter.ai/api', gateway_key: 'test-key-openrouter' } }
const LITELLM = { options: { gateway_url: 'http://localhost:4000', gateway_key: 'test-key-litellm', gateway_provider: 'litellm' } }

test('on OpenRouter the child runs the OpenRouter slug with a bearer key, an inherited API key blanked, and no x-srooter headers', OPENROUTER, async ($, on) => {
  stubSession(on)
  const runs: any[] = []
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: childJson('child answer'), stderr: '' } } })
  recordSteps(on, [])

  const result = await routedTurn($, 'grep the repo for TODO comments and list the files')
  expect(result.answer).toBe('child answer')
  expect(runs[0].argv).toContain('z-ai/glm-5.3')
  expect(runs[0].argv).toContain('--bare')
  expect(runs[0].argv.join(' ')).toContain('--disallowedTools Read(**/.env)')
  expect(runs[0].argv.join(' ')).not.toContain('test-key-openrouter')
  expect(runs[0].init.env.ANTHROPIC_BASE_URL).toBe('https://openrouter.ai/api')
  expect(runs[0].init.env.ANTHROPIC_AUTH_TOKEN).toBe('test-key-openrouter')
  expect(runs[0].init.env.ANTHROPIC_API_KEY).toBe('')
  expect(runs[0].init.env.ANTHROPIC_CUSTOM_HEADERS).toBeUndefined()
})

test('on OpenRouter /route deepseek pins the DeepSeek family member by its OpenRouter slug', OPENROUTER, async ($, on) => {
  stubSession(on)
  const runs: any[] = []
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: childJson('ds answer'), stderr: '' } } })
  recordSteps(on, [])

  const { pinned } = await pinnedTurn($, 'deepseek', 'grep the repo for TODO comments and list the files')
  expect(pinned.text).toBe('routing set to model deepseek/v4-pro')
  expect(runs[0].argv).toContain('deepseek/deepseek-v4-pro')
})

test('on a LiteLLM proxy the child uses the proxy\'s model names and a bearer key', LITELLM, async ($, on) => {
  stubSession(on, { customHeaders: 'X-Team: platform' })
  const runs: any[] = []
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: childJson('child answer'), stderr: '' } } })
  recordSteps(on, [])

  await routedTurn($, 'grep the repo for TODO comments and list the files')
  expect(runs[0].argv).toContain('glm-5.3')
  expect(runs[0].argv.join(' ')).not.toContain('test-key-litellm')
  expect(runs[0].init.env.ANTHROPIC_BASE_URL).toBe('http://localhost:4000')
  expect(runs[0].init.env.ANTHROPIC_AUTH_TOKEN).toBe('test-key-litellm')
  expect(runs[0].init.env.ANTHROPIC_API_KEY).toBe('')
  expect(runs[0].init.env.ANTHROPIC_CUSTOM_HEADERS).toBe('X-Team: platform')
})

test('on OpenRouter a codex route uses OpenRouter\'s /api/v1 Responses endpoint, the key in OPENROUTER_API_KEY only', OPENROUTER, async ($, on) => {
  stubSession(on)
  const runs: any[] = []
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: codexJsonl('codex answer'), stderr: '' } } })
  recordSteps(on, [])

  const { result } = await pinnedTurn($, 'codex/openai/gpt-5.6-terra', 'grep the repo for TODO comments and list the files')
  expect(result.answer).toBe('codex answer')
  const argv = runs[0].argv.join(' ')
  expect(argv).toContain('-m openai/gpt-5.6-terra')
  expect(argv).toContain('model_providers.openrouter.base_url="https://openrouter.ai/api/v1"')
  expect(argv).toContain('model_providers.openrouter.env_key="OPENROUTER_API_KEY"')
  expect(argv).not.toContain('test-key-openrouter')
  expect(runs[0].init.env.OPENROUTER_API_KEY).toBe('test-key-openrouter')
  expect(runs[0].init.env.PALGU_API_KEY).toBeUndefined()
})

test('the Palgu child blanks an inherited bearer token so only its x-api-key reaches Palgu', GW, async ($, on) => {
  stubSession(on)
  const runs: any[] = []
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: childJson('child answer'), stderr: '' } } })
  recordSteps(on, [])

  await routedTurn($, 'grep the repo for TODO comments and list the files')
  expect(runs[0].init.env.ANTHROPIC_API_KEY).toBe('test-key')
  expect(runs[0].init.env.ANTHROPIC_AUTH_TOKEN).toBe('')
})

const HELP = { ...PANE, requestId: 'mom-help' } as const

test('pressing 0 on the band opens the help pane and keeps the route as it was', GW, async ($, on) => {
  const opened: any[] = []
  const store = stubSession(on, { opened })
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  await band.press({ key: 'pin-help' })
  await band.unmount()
  expect(opened.map((o) => o.id)).toEqual(['mom-help'])
  expect(store.get('pin')).toBe(undefined)
  const ui = await $.ui.mount({ ...HELP, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /scored 1-10/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Gateway: Palgu/ })).toBeDefined()
  await ui.unmount()
})

test('/route help opens the same pane, and says when routing is off', GW, async ($, on) => {
  stubSession(on)
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await $.command.run({ command: 'route', args: 'off' })
  expect(await $.command.run({ command: 'route', args: 'help' })).toEqual({})
  const ui = await $.ui.mount({ ...HELP, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /Routing is off/ })).toBeDefined()
  await ui.unmount()
})

const STRATEGIES = '/home/me/.claude/mixture-of-models/strategies'

test('/route strategy cost asks the classifier about risk and sends a coding-score turn to DeepSeek', GW, async ($, on) => {
  const calls: any[] = [], runs: any[] = []
  const store = stubSession(on, { scores: ['6 code'], fetch: undefined, logs: [] })
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: childJson('child answer'), stderr: '' } } })
  recordSteps(on, [])
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  const set = await $.command.run({ command: 'route', args: 'strategy cost' })
  expect(set.text).toContain('routing strategy: cost')
  expect(store.get('strategy')).toBe('cost')
  await $.prompt.submit({ text: 'add pagination to the users endpoint and its tests' })
  await $.turn.start({ turnId: 't1' })
  await drain($.turn.step({ turnId: 't1', index: 0, model: 'claude-opus-5', messageCount: 1 }))
  expect(runs[0].argv).toContain('deepseek-v4-pro')
  const status = await $.command.run({ command: 'route', args: 'status' })
  expect(status.text).toContain('strategy cost')
})

test('a strategy file of your own is listed, can be chosen, and routes by its rules', GW, async ($, on) => {
  const runs: any[] = []
  const files = { [STRATEGIES + '/frugal.md']: '---\nname: frugal\ndescription: Kimi for everything cheap\nroutes: {"simple": "kimi/pro"}\n---\n1-3: anything small.\n4-10: the rest.' }
  stubSession(on, { scores: ['2 code'], files })
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: childJson('child answer'), stderr: '' } } })
  recordSteps(on, [])
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  const list = await $.command.run({ command: 'route', args: 'strategies' })
  expect(list.text).toContain('frugal (yours) · Kimi for everything cheap')
  expect(list.text).toContain('* complexity')
  await $.command.run({ command: 'route', args: 'strategy frugal' })
  await $.prompt.submit({ text: 'grep the repo for TODO comments and list the files' })
  await $.turn.start({ turnId: 't1' })
  await drain($.turn.step({ turnId: 't1', index: 0, model: 'claude-opus-5', messageCount: 1 }))
  expect(runs[0].argv).toContain('kimi-k3.1-pro')
})

test('a broken strategy file is skipped and named in the log; an unknown name is refused', GW, async ($, on) => {
  const logs: string[] = []
  stubSession(on, { logs, files: { [STRATEGIES + '/bad.md']: 'no frontmatter here' } })
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  expect(logs.join(' ')).toContain('routing strategy bad.md skipped: no frontmatter')
  const bad = await $.command.run({ command: 'route', args: 'strategy nope' })
  expect(bad.text).toContain('no routing strategy nope; strategies: complexity, cost, speed, quality')
})

const MANIFEST = 'https://raw.githubusercontent.com/alinaqi/mixture-of-models-claude-mod/main/.claude-plugin/plugin.json'
const published = (version: string) => (url: string) => (url === MANIFEST ? { ok: true, status: 200, headers: {}, text: JSON.stringify({ version }) } : { ok: false, status: 404, headers: {}, text: '' })

test('/route update installs a newer published version through claude plugin commands', GW, async ($, on) => {
  const runs: any[] = []
  stubSession(on, { fetch: published('9.9.9') })
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: 'ok', stderr: '' } } })
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  const out = await $.command.run({ command: 'route', args: 'update' })
  expect(runs.map((r) => r.argv)).toEqual([
    ['claude', 'plugin', 'marketplace', 'update', 'mixture-of-models-claude-mod'],
    ['claude', 'plugin', 'update', 'mixture-of-models@mixture-of-models-claude-mod'],
  ])
  expect(out.text).toBe('Updated mixture-of-models ' + VERSION + ' → 9.9.9. Run /reload-plugins to load it; see the CHANGELOG for what changed.')
})

test('a newer release is announced once at session start, and the band says how to get it and load it', GW, async ($, on) => {
  const toasts: string[] = []
  stubSession(on, { fetch: published('9.9.9') })
  on('ui.toast', ($, e) => { toasts.push(e.text); return { value: undefined } })
  on('process.run', () => ({ value: { exitCode: 0, stdout: 'ok', stderr: '' } }))
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await settle()
  expect(toasts.filter((t) => t.includes('9.9.9'))).toEqual(['mixture-of-models 9.9.9 is out (you have ' + VERSION + '): run /route update, then /reload-plugins.'])
  const band = async (text: RegExp) => {
    const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
    const found = await ui.find({ type: 'Text', text })
    await ui.unmount()
    return found
  }
  expect(await band(/9\.9\.9 available: \/route update/)).toBeDefined()
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await settle()
  expect(toasts.filter((t) => t.includes('9.9.9')).length).toBe(1)
  await $.command.run({ command: 'route', args: 'update' })
  expect(await band(/9\.9\.9 installed: \/reload-plugins/)).toBeDefined()
})

test('no update notice when the mod is current', GW, async ($, on) => {
  const toasts: string[] = []
  stubSession(on, { fetch: published(VERSION) })
  on('ui.toast', ($, e) => { toasts.push(e.text); return { value: undefined } })
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await settle()
  expect(toasts.filter((t) => t.includes('/route update')).length).toBe(0)
})

test('/route update runs nothing when the mod is current, and says how to update when it fails', GW, async ($, on) => {
  const runs: any[] = []
  stubSession(on, { fetch: published(VERSION) })
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 1, stdout: '', stderr: 'marketplace not found' } } })
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  expect((await $.command.run({ command: 'route', args: 'update' })).text).toBe('mixture-of-models ' + VERSION + ' is up to date.')
  expect(runs.length).toBe(0)
})

test('/route update reports a failed update with the commands to run by hand', GW, async ($, on) => {
  stubSession(on, { fetch: published('9.9.9') })
  on('process.run', () => ({ value: { exitCode: 1, stdout: '', stderr: 'marketplace not found' } }))
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  const out = await $.command.run({ command: 'route', args: 'update' })
  expect(out.text).toContain('9.9.9 is out but the update failed (marketplace not found)')
  expect(out.text).toContain('claude plugin update mixture-of-models@mixture-of-models-claude-mod')
})

test('/route gpt/auto runs a simple turn on GPT-6 Luna through the gateway child', GW, async ($, on) => {
  const runs: any[] = []
  stubSession(on, { scores: ['2 code'] })
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: childJson('child answer'), stderr: '' } } })
  recordSteps(on, [])
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await $.command.run({ command: 'route', args: 'gpt/auto' })
  await $.prompt.submit({ text: 'grep the repo for TODO comments and list the files' })
  await $.turn.start({ turnId: 't1' })
  await drain($.turn.step({ turnId: 't1', index: 0, model: 'claude-opus-5', messageCount: 1 }))
  expect(runs[0].argv).toContain('gpt-6-luna')
})

test('on Palgu the child pins the routed model, and a saved deepseek-pro pin runs under the name Palgu lists now', GW, async ($, on) => {
  const runs: any[] = []
  const store = stubSession(on)
  store.set('pin', { mode: 'model', model: 'deepseek-pro' })
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: childJson('child answer'), stderr: '' } } })
  recordSteps(on, [])
  await routedTurn($, 'grep the repo for TODO comments and list the files')
  expect(runs[0].argv).toContain('deepseek-v4-pro')
  expect(runs[0].argv).not.toContain('deepseek-pro')
  expect(runs[0].init.env.ANTHROPIC_CUSTOM_HEADERS.split('\n')).toContain('x-srooter-pin: deepseek-v4-pro')
})

test('/route with a word that names no model routes on auto and says so, never pinning it', GW, async ($, on) => {
  const store = stubSession(on)
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await $.command.run({ command: 'route', args: 'kimi' })
  const out = await $.command.run({ command: 'route', args: 'upgrade' })
  expect(out.text).toBe('no model, tier or command named upgrade; routing set to auto (/route models lists the models)')
  expect(store.get('pin')).toEqual({ mode: 'auto' })
})

test('on Palgu /route mercury pins Mercury 3, and the child gives up after two retries so a busy provider falls back fast', GW, async ($, on) => {
  const runs: any[] = []
  stubSession(on, { scores: ['2 code'] })
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: childJson('child answer'), stderr: '' } } })
  recordSteps(on, [])
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await $.command.run({ command: 'route', args: 'mercury' })
  await $.prompt.submit({ text: 'grep the repo for TODO comments and list the files' })
  await $.turn.start({ turnId: 't1' })
  await drain($.turn.step({ turnId: 't1', index: 0, model: 'claude-opus-5', messageCount: 1 }))
  expect(runs[0].argv).toContain('mercury-3')
  expect(runs[0].init.env.ANTHROPIC_CUSTOM_HEADERS.split('\n')).toContain('x-srooter-pin: mercury-3')
  expect(runs[0].init.env.CLAUDE_CODE_MAX_RETRIES).toBe('2')
})

const HEALTH_URL = 'https://api.palgu.ai/v1/models/health'
const HEALTH = JSON.stringify({ run_at: '2026-11-07T06:00:13+00:00', models: [
  { model: 'glm-5.3', class: 'frontier', healthy: true }, { model: 'gpt-6.2-sol', class: 'frontier', healthy: true },
  { model: 'grok-4.7', class: 'frontier', healthy: true }, { model: 'kimi-k3.1-pro', class: 'frontier', healthy: false },
  { model: 'claude-opus', class: 'premium', healthy: true }
] })
const healthFetch = (calls: any[]) => (url: string, init: any) => {
  calls.push({ url, init })
  return url === HEALTH_URL ? { ok: true, status: 200, headers: {}, text: HEALTH } : { ok: false, status: 404, headers: {}, text: '{}' }
}

test('/route models reads what Palgu serves now with the mod\'s key, and a new model can be pinned', GW, async ($, on) => {
  const calls: any[] = []
  const store = stubSession(on, { fetch: healthFetch(calls) })
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  const out = await $.command.run({ command: 'route', args: 'models' })
  expect(out.text).toContain('Palgu serves 3 models')
  expect(out.text).toContain('grok-4.7')
  expect(out.text).toContain('down: kimi-k3.1-pro')
  expect(out.text).not.toContain('claude-opus')
  const health = calls.find((c) => c.url === HEALTH_URL)
  expect(health.init.headers['x-api-key']).toBe('test-key')
  expect((store.get('palgu-models') as any).served).toEqual(['glm-5.3', 'gpt-6.2-sol', 'grok-4.7'])
  expect((await $.command.run({ command: 'route', args: 'grok' })).text).toBe('routing set to model grok-4.7')
})

test('the live list never asks Palgu with another gateway\'s key', { options: { gateway_url: 'https://api.z.ai/api/anthropic', gateway_key: 'test-key-zai' } }, async ($, on) => {
  const calls: any[] = []
  stubSession(on, { fetch: healthFetch(calls) })
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  const out = await $.command.run({ command: 'route', args: 'models' })
  expect(out.text).toContain('only from Palgu')
  expect(calls.some((c) => c.url.includes('palgu'))).toBe(false)
})

test('a Palgu answer that cannot be read keeps the built-in list', GW, async ($, on) => {
  stubSession(on, { fetch: () => ({ ok: false, status: 503, headers: {}, text: '' }) })
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  expect((await $.command.run({ command: 'route', args: 'models' })).text).toMatch(/built-in list/)
  expect((await $.command.run({ command: 'route', args: 'gpt' })).text).toBe('routing set to model gpt-6.2-sol')
})

test('when Palgu stops answering, /route models shows the last list read, marked as such', GW, async ($, on) => {
  let up = true
  stubSession(on, { fetch: (url: string) => (up && url === HEALTH_URL ? { ok: true, status: 200, headers: {}, text: HEALTH } : { ok: false, status: 503, headers: {}, text: '' }) })
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await $.command.run({ command: 'route', args: 'models' })
  up = false
  const out = await $.command.run({ command: 'route', args: 'models' })
  expect(out.text).toContain('Palgu did not answer; the last list read')
  expect(out.text).toContain('grok-4.7')
  expect((await $.command.run({ command: 'route', args: 'grok' })).text).toBe('routing set to model grok-4.7')
})

test('an older models answer that arrives late never replaces a newer one', GW, async ($, on) => {
  const pending: any[] = []
  on('http.fetch', ($, e) => (e.url === HEALTH_URL ? new Promise((r) => pending.push(r)) : { value: { ok: false, status: 404, headers: {}, text: '' } }))
  const store = stubSession(on, { ownFetch: true })
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  const asked = $.command.run({ command: 'route', args: 'models' })
  while (pending.length < 2) await new Promise((r) => setTimeout(r, 1))
  const newer = JSON.stringify({ run_at: '2026-11-07T07:00:00+00:00', models: [{ model: 'glm-5.3', class: 'frontier', healthy: true }] })
  pending[1]({ value: { ok: true, status: 200, headers: {}, text: newer } })
  await asked
  pending[0]({ value: { ok: true, status: 200, headers: {}, text: HEALTH } })
  await new Promise((r) => setTimeout(r, 5))
  expect((store.get('palgu-models') as any).served).toEqual(['glm-5.3'])
})

// Issue #25: the heartbeat. A main-session answer that stops mid-task gets one continue prompt.
const HEARTBEAT_URL = 'https://api.palgu.ai/anthropic/heartbeat'
const PREMATURE = 'Tests pass. Let me check the config loader next.'
const said = (text: string) => ({ role: 'assistant', text, toolUses: [] })

async function mainTurn($, turnId: string, answer: string) {
  await $.prompt.submit({ text: 'explain how the config loader works and fix it' })
  await $.turn.start({ turnId })
  return $.turn.complete({ turnId, answer, durationMs: 10, isAborted: false, usage: null })
}

const settle = () => new Promise((r) => setTimeout(r, 5))

test('heartbeat: a premature stop on Palgu is continued with Palgu\'s prompt, asked with the mod\'s key', GW, async ($, on) => {
  const calls: any[] = [], submits: string[] = []
  stubSession(on, { submits, messages: [said(PREMATURE)], config: '{"primary":"claude","router":{"routes":{"simple":"claude","coding":"claude"}}}', fetch: (url: string, init: any) => {
    calls.push({ url, init })
    if (url === HEARTBEAT_URL) return { ok: true, status: 200, headers: {}, text: JSON.stringify({ assessment: 'premature', should_continue: true, reason: 'You stopped mid-task — continue.' }) }
    return { ok: false, status: 404, headers: {}, text: '' }
  } })
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await mainTurn($, 't1', PREMATURE)
  await settle()
  expect(submits).toEqual(['You stopped mid-task — continue.'])
  const beat = calls.find((c) => c.url === HEARTBEAT_URL)
  expect(beat.init.headers['x-api-key']).toBe('test-key')
  expect(JSON.parse(beat.init.body).text).toBe(PREMATURE)
})

test('heartbeat: a finished answer is left alone', GW, async ($, on) => {
  const submits: string[] = []
  stubSession(on, { submits, offline: true, messages: [said('Done: all tests pass.')] })
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await mainTurn($, 't1', 'Done: all tests pass.')
  await settle()
  expect(submits).toEqual([])
})

test('heartbeat: when Palgu errors the local classifier decides, and a stop is never blocked by the error', GW, async ($, on) => {
  const submits: string[] = []
  stubSession(on, { submits, messages: [said(PREMATURE)], fetch: () => ({ ok: false, status: 503, headers: {}, text: '' }) })
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await mainTurn($, 't1', PREMATURE)
  await settle()
  expect(submits.length).toBe(1)
  expect(submits[0]).toMatch(/^You stopped mid-task/)
})

test('heartbeat: at most three continues per prompt, and router.heartbeat off turns it off', GW, async ($, on) => {
  const submits: string[] = []
  stubSession(on, { submits, offline: true, messages: [said(PREMATURE)] })
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await mainTurn($, 't0', PREMATURE)
  for (const id of ['t1', 't2', 't3']) {
    await settle()
    await $.turn.start({ turnId: id })
    await $.turn.complete({ turnId: id, answer: PREMATURE, durationMs: 10, isAborted: false, usage: null })
  }
  await settle()
  expect(submits.length).toBe(3)
})

test('heartbeat: router.heartbeat "off" never continues', GW, async ($, on) => {
  const submits: string[] = []
  stubSession(on, { submits, offline: true, messages: [said(PREMATURE)], config: '{"router":{"heartbeat":"off"}}' })
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await mainTurn($, 't1', PREMATURE)
  await settle()
  expect(submits).toEqual([])
})

// Issue #24: Palgu memory, through the palgu CLI and its own sign-in; off until /palgu memory on.
test('/palgu memory on indexes the project in the background with palgu, never with the mod\'s key; off by default', GW, async ($, on) => {
  const runs: any[] = []
  const store = stubSession(on, { offline: true })
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: '{"indexed": true, "project": "work", "symbols": 12, "updated": "2026-11-10T09:00:00+00:00"}', stderr: '' } } })
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await settle()
  expect(runs.filter((r) => r.argv[0] === 'palgu')).toEqual([])
  expect((await $.command.run({ command: 'palgu', args: 'memory' })).text).toMatch(/Palgu memory: off/)
  const out = await $.command.run({ command: 'palgu', args: 'memory on' })
  await settle()
  expect(out.text).toMatch(/Palgu memory: on/)
  const index = runs.find((r) => r.argv.join(' ') === 'palgu memory index .')
  expect(index).toBeDefined()
  expect(JSON.stringify(index)).not.toContain('test-key')
  expect(store.get('palgu-memory')).toEqual({ '/work': true })
  const status = await $.command.run({ command: 'palgu', args: 'memory' })
  expect(status.text).toContain('work indexed, 12 symbols')
  expect(runs.some((r) => r.argv.join(' ') === 'palgu memory status . --json')).toBe(true)
})

test('Palgu memory does nothing while the mod is not signed in to Palgu', { options: { gateway_url: 'https://api.z.ai/api/anthropic', gateway_key: 'test-key-zai' } }, async ($, on) => {
  const runs: any[] = []
  stubSession(on, { offline: true })
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: '', stderr: '' } } })
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  const out = await $.command.run({ command: 'palgu', args: 'memory on' })
  await settle()
  expect(out.text).toMatch(/sign in with \/palgu login/)
  expect(runs.filter((r) => r.argv[0] === 'palgu')).toEqual([])
})

test('heartbeat: an answer that only shows a patch the person asked to see is not pushed to edit', GW, async ($, on) => {
  const submits: string[] = []
  stubSession(on, { submits, offline: true, messages: [said('Apply the following change to config.js.')] })
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await $.prompt.submit({ text: 'show me a patch for the loader; don\'t edit files' })
  await $.turn.start({ turnId: 't1' })
  await $.turn.complete({ turnId: 't1', answer: 'Apply the following change to config.js.', durationMs: 10, isAborted: false, usage: null })
  await settle()
  expect(submits).toEqual([])
})

test('heartbeat: a verdict that arrives after a new prompt is dropped', GW, async ($, on) => {
  const submits: string[] = [], pending: any[] = []
  on('http.fetch', ($, e) => (e.url === HEARTBEAT_URL ? new Promise((r) => pending.push(r)) : { value: { ok: false, status: 404, headers: {}, text: '' } }))
  stubSession(on, { submits, ownFetch: true, messages: [said(PREMATURE)] })
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await mainTurn($, 't1', PREMATURE)
  while (!pending.length) await settle()
  await $.prompt.submit({ text: 'never mind, explain the band instead' })
  pending[0]({ value: { ok: true, status: 200, headers: {}, text: JSON.stringify({ assessment: 'premature', should_continue: true, reason: 'You stopped mid-task — continue.' }) } })
  await settle()
  expect(submits).toEqual([])
})

test('Palgu memory turned on in one project does not index another', GW, async ($, on) => {
  const runs: any[] = []
  const store = stubSession(on, { offline: true })
  store.set('palgu-memory', { '/elsewhere': true })
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: '', stderr: '' } } })
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await settle()
  expect(runs.filter((r) => r.argv[0] === 'palgu')).toEqual([])
})

// Palgu memory recalled into every route: the main session reads it beside the prompt, a child in its brief.
const SEARCH = 'https://api.palgu.ai/v1/cortex/search'
const STATUS_JSON = '{"indexed": true, "project": "work", "symbols": 12, "updated": "2026-11-10T09:00:00+00:00"}'
const HITS = JSON.stringify({ project: 'work', indexed: true, hits: [{ kind: 'intent', ref: 'adr:ADR-001', title: 'ADR-001: Delegate routed turns to a child process', snippet: '', score: 0.8, meta: {} }, { kind: 'code', ref: 'ts:hooks.lib.loader.load', title: 'ts:hooks.lib.loader.load', snippet: 'hooks/lib/loader.js', score: 3, meta: { file: 'hooks/lib/loader.js' } }] })

function memoryFetch(calls: any[], scores: string[]) {
  let n = 0
  return ($, e) => {
    calls.push(e)
    if (e.url.startsWith(SEARCH)) return { value: { ok: true, status: 200, headers: {}, text: HITS } }
    if (e.url.includes('localhost:11434')) return { value: { ok: true, status: 200, headers: {}, text: '{"message":{"content":"' + scores[Math.min(n++, scores.length - 1)] + '"}}' } }
    return { value: { ok: false, status: 404, headers: {}, text: '' } }
  }
}

test('Palgu memory on: the main session reads what memory recalls beside the prompt, asked with the mod\'s key', GW, async ($, on) => {
  const calls: any[] = [], contexts: string[][] = []
  on('http.fetch', memoryFetch(calls, ['9 code']))
  const store = stubSession(on, { ownFetch: true, contexts })
  store.set('palgu-memory', { '/work': true })
  on('process.run', () => ({ value: { exitCode: 0, stdout: STATUS_JSON, stderr: '' } }))
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await settle()
  await $.prompt.submit({ text: 'refactor the config loader to cache reads' })
  const search = calls.find((c) => c.url.startsWith(SEARCH))
  expect(search).toBeDefined()
  expect(search.url).toContain('project=work')
  expect(search.url).toContain('q=refactor%20the%20config%20loader')
  expect(search.init.headers.authorization).toBe('Bearer test-key')
  const block = contexts[contexts.length - 1].join('\n')
  expect(block).toContain('Palgu memory for work')
  expect(block).toContain('[intent] ADR-001')
  expect(block).toContain('(hooks/lib/loader.js)')
})

test('Palgu memory on: a routed child gets the same recall in its brief', GW, async ($, on) => {
  const calls: any[] = [], runs: any[] = []
  on('http.fetch', memoryFetch(calls, ['2 code']))
  const store = stubSession(on, { ownFetch: true })
  store.set('palgu-memory', { '/work': true })
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: e.argv[0] === 'palgu' ? STATUS_JSON : childJson('child answer'), stderr: '' } } })
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await settle()
  await $.prompt.submit({ text: 'add a docstring to the config loader' })
  await $.turn.start({ turnId: 't1' })
  await drain($.turn.step({ turnId: 't1', index: 0, model: 'claude-opus-5', messageCount: 1 }))
  const child = runs.find((r) => r.argv[0] !== 'palgu')
  expect(child).toBeDefined()
  expect(child.init.stdin).toContain('Palgu memory for work')
  expect(child.init.stdin.indexOf('Palgu memory for work') < child.init.stdin.indexOf('Task:')).toBe(true)
})

test('Palgu memory off (the default): nothing is searched and no context is added', GW, async ($, on) => {
  const calls: any[] = [], contexts: string[][] = []
  on('http.fetch', memoryFetch(calls, ['9 code']))
  stubSession(on, { ownFetch: true, contexts })
  on('process.run', () => ({ value: { exitCode: 0, stdout: STATUS_JSON, stderr: '' } }))
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await settle()
  await $.prompt.submit({ text: 'refactor the config loader to cache reads' })
  expect(calls.some((c) => c.url.startsWith(SEARCH))).toBe(false)
  expect(contexts[contexts.length - 1]).toEqual([])
})

test('Palgu memory: a failed search never holds up or fails the prompt', GW, async ($, on) => {
  const contexts: string[][] = []
  on('http.fetch', ($, e) => (e.url.startsWith(SEARCH) ? { deny: 'network down' } : { value: { ok: false, status: 404, headers: {}, text: '' } }))
  const store = stubSession(on, { ownFetch: true, contexts })
  store.set('palgu-memory', { '/work': true })
  on('process.run', () => ({ value: { exitCode: 0, stdout: STATUS_JSON, stderr: '' } }))
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await settle()
  const out = await $.prompt.submit({ text: 'refactor the config loader to cache reads' })
  expect(out.text).toBe('refactor the config loader to cache reads')
  expect(contexts[contexts.length - 1]).toEqual([])
})

test('Palgu memory: a prompt sent before the project name is read still waits for it and gets the recall', GW, async ($, on) => {
  const calls: any[] = [], contexts: string[][] = []
  on('http.fetch', memoryFetch(calls, ['9 code']))
  const store = stubSession(on, { ownFetch: true, contexts })
  store.set('palgu-memory', { '/work': true })
  on('process.run', () => new Promise((r) => setTimeout(() => r({ value: { exitCode: 0, stdout: STATUS_JSON, stderr: '' } }), 30)))
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await $.prompt.submit({ text: 'refactor the config loader to cache reads' })
  expect(contexts[contexts.length - 1].join('\n')).toContain('Palgu memory for work')
})

// Claude Code's own spawn, beneath the mod: the model a hook set, else the parent's.
function stubSpawn(on, spawns: any[]) {
  on('agent.spawn', ($, e) => { spawns.push(e); return { model: e.model || e.parentModel, agentId: 'a' + spawns.length } })
}
const SPAWN = { tool_use_id: 'tu1', prompt: 'find every TODO comment in src and list the files', description: 'find TODOs', subagentType: 'general-purpose', provider: { plugin: 'engine', tier: 'core' }, parentModel: 'claude-opus-5', background: false, fork: false }

test('a simple general-purpose subagent runs on Haiku, says so, and is counted', GW, async ($, on) => {
  const logs: string[] = [], spawns: any[] = []
  const store = stubSession(on, { logs, scores: ['2 code'] })
  stubSpawn(on, spawns)
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  const r = await $.agent.spawn(SPAWN)
  expect(spawns[0].model).toBe('haiku')
  expect(r.model).toBe('haiku')
  expect(logs.join('\n')).toContain('subagent general-purpose on haiku · simple 2/10')
  const day = new Date().toISOString().slice(0, 10)
  expect((store.get('subagent-stats') as any)[day]).toEqual({ haiku: 1 })
})

test('a coding subagent runs on Sonnet; a critical one keeps the parent\'s model', GW, async ($, on) => {
  const spawns: any[] = []
  stubSession(on, { scores: ['5 code', '9 code'] })
  stubSpawn(on, spawns)
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await $.agent.spawn(SPAWN)
  await $.agent.spawn(SPAWN)
  expect(spawns[0].model).toBe('sonnet')
  expect(spawns[1].model).toBe(undefined)
})

test('a subagent with a model already chosen, a plugin\'s agent, Plan, or /route off is left to Claude Code', GW, async ($, on) => {
  const spawns: any[] = []
  const store = stubSession(on, { scores: ['2 code'] })
  stubSpawn(on, spawns)
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await $.agent.spawn({ ...SPAWN, model: 'opus' })
  await $.agent.spawn({ ...SPAWN, subagentType: 'reviewer', provider: { plugin: 'some-plugin', tier: 'user' } })
  await $.agent.spawn({ ...SPAWN, subagentType: 'Plan' })
  await $.command.run({ command: 'route', args: 'off' })
  await $.agent.spawn(SPAWN)
  expect(spawns.map((s) => s.model)).toEqual(['opus', undefined, undefined, undefined])
  const day = new Date().toISOString().slice(0, 10)
  expect((store.get('subagent-stats') as any)[day]).toEqual({ opus: 1, 'claude-opus-5': 3 })
})

test('Explore runs on Haiku without being scored', GW, async ($, on) => {
  const spawns: any[] = []
  const calls: string[] = []
  stubSession(on, { fetch: (url) => { calls.push(url); return { ok: false, status: 404, headers: {}, text: '' } } })
  stubSpawn(on, spawns)
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  const before = calls.length
  await $.agent.spawn({ ...SPAWN, subagentType: 'Explore' })
  expect(spawns[0].model).toBe('haiku')
  expect(calls.length).toBe(before)
})

test('/route usage lists the models used this week, most used first, and the subagent models', GW, async ($, on) => {
  const store = stubSession(on)
  const day = new Date().toISOString().slice(0, 10)
  store.set('stats', { [day]: { 'glm-5.3': 3, 'claude-opus-5': 1 } })
  store.set('subagent-stats', { [day]: { haiku: 2 } })
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  const out = await $.command.run({ command: 'route', args: 'usage' })
  expect(out.text.split('\n')[0]).toBe('Models used, last 7 days: 4 turns, 3 off Claude (75%)')
  expect(out.text).toContain('glm-5.3')
  expect(out.text).toContain('Subagents: 2 · haiku 2')
  expect((await $.command.run({ command: 'route', args: 'usage all' })).text).toContain('Models used, all time')
  expect((await $.command.run({ command: 'route', args: 'usage yesterday' })).text).toBe('Usage: /route usage [today|week|month|all]')
})

test('/route stats reset clears the counts, the log, the savings and the subagent counts, and nothing else', GW, async ($, on) => {
  const store = stubSession(on)
  const day = new Date().toISOString().slice(0, 10)
  store.set('stats', { [day]: { 'kimi-k3': 83 } })
  store.set('log', [{ day, model: 'kimi-k3' }])
  store.set('savings', { routed: 37, priced: 34, unpriced: 3, baseline: 3.35, actual: 0.59, main: 1639.77 })
  store.set('subagent-stats', { [day]: { haiku: 2 } })
  store.set('pin', { mode: 'model', model: 'glm-5.3' })
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  const out = await $.command.run({ command: 'route', args: 'stats reset' })
  expect(out.text).toBe('stats reset: model counts, decision log, savings and subagent counts start again from now')
  expect(store.get('stats')).toEqual({})
  expect(store.get('log')).toEqual([])
  expect(store.get('savings')).toEqual({ routed: 0, priced: 0, unpriced: 0, baseline: 0, actual: 0, main: 0 })
  expect(store.get('subagent-stats')).toEqual({})
  expect(store.get('pin')).toEqual({ mode: 'model', model: 'glm-5.3' })
  expect((await $.command.run({ command: 'route', args: 'usage' })).text.split('\n')[0]).toBe('Models used, last 7 days: no turns yet')
})

test('an edit to model-config.json applies at the next prompt, without a restart', GW, async ($, on) => {
  const opts: any = { config: JSON.stringify({ router: { routes: { simple: 'glm-5.3', coding: 'glm-5.3', critical: 'claude' } } }), scores: ['5 code'] }
  stubSession(on, opts)
  const runs: any[] = []
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: childJson('child answer'), stderr: '' } } })
  recordSteps(on, [])
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  opts.config = JSON.stringify({ router: { routes: { simple: 'glm-5.3', coding: 'gpt/sol', critical: 'claude' } } })
  // No second session.start: the same session, its config edited.
  await $.prompt.submit({ text: 'add a retry wrapper to the http client and a test for it' })
  await $.turn.start({ turnId: 't1' })
  await drain($.turn.step({ turnId: 't1', index: 0, model: 'claude-opus-5', messageCount: 1 }))
  expect(runs[0].argv[runs[0].argv.indexOf('--model') + 1]).toBe('gpt-6.2-sol')
})

// ADR 0006: the Palgu CLI as a child. A fake `palgu`: `--version`, `-p` and `flow status --json` through
// process.run, `flow run --json` through process.spawn.
const PALGU_VERSION = 'palgu 0.1.57 (agent 0.1.130)\n'
const PALGU_STDERR = '↻ model: glm-5.3 (routing tier: standard)\nRun facts (measured, session 518ed7e7-67d8-49be-94fc-30648e59a93f):\n'

function fakePalgu(on, runs: any[], answer = 'palgu answer') {
  on('process.run', ($, e) => {
    runs.push(e)
    if (e.argv[0] === 'palgu' && e.argv[1] === '--version') return { value: { exitCode: 0, stdout: PALGU_VERSION, stderr: '' } }
    if (e.argv[0] === 'palgu' && e.argv[1] === 'flow') return { value: { exitCode: 0, stdout: JSON.stringify({ flowId: e.argv[3], status: 'done', approved: [] }), stderr: '' } }
    return { value: { exitCode: 0, stdout: answer + '\n', stderr: PALGU_STDERR } }
  })
}

test('/route palgu runs palgu -p with the brief, the key and gateway in the environment only, and tags the answer', GW, async ($, on) => {
  stubSession(on)
  const runs: any[] = []
  fakePalgu(on, runs)
  const seen: string[] = []
  recordSteps(on, seen)

  const { pinned, result, done } = await pinnedTurn($, 'palgu', 'grep the repo for TODO comments and list the files')
  expect(pinned.text).toContain('palgu')
  expect(seen).toEqual([])
  expect(result.answer).toBe('palgu answer')
  const run = runs.find((r) => r.argv[1] === '-p')
  expect(run.argv[0]).toBe('palgu')
  expect(run.argv.length).toBe(3)
  expect(run.argv[2]).toContain('grep the repo for TODO comments')
  expect(run.argv.join(' ')).not.toContain('test-key')
  expect(run.init.env.SROOTER_API_KEY).toBe('test-key')
  expect(run.init.env.SROOTER_URL).toBe('https://api.palgu.ai')
  expect(run.init.env.MAGGY_ROUTER_CHILD).toBe('1')
  expect(run.init.cwd).toBe('/work')
  expect(run.init.timeoutMs).toBe(600000)
  expect(done.text).toContain('route: palgu')
})

test('the palgu --version probe runs once per session, before the first palgu turn', GW, async ($, on) => {
  stubSession(on)
  const runs: any[] = []
  fakePalgu(on, runs)
  recordSteps(on, [])
  await pinnedTurn($, 'palgu', 'grep the repo for TODO comments and list the files')
  await $.prompt.submit({ text: 'list the exported functions of hooks/lib/vet.js' })
  await $.turn.start({ turnId: 't2' })
  await drain($.turn.step({ turnId: 't2', index: 0, model: 'claude-opus-5', messageCount: 1 }))
  expect(runs.filter((r) => r.argv[1] === '--version').length).toBe(1)
  expect(runs.filter((r) => r.argv[1] === '-p').length).toBe(2)
})

test('a palgu older than router.palgu.minVersion leaves the turn to the main model and says so', GW, async ($, on) => {
  const logs: string[] = []
  stubSession(on, { logs })
  const runs: any[] = []
  on('process.run', ($, e) => { runs.push(e); return { value: { exitCode: 0, stdout: 'palgu 0.1.40 (agent 0.1.100)\n', stderr: '' } } })
  const seen: string[] = []
  recordSteps(on, seen)

  const { result } = await pinnedTurn($, 'palgu', 'grep the repo for TODO comments and list the files')
  expect(seen).toEqual(['claude-opus-5'])
  expect(result.answer).toBe('main answer')
  expect(runs.filter((r) => r.argv[1] === '-p').length).toBe(0)
  expect(logs.join('\n')).toContain('/palgu login')
})

test('a missing palgu binary leaves the turn to the main model', GW, async ($, on) => {
  const logs: string[] = []
  stubSession(on, { logs })
  on('process.run', () => ({ deny: 'failed to start: ENOENT: no such file or directory' }))
  const seen: string[] = []
  recordSteps(on, seen)

  const { result } = await pinnedTurn($, 'palgu', 'grep the repo for TODO comments and list the files')
  expect(seen).toEqual(['claude-opus-5'])
  expect(result.answer).toBe('main answer')
})

test('palgu without a Palgu gateway key is not ready: the main model answers', async ($, on) => {
  stubSession(on)
  const runs: any[] = []
  fakePalgu(on, runs)
  const seen: string[] = []
  recordSteps(on, seen)

  const { result } = await pinnedTurn($, 'palgu', 'grep the repo for TODO comments and list the files')
  expect(seen).toEqual(['claude-opus-5'])
  expect(result.answer).toBe('main answer')
  expect(runs.filter((r) => r.argv[1] === '-p').length).toBe(0)
})

test('a failed or HANDBACK palgu answer is discarded and the main model answers', GW, async ($, on) => {
  stubSession(on)
  const runs: any[] = []
  fakePalgu(on, runs, 'HANDBACK\nneeds the session')
  const seen: string[] = []
  recordSteps(on, seen)

  const { result, done } = await pinnedTurn($, 'palgu', 'grep the repo for TODO comments and list the files')
  expect(seen).toEqual(['claude-opus-5'])
  expect(result.answer).toBe('main answer')
  expect(done.text).toContain('handback')
})

test('a critical turn never goes to palgu from config, only from a pin', GW, async ($, on) => {
  stubSession(on, { score: '9 code', config: '{"router":{"routes":{"coding":"palgu","critical":"palgu"}}}' })
  const runs: any[] = []
  fakePalgu(on, runs)
  const seen: string[] = []
  recordSteps(on, seen)

  await routedTurn($, 'redesign the billing ledger and migrate the production data')
  expect(seen).toEqual(['claude-opus-5'])
  expect(runs.filter((r) => r.argv[1] === '-p').length).toBe(0)
})

test('/route palgu/flow starts palgu flow run in the background, answers with its id at once, and reports the end', GW, async ($, on) => {
  const clock = mock.clock(on) // the turn races the Flow's start against $.clock.sleep(router.palgu.startWaitMs)
  stubSession(on)
  const runs: any[] = [], spawns: any[] = [], toasts: string[] = []
  fakePalgu(on, runs)
  on('ui.toast', ($, e) => { toasts.push(e.text); return { value: undefined } })
  let release = () => {}
  const finished = new Promise<void>((r) => { release = r })
  on('process.spawn', async function* ($, e) {
    spawns.push(e)
    yield { stream: 'stdout', text: JSON.stringify({ type: 'flow_started', flow_run_id: 'f-20261217-a1b2c3', pack: 'builtin@1', profile: 'standard' }) + '\n' }
    await finished
    yield { stream: 'stdout', text: JSON.stringify({ type: 'flow_done', ok: true, pr_url: 'https://github.com/o/r/pull/7' }) + '\n' }
    return { value: { code: 0, signal: null } }
  })
  const seen: string[] = []
  recordSteps(on, seen)

  const { result, done } = await pinnedTurn($, 'palgu/flow', 'add a --json flag to the export command with tests')
  expect(seen).toEqual([])
  expect(result.answer).toContain('Started Palgu Flow f-20261217-a1b2c3')
  expect(spawns[0].argv.slice(0, 3)).toEqual(['palgu', 'flow', 'run'])
  expect(spawns[0].argv).toContain('--json')
  expect(spawns[0].argv.join(' ')).toContain('add a --json flag to the export command')
  expect(spawns[0].argv.join(' ')).not.toContain('test-key')
  expect(spawns[0].env.SROOTER_API_KEY).toBe('test-key')
  expect(done.text).toContain('route: palgu/flow')
  expect(toasts.length).toBe(0)

  release()
  for (let i = 0; i < 50 && !toasts.length; i += 1) await clock.settle()
  const status = runs.find((r) => r.argv[1] === 'flow')
  expect(status.argv).toEqual(['palgu', 'flow', 'status', 'f-20261217-a1b2c3', '--json'])
  expect(status.init.env.SROOTER_API_KEY).toBe('test-key')
  expect(toasts[0]).toContain('Palgu Flow f-20261217-a1b2c3 done')
  expect(toasts[0]).toContain('https://github.com/o/r/pull/7')
})

test('a Flow that exits before naming its id fails the turn: the main model answers', GW, async ($, on) => {
  mock.clock(on) // the turn races the Flow's start against $.clock.sleep(router.palgu.startWaitMs)
  stubSession(on)
  fakePalgu(on, [])
  on('process.spawn', async function* ($, e) {
    yield { stream: 'stderr', text: '✗ flow needs a git repository (run it inside one)\n' }
    return { value: { code: 2, signal: null } }
  })
  const seen: string[] = []
  recordSteps(on, seen)

  const { result } = await pinnedTurn($, 'palgu/flow', 'add a --json flag to the export command with tests')
  expect(seen).toEqual(['claude-opus-5'])
  expect(result.answer).toBe('main answer')
})

// CodeRabbit on #53: Flows that never print an id, late exits, router.summary off, overlapping Flows.
function holdFlow(on, gate: { release: (lines?: string[]) => void }, opts: { id?: string; code?: number } = {}) {
  on('process.spawn', async function* ($, e) {
    const lines = await new Promise<string[]>((r) => { gate.release = (l = []) => r(l) })
    for (const l of lines) yield { stream: 'stdout', text: l + '\n' }
    return { value: { code: opts.code ?? 1, signal: null } }
  })
}

async function flowLaunch($, clock, turnId: string) {
  await $.prompt.submit({ text: 'add a --json flag to the export command with tests' })
  await $.turn.start({ turnId })
  const pending = drain($.turn.step({ turnId, index: 0, model: 'claude-opus-5', messageCount: 1 }))
  await clock.advance(20000)
  const result = await pending
  const done = await $.turn.complete({ turnId, answer: result.answer, durationMs: 10, isAborted: false, usage: null })
  return { result, done }
}

test('two Flows that print no id in time are both acknowledged and both run, never discarded as a repeat', GW, async ($, on) => {
  const clock = mock.clock(on)
  stubSession(on)
  fakePalgu(on, [])
  const gate = { release: (l?: string[]) => {} }
  holdFlow(on, gate)
  const seen: string[] = []
  recordSteps(on, seen)
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await $.command.run({ command: 'route', args: 'palgu/flow' })
  const a = await flowLaunch($, clock, 't1')
  const b = await flowLaunch($, clock, 't2')
  expect(seen).toEqual([])
  expect(a.result.answer).toContain('Started a Palgu Flow')
  expect(b.result.answer).toContain('Started a Palgu Flow')
  expect(a.result.answer).not.toBe(b.result.answer)
})

test('a Flow that exits late without an id is still reported, without a status call', GW, async ($, on) => {
  const clock = mock.clock(on)
  stubSession(on)
  const runs: any[] = [], toasts: string[] = []
  fakePalgu(on, runs)
  on('ui.toast', ($, e) => { toasts.push(e.text); return { value: undefined } })
  const gate = { release: (l?: string[]) => {} }
  holdFlow(on, gate, { code: 1 })
  recordSteps(on, [])
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await $.command.run({ command: 'route', args: 'palgu/flow' })
  await flowLaunch($, clock, 't1')
  gate.release([])
  for (let i = 0; i < 50 && !toasts.length; i += 1) await clock.settle()
  expect(toasts[0]).toContain('Palgu Flow (no id) failed')
  expect(runs.filter((r) => r.argv[1] === 'flow').length).toBe(0)
})

const idLine = (id: string) => JSON.stringify({ type: 'flow_started', flow_run_id: id, pack: 'builtin@1', profile: 'standard' })

test('the results of two overlapping Flows both reach the next route line', GW, async ($, on) => {
  const clock = mock.clock(on)
  stubSession(on)
  const toasts: string[] = []
  fakePalgu(on, [])
  on('ui.toast', ($, e) => { toasts.push(e.text); return { value: undefined } })
  const ids = ['f-20261217-aaaaaa', 'f-20261217-bbbbbb', 'f-20261217-dddddd'], ends: Array<() => void> = []
  let n = 0
  on('process.spawn', async function* ($, e) {
    const id = ids[n++]
    yield { stream: 'stdout', text: idLine(id) + '\n' }
    await new Promise<void>((r) => ends.push(r))
    return { value: { code: 0, signal: null } }
  })
  recordSteps(on, [])
  await pinnedTurn($, 'palgu/flow', 'add a --json flag to the export command with tests')
  await $.prompt.submit({ text: 'add a --csv flag to the export command with tests' })
  await $.turn.start({ turnId: 't2' })
  await drain($.turn.step({ turnId: 't2', index: 0, model: 'claude-opus-5', messageCount: 1 }))
  await $.turn.complete({ turnId: 't2', answer: 'x', durationMs: 10, isAborted: false, usage: null })
  ends.forEach((end) => end())
  for (let i = 0; i < 50 && toasts.length < 2; i += 1) await clock.settle()
  await $.prompt.submit({ text: 'add a --tsv flag to the export command with tests' })
  await $.turn.start({ turnId: 't3' })
  const r3 = await drain($.turn.step({ turnId: 't3', index: 0, model: 'claude-opus-5', messageCount: 1 }))
  const done = await $.turn.complete({ turnId: 't3', answer: r3.answer, durationMs: 10, isAborted: false, usage: null })
  expect(done.text).toContain('Palgu Flow f-20261217-aaaaaa done')
  expect(done.text).toContain('Palgu Flow f-20261217-bbbbbb done')
})

test('with router.summary off a Flow result is a toast only, and never surfaces on a later turn', GW, async ($, on) => {
  const clock = mock.clock(on)
  const files = { '/home/me/.claude/model-config.json': '{"router":{"summary":false}}' }
  stubSession(on, { files })
  const toasts: string[] = []
  fakePalgu(on, [])
  on('ui.toast', ($, e) => { toasts.push(e.text); return { value: undefined } })
  let end = () => {}, n = 0
  on('process.spawn', async function* ($, e) {
    const first = n++ === 0
    yield { stream: 'stdout', text: idLine(first ? 'f-20261217-cccccc' : 'f-20261217-' + String(n).padStart(6, '0')) + '\n' }
    await new Promise<void>((r) => { if (first) end = r })
    return { value: { code: 0, signal: null } }
  })
  recordSteps(on, [])
  await pinnedTurn($, 'palgu/flow', 'add a --json flag to the export command with tests')
  end()
  for (let i = 0; i < 50 && !toasts.length; i += 1) await clock.settle()
  expect(toasts[0]).toContain('Palgu Flow f-20261217-cccccc done')
  await $.prompt.submit({ text: 'add a --csv flag to the export command with tests' })
  await $.turn.start({ turnId: 't2' })
  const r2 = await drain($.turn.step({ turnId: 't2', index: 0, model: 'claude-opus-5', messageCount: 1 }))
  await $.turn.complete({ turnId: 't2', answer: r2.answer, durationMs: 10, isAborted: false, usage: null })
  // summary back on (an edit applies at the next prompt): the old result must not appear on this unrelated turn
  files['/home/me/.claude/model-config.json'] = '{}'
  await $.prompt.submit({ text: 'add a --tsv flag to the export command with tests' })
  await $.turn.start({ turnId: 't3' })
  const r3 = await drain($.turn.step({ turnId: 't3', index: 0, model: 'claude-opus-5', messageCount: 1 }))
  const done = await $.turn.complete({ turnId: 't3', answer: r3.answer, durationMs: 10, isAborted: false, usage: null })
  expect(done.text).not.toContain('f-20261217-cccccc')
})
