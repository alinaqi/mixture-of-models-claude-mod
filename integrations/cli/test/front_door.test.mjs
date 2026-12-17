// `mom` with no command opens one routed session: `palgu --runner route` (Palgu CLI, ADR-228
// amendment 5): each turn goes to Claude Code, Codex, Kimi or Palgu by its kind.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const MOM = join(dirname(fileURLToPath(import.meta.url)), '..', 'mom.js')

function fakePalgu(agent) {
  const bin = mkdtempSync(join(tmpdir(), 'mom-bin-'))
  const script = `#!/bin/sh\nif [ "$1" = "--version" ]; then echo "palgu 0.1.62 (agent ${agent})"; exit 0; fi\necho "ARGS:$*"\nexit 7\n`
  writeFileSync(join(bin, 'palgu'), script); chmodSync(join(bin, 'palgu'), 0o755)
  return bin
}
function mom(args, bin) {
  const home = mkdtempSync(join(tmpdir(), 'mom-'))
  const path = bin ? `${bin}:/usr/bin:/bin` : '/usr/bin:/bin'
  return spawnSync(process.execPath, [MOM, ...args], { encoding: 'utf8', env: { PATH: path, HOME: home, MOM_HOME: home } })
}

test('mom with no command opens the routed Palgu session and passes its exit code through', () => {
  const r = mom([], fakePalgu('0.1.133'))
  assert.match(r.stdout, /ARGS:--runner route$/m)
  assert.equal(r.status, 7)
})

test('mom route passes extra Palgu flags along', () => {
  const r = mom(['route', '--model', 'deepseek-v4-pro', '--pin'], fakePalgu('0.1.140'))
  assert.match(r.stdout, /ARGS:--runner route --model deepseek-v4-pro --pin$/m)
})

test('an agent older than 0.1.133 (the full handoff) is not launched: mom says to update', () => {
  const r = mom([], fakePalgu('0.1.132'))
  assert.doesNotMatch(r.stdout, /ARGS:/)
  assert.match(r.stderr, /0\.1\.133/)
  assert.equal(r.status, 1)
})

test('without palgu, mom says how to install it', () => {
  const r = mom([], null)
  assert.match(r.stderr, /palgu\.ai/)
  assert.equal(r.status, 1)
})

test('mom help still prints the command list, with the routed session first', () => {
  const r = mom(['help'], null)
  assert.match(r.stdout, /^\s+mom\s+.*rout/m)
  assert.equal(r.status, 0)
})
