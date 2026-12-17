// `mom` with no command: one session that routes each turn to Claude Code, Codex, Kimi or Palgu
// (Palgu CLI `--runner route`, ADR-228 amendment 5). mom only launches it; Palgu does the routing.
import { spawnSync } from 'node:child_process'
import { versionAtLeast } from '../../../hooks/lib/palgu-child.js'

export const MIN_AGENT = '0.1.132'
const INSTALL = 'mom: the routed session needs the Palgu CLI. Install it from https://www.palgu.ai, then run palgu login.\n'
const UPDATE = (v) => `mom: the routed session needs Palgu's agent ${MIN_AGENT} or newer (this one is ${v || 'unknown'}). Run: palgu update\n`

// The agent version on `palgu --version` ('palgu 0.1.62 (agent 0.1.132)'), '' when none.
export function agentVersion(line) {
  const m = /agent\s+(\d+\.\d+\.\d+)/.exec(String(line || ''))
  return m ? m[1] : ''
}

function probe() {
  const r = spawnSync('palgu', ['--version'], { encoding: 'utf8', timeout: 20000 })
  return r.error || r.status !== 0 ? null : agentVersion(r.stdout)
}

// Opens the session in this terminal; returns mom's exit code.
export function frontDoor(extra = []) {
  const v = probe()
  if (v === null) { process.stderr.write(INSTALL); return 1 }
  if (!versionAtLeast(v, MIN_AGENT)) { process.stderr.write(UPDATE(v)); return 1 }
  const r = spawnSync('palgu', ['--runner', 'route', ...extra], { stdio: 'inherit' })
  return r.error ? 1 : (r.status ?? 1)
}
