# 0006 - Run the Palgu CLI as a child: `palgu` for a turn, `palgu/flow` for a background Flow

**Status:** accepted
**Date:** 2026-12-17
**Deciders:** Ali Naqi Shaheen

## Context

A routed turn can run as a headless Claude Code child on the gateway or on the user's Claude login, or as a `codex exec` child (ADR 0001, ADR 0002). The Palgu CLI (`palgu`, the srooter-agent coding harness) is a third agent people already have installed when they use Palgu: it brings Palgu's own routing per step, its rules, standards, project memory and run facts. Two shapes of work fit it:

- a quick self-contained turn, the way `codex exec` answers one today: `palgu -p "<task>"` prints the final answer on stdout and its diagnostics on stderr, and exits 0 (checked with palgu 0.1.57 / agent 0.1.130);
- a large coding task, where Palgu Flow (`palgu flow run "<task>"`) plans, builds, validates and opens a PR. A Flow takes many minutes; a turn must never wait for it.

Facts checked against the srooter-agent source (`srooter-agent/src`) and a live run:

- The agent resolves its key as `--api-key` > `SROOTER_API_KEY` > `~/.srooter/config`, and its gateway as `--gateway` > `SROOTER_GATEWAY_URL` > `SROOTER_URL` > the config file (`config.ts`, `resolveConfig`). The gateway is the origin (`https://api.palgu.ai`), not the `/anthropic` path.
- `palgu --version` prints `palgu <cli version> (agent <agent version>)`.
- `flow run --json` writes JSON lines; `flow_started` carries `flow_run_id`, the Flow id (`f-YYYYMMDD-xxxxxx`), and `flow_done` carries `ok`, `pr_url` and `reason`. The exit code is 0 done, 1 failed, 2 refused, 3 paused (`flow/command.ts`). `palgu flow status <id> --json` (ADR-267 in srooter) reads `{ flowId, status, currentStage, waiting }` from the run folder `.srooter/flows/<id>/`.
- A Flow needs a git repository; outside one it refuses at once (exit 2).
- In the mods API, `$.process.run` waits for the child and is capped at ten minutes. `$.process.spawn` streams the child's output, and its loop may run on after the hook returns; it ends with the child, or when the module unloads (a reload or the session's exit).

## Decision

1. **Two runners.** A `palgu` route runs `palgu -p "<brief>"` headless in the session's working directory, with the same brief, `child.timeoutMs`, vetting, failure memory, route line and provenance tag (`⇢ palgu · Palgu child`) as the other children. The answer is the child's stdout. A `palgu/flow` route starts `palgu flow run "<task>" --json` with `$.process.spawn` in the background. The turn waits only until `flow_started` names the Flow id (at most `router.palgu.startWaitMs`, 20 s by default) and answers at once: *"Started Palgu Flow f-… in the background …"*. When the Flow ends, the mod reads `palgu flow status <id> --json` (falling back to the run's exit code and its `flow_done` event), shows a toast with the result (done with its PR, failed, paused and where, with `palgu flow resume <id>`), and adds one line about it to the next turn's route line. A Flow never holds a turn for minutes.
2. **Auth.** The child reuses the mod's own Palgu sign-in (`/palgu login`, or the `gateway_key` option on a Palgu gateway). The key is passed only in the child's environment as `SROOTER_API_KEY`, with `SROOTER_URL` and `SROOTER_GATEWAY_URL` set to the gateway origin (the `/anthropic` URL without that path), so a variable already in the user's shell cannot point the child at another gateway. It is never on a command line and never printed. The runner is ready only when the gateway is Palgu, a key is set, and `palgu --version` reports at least `router.palgu.minVersion` (`0.1.57` by default), probed once per session the first time a route names `palgu`. When the binary is missing or older, the route is unavailable and the turn stays where an unavailable Codex route leaves it: the main model answers, and the log names what to install.
3. **Routing.** Off by default: no built-in route or strategy names `palgu`. It is available as an explicit pin (`/route palgu`, `/route palgu/flow`) and as an optional route in `router.routes` for the coding tier, the highest one the mod routes away from Claude (`"coding": "palgu"` or `routes.kinds`). A `palgu` value on the critical tier (or a kind override on a critical turn) is ignored and the turn stays on Claude; only a pin sends a critical turn to Palgu, because the user chose it. Turns that never leave the main session (notifications, session commands, security) stay there, pinned or not, as before.
4. **Failure and fallback.** The same rules as the other children: a non-zero exit, an empty answer, a `HANDBACK`, an answer that asks the user to act, gives up, narrates or repeats is discarded and the main model answers the turn, and the failure memory counts it. The mod does not walk equivalents for Palgu: Palgu routes and falls back between models itself. A Flow that fails to start (no git repository, not signed in, refused) before naming its id fails the turn the same way. The mod never passes `--access full`, `--dangerously-allow-all` or `--autopilot`; the Palgu agent's own permission and safety policy applies to what it runs, and an answer that only reports a refusal is discarded like any other.

## Consequences

- The mod now runs `palgu` for routed turns, besides `palgu memory …`; README, PRIVACY and the programs list name both. The brief travels on `palgu -p`'s command line (the CLI has no stdin task), so it is visible to other processes of the same user while the child runs, like the task of any CLI agent; the key never is.
- `palgu` reads the user's own rules, skills and Palgu settings, and routes each step itself: the route line shows the runner, not a model id, and the savings estimate does not price it (Palgu bills it to the organization's budget).
- A Flow is tied to the session's mod process: a reload of the mod or the end of the session stops the background run. The run folder keeps its state, and `palgu flow resume <id>` continues it; the toast and the started answer say so.
- A Flow pauses where nobody can answer (non-TTY runs follow the organization's unattended setting); the result toast names the pause and how to resume.
- Revisit if the Palgu CLI gains a detached `flow run` (then the mod would only poll `flow status`), a stdin task for `-p`, or a machine-readable `-p` result with the served model and tool count.

## Alternatives Considered

| Option | Pros | Cons | Why Not |
|--------|------|------|---------|
| Run a Flow with `$.process.run` and wait | One call, exact result | Capped at ten minutes, holds the turn | A Flow must never hold a turn |
| Detach with a shell (`nohup … &`) | Survives a reload | Needs a shell; the mod runs none, and static analysis refuses dynamic programs | Rule 2 of CONTRIBUTING, ADR 0001 |
| Watch `.srooter/flows/` for a new folder to learn the id | No output parsing | Racy with other Flows in the same repo; the folder is at the repo root, not the cwd | `flow_started` names it exactly |
| Pass the key with `--api-key` | Explicit | On the command line, visible in `ps` | The key only ever travels in the environment |
| Put `palgu` in the default coding route | More use | Changes behaviour for everyone; heavier than a gateway child for small turns | Off by default; an explicit choice |

## Links

- Supersedes: N/A
- Related: ADR 0001, ADR 0002 (the Codex child this mirrors), ADR 0004 (the Palgu build pipeline, the other direction: Palgu decides, Claude Code builds), srooter ADR-100 (Flow), ADR-267 (`flow status --json`)
