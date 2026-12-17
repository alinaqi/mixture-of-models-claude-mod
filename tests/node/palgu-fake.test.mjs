// ADR 0006: the Palgu runners against a fake `palgu` binary on PATH. The argv and environment are the
// ones register.js passes (palguEnv, the literal `palgu -p <brief>` and `palgu flow run <task> --json`),
// and the output goes through the same parsers. The fake records its argv and whether the key arrived
// in its environment; it never prints the key.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { palguEnv, palguVersion, parsePalguOutput, versionAtLeast } from '../../hooks/lib/palgu-child.js'
import { flowFeed, flowStatus, flowTask } from '../../hooks/lib/palgu-flow.js'

const KEY = 'srt_FAKE-KEY-SENTINEL'
const FAKE = `#!/bin/sh
printf '%s\\n' "$@" > "$PALGU_FAKE_LOG.argv"
[ "$SROOTER_API_KEY" = "${KEY}" ] && echo key-ok > "$PALGU_FAKE_LOG.env" || echo key-missing > "$PALGU_FAKE_LOG.env"
echo "url=$SROOTER_URL child=$MAGGY_ROUTER_CHILD" >> "$PALGU_FAKE_LOG.env"
case "$1" in
  --version) echo "palgu 0.1.57 (agent 0.1.130)" ;;
  -p) echo "↻ model: glm-5.3 (routing tier: standard)" >&2; echo "Run facts (measured, session 11111111-2222-3333-4444-555555555555):" >&2; echo "fake palgu answer" ;;
  flow)
    if [ "$2" = run ]; then
      echo '{"type":"pack_source"}'; echo '{"type":"flow_started","flow_run_id":"f-20261217-abc123","pack":"builtin@1","profile":"standard"}'
      sleep 1; echo '{"type":"flow_done","ok":true,"pr_url":"https://github.com/o/r/pull/9"}'; exit 0
    fi
    echo '{"flowId":"'"$3"'","status":"done","approved":[]}' ;;
esac
`

function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'fake-palgu-'))
  writeFileSync(join(dir, 'palgu'), FAKE)
  chmodSync(join(dir, 'palgu'), 0o755)
  const env = { ...process.env, PATH: dir + ':' + process.env.PATH, PALGU_FAKE_LOG: join(dir, 'log'), ...palguEnv(KEY, 'https://api.palgu.ai/anthropic') }
  return { dir, env, argv: () => readFileSync(join(dir, 'log.argv'), 'utf8').trim().split('\n'), envLog: () => readFileSync(join(dir, 'log.env'), 'utf8') }
}

test('palgu runner: --version passes the readiness check, -p answers with the key only in the environment', () => {
  const f = setup()
  try {
    const v = spawnSync('palgu', ['--version'], { env: f.env, encoding: 'utf8' })
    assert.ok(versionAtLeast(palguVersion(v.stdout), '0.1.57'))
    const brief = 'Task:\nreply with: ok'
    const r = spawnSync('palgu', ['-p', brief], { env: f.env, encoding: 'utf8' })
    const out = parsePalguOutput(r.stdout, r.status, r.stderr)
    assert.equal(out.ok, true)
    assert.equal(out.answer, 'fake palgu answer')
    assert.equal(out.served, 'glm-5.3')
    assert.equal(out.sessionId, '11111111-2222-3333-4444-555555555555')
    assert.deepEqual(f.argv(), ['-p', 'Task:', 'reply with: ok'])
    assert.ok(!f.argv().join(' ').includes(KEY))
    assert.match(f.envLog(), /key-ok\nurl=https:\/\/api\.palgu\.ai child=1/)
  } finally {
    rmSync(f.dir, { recursive: true, force: true })
  }
})

test('palgu/flow runner: flow run --json names the id before it ends, and flow status reads the result', async () => {
  const f = setup()
  try {
    const child = spawn('palgu', ['flow', 'run', flowTask('add a --json flag'), '--json'], { env: f.env })
    let state, idAt = 0, endedAt = 0
    const ended = new Promise((resolve) => child.on('close', (code) => { endedAt = Date.now(); resolve(code) }))
    for await (const text of child.stdout) {
      state = flowFeed(state, { stream: 'stdout', text: String(text) })
      if (state.id && !idAt) idAt = Date.now()
    }
    assert.equal(await ended, 0)
    assert.equal(state.id, 'f-20261217-abc123')
    assert.ok(endedAt - idAt >= 500, 'the id is known well before the Flow ends')
    assert.deepEqual(state.done, { ok: true, prUrl: 'https://github.com/o/r/pull/9', reason: '' })
    assert.deepEqual(f.argv(), ['flow', 'run', 'add a --json flag', '--json'])
    const s = spawnSync('palgu', ['flow', 'status', state.id, '--json'], { env: f.env, encoding: 'utf8' })
    assert.deepEqual(flowStatus(s.stdout), { status: 'done', stage: '', waiting: '' })
    assert.match(f.envLog(), /key-ok/)
  } finally {
    rmSync(f.dir, { recursive: true, force: true })
  }
})
