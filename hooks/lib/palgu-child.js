// The Palgu CLI as a routing child (ADR 0006): `palgu -p <brief>` non-interactively on the
// Palgu gateway, and `palgu flow run` as a background Flow (palgu-flow.js). Pure: no mods API.
// The CLI reads the gateway from SROOTER_URL / SROOTER_GATEWAY_URL and the key from
// SROOTER_API_KEY; MAGGY_ROUTER_CHILD names the mod to the gateway, as with the claude child.

export const PALGU_INSTALL = 'palgu is not installed or older than router.palgu.minVersion: install or update the Palgu CLI (https://www.palgu.ai), then /palgu login'

// The first semver on the `palgu --version` line ('palgu 0.1.57 (agent 0.1.130)'), '' when none.
export function palguVersion(stdout) {
  const m = /\d+\.\d+\.\d+/.exec(String(stdout || ''))
  return m ? m[0] : ''
}

// Numeric semver comparison: 0.1.100 is newer than 0.1.57. '' (unknown) is never at least min.
export function versionAtLeast(v, min) {
  if (!v) return false
  const a = String(v).split('.').map(Number), b = String(min).split('.').map(Number)
  for (let i = 0; i < 3; i++) {
    const x = a[i] || 0, y = b[i] || 0
    if (x !== y) return x > y
  }
  return true
}

// The gateway's origin: a configured base URL with /anthropic or /v1 (and any trailing slashes)
// stripped. '' stays ''.
export function palguUrl(gatewayUrl) {
  const s = String(gatewayUrl || '').replace(/\/+$/, '')
  return s.replace(/\/(anthropic|v1)$/, '').replace(/\/+$/, '')
}

export function palguReady({ provider, key, version, minVersion }) {
  return provider === 'palgu' && Boolean(key) && versionAtLeast(version, minVersion)
}

export function palguEnv(key, gatewayUrl) {
  const url = palguUrl(gatewayUrl)
  return { MAGGY_ROUTER_CHILD: '1', SROOTER_API_KEY: key, SROOTER_URL: url, SROOTER_GATEWAY_URL: url }
}

// What `palgu -p` printed: the answer on stdout; the model that served it ('↻ model: X') and the
// session id ('session <uuid>') from stderr. A non-zero exit or an empty answer is a failure.
export function parsePalguOutput(stdout, exitCode, stderr) {
  const err = String(stderr || '')
  const answer = String(stdout || '').trim()
  const servedLines = err.split('\n').filter((l) => l.includes('↻ model: '))
  const served = servedLines.length ? servedLines.pop().split('↻ model: ')[1].split(' (')[0].trim() : ''
  const sid = /session ([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i.exec(err)
  const base = { sessionId: sid ? sid[1] : '', served, denials: [], turns: undefined }
  if (exitCode === 0 && answer) return { ...base, ok: true, answer, reason: '' }
  const reason = /Not signed in/i.test(err) ? 'palgu not signed in' : exitCode === 0 ? 'palgu printed no answer' : 'palgu exited ' + exitCode
  return { ...base, ok: false, answer: '', reason }
}

// A start failure (ENOENT) as distinct from a run that timed out or exited non-zero.
export function missingPalgu(errText) {
  return /failed to start|ENOENT|not found/i.test(errText || '')
}
