// Palgu Flow (ADR 0006): `palgu flow run <task> --json` as a background child whose start the turn
// waits for, then `palgu flow status <id> --json` once it ends. Pure: no mods API.

export function flowTask(prompt) {
  const t = String(prompt || '').trim()
  return t.startsWith('-') ? 'Task: ' + t : t
}

// A flow id as the CLI prints it; anything else (or nothing) is refused before it reaches an argv.
export function safeFlowId(id) {
  return /^f-\d{8}-[0-9a-f]{6}$/.test(String(id || ''))
}

// Fold one stdout chunk into the flow state: complete JSON lines only, the rest stays buffered.
// A flow_started with a safe id names the flow; flow_done ends it. Always a new state object.
export function flowFeed(state, chunk) {
  const s = state || { buf: '', id: '', done: undefined }
  if (!chunk || chunk.stream !== 'stdout') return { buf: s.buf, id: s.id, done: s.done }
  const lines = (s.buf + String(chunk.text || '')).split('\n')
  const buf = lines.pop()
  let { id, done } = s
  for (const line of lines) {
    const e = parseLine(line)
    if (e.type === 'flow_started' && safeFlowId(e.flow_run_id)) id = e.flow_run_id
    if (e.type === 'flow_done') done = { ok: Boolean(e.ok), prUrl: String(e.pr_url || ''), reason: String(e.reason || '') }
  }
  return { buf, id, done }
}

function parseLine(line) {
  try {
    const e = JSON.parse(line)
    return e && typeof e === 'object' ? e : {}
  } catch {
    return {}
  }
}

// `palgu flow status <id> --json`: the flow's status, stage and what it waits for, else null.
export function flowStatus(stdout) {
  let s
  try {
    s = JSON.parse(String(stdout || ''))
  } catch {
    return null
  }
  if (!s || typeof s !== 'object' || typeof s.status !== 'string') return null
  return { status: s.status, stage: String(s.currentStage || ''), waiting: String((s.waiting && s.waiting.kind) || '') }
}

// The exit code of `palgu flow run` to a flow status word.
export function exitStatus(code) {
  return { 0: 'done', 1: 'failed', 2: 'refused', 3: 'paused' }[code] || 'stopped'
}

// The turn's answer once a Flow started. Plain statements only, so vet.js does not read it as
// narration or as a request that the user act.
export function flowStartedText(id, launch) {
  if (!id) return 'Started a Palgu Flow (' + launch + ') in the background; its id was not printed yet (palgu flow status lists it). It stops if this session ends or the mod reloads.'
  return 'Started Palgu Flow ' + id + ' in the background. Follow it with: palgu flow status ' + id +
    '. It stops if this session ends or the mod reloads; resume it with: palgu flow resume ' + id + '.'
}

// The result line once the Flow ended: the toast, the log line and the next turn's summary note.
export function flowResultText(id, { status, prUrl, reason, stage }) {
  const head = 'Palgu Flow ' + (id || '(no id)')
  const hint = id ? ' · palgu flow resume ' + id : ' · palgu flow status lists it'
  if (status === 'done') return head + ' done' + (prUrl ? ' · PR ' + prUrl : '')
  if (status === 'failed') return head + ' failed: ' + (reason || 'no reason given') + hint
  if (status === 'paused') return head + ' paused at ' + (stage || 'a checkpoint') + hint
  return head + ' ' + (status || 'stopped') + hint
}
