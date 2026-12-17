# mixture-of-models-claude-mod

**English** · [简体中文](docs/i18n/zh-CN/README.md) · [日本語](docs/i18n/ja/README.md) · [Deutsch](docs/i18n/de/README.md) · [Français](docs/i18n/fr/README.md) · [العربية](docs/i18n/ar/README.md)

[![ci][ci-badge]][ci] [![License: MIT][mit-badge]](LICENSE) [![Changelog][log-badge]](CHANGELOG.md)

[ci]: https://github.com/alinaqi/mixture-of-models-claude-mod/actions/workflows/ci.yml
[ci-badge]: https://github.com/alinaqi/mixture-of-models-claude-mod/actions/workflows/ci.yml/badge.svg
[mit-badge]: https://img.shields.io/badge/License-MIT-green.svg
[log-badge]: https://img.shields.io/badge/changelog-keep%20a%20changelog-blue

> **Setting this up with a coding agent?** Point it at [INSTALL.md](INSTALL.md): "Follow INSTALL.md in alinaqi/mixture-of-models-claude-mod to set up Mixture of Models for me." It has every command, a check for each step, and what to ask you. Works for Claude Code, Codex, Cursor, OpenCode, Antigravity, GitHub Copilot CLI, Aider, Continue and Goose.
>
> **Installed?** [GUIDELINES.md](GUIDELINES.md) has the best practices for each agent: let the system pick the models, how to word prompts so routing and memory work, what to delegate, and what to do when a route looks wrong.

Keep your Claude subscription for the turns that need it. Hand the rest to a cheaper model. A Claude Code **mod** (an in-process plugin, new in Claude Code 2.1.287) that scores every prompt for blast radius and answers the low-score turns with a separate headless Claude Code on an Anthropic-compatible gateway (GLM, Kimi, DeepSeek, whatever yours serves). Your main session is never renamed, re-pointed or touched. Ported from [Maggy](https://github.com/alinaqi/maggy)'s routing.

Routes can also name a **model family**: `claude/sonnet` runs that Claude member on your own Claude login, `kimi/auto` lets the score pick a Kimi member, and `codex` hands the turn to the Codex CLI (`codex exec`) on Palgu or on your ChatGPT login. See [Families](#families-pick-a-member-or-let-the-tier-pick) and [Codex](#codex-as-a-child).

## Get Palgu's models in one command

No dashboard, no copying keys. After [installing the mod](#install), in Claude Code:

```
/palgu login
```

1. The mod shows a sign-in link and a short code, for example `WDJB-MJHT`.
2. Open the link, sign in to Palgu or **sign up** (new accounts start on the free plan), check the code matches and press **Allow**. The page names the app: *Allow Mixture of Models on "Claude Code on your-mac"?*
3. Back in the terminal a toast says *Signed in to Palgu as you@example.com*. That's it: simple and coding turns now run on Palgu's models (GLM 5.3, Kimi K3.1, DeepSeek V4 Pro, Gemini 3.8 Flash, MiniMax M3, GPT-6), and critical turns stay on Claude. No restart.

| Command | What it does |
| :- | :- |
| `/palgu login` | Sign up or sign in, and connect this computer |
| `/palgu status` | Who is signed in, the organisation and its plan, and what it spent of its Palgu budget this period |
| `/palgu upgrade` | Plans and billing (paid plans are bought on the web; your key picks up the new plan by itself) |
| `/palgu continue [--open]` | Continue this session in Palgu with its full context: copies `cd <folder> && palgu --continue-claude=<session id>`; `--open` starts it in a new macOS Terminal tab. Palgu reads the transcript itself and redacts credentials |

How it works: Palgu's device sign-in (the same one `srooterctl` uses) mints an API key for this computer only. You can see and revoke it on Palgu's **Devices** page. The mod saves it in Claude Code's secure storage with `claude plugin configure --values-stdin`, so it never appears on a command line or in a settings file. Already have a key, or use another gateway? See [Setup](#setup).

To be precise about what it is: **turn-level delegation**, not per-request model mixing. A routed turn runs in a child process with a short brief of your recent context; the child's answer lands in your transcript, tagged. Critical turns stay on Claude exactly as before.

## Install

Mods need **Claude Code 2.1.287 or later**. The stable Homebrew cask is still 2.1.286, so check first:

```bash
claude --version
# too old? one of:
brew uninstall --cask claude-code && brew install --cask claude-code@latest   # Homebrew
npm install -g @anthropic-ai/claude-code@<version>                            # npm: a version from 2.1.287 on
claude update                                                                 # native installer
```

Then:

```bash
claude plugin marketplace add alinaqi/mixture-of-models-claude-mod
claude plugin install mixture-of-models@mixture-of-models-claude-mod
```

or, inside a session, `/plugin install mixture-of-models --marketplace alinaqi/mixture-of-models-claude-mod`.

> **Your hooks do not run in the gateway child.** The child runs `claude -p --bare`, and `--bare` skips every hook from your settings and plugins, so a hook that blocks `.env` does not guard it there, and what the child reads goes to the gateway model. The mod does not rely on hooks for this: every Claude child gets Claude Code permission deny rules, which `--bare` keeps, for `.env` and `.env.*` files, `*.pem`, `*.key`, `id_rsa*`, `id_ed25519*` and `secrets/` folders (Read rules also cover Grep and Glob). Add your own with `router.child.deny`, for example `["Read(**/credentials.json)"]`. Commands the child is not allowed to run still come to you as an Allow / Deny dialog. A Codex child is read-only but not covered by these rules: keep secrets out of a project you route to Codex.

**Updates.** At session start the mod checks GitHub for a newer version (at most every 12 hours) and, when there is one, says so once in a toast and on the band: `0.33.0 available: /route update`. Run `/route update`: it installs the new version, and the band then says `0.33.0 installed: /reload-plugins`. Third-party marketplaces do not auto-update by default. Turn it on once in `/plugin` → Marketplaces → `mixture-of-models-claude-mod` → Enable auto-update, or update by hand with `claude plugin marketplace update mixture-of-models-claude-mod && claude plugin update mixture-of-models@mixture-of-models-claude-mod`. A new version takes effect after `/reload-plugins` (or a restart).

**Fastest start, on Palgu:** start `claude` and run `/palgu login`. It shows a link and a code; approve it in the browser (sign up there if you are new) and the mod saves its own Palgu key and routes from that moment, no copying keys. `/palgu status` says who is signed in, on which plan and how much of the budget is spent, `/palgu upgrade` opens plans and billing.

Or give the child a gateway yourself: [OpenRouter](#openrouter), a [LiteLLM](#litellm) proxy, or any Anthropic-compatible endpoint that serves your model ids (tested with [palgu](https://www.palgu.ai); z.ai or Moonshot's Anthropic endpoints work the same way), see [Setup](#setup). Start `claude`, run `/route`. Until a gateway is configured the mod is observe-only and changes nothing.

**Design rule: the main session is never touched.** It stays on your claude.ai subscription with no `ANTHROPIC_BASE_URL`. When a prompt is routed to GLM or Kimi, the mod answers that turn itself by running a **separate, headless `claude -p` child** whose environment alone points at the gateway (palgu). The child's output becomes the turn's answer in your transcript. Nothing about the main process, its model, its auth or its requests changes.

Per prompt the mod:

1. **Scores** it on two axes with one classifier call: a 1-10 blast radius and a task kind (`code | research | review | docs | data | multimodal`). The score decides whether Claude is mandatory; the kind picks which cheaper model gets the rest. A local Ollama model does it for free, `claude-haiku-5-5` on your plan is the fallback, then the last verdict seen. See [How it decides](#how-it-decides).
2. **Applies Maggy's pre-routing rules first**: `use claude` or `execute the plan` force `critical`; follow-ups after a child-answered turn return to the main session; `go ahead`, `yes`, or a prompt of six words or fewer while the main session is mid-task keeps it there; coding-level work stays on a mid-task main session.
3. **Delegates** a routed turn to the child: `claude -p --model glm-5.3` on the gateway, fed a brief over stdin with the last few exchanges of your session plus the task.
4. **Falls back** to the main model for that turn if the child fails, prints nothing, or its answer fails vetting (see [What a child may not do](#what-a-child-may-not-do)), and says so in the transcript.
5. **Shows you what ran where**, on every turn. See [What you see](#what-you-see).

`critical` turns never start a child. They run in the main session, on the subscription, exactly as if the mod were not there.

## How it decides

The classifier is asked one question: how much damage does a wrong answer do? It answers with a number, and the rubric is explicit:

| Score | Means | Tier (default thresholds) |
| :- | :- | :- |
| 1-2 | lookups, grep, shell one-liners, syntax questions, reading logs, git status or diff | `simple` |
| 3-4 | single-file edits, tests, docs, config changes, small bug fixes, scaffolding | 3 `simple`, 4 `coding` |
| 5-6 | multi-file features, wiring services or tools together, integrations, deployments that follow a known pattern | `coding` |
| 7-8 | debugging across services, data migrations, performance work, changes that are awkward to undo | 7 `coding`, 8 `critical` |
| 9-10 | security or auth design, architecture decisions, production incidents, anything irreversible | `critical` |

The prompt tells the classifier that length, the number of services named, or pasted API keys do not raise the score by themselves, which is what used to push ordinary integration work onto the main session. It also says that deep reasoning (algorithms with proofs, concurrency, performance tuning, cryptography) scores at least 7 whatever the blast radius, so hard-but-safe work stays on Claude. Move the cut-offs with `router.thresholds`; for example `{ "simple": 3, "coding": 8 }` keeps everything but 9-10 off Claude.

**The kind picks the model.** Below `critical`, `routes.kinds` maps the task kind to a model: by default `research` and `review` go to DeepSeek V4 Pro (`deepseek-v4-pro` on Palgu, 1M-token context), `multimodal` stays on Claude, and everything else takes the tier's model (GLM). Until 0.20.0 they went to Kimi, which Palgu does not answer today (an empty response after about two minutes). Add `"docs": "gpt-6-sol"` or `"data": "..."` to the matrix as your gateway allows.

**Models you can name.** Any model id your gateway serves works in `routes`, `routes.kinds` or a pin. The mod knows these Palgu gateway models, so `/route <prefix>` expands to them even when no route names them: `glm-5.3`, `kimi-k3.1-pro`, `kimi-k3.1-pro-highspeed`, `deepseek-v4-pro`, `gemini-3.8-flash`, `minimax-m3`, `minimax-m2.5`, `gpt-6-sol`, `gpt-6-luna`, `gpt-6-astra` and `mercury-3`. The band above the prompt has a button for each of these families. `kimi-k3.1-pro` replaces `kimi-k3`; an old `/route kimi-k3` pin expands to it. Gemini, MiniMax and GPT-6 are options, not defaults: `/route minimax`, `/route gpt` (GPT-6 Sol) or `/route gpt/auto` (Luna for simple turns, Sol for coding, Astra for critical) pins them. Inception's Mercury 3 is pin-only too: `/route mercury` (`mercury-3` on Palgu, `mercury/3` on OpenRouter).

**Which Palgu models work.** Tested on 2026-10-29 the way the mod runs a turn (a pinned `claude -p --bare` child doing a short research task with tool calls): `glm-5.3`, `deepseek-v4-pro`, `gemini-3.8-flash`, `minimax-m3`, `gpt-6.2-sol`, `gpt-6-luna`, `gpt-6.2-astra`, `kimi-k3.1-pro`, `kimi-k3.1-pro-highspeed` and `mercury-3` pass in 19 to 46 s; `minimax-m2.5` kept retrying refused commands until it ran out of turns. Kimi's earlier failures were Moonshot being overloaded (`429 engine_overloaded`): Claude Code retried each request ten times, so a turn took about two to three minutes to fail. The child now retries at most twice (`router.child.maxRetries`, default 2), so a busy provider falls back in seconds. Research and review stay on DeepSeek by default; Kimi is a pin. The child always sends `x-srooter-pin: <model>` to Palgu: without it Palgu routes by intent and may answer with another model (it served every model unpinned as Gemini).

**When a child fails.** The main model takes a routed turn only after every equivalent model has failed. On Palgu the child sends `x-palgu-fallback: auto`, so on an overload the gateway first walks the pinned model's own fallback chain (its fallback list, then its class). If the child still fails with an overload (429, 5xx, a timeout, no answer), the mod runs the turn again on the next equivalent: models of the same class first (from Palgu's live list), then the other healthy ones, up to `router.child.fallbacks` (default 3). A prompt too long for the model moves only to a larger-window model (`router.child.longContext`); a bad request (400, 401, 403, 404, 422) is not retried on other models. The route line says what happened: `child: deepseek-v4-pro failed (429) → served by glm-5.3`, or `all equivalents failed: deepseek-v4-pro (429), glm-5.3 (529), …; main model answered`. When Palgu's own chain served another model, the line says `child: kimi-k3.1-pro → served by deepseek-v4-pro (gateway fallback)`, and the turn counts and is priced as that model. A child answer the mod discards (it gave up, narrated, asked you to act and so on: What a child may not do, below) walks the same way, except a `HANDBACK` or a request that you act.

**Subagents.** A subagent runs inside Claude Code on your main session's own connection, so the mod can only choose which Claude model it uses, never a gateway model. Before a built-in `general-purpose` subagent starts, the mod scores its task like a prompt: a simple one runs on Haiku, coding on Sonnet, a critical one keeps the main session's model. Explore runs on Haiku. The mod only ever picks a cheaper model than the main session's, and leaves alone a subagent whose model was already chosen, a plugin's or your own agent (its definition may set a model), a fork, a teammate and a workflow agent. The transcript says `subagent general-purpose on haiku · simple 2/10`; `/route off` turns it off, and `router.subagents` sets it per agent type.

### Routing strategies: route by complexity, cost, speed, quality, or your own rules

What the classifier scores, where the tiers split and which model each tier takes is a **routing strategy**, one markdown file with a rubric, like a skill. Four come built in:

| Strategy | Scores | Tiers (simple / coding) | Goes to |
| :- | :- | :- | :- |
| `complexity` (default) | blast radius, as above | 3 / 7 | your routes: GLM, DeepSeek for research and review, Claude for critical |
| `cost` | risk of a cheaper model being wrong; when unsure, lower | 4 / 8 | GLM, DeepSeek V4 Pro for coding, research and review, Gemini for images, Claude for critical |
| `speed` | reasoning depth | 3 / 7 | Gemini 3.8 Flash, GPT-6 Sol for coding, Sonnet rather than Opus for critical |
| `quality` | stakes; when unsure, higher | 2 / 5 | GLM for lookups only, Sonnet for coding, Claude for critical |

`/route strategies` lists them and yours, `/route strategy cost` switches (remembered across sessions; `router.strategy` in `model-config.json` sets a default), and the band then reads `auto (cost)`.

**Your own.** Put a file in `~/.claude/mixture-of-models/strategies/<name>.md`, or ask Claude to use the plugin's **routing-strategy** skill, which asks what you want to optimise and writes it:

```markdown
---
name: frugal
description: Everything but production work goes to cheap models.
score: risk
thresholds: {"simple": 5, "coding": 8}
routes: {"simple": "glm/5.3", "coding": "deepseek/v4-pro", "critical": "claude", "kinds": {"review": "kimi/pro"}}
---
Risk: how bad a wrong answer from a cheaper model would be. When unsure, score lower.
1-5: lookups, docs, tests, single-file edits, small fixes.
6-8: multi-file features, integrations, refactors that tests cover.
9-10: security, production, data migrations, anything irreversible.
```

`thresholds` and `routes` are JSON on one line and optional (left out, your config's apply); the body is the rubric the classifier reads. The reply format stays "<score> <kind>", so tiers, families, failure memory and savings work the same. The safety rules above run first under every strategy: security work, notifications and session commands stay on Claude. A file that does not parse is skipped and named in the log; `/route strategy <name>` re-reads the folder, so a new file is picked up without a restart.

### Families: pick a member, or let the tier pick

Any route, kind route or pin may be `<family>/<member>` or `<family>/auto` instead of a model id. A bare `claude` still means "the main session", exactly as before, so old configs behave the same.

| Family | Members (alias = exact id) | `auto` by tier (default) | Runs on |
| :- | :- | :- | :- |
| `claude` | `fable` = `claude-fable-5-1`, `opus` = `claude-opus-5-5`, `sonnet` = `claude-sonnet-5-5`, `haiku` = `claude-haiku-5-5` | simple → `haiku`, coding → `sonnet`, critical → `opus`; `fable` only if you add `"criticalPlus": "fable"` (10/10 critical turns) | a headless `claude -p --model <id>` child on **your Claude login** (no gateway); a member that *is* the session model stays in the main session |
| `kimi` | `pro` = `kimi-k3.1-pro`, `highspeed` = `kimi-k3.1-pro-highspeed` | simple → `highspeed`, coding and critical → `pro` | the gateway child |
| `glm`, `deepseek`, `gemini`, `minimax` | from the gateway catalogue: `glm/5.3` = `glm-5.3`, `deepseek/v4-pro` = `deepseek-v4-pro`, `gemini/3.8-flash`, `minimax/m3` = `minimax-m3`, `minimax/m2.5` | the first member | the gateway child |
| `gpt` | `sol` = `gpt-6-sol`, `luna` = `gpt-6-luna`, `astra` = `gpt-6-astra` (stable names: Palgu serves the newest version, e.g. `gpt-6.3-astra`) | simple → `luna`, coding → `sol`, critical → `astra` | the gateway child |
| `codex` | none by default: `codex/<any model id>` passes the id to Codex | none by default: Codex's own default model | a `codex exec` child, see [Codex](#codex-as-a-child) |
| `palgu` | `flow`: `palgu/flow` | none: `palgu` is a quick turn, `palgu/flow` a background Flow | the Palgu CLI, see [Palgu](#palgu-as-a-child); never by default |

`auto` uses the same classifier, thresholds, borderline second sample and failure memory as the tiers, then looks up the tier in the family's `auto` map. It never leaves the family. A Claude-family tier (`"critical": "claude/opus"`) is mandatory Claude just like `"claude"`: `routes.kinds` does not override it. Override members or the tier map per family in `router.families`; a pinned `/route claude/auto` still classifies each prompt and picks the member from the score.

Why a child for a Claude member, not the session's own `/model`: the main session is never renamed or re-pointed ([ADR 0001](docs/adr/0001-child-process-delegation.md)), so a member other than the session model runs in a separate headless Claude Code started with Claude Code's own `--model <id>` flag. That child runs without `--bare` (which would force API-key auth), so it uses your claude.ai login and loads your hooks and plugins; the mod stays inactive inside it via `MAGGY_ROUTER_CHILD`. Its environment clears any inherited `ANTHROPIC_BASE_URL`; an `ANTHROPIC_API_KEY` exported in your shell still wins over the login, for the child as for the main session. See [ADR 0002](docs/adr/0002-model-families-and-codex-child.md).

### Codex as a child

`codex`, `codex/<model>` and `codex/auto` routes, and `/route codex`, answer the turn with the Codex CLI in non-interactive mode:

```
codex exec --json -C <session cwd> [-m <model>] [Palgu provider flags] --sandbox read-only -c approval_policy="never" -
```

with the same brief on stdin, the same `child.timeoutMs`, the same vetting, failure memory, route line and provenance tag as the Claude child. `router.codex.auth` picks the account:

- `"palgu"` (default): Codex talks to your gateway's Responses endpoint, `/v1/responses`. On OpenRouter and LiteLLM the provider is named `openrouter` or `litellm`, the base URL is `<gateway_url>/v1` (`https://openrouter.ai/api/v1`, `http://localhost:4000/v1`; a LiteLLM `/anthropic` URL drops that suffix first) and the key goes in `OPENROUTER_API_KEY` or `LITELLM_API_KEY`, following [OpenRouter's](https://openrouter.ai/docs/cookbook/coding-agents/codex-cli.md) and [LiteLLM's](https://docs.litellm.ai/docs/proxy/client_setup/codex_cli.md) Codex guides. Name the model on those gateways: OpenRouter needs a full slug (`/route codex/openai/gpt-5.6-terra`), LiteLLM one of your `model_name`s; Codex's own default model id is not one of them. On Palgu the mod adds an explicit `palgu` provider with `-c model_provider="palgu"`, `-c model_providers.palgu.base_url="<gateway>/v1"`, `-c model_providers.palgu.wire_api="responses"` and `-c model_providers.palgu.env_key="PALGU_API_KEY"`, as [Palgu's Codex docs](https://www.palgu.ai) describe (Codex ignores `OPENAI_BASE_URL` under a ChatGPT login, so the provider must be explicit). The base URL is your `gateway_url` with `/anthropic` replaced by `/v1`, or `router.codex.baseUrl`. Your gateway key goes only into the child's environment as `PALGU_API_KEY`, never on the command line, never printed. Needs the gateway URL and key, like the Claude gateway child.
- `"chatgpt"`: no provider flags and no key: Codex uses your own `codex login` and `~/.codex/config.toml`. The mod never reads or writes `~/.codex`.

#### Sandbox and approvals

`codex exec` cannot ask anyone anything: in non-interactive mode Codex runs with approval policy Never (Codex 0.163 rejects `approval_policy = "untrusted"` outright), so a command its sandbox allows runs without a question, and one it does not is refused. The sandbox is therefore the only gate, and the mod keeps it narrow:

- **`router.codex.sandbox`** is `"read-only"` by default: Codex can read the project and run commands that only read; it cannot edit files or use the network. That is narrower than the Claude child (`acceptEdits`), because `codex exec` has no way to let edits through while still gating commands. `-c approval_policy="never"` is passed explicitly, so a request to escalate out of the sandbox is refused, never run.
- **Opting out, at your own risk:** `"workspace-write"` lets Codex edit files in the project **and run any command there without asking you** (network stays off: `-c sandbox_workspace_write.network_access=false`). `"danger-full-access"` removes the sandbox entirely; only use it in a disposable, externally sandboxed environment. Any other value means read-only.
- **`router.codex.allowOutsideGit`** (default `false`) adds `--skip-git-repo-check`. Without it Codex refuses to start outside a git repository, the route line says `child answer discarded (outside a git repo; set router.codex.allowOutsideGit)`, and the main model answers.
- **`router.codex.args`** adds flags (for example `-c model_reasoning_effort="high"`), but never the sandbox or approval: `--sandbox`/`-s`, `--dangerously-bypass-approvals-and-sandbox`, `--approve-for-me`, `--full-auto`, `--add-dir`, `--skip-git-repo-check`, `-a`/`--ask-for-approval` and `-c approval_policy=…`/`sandbox_mode=…`/`sandbox_workspace_write.…`/`sandbox_permissions=…` are dropped, and the session log names what was ignored. `--ephemeral` there also disables the resume below.

**Refused commands.** `codex exec --json` does not report a command its sandbox blocked, nor an escalation it refused: neither appears as an event (checked against Codex 0.163.0). So the brief tells Codex to end its answer with `NEEDS-APPROVAL: <exact command>` for each command the sandbox blocked, and the mod also counts the `reject command` lines Codex writes to stderr for refused escalations. Then, as for the Claude child:

- With the read-only default, the mod asks you with the same dialog, naming the commands and what approving allows: *"Codex child on codex/default was refused by its read-only sandbox: touch made.txt. Allow and continue resumes it for this turn with permission to edit files in the project and run commands there (no network)."* On **Allow and continue** the same thread resumes (`codex exec -C <cwd> resume --json … -c sandbox_mode="workspace-write" -c approval_policy="never" -c sandbox_workspace_write.network_access=false <thread> -`) with a message naming the approved commands. That widens the sandbox for the rest of that turn, not just for the named commands, which is why the question says so. It is asked at most once per turn (`child.relayRounds: 0` turns it off).
- On **Deny**, when nobody can answer, or when your sandbox is already wider than read-only, nothing is widened and the refusal is never silent: the answer ends with a line naming the refused commands (*Codex's sandbox refused, and nothing ran: `touch made.txt`.*) and the route line shows `· sandbox read-only · refused: touch made.txt` (or `refused: 2 unnamed` for escalations Codex did not name).
- Because the refusal report comes from Codex's own answer, a model that ignores the instruction can still leave a refusal unnamed. The route line always shows the sandbox the turn ran in (`sandbox read-only`, or `sandbox workspace-write (approved)`), so a turn that could not write is visible as such.

If `codex` is not on `PATH` the mod says `codex is not installed: npm install -g @openai/codex (or brew install --cask codex) …`, the route line says `child answer discarded (codex not installed)`, and the main model answers.

### Palgu as a child

`palgu` and `palgu/flow` routes hand the turn to the **Palgu CLI** (`palgu`, Palgu's own coding agent), the way a `codex` route hands it to `codex exec`. Both are off by default: no built-in route or strategy uses them. Pin one with `/route palgu` or `/route palgu/flow`, or name one for the coding tier in `router.routes` (`"coding": "palgu"`, or a kind in `routes.kinds`). A `palgu` route on the critical tier is ignored and the turn stays on Claude; only a pin sends a critical turn to Palgu.

| Route | Runs | The turn |
| :- | :- | :- |
| `palgu` | `palgu -p "<brief>"` in the session's folder | waits for Palgu's final answer (stdout), at most `child.timeoutMs`, then vets it and tags it `⇢ palgu · Palgu child` |
| `palgu/flow` | `palgu flow run "<your prompt>" --json` in the background | answers at once: *Started Palgu Flow f-20261217-a1b2c3 in the background …*, as soon as the Flow names its id (at most `router.palgu.startWaitMs`, 20 s). When the Flow ends, the mod reads `palgu flow status <id> --json` and shows a toast (*Palgu Flow f-… done · PR https://…*, or failed, or paused at a stage, with `palgu flow resume <id>`), and the next turn's route line repeats every result that ended since the last turn, once. With `router.summary: false` there is no route line: the toast and the session log carry the result, and it is not shown later. A Flow that has not printed its id in time is acknowledged with a launch number and time (*Started a Palgu Flow (launch 2 at 04:21:09) …*), and if it then ends without one the toast still reports how it ended |

- **Sign-in.** It uses the mod's own Palgu sign-in (`/palgu login`, or a Palgu `gateway_key`). The key goes only into the child's environment as `SROOTER_API_KEY`, with `SROOTER_URL` and `SROOTER_GATEWAY_URL` set to the gateway origin (`https://api.palgu.ai`); never on the command line, never printed. The brief is on `palgu -p`'s command line (the CLI takes no task on stdin).
- **Availability.** The route is ready when the gateway is Palgu, a key is set, and `palgu --version` (probed once per session, the first time a route names `palgu`) is at least `router.palgu.minVersion` (`0.1.57`). Otherwise the session log says how to install or update it and the main model answers the turn, as for a Codex route without Codex.
- **Failures.** The same as the other children: a non-zero exit, an empty answer, `HANDBACK`, an answer that asks you to act, gives up, narrates or repeats is discarded and the main model answers; failures count in the failure memory. The mod does not walk equivalent models for Palgu, which routes and falls back per step itself. A Flow that stops before naming its id (outside a git repository, not signed in, refused) fails the turn the same way.
- **What it may do.** The mod passes no `--access full`, `--dangerously-allow-all` or `--autopilot`: Palgu's own permission and safety policy decides what its agent runs. A Flow runs unattended only where your organisation allows it, and otherwise pauses at its checkpoints (the toast says where).
- **A Flow lives with the session.** It runs as a child of the mod: ending the session or reloading the mod stops it. Its run folder (`.srooter/flows/<id>/`) keeps its state, and `palgu flow resume <id>` continues it.
- Palgu bills these turns to your organisation's Palgu budget; the route line shows the runner, and the savings estimate does not price them. See [ADR 0006](docs/adr/0006-palgu-cli-child.md).

**Borderline scores get a second opinion.** A score on the coding cut-off or one above it is sampled a second time and the higher wins, so a 7-or-8 debugging task doesn't flip tiers on classifier noise.

**It remembers failures.** Every two child failures for a kind lower that kind's coding cut-off by one (never below `simple + 1`), so work the cheap model keeps failing at drifts back to Claude. `/route reset` clears the memory.

**It protects the thread of work.** A child has no memory beyond its brief, so the mod never lets a follow-up land on one. After a child-answered turn, `continue`, `yes` or any prompt of six words or fewer goes back to the main session, which holds the whole transcript. And while the main session is mid-task (its last answer used tools), coding-level work stays with it (`via mid-task guard` on the route line); only lookups and new, self-contained tasks go out. Without these rules a session that had routed a task would restart it on every "continue".

**Some turns never leave the main session**, whatever the score or `/route` pin, because a child cannot see the conversation, teammates, background tasks or the session's tools (`via notification`, `via session command`, `via security or verdict` on the route line):

- notifications: `<teammate-message …>`, `idle_notification` JSON, `<task-notification>`, `[SYSTEM NOTIFICATION …]`;
- short operator commands about session state or tools (12 words or fewer): `approve git pull --ff-only`, `continue`, `resume`, `merge it`, `check the sub agents`, `what's the status`, anything naming a PR, branch, CI, workflow or sub-agent;
- security and verdict turns (`security`, `vulnerability`, `CVE`, `verdict`, …).

### What a child may not do

Every brief opens with a preamble: the child has no access to the main session, must never invent statuses, IDs, PR numbers, run results or file changes, must never ask you to approve or run anything, and replies `HANDBACK` when the task needs the session's state or tools. The mod then vets the answer and discards it, letting the main model do the turn itself, when it:

| Answer | Example |
| :- | :- |
| starts with `HANDBACK` | `HANDBACK` / `needs the PR list` |
| apologizes and gives up, or hands the work back to you | "I'm sorry, but I don't have permission…", "could you please review the repository? Once that's done, we can continue" |
| talks about you to someone else instead of answering | "The user can type \"continue\" or give the next instruction" |
| says it is blocked or asks you to act | "blocked by the permission system", "you must approve it in the UI", "run `gh pr create` yourself" |
| claims an action or session fact with no tool call (`num_turns` 1) | "I added X", "PR #812 is open", "14 commits behind", "no build runs exist" |
| is mostly narration of intent | "I'll read the config. Then I will update the router." |
| repeats an answer already given | the same verdict re-posted on every idle notification |

A discarded answer counts as a child failure for that kind and shows as `child answer discarded (<reason>), main model answered` on the route line. The main model is never asked to relay a child's text: the mod answers the turn with a vetted child answer, or leaves the turn to the main model.

A discarded answer is first tried on the next equivalent model, as an overload is (When a child fails, above), and the route line says `child: glm-5.3 failed (gave up) → served by deepseek-v4-pro`. Two are not: `HANDBACK`, where the child asked for the main session, and a request that you act, which any model would meet alike; the main model takes those at once.

Every route line and the band show the score and the kind, so when a decision looks wrong you can see the numbers behind it.

## What you see

Claude and the gateway are both visible, all the time:

| Surface | Main-session turn | Routed turn |
| :- | :- | :- |
| Band above the prompt | `mixture-of-models · auto · last: claude-opus-5 · critical 9/10`<br>`0: help  1: auto  2: glm  3: deepseek  …  9: claude  off` | `… · running glm-5.3 in a child…` while it runs |
| Spinner | `Thinking…` | `Thinking · via glm-5.3 (child)…` |
| Question dialog | Claude's own questions | `Child on glm-5.3 wants to run: Bash(git pull --ff-only)` with Allow and continue / Deny |
| Reply in the transcript | unchanged (or tagged `⇢ claude-opus-5 · main session` with `ui.tags: "all"`) | a dim `⇢ glm-5.3 · child on gateway` line above the reply, kept in scrollback (`· child on your Claude subscription` for a Claude member, `· Codex child` for Codex) |
| Line under the answer | `route: claude-opus-5 · main session · critical 9/10 via claude-haiku-5-5 · 23.1k in / 0.9k out · cache 91% · today: 8 turns, 5 off Claude (63%)` | `route: glm-5.3 · coding 6/10 via ollama · child 42s · saved ~$0.39 · today: …` |
| `/route` | `mixture-of-models live · mode auto · current route: … · today: … · saved ~$12.40 on 48 routed turns (82% of their Claude price) · 61% of all spend ($20.33) vs all claude-opus-5-5, at API prices` | same |
| `/palgu login` | `Open https://www.palgu.ai/connect?code=WDJB-MJHT and approve code WDJB-MJHT …`, then a toast `Signed in to Palgu as you@acme.com (Acme, plan starter). Routed turns now run on Palgu.` | same |
| `/route stats` | A pane, "Mixture of models", with four tabs on hotkeys m, k, s and r (click the pane first; a bare digit in an empty prompt presses the band's buttons): **models** (bars per model, share of turns, the headline "N of M turns off Claude" and, in green, what routing saved), **kinds** (each kind and which models took it), **scores** (a 1-10 histogram coloured by tier, cut-offs marked), **recent** (the last decisions with score, kind, model and child time). Esc closes it. | same |
| `/route usage` (`today`, `week`, `month`, `all`) | `Models used, last 7 days: 42 turns, 30 off Claude (71%)`, then one line per model with its share and a bar, the models your subagents ran on, and the savings | same |
| `/route stats reset` | `stats reset: model counts, decision log, savings and subagent counts start again from now` | same |

### How much it saves

Every routed turn is priced twice: at your session's Claude model (what the same tokens would have cost there) and at what it actually cost. On Palgu, the actual cost comes from Palgu's own `/v1/pricing/quote`, the formula it bills by; on another gateway, from `router.prices`; a `claude/<member>` child is priced at that member's Claude rate. Turns that stay in the main session count toward the all-Claude total too, so the percentage is the share of your whole Claude bill that routing took away, not just of the routed turns.

- Under each routed answer: `· saved ~$0.39`.
- `/route status`: `saved ~$12.40 on 48 routed turns (82% of their Claude price) · 61% of all spend ($20.33) vs all claude-opus-5-5, at API prices`, a running total across sessions.
- `/route stats`: the same total, in green, on the models tab.

In our own use, coding agents running around the clock used up a Claude Max 20x subscription's weekly limit in about three days on Claude alone; with Mixture of Models the same subscription lasted the full seven days. See [GUIDELINES.md](GUIDELINES.md#rough-savings-subscription-only-vs-mixture-of-models).

It is an estimate, and it says so. Claude prices are the API list prices (Opus 5.5 $4 / $20 per million input / output tokens, Sonnet 5.5 $2 / $10, Haiku 5.5 $0.10 / $0.50, Fable 5.1 $10 / $50; cache reads and 5-minute and 1-hour cache writes at their own rates), so on a claude.ai subscription it is the API-equivalent saving, not money back. It assumes the routed turn would have used the same number of tokens on Claude. A routed turn the mod cannot price (a gateway with no `router.prices` entry for that model, or a Codex child) claims no saving; `/route status` counts it as unpriced.

The band's buttons have digit hotkeys: with an empty prompt, type `3` and pause to pin Kimi, `1` to go back to auto, `0` for help: a pane that says what the mod does, where it stands (mode, gateway, savings), what every button and command does, and how to connect Palgu, OpenRouter or LiteLLM. `/route help` opens it too. Turn the band off with `"ui": { "band": false }`.

## One CLI for all your coding agents: `mom`

Run `mom` instead of `claude` to work in one session that routes each turn by its kind:

| Turn | Runs on |
| :- | :- |
| critical (security, architecture, high blast radius) | your own Claude Code, on your Claude login, with your skills, plugins and slash commands (no environment variable is changed) |
| coding | Palgu first, then Codex (your ChatGPT login), Kimi, then Claude Code |
| simple, research, review, docs | Palgu, whose gateway picks the model (DeepSeek, MiniMax, GLM and others) |

Switch any time with `/runner claude|codex|kimi|palgu` (`/runner route` goes back to routing). The conversation follows you: a switch hands the next agent a handoff with a summary of the session, the recent turns word for word and the files changed, all redacted; `/runner handoff` shows exactly what will be sent and `/runner handoff full|brief|off` chooses. `/route why` explains the last choice, `/route once <runner>` pins the next turn, and your own Claude Code slash commands go straight to Claude. Reorder any kind in `~/.srooter/settings.json` (`route`). `mom route --model <id> --pin` fixes the model for Palgu's turns. It is Palgu's routed session (`palgu --runner route`, agent 0.1.133 or newer): install the Palgu CLI from [palgu.ai](https://www.palgu.ai) and run `palgu login`.

## Other coding agents

The mod runs inside Claude Code. For other agents, the `mom` CLI and a thin adapter per tool bring the same pieces: Palgu picks the model per request, Palgu memory is recalled into each prompt, and a turn that stops mid-task is continued ([ADR 0005](docs/adr/0005-other-coding-agents.md)).

```bash
npm install -g github:alinaqi/mixture-of-models-claude-mod   # installs `mom` and every agent's plugin files
mom login                                                     # sign in to Palgu in the browser
```

Then, for your agent:

```bash
# Codex
mom setup codex --write && codex plugin marketplace add alinaqi/mixture-of-models-claude-mod && codex plugin add mixture-of-models@mixture-of-models
codex -p palgu

# Cursor (in the project folder; then Developer: Reload Window)
mom setup cursor --write

# OpenCode
mom setup opencode --write

# Antigravity
agy plugin install "$(npm root -g)/mixture-of-models-claude-mod/integrations/antigravity"

# GitHub Copilot CLI
copilot plugin install alinaqi/mixture-of-models-claude-mod:integrations/copilot
```

Optional, per project, uploads its source to Palgu: `mom memory on`. Every command, with checks and troubleshooting: [INSTALL.md](INSTALL.md). How to get the most out of each agent: [GUIDELINES.md](GUIDELINES.md).

| Agent | Status | Guide |
| :- | :- | :- |
| Codex (CLI, 0.163+) | Plugin: memory recall, heartbeat, indexing; `codex -p palgu` routes through Palgu | [integrations/codex](integrations/codex/README.md) |
| Cursor | Plugin (or `mom setup cursor`): MCP server for Palgu memory search and delegation to Palgu models (`mom mcp`), heartbeat and indexing through hooks, a rule for when to delegate. No per-turn routing: Cursor's hooks cannot change the model | [integrations/cursor](integrations/cursor/README.md) |
| OpenCode (1.19+) | Plugin with full parity: per-request Palgu model (auto, `/route` pin, or your tier routes), memory recall, heartbeat, indexing, `/route` and `/palgu`; `mom setup opencode --write` adds the provider | [integrations/opencode](integrations/opencode/README.md) |
| Antigravity (`agy` 1.0.7+) | Plugin: memory recall into the first model call of each turn, heartbeat, indexing, Palgu tools over MCP (`palgu_delegate` for routed subtasks). Its hooks cannot change the model | [integrations/antigravity](integrations/antigravity/README.md) |
| GitHub Copilot CLI (1.0.112+) | Plugin: heartbeat, indexing, Palgu tools over MCP (memory search, `palgu_delegate`), a skill for when to use them. Its hooks cannot change the model or add to a prompt | [integrations/copilot](integrations/copilot/README.md) |
| Aider, Continue, Goose | Palgu routes (`model: auto`); no hooks, so no memory recall or heartbeat. Aider checked live | [integrations/gateway](integrations/gateway/README.md) |

Palgu memory consent (`mom memory on`) is per project folder and shared by every agent that uses `mom`. It is separate from the mod's `/palgu memory on`.

## Requirements

- Claude Code **v2.1.287 or later** (`claude --version`). Mods do not load on older builds; `claude update`.
- A gateway the child can use: Palgu's Anthropic endpoint, OpenRouter, a LiteLLM proxy, or any Anthropic-compatible endpoint that serves the model ids in `routes`, with its key.
- Optional: Ollama with a small model for free classification (`ollama pull qwen2.5-coder:3b`). Without it the classifier falls back to Haiku on your plan.

## Setup

See [GETTING_STARTED.md](GETTING_STARTED.md) for the full walkthrough, or `./install.sh`.

1. Give the child its gateway. On Palgu, `/palgu login` does this whole step: it uses Palgu's device sign-in (the same one `srooterctl` uses), Palgu mints a key for this computer that you can revoke on its Devices page, and the mod saves the URL and the key with `claude plugin configure --values-stdin`. Otherwise the plugin asks for two values, and the key is masked and kept in Claude Code's secure storage, never in a settings file:

   ```
   /plugin configure mixture-of-models@mixture-of-models-claude-mod
   ```

   or from the shell: run `claude plugin configure mixture-of-models@mixture-of-models-claude-mod --values-stdin`, type `{"gateway_url":"https://api.palgu.ai/anthropic","gateway_key":"<your key>"}` on its input and press Ctrl-D, so the key stays out of your shell history and process list.

2. Optionally tune routes, thresholds and the child in `~/.claude/model-config.json`; `config.example.json` in the repo is a complete starting point (also shown below).

3. Start `claude` and run `/route`.

Until a gateway URL and key are present the mod is **observe-only**: it classifies and `/route` shows what it would do, but no child starts.

The third option, `gateway_provider`, says what kind of gateway it is: `auto` (the default, also when empty) detects Palgu (`*.palgu.ai`) and OpenRouter (`openrouter.ai`) from the URL and treats any other host as a generic Anthropic-compatible gateway, exactly as before 0.16; `palgu`, `openrouter`, `litellm` or `anthropic-compatible` name it outright. The provider decides how the child sends the key and which model ids the default routes and the band use:

| Provider | Child auth | Default model ids | `x-srooter-*` headers |
| :- | :- | :- | :- |
| `palgu` | `ANTHROPIC_API_KEY` (`x-api-key`) | Palgu's: `glm-5.3`, `deepseek-v4-pro`, … | yes |
| `openrouter` | `ANTHROPIC_AUTH_TOKEN` (`Authorization: Bearer`) | OpenRouter slugs behind the families: `glm/5.3` → `z-ai/glm-5.3`, … | no |
| `litellm` | `ANTHROPIC_AUTH_TOKEN` (`Authorization: Bearer`) | Palgu's names; your proxy's `model_name`s decide | no |
| `anthropic-compatible` | `ANTHROPIC_API_KEY` (`x-api-key`) | Palgu's | yes |

Whichever variable carries the key, the child's environment sets the other one to empty, because the child inherits your shell and Claude Code sends both when both are set: an `ANTHROPIC_API_KEY` exported in your shell never rides along to OpenRouter, and a stray `ANTHROPIC_AUTH_TOKEN` never reaches Palgu. The key is never on a command line.

### OpenRouter

1. Create a key at [openrouter.ai/keys](https://openrouter.ai/keys).
2. `/plugin configure mixture-of-models@mixture-of-models-claude-mod` with

   | Option | Value |
   | :- | :- |
   | `gateway_url` | `https://openrouter.ai/api` |
   | `gateway_key` | your OpenRouter key (`sk-or-…`) |
   | `gateway_provider` | `auto` (or `openrouter`) |

   or from the shell: run `claude plugin configure mixture-of-models@mixture-of-models-claude-mod --values-stdin`, type `{"gateway_url":"https://openrouter.ai/api","gateway_key":"<your key>","gateway_provider":"openrouter"}` on its input and press Ctrl-D, so the key stays out of your shell history.
3. Start `claude`. Simple and coding turns run on `z-ai/glm-5.3`, research and review on `moonshotai/kimi-k3.1-pro`; the band offers `glm`, `kimi`, `deepseek` (`deepseek/deepseek-v4-pro`), `gemini` (`google/gemini-3.8-flash`), `minimax` (`minimax/minimax-m3`, `minimax/minimax-m3.1-flash`), `gpt` (`openai/gpt-6-sol`, `-luna`, `-astra`) and `mercury` (`inception/mercury-3`). With eleven buttons the last has no number key; click it or Tab to it. These are the slugs [OpenRouter's model list](https://openrouter.ai/models) served on 2026-10-29. OpenRouter has no Kimi highspeed variant, so `kimi/auto` is `pro` for every tier.

Routes on OpenRouter name family members (`glm/5.3`), because an OpenRouter slug has a `/` in it; a slug that a family lists (`z-ai/glm-5.3`) works too. For another OpenRouter model, add it to a family and route to it:

```json
{ "router": {
    "families": { "glm": { "members": { "4.6": "z-ai/glm-4.6" } } },
    "routes":   { "simple": "glm/4.6" } } }
```

As [OpenRouter's Claude Code guide](https://openrouter.ai/docs/guides/guides/claude-code-integration) says, Claude Code is only guaranteed to work with Anthropic's own models; a routed turn whose model cannot handle Claude Code's tools fails, and the main model answers it.

### LiteLLM

A [LiteLLM proxy](https://docs.litellm.ai/docs/tutorials/claude_responses_api) serves its Anthropic-compatible `/v1/messages` on its own address. It runs on your host, so it is never detected: name it.

| Option | Value |
| :- | :- |
| `gateway_url` | your proxy, for example `http://localhost:4000` (or its `/anthropic` pass-through, `http://localhost:4000/anthropic`) |
| `gateway_key` | the proxy's master key or a virtual key (`sk-…`) |
| `gateway_provider` | `litellm` |

The child sends the key as `Authorization: Bearer`. Model names are whatever `model_name`s your proxy's `config.yaml` defines. The defaults are Palgu's names (`glm-5.3`, `kimi-k3.1-pro`, …): name your proxy's models the same, or point the routes at yours:

```json
{ "router": {
    "routes":   { "simple": "my-glm", "coding": "my-glm", "kinds": { "research": "my-kimi", "review": "my-kimi" } },
    "families": { "glm": { "members": { "mine": "my-glm" } } } } }
```

A virtual key reaches only the models it is allowed; a 401 or an unknown model makes the child fail, and the main model answers.

## Security and data use

### Network hosts this plugin contacts

- `https://api.palgu.ai` — Palgu, fixed in the code: `/auth/device/code` and `/auth/token` on `/palgu login`, `/me` and `/me/org-settings` on `/palgu status`, `/v1/models/health` at session start, after `/palgu login` and on `/route models` (the gateway key as `x-api-key`; nothing else is sent), `/v1/pricing/quote` after a routed turn when your gateway is Palgu and `router.prices` has no entry for the model, `/anthropic/heartbeat` when the main session ends a turn (the heartbeat, below), and `/v1/cortex/search` on each prompt of yours in a project where you ran `/palgu memory on` (Palgu memory recall, below).
- `https://raw.githubusercontent.com` — at session start (at most every 12 hours, in the background) and on `/route update`: a GET of `/alinaqi/mixture-of-models-claude-mod/main/.claude-plugin/plugin.json` to read the published version. Nothing is sent.
- `http://localhost:11434` — a local Ollama (`/api/chat`) that scores each prompt. It stays on your machine; skipped when nothing answers there.
- Anthropic, through Claude Code's own `$.model.classify` on your own plan — only when Ollama does not answer, to score the prompt.
- The gateway URL you set in plugin settings (`gateway_url`, for example `https://api.palgu.ai/anthropic`, `https://openrouter.ai/api` or your LiteLLM proxy). The user can set a custom gateway URL in plugin settings; only that URL is contacted for routed turns, and it is the child process, not the mod, that contacts it. A Codex child uses that gateway's `/v1` (or the `router.codex.baseUrl` you set), or OpenAI on your own Codex login with `codex.auth: "chatgpt"`. A `claude/<member>` child uses Anthropic on your own Claude login.

### Data the plugin sends

- Conversation messages (`session.messages`): the prompt plus the last `router.child.contextMessages` messages (default 12) that have text, each cut to 1,200 characters, with the names of the tools they used. They are written to the child's stdin, and the child sends them to the gateway URL above (or to Anthropic or Codex for those routes) to get the model's answer. Sent only on a routed turn: one the score, or your `/route` pin, sends away from the main session. Critical, security, notification and operator turns are never routed themselves, but a later routed turn's context can include their recent text, because the context is the last messages with text whatever their route. While it works, the child's own agent loop also sends what its tools read in the project, under the deny rules in [What a child may not do](#what-a-child-may-not-do).
- The prompt text and the scoring rubric: to the local Ollama, or to Anthropic through `$.model.classify`, for every prompt that reaches classification.
- Local file contents (`fs.read`): `~/.claude/model-config.json` (your settings; never sent) and `~/.claude/mixture-of-models/strategies/*.md` (your routing strategies; the rubric of the active strategy is part of the scoring prompt, so it goes to Ollama or Anthropic as above). The mod reads no project files itself.
- To Palgu: on `/palgu login` the client id `mixture-of-models`, the device name `Claude Code on <HOSTNAME>`, the mod's version, a random install id and the device code; on `/palgu status` the gateway key as a Bearer header; for a price quote the model id, four token counts and the key. No prompt or answer text.
- To Palgu, the heartbeat: when the main session finishes an answer and your gateway is Palgu (and `router.heartbeat` is not `local` or `off`), the last 600 characters of that answer, a session id (the install id and the prompt's number) and the key as `x-api-key`. Palgu says whether the turn stopped mid-task. Nothing else from the conversation.
- To Palgu, through the `palgu` CLI and only after you run `/palgu memory on`: the project's source files, for Palgu memory (see Programs). `palgu` uses its own sign-in.
- To Palgu, through the `palgu` CLI, only for `palgu` and `palgu/flow` routes you pinned or configured: the same brief as any child (`palgu -p`), or your prompt (`palgu flow run`), then what Palgu's own agent loop sends while it works. These runs use the mod's Palgu key, passed in the child's environment only.
- To Palgu, Palgu memory recall, only in a project folder where you ran `/palgu memory on` and while the mod is signed in to Palgu: each prompt of yours of four words or more (on one line, at most 300 characters; not slash commands), the project's Palgu name and the key as a Bearer header, to `/v1/cortex/search`. What comes back (at most 8 one-line pointers: recorded intent and ADRs, docs, code symbols with their files; at most 2,000 characters) is added beside your prompt for the main session and to the brief of a routed child (Claude, a Palgu model or Codex), so every model that answers sees the same memory. A search that fails or takes over 3 s adds nothing and never holds up the prompt.
- To a Palgu or generic gateway, the child's identifying headers: `x-srooter-client` (mod name and version), `x-srooter-project` (the session folder's name, slugged) and, on Palgu, `x-srooter-pin` (the routed model id). See [Headers the child sends](#headers-the-child-sends). A child with a routed model also sends `x-palgu-fallback: auto`.
- No other data is sent. No telemetry. No analytics.

### Programs the plugin runs

Each `$.process.run` call has its program and fixed flags written as literal text at the call. No shell runs any of them.

- `claude -p --model <model> --output-format stream-json --verbose --max-turns <n> --add-dir <cwd> <child.args> --disallowedTools <deny rules>` — Claude Code itself, headless, to run a routed turn on the gateway or on your Claude login (`claude/<member>` routes). Dynamic arguments: the model id (from your routes or pin; refused unless it is one plain id of letters, digits and `. _ : / @ [ ] -`, not starting with `-`, at most 200 characters), the turn limit and `child.args`/`router.child.deny` from your `model-config.json`, and the session's working directory; each is refused if it is not a plain string or holds a NUL. After you approve commands the child was refused, the same call adds `--resume <its session id> --allowedTools <the patterns you approved>`.
- `codex exec --json … -`, and `codex exec -C <cwd> resume --json … <thread id> -` after you approve refused commands — the Codex CLI, for `codex` routes only, with the same checks (the thread id as a plain id).
- `palgu --version` (once per session, the first time a route names `palgu`), `palgu -p <brief>` for a `palgu` route, `palgu flow run <your prompt> --json` (started with `$.process.spawn`, in the background) for a `palgu/flow` route, and `palgu flow status <flow id> --json` when that Flow ends — the Palgu CLI, only for routes you pinned or configured. The brief and prompt pass the same checks as the other children's arguments; the Flow id comes from the Flow's own output and is used only if it is exactly `f-YYYYMMDD-xxxxxx`. The key goes in the environment (`SROOTER_API_KEY`), never on argv.
- `claude plugin configure mixture-of-models@mixture-of-models-claude-mod --values-stdin` — once after `/palgu login`, to save the key Palgu minted in Claude Code's secure storage. Every argument is fixed text; the key goes on stdin only, and only after it is checked to be one plain token (`A-Z a-z 0-9 . _ -`, 8 to 512 characters).
- `claude plugin marketplace update mixture-of-models-claude-mod`, then `claude plugin update mixture-of-models@mixture-of-models-claude-mod` — on `/route update`, only when GitHub lists a newer version. Every argument is fixed text.
- `palgu memory index .` (in the session folder, in the background, at most every 10 minutes per project) and `palgu memory status . --json` — the Palgu CLI, only in a project folder where you ran `/palgu memory on` and while the mod is signed in to Palgu. Every argument is fixed text. `palgu` signs in with its own key (`palgu login`); the mod passes it no key, environment or stdin. Indexing uploads the project's source files to Palgu, which is why it is off until you turn it on.
- The plugin never runs commands received from the network. Network responses are never on a `process.run` argv: GitHub's answer only decides whether the fixed update commands run, and the one fetched value that reaches a process at all is the Palgu key, on stdin, after the check above.

### Hooks

- `prompt.submit` — reads the prompt to decide its route (pre-rules, then the classifier score, then the thresholds). Passes it through unchanged: never drops, rewrites or adds to it. Fails open.
- `turn.step` — for a routed turn, runs the child above instead of the main model and answers the turn with the child's text; every other turn, and every subagent, goes through unchanged. A failed or discarded child answer hands the turn back to the main model.
- `agent.spawn` — before a built-in subagent starts, scores its task and picks a cheaper Claude model for it (Subagents, above); counts the model every subagent ran on.
- `turn.complete` — appends the route line (route, score, cost, savings) to the turn's text and updates the counts, the decision log and the savings totals in the plugin store. Then the heartbeat: when the main session's answer stopped mid-task (it announced an action and ended, or, when you asked for changes, described edits it did not make), the mod submits one continue prompt of its own (`$.prompt.submit`, shown to the model as from this plugin), at most `router.heartbeatMax` (3) times per prompt of yours. Fails open: an error never blocks a stop.
- Also: `session.start` (reads the settings, registers `/route` and `/palgu`), `turn.start` (clears the last child result), `ui.render` for `AbovePrompt` (the band), `AssistantMessage` (a provenance tag on child replies), `Pane` (the help and stats panes) and `Spinner` (`via <model> (child)…`), and `command.run` for `/route` and `/palgu`. The mod never handles `tool.call` or `tool.check`.

### Commands, tools, and agents added

- `/route` — show the route state, pin a tier, model, family member or `codex`, switch strategy, open the stats or help pane, reset failure memory, or update the plugin (`/route update`).
- `/palgu` — sign in to Palgu (`login`), say whose key is set, what your org spent of its Palgu budget this period and whether the project is in Palgu memory (`status`), link plans and billing (`upgrade`), or turn Palgu memory on or off for the project you are in (`memory on`, `memory off`, `memory`; each project folder needs its own `memory on`).
- The `routing-strategy` skill — helps write or explain a routing strategy file.
- No tools, no agents, no MCP servers.

### Credentials

- API keys are entered by the user through plugin settings (`user_config`, stored as sensitive): one key, `gateway_key`, for the gateway you configure (Palgu, OpenRouter, LiteLLM or another Anthropic-compatible endpoint). `/palgu login` fills the same setting for you.
- The plugin does not read keys from environment variables or files on the user's machine. The environment variables it reads are `HOME`, `HOSTNAME`, `MAGGY_ROUTER_CHILD` and `ANTHROPIC_CUSTOM_HEADERS` (your own extra headers, passed on to the gateway child only).
- Each key is sent only to its own provider's host: `gateway_key` reaches the gateway you configured (or, on a Codex route, the `router.codex.baseUrl` you set in `model-config.json`), by the child process, from the child's environment (never its argv), and reaches `https://api.palgu.ai` from the mod only when that gateway is Palgu.

## What this plugin runs, reads, sends and stores

The directory's security scan compares this section with the code. Everything the mod does outside its own code is listed here. In one breath:

- Only when you run `/palgu`, it **fetches** `https://api.palgu.ai` (`/auth/device/code`, `/auth/token`, `/me`) and **runs** `claude plugin configure … --values-stdin` once to save the key Palgu minted (see the tables below).
- It **fetches** `http://localhost:11434/api/chat` with `$.http.fetch`, sending the prompt text and the scoring rubric to a local Ollama, to score the prompt. No credentials, nothing leaves the machine.
- It **calls** `$.model.classify`, which sends the same prompt text and rubric to Anthropic through Claude Code's own API client on your own account, when Ollama does not answer.
- At session start, in the background and at most every 12 hours, and on `/route update`, it **fetches** `https://raw.githubusercontent.com/alinaqi/mixture-of-models-claude-mod/main/.claude-plugin/plugin.json` (a plain GET, nothing sent) to see whether a newer version is out, and says so in a toast and on the band.
- Only on `/route update`, when GitHub lists a newer version, it **runs** `claude plugin marketplace update` and `claude plugin update` for this plugin, as fixed text.
- It **runs** two programs with `$.process.run` for routed turns: `claude` (Claude Code itself, headless), either with `ANTHROPIC_BASE_URL` and the key you configured (in `ANTHROPIC_API_KEY`, or `ANTHROPIC_AUTH_TOKEN` for OpenRouter and LiteLLM, the other one set empty) and, for Palgu and generic gateways, `ANTHROPIC_CUSTOM_HEADERS` set to identify it (see [Headers the child sends](#headers-the-child-sends)), or, for a `claude/<member>` route, on your own Claude login with `ANTHROPIC_BASE_URL` cleared; and, only for a `codex` route, `codex exec` (the Codex CLI), with your gateway key in `PALGU_API_KEY` (`OPENROUTER_API_KEY` on OpenRouter, `LITELLM_API_KEY` on LiteLLM) or on your own Codex login. Each child **sends** your prompt and a short brief of recent session text to its endpoint.
- It **reads** `~/.claude/model-config.json`, your strategy files, `HOME`, `HOSTNAME`, `MAGGY_ROUTER_CHILD` and `ANTHROPIC_CUSTOM_HEADERS`, and **stores** the route pin, per-day counts, the last verdict, per-kind failure counts, the last update check and a log of the last 200 decisions (day, model, kind, tier, score, classifier source, child time and exit code; never prompt text) in the plugin store.

Full detail follows; a privacy policy is at [PRIVACY.md](PRIVACY.md).

### Hooks

The hooks module `hooks/register.js` registers twelve hooks. What each one does with the events and calls it sees:

| Hook | What it does |
| :- | :- |
| `session.start` | Reads `~/.claude/model-config.json` and your strategy files, takes the gateway URL and key from the plugin's options, remembers the session's model, loads the `/route` pin from the plugin store, and registers the `/route` and `/palgu` commands. Does nothing when `MAGGY_ROUTER_CHILD` is set, so the mod stays inactive inside its own child. |
| `prompt.submit` | Passes every prompt through unchanged. On the side it decides the route: pre-rules first, then a 1-10 blast score from the classifier (see Network), then the thresholds. Never drops, rewrites or adds to a prompt. Fails open: if scoring throws, the prompt still goes through. |
| `turn.start` | Clears the previous turn's child result. |
| `turn.step` | For a routed turn, instead of letting the main session call its model, runs the child process (Claude Code on the gateway or on your Claude login, or Codex) described under Programs and yields the child's text as the turn's answer with `stopReason: end_turn`. If the child's permission system refused a command, the hook asks you with `$.ui.ask` (the dialog Claude uses for questions), naming the exact commands; on "Allow and continue" it resumes the same child with those commands allowed, up to `relayRounds` times; on "Deny", or when nobody can answer, the child's own explanation is the answer. A Codex child is asked the same way about the commands it names as refused, once per turn; on "Allow and continue" the same Codex thread resumes with edits in the project allowed (see [Sandbox and approvals](#sandbox-and-approvals)). For every other turn, and for subagents, it calls `next(e)` unchanged. If the child fails or prints nothing it calls `next(e)`, so the main model answers. |
| `agent.spawn` | Before the Agent tool starts a built-in subagent the rules name (`router.subagents`), scores its task (the first 2,000 characters, through the same classifier as prompts) and sets its model: Haiku for simple, Sonnet for coding, unchanged for critical, and never one dearer than the parent's. A model already chosen, a plugin's or your own agent, a fork, a teammate and a workflow agent are left alone. Counts the model each subagent ran on, for `/route usage`. |
| `turn.complete` | Appends a line under the answer with the route, score, cost and where it ran, and what a routed turn saved; updates per-day counts and the savings totals in the plugin store. On Palgu it asks `/v1/pricing/quote` what the routed turn cost. |
| `ui.render` for `AbovePrompt` | Draws the band: the current mode and last decision, plus buttons that change the `/route` pin. Keeps whatever other mods draw there. |
| `ui.render` for `AssistantMessage` | Puts a dim provenance line above a reply the child produced. Other replies are passed through. |
| `ui.render` for `Spinner` | Adds `via <model> (child)…` after the spinner's word during a routed turn. |
| `ui.render` for `Pane` | Draws the "Mixture of models" stats pane (id `routing-stats`) from the decision log when `/route stats` opened it. Other panes are passed through. |
| `command.run` for `/palgu` | `login` starts Palgu's device sign-in and answers with the link and code at once; a `$.clock` timer then polls `/auth/token` every `interval` seconds (5 more after each `slow_down`) until you approve, deny or the code expires, then saves the key and switches the child to Palgu for this session. `status` asks Palgu's `/me` whose the key is; `upgrade` prints the billing link. |
| `command.run` for `/route` | Shows the route state and the families (`/route`, `/route status`) or sets the pin (`auto`, `off`, a tier, a model, `<family>/<member>`, `<family>/auto` or `codex`). An unknown family or member is refused with the list of valid ones. |

The mod never handles `tool.call` or `tool.check`, so it never approves, denies or changes a tool call, and it never changes permission prompts.

### Network: the hosts this plugin contacts

The mod's own calls, then the child process's:

| Who | Call | Address | What is sent | Why |
| :- | :- | :- | :- | :- |
| The mod, at session start (at most every 12 hours) and in `/route update` | `$.http.fetch` | `https://raw.githubusercontent.com/alinaqi/mixture-of-models-claude-mod/main/.claude-plugin/plugin.json`, fixed in the code | Nothing but the GET | Reads the published version to compare with yours. |
| The mod, in `/palgu login` | `$.http.fetch` | `https://api.palgu.ai/auth/device/code`, then `/auth/token`, fixed in the code | The client id `mixture-of-models`, the device name (`Claude Code on <HOSTNAME>`), the mod's version and a random install id it keeps in its store; then the device code Palgu gave it | Sign-in. Palgu answers with a key for this computer. |
| The mod, at session start, after `/palgu login` and on `/route models` | `$.http.fetch` | `https://api.palgu.ai/v1/models/health`, fixed in the code | Nothing but the GET and the gateway key as `x-api-key`; only when your `gateway_url` is on `https://api.palgu.ai` | Reads which models Palgu serves now and which are down, so the model list follows Palgu instead of a release. Kept in the mod's store for the next session. |
| The mod, in `turn.complete` after a routed turn on Palgu | `$.http.fetch` | `https://api.palgu.ai/v1/pricing/quote`, fixed in the code | The routed model id and the child's four token counts (input, output, cache read, cache write), and the gateway key as a Bearer header; only when your `gateway_url` is on `https://api.palgu.ai` and `router.prices` has no entry for that model | Prices the turn for the savings estimate. No prompt or answer text. |
| The mod, in `prompt.submit`, only where `/palgu memory on` was run | `$.http.fetch` | `https://api.palgu.ai/v1/cortex/search`, host and path fixed in the code | Your prompt (one line, at most 300 characters), the project's Palgu name, `limit=8`, and the gateway key as a Bearer header; only when your `gateway_url` is on `https://api.palgu.ai` | Palgu memory recall: pointers from the project's memory go beside the prompt for the main session and into a routed child's brief. |
| The mod, in `/palgu status` | `$.http.fetch` | `https://api.palgu.ai/me` and `https://api.palgu.ai/me/org-settings`, fixed in the code | The gateway key, as a Bearer header, only when your `gateway_url` is on `https://api.palgu.ai` (another gateway's key is never sent) | Says whose key it is, the org's plan, and what the org spent of its Palgu budget this period. |
| The mod, in `prompt.submit` | `$.http.fetch` | `http://localhost:11434/api/chat`, fixed in the code | The scoring rubric and the prompt text, as an Ollama chat request, no credentials | Free local classification. Skipped when nothing answers there. |
| The mod, in `prompt.submit` | `$.model.classify` | Anthropic's API through Claude Code's own client and your own plan | The scoring rubric and the prompt text | Classification when Ollama is unavailable. Model: the `classifier` alias, `claude-haiku-5-5` by default. |
| The child process (Claude Code itself), started in `turn.step` | Claude Code's normal API client | The `gateway_url` you set in the plugin's options (for example `https://api.palgu.ai/anthropic`, `https://openrouter.ai/api` or your LiteLLM proxy), with `gateway_key` as its `x-api-key` (Palgu, generic) or `Authorization: Bearer` (OpenRouter, LiteLLM) | Your prompt plus a brief of the last `contextMessages` exchanges of the session (text only, truncated), then whatever the child's own agent loop sends while it works | That is the point of the plugin: the turn runs on the gateway's model instead of the main session's. |
| A Claude-member child (`claude/<member>` routes), started in `turn.step` | Claude Code's normal API client | Anthropic, on your own claude.ai login, the same as your main session | The same brief, then the child's own agent loop | Runs the turn on another Claude model without re-pointing the main session. |
| The Codex child (`codex` routes), started in `turn.step` | The Codex CLI's own client | With `codex.auth: "palgu"`: your gateway's `/v1` (for example `https://api.palgu.ai/v1/responses`, `https://openrouter.ai/api/v1/responses` or `<your LiteLLM proxy>/v1/responses`) with `gateway_key`; with `"chatgpt"`: OpenAI, on your own Codex login | The same brief, then Codex's own agent loop | Runs the turn on Codex. |

The mod contacts no other host. The gateway is whatever you configure; nothing is sent to a fixed third party.

### Programs this plugin runs

**Which programs:** three, `palgu` (the Palgu CLI, only after `/palgu memory on`: `palgu memory index .` and `palgu memory status . --json`, both fixed text; and for `palgu` and `palgu/flow` routes, see [Palgu as a child](#palgu-as-a-child)), `claude` (Claude Code itself in headless mode, and once after `/palgu login` as `claude plugin configure mixture-of-models@mixture-of-models-claude-mod --values-stdin`, with the gateway URL and key on stdin, to save them; and on `/route update`, when a newer version is published, `claude plugin marketplace update mixture-of-models-claude-mod` then `claude plugin update mixture-of-models@mixture-of-models-claude-mod`) and `codex` (the Codex CLI, `codex exec`, only for `codex` routes). The plugin runs no shell, no script bundled in the plugin folder, no package launcher, and no other executable.

**Why:** a mod can rename the model on a request but cannot change the endpoint or credentials of the session it runs in. The only way to run a turn on a different endpoint with Claude Code's own tools, while leaving the main session's endpoint and credentials untouched, is a second Claude Code process whose environment points at the gateway. The child exists for that reason alone, and only for turns the score routes away from the main session. The same reasoning covers a different Claude model (the main session is never renamed, so another member runs in its own process) and Codex (a different agent CLI, which only runs as its own process).

**How:** four `$.process.run` calls in `turn.step`, a first run and a resumed run for each program, each with its program name and fixed flags as literal text at the call: `claude` and `codex`. The dynamic values are checked first (see [Programs the plugin runs](#programs-the-plugin-runs)). The `claude` arguments for a gateway route:

```
claude -p --model <routed model id> --output-format stream-json --verbose --max-turns <child.maxTurns> --add-dir <session cwd> --bare --permission-mode acceptEdits
```

For a `claude/<member>` route the same program runs with `--model <member id>` and `child.subscriptionArgs` (`--permission-mode acceptEdits`) in place of `child.args`, so without `--bare`, and its environment is `MAGGY_ROUTER_CHILD=1` plus `ANTHROPIC_BASE_URL` set empty, so it runs on your Claude login.

For a `codex` route the program is `codex`, with the arguments shown under [Codex as a child](#codex-as-a-child) (and, only after you approve a refused command, `exec -C <cwd> resume … <thread> -` as described there), the brief on stdin, the environment `MAGGY_ROUTER_CHILD=1` plus, on the gateway path only, the key in `PALGU_API_KEY` (`OPENROUTER_API_KEY` on OpenRouter, `LITELLM_API_KEY` on LiteLLM), and the same `child.timeoutMs`.

For the gateway and Claude-member children, and only after you approve a relayed command (see below), the same program runs again with `--resume <that child's session id> --allowedTools <the approved patterns>` appended, so the same child continues. `--bare` keeps your hooks, plugins and keychain out of the child. `child.args` replaces the last three flags if you set it. The gateway child's environment adds `ANTHROPIC_BASE_URL`, the key in `ANTHROPIC_API_KEY` with `ANTHROPIC_AUTH_TOKEN` empty (Palgu, generic) or in `ANTHROPIC_AUTH_TOKEN` with `ANTHROPIC_API_KEY` empty (OpenRouter, LiteLLM), `ANTHROPIC_CUSTOM_HEADERS` (below), `CLAUDE_CODE_MAX_RETRIES` (`child.maxRetries`) and `MAGGY_ROUTER_CHILD=1`; the Claude-member and Codex children get no identifying headers. The brief is written to its stdin. It runs in the session's working directory with Claude Code's tools under that permission mode, so it can read and edit files there and run commands the mode allows; those commands are the child's own agent decisions, governed by Claude Code's permission system, not commands this plugin issues. It is killed at `child.timeoutMs`.

### Headers the child sends

Every request the child makes to a Palgu or generic gateway carries two headers, so Palgu's dashboard can show its traffic as Mixture-of-Models, per project. On OpenRouter and LiteLLM, which do not read them, they are left out and only your own `ANTHROPIC_CUSTOM_HEADERS` are sent:

```
x-srooter-client: mixture-of-models/0.16.0
x-srooter-project: <the session folder's name>
```

The project is the last segment of the session's working directory, slugged the way the gateway's project detection does it: anything outside `[A-Za-z0-9._-]` becomes `-`, leading and trailing `-._` are dropped, at most 64 characters, lowercase (`/Users/me/My App` → `my-app`). When nothing usable is left, the header is left out. Neither header holds a path, prompt text or anything else.

They go in the child's `ANTHROPIC_CUSTOM_HEADERS` (Claude Code's newline-separated `Name: value` list), set in the same place as `ANTHROPIC_BASE_URL`: no gateway configured, no headers, and the child talks only to that gateway. If you already set `ANTHROPIC_CUSTOM_HEADERS`, your lines come first and are kept; a `x-srooter-client` or `x-srooter-project` of your own wins over the mod's. The main session's requests are unchanged.

A child with a routed model also sends `x-srooter-pin: <model>`, so Palgu serves exactly that model, and `x-palgu-fallback: auto`, so that on an overload the gateway may move a pinned request to an equivalent model instead of failing it. A `x-palgu-fallback` of your own in `ANTHROPIC_CUSTOM_HEADERS` wins.

### Files and environment it reads

- `~/.claude/model-config.json`, through `$.fs.read`, for routes, thresholds, the classifier alias and child settings. It holds no credentials. Missing or invalid, the defaults apply.
- `~/.claude/mixture-of-models/strategies/*.md`, through `$.fs.list` and `$.fs.read`, for your routing strategies, at session start and on `/route strategy` or `/route strategies`.
- The environment variables `HOME`, `HOSTNAME` (for the Palgu device name), `MAGGY_ROUTER_CHILD` and `ANTHROPIC_CUSTOM_HEADERS` (to keep your own custom headers in the child), through `$.env.get`.
- Nothing else. The gateway key is never read from a file or from the environment; it comes only from the plugin's `gateway_key` option, which Claude Code keeps in secure storage.

### What it stores

In the plugin's own store (`$.store`, under `~/.claude/plugins/store/`): a random install id for Palgu sign-in (`palgu-install-id`, so Palgu sees one device across sign-ins), the project folders where Palgu memory is on and when each was last indexed (its folder path), the last model list Palgu served, the `/route` pin, per-day counts per model, the last verdict, per-kind failure counts, the last update check (when, the version GitHub listed, and the version you were told about), and a log of the last 200 decisions (day, model, kind, tier, score, classifier source, child duration and exit code). No prompt text, no answers, no credentials.

### What it never does

It never writes to settings files, to `model-config.json` or to `~/.codex`, never changes the main session's model, endpoint or credentials, never handles tool calls, and never sends data anywhere other than the hosts listed above: the two classifier destinations, Palgu and GitHub for the commands that name them, and the gateway you configured.

## Configuration

The mod reads Maggy's single source of truth, `~/.claude/model-config.json`, and adds an optional `router` block. It never writes to that file.

```json
{
  "primary": "glm",
  "router": {
    "provider":   "auto",
    "routes":     { "simple": "glm-5.3", "coding": "glm-5.3", "critical": "claude",
                    "kinds": { "research": "deepseek-v4-pro", "review": "deepseek-v4-pro", "multimodal": "claude" } },
    "thresholds": { "simple": 3, "coding": 7 },
    "ollama":     { "model": "qwen2.5-coder:3b" },
    "classifier": "claude-haiku-5-5",
    "child": {
      "baseUrl":  "https://api.palgu.ai/anthropic",
      "args":     ["--bare", "--permission-mode", "acceptEdits"],
      "subscriptionArgs": ["--permission-mode", "acceptEdits"],
      "deny":     [],
      "maxTurns": 25,
      "timeoutMs": 600000,
      "maxRetries": 2,
      "fallbacks": 3,
      "longContext": [],
      "contextMessages": 12,
      "relayRounds": 2
    },
    "families": {
      "claude": { "members": { "fable": "claude-fable-5-1", "opus": "claude-opus-5-5", "sonnet": "claude-sonnet-5-5", "haiku": "claude-haiku-5-5" },
                  "auto":    { "simple": "haiku", "coding": "sonnet", "critical": "opus" } },
      "kimi":   { "members": { "pro": "kimi-k3.1-pro", "highspeed": "kimi-k3.1-pro-highspeed" },
                  "auto":    { "simple": "highspeed", "coding": "pro", "critical": "pro" } }
    },
    "codex":   { "auth": "palgu", "baseUrl": "", "sandbox": "read-only", "allowOutsideGit": false, "args": [] },
    "palgu":   { "minVersion": "0.1.57", "startWaitMs": 20000 },
    "ui":      { "band": true, "tags": "routed" },
    "summary": true
  }
}
```

A config that puts every tier on a Claude member, with Fable for the hardest turns and Codex for reviews:

```json
{ "router": {
    "routes":   { "simple": "claude/auto", "coding": "claude/auto", "critical": "claude/auto", "kinds": { "review": "codex" } },
    "families": { "claude": { "auto": { "criticalPlus": "fable" } } } } }
```

- `routes`: tier → model id the gateway serves, plus `routes.kinds`: kind → model for the non-critical tiers. `"claude"` means the main session.
- `primary` (Maggy's followed model, set with `/model-config`): `glm`, `kimi` or `deepseek` makes the `coding` tier follow it unless `routes.coding` is set. `primary: claude` changes nothing: `critical` is already on Claude, and `coding` stays cheap unless you set `routes.coding` to `"claude"`.
- `thresholds`: the blast-score cut-offs, `{ "simple": 3, "coding": 7 }` by default.
- `subagents`: which built-in subagents the mod picks a Claude model for, by agent type: `auto` scores the task, `simple`, `coding` or `critical` fixes the tier, `off` (or a type not named) leaves it to Claude Code. Default `{ "general-purpose": "auto", "Explore": "simple" }`.
- `subagentModels`: the Claude model per tier for those subagents, `{ "simple": "haiku", "coding": "sonnet" }` by default; critical keeps the parent's model, and a model no cheaper than the parent's is never set.
- `classifier`: the Claude model used when Ollama is unreachable. Undated aliases only (`claude-haiku-5-5`, `claude-sonnet-5`, `claude-opus-5`).
- `provider`: the gateway provider when the plugin's `gateway_provider` option is unset or `auto`: `palgu`, `openrouter`, `litellm` or `anthropic-compatible`. Unset, it is detected from the gateway URL (see [Setup](#setup)). It picks the default `routes`, `families`, the band's buttons and the child's auth; anything you set in `routes` or `families` still wins.
- `child.baseUrl`: fallback for the gateway URL when the plugin's `gateway_url` option is unset. The key has no fallback; it comes only from the `gateway_key` option.
- `child.auth`: `x-api-key` (`ANTHROPIC_API_KEY`) or `bearer` (`ANTHROPIC_AUTH_TOKEN`), set from the provider; set it yourself for a generic gateway that wants a bearer token. `child.identify`: send the `x-srooter-*` headers (on for Palgu and generic gateways).
- `child.args`: extra flags. The default is `--bare` (no inherited hooks or plugins, API-key auth only, so the child can never fall back to your subscription) plus `acceptEdits` so it can edit files without prompting. The mod always adds `--add-dir <cwd>`, which keeps the project's `CLAUDE.md` in reach under `--bare`. Add `--dangerously-skip-permissions` only if you want the child to run commands unattended; drop `--bare` if you want your hooks and plugins inside the child.
- `child.maxTurns`, `timeoutMs`: the child's agentic budget. `timeoutMs` caps at ten minutes, the limit of `$.process.run`.
- `child.maxRetries`: how often the gateway child retries a request that failed with a 429 or 5xx (default 2; Claude Code's own default is 10, which took minutes against a busy provider). Raise it if your gateway has short blips you would rather ride out than fall back on.
- `child.fallbacks`: how many equivalent models the mod tries itself after a failed gateway child, before the main model takes the turn (default 3; 0 turns it off). On Palgu the same class first, then the other healthy models. See "When a child fails" above.
- `child.longContext`: the gateway models a prompt too long for the routed model moves to. Empty by default: the healthy models whose context window, as Palgu's live list reports it, is larger than the failed model's, largest first. Without Palgu, set it yourself, or a prompt too long goes to the main model.
- `child.contextMessages`: how many recent exchanges go into the brief.
- `child.relayRounds`: how many times one routed turn may pause to ask you about commands the child was refused (default 2).
- `child.deny`: extra Claude Code permission deny rules for every Claude child, passed with `--disallowedTools` after `child.args`. They add to the built-in list (`.env`, `.env.*`, `*.pem`, `*.key`, `id_rsa*`, `id_ed25519*`, `secrets/**`), which nothing removes, because `--bare` skips the hooks that would otherwise guard those files.
- `child.subscriptionArgs`: the flags for a `claude/<member>` child, in place of `child.args`. No `--bare` by default, because `--bare` allows only API-key auth and the point is your Claude login.
- `families`: per family, `members` (alias → exact model id) and `auto` (tier → member alias, plus optional `criticalPlus` for 10/10 critical turns). Merged over the defaults per family; a new family name adds a gateway family.
- `codex.auth`: `palgu` (default; your configured gateway's `/v1/responses` with your gateway key, whichever provider it is) or `chatgpt` (your own Codex login). `codex.baseUrl`: the Responses base URL if it is not the derived one (Palgu: `/anthropic` → `/v1`; OpenRouter and LiteLLM: `<gateway_url>/v1`). `codex.sandbox`: `read-only` (default), `workspace-write` or `danger-full-access`, see [Sandbox and approvals](#sandbox-and-approvals). `codex.allowOutsideGit`: add `--skip-git-repo-check` (default `false`). `codex.args`: extra flags; sandbox and approval flags in it are ignored.
- `strategy`: the routing strategy to start with, a built-in (`complexity`, `cost`, `speed`, `quality`) or the name of one of your files; a `/route strategy` pick wins. See [Routing strategies](#routing-strategies-route-by-complexity-cost-speed-quality-or-your-own-rules).
- `prices`: $ per million tokens for gateway models, for the [savings estimate](#how-much-it-saves), for example `{ "glm-5.3": { "input": 0.6, "output": 2.2 } }` (optional `cacheRead`, default a tenth of input, and `cacheWrite`). An entry here wins over Palgu's own quote. A model with no price on a gateway that is not Palgu is counted as unpriced.
- `heartbeat`: continue the main session when it stops mid-task. `palgu` (default: Palgu decides when it is your gateway, the same classifier runs locally otherwise or when Palgu does not answer), `local` (never asks Palgu) or `off`. `heartbeatMax`: continues per prompt of yours (default 3).
- `ui.band`: draw the band above the prompt (default `true`). `ui.tags`: which replies get the provenance tag, `routed` (default), `all` or `off`.

## Commands

| Command | Effect |
| :- | :- |
| `/palgu login` | Sign up or sign in to Palgu from the terminal: approve a code in the browser, and the mod saves its Palgu key and routes at once |
| `/palgu status` | Who the key belongs to and the org's plan |
| `/palgu upgrade` | The Palgu plans and billing page |
| `/palgu continue [--open]` | Continue this session in Palgu with its full context: copies `cd <folder> && palgu --continue-claude=<session id>`; `--open` starts it in a new macOS Terminal tab. Palgu reads the transcript itself and redacts credentials |
| `/palgu memory on`, `off`, `memory` | Index this project into Palgu memory in the background with the `palgu` CLI (uploads its source; off by default) and recall it into every prompt, for Claude and every routed model; stop; or say whether it is indexed and how fresh |
| `/route update` | Check GitHub for a newer version and, if there is one, run `claude plugin marketplace update` and `claude plugin update` for you; then `/reload-plugins` loads it |
| `/route models` | The models Palgu serves right now and which are down; any of them can be pinned with `/route <model>`. The band keeps one button per family the mod knows. Without Palgu (or when it does not answer) the built-in list is used |
| `/route strategies`, `/route strategy <name>` | List the routing strategies (complexity, cost, speed, quality and yours) or switch to one |
| `/route help` (or `0` on the band) | What the mod does, where it stands now, every button and command, and how to connect a provider |
| `/route`, `/route status` | Live or observe-only, mode, current decision (with family and member), today's counts, the families and their members |
| `/route auto` | Classify every prompt (default) |
| `/route off` | Never start a child |
| `/route simple\|coding\|critical` | Pin a tier |
| `/route reset` | Clear the per-kind failure memory |
| `/route stats` | Open the stats pane: models, kinds, scores, recent |
| `/route usage` (`today`, `week`, `month`, `all`) | Which models answered your turns and ran your subagents, over the period (default: the last 7 days) |
| `/route stats reset` | Start the model counts, decision log, savings and subagent counts again from now; your route, pin and settings stay |
| `/route glm`, `/route kimi`, `/route kimi-k3.1-pro`, `/route minimax`, `/route gpt`, `/route claude` | Pin a model (a prefix expands to the configured model, then to a known gateway model; a word that matches no model, such as `/route upgrade`, sets auto instead of pinning it) |
| `/route claude/sonnet`, `/route kimi/highspeed`, `/route codex/gpt-5.6-terra` | Pin a family member (`claude/sonnet` runs on your Claude login) |
| `/route claude/auto`, `/route kimi/auto`, `/route codex/auto` | Pin a family; each prompt is still scored and the tier picks the member |
| `/route codex` | Pin Codex on its default model |
| `/route palgu`, `/route palgu/flow` | Hand each turn to the Palgu CLI (`palgu -p`), or start each as a background Palgu Flow; see [Palgu as a child](#palgu-as-a-child) |

`/status` is Claude Code's own command and a mod cannot add to it; `/route status` is the mod's equivalent, and the route line under every answer names the family and member (`route: claude-sonnet-5-5 (claude/auto → sonnet) · coding 5/10 code via ollama · child 9s`).

Pins persist across sessions in the plugin's store.

## What the child can and cannot do

- It has Claude Code's tools and runs in the session's working directory, so it can read, edit and run things. Its tool calls are not shown in the main transcript, only its final text.
- When it needs a command its permission mode doesn't allow (`git pull`, `npm install`, a deploy), it cannot ask you itself. The mod relays the request: you get Claude Code's question dialog naming the exact command, and "Allow and continue" resumes the same child with only that command allowed. Read-only commands such as `git status` or `git log` already run without asking.
- It does not share the main session's memory. The brief carries the last `contextMessages` exchanges (12 by default, each truncated to 1,200 characters) and the task. This is why follow-ups never go to a child: see [How it decides](#how-it-decides).
- It runs `--bare` by default, so your hooks and plugins stay out of it, including any hook that guards secrets. It cannot read `.env` files, keys or `secrets/` folders: the mod passes permission deny rules for them (`child.deny` adds more), and those are enforced by Claude Code itself, not by a hook. The mod also detects the `MAGGY_ROUTER_CHILD` marker and does nothing inside a child.
- The tag and the route line name the model the mod **asked for**. A gateway that routes by intent, as palgu does, may answer with another model; Claude Code's `-p` output does not expose which, so the mod cannot show it.
- Output arrives when the child finishes; this version uses `$.process.run`, so a routed answer is not streamed token by token.

## Changelog

Every release has a dated section in [CHANGELOG.md](CHANGELOG.md), written in the same commit as the change. CI fails if the version in `plugin.json` has no entry (`npm run changelog`).

## Tests

```bash
npm test                           # pure-function tests under Node, no Claude Code needed
claude plugin validate --strict .  # manifest + static analysis of the hooks module
claude plugin test                 # needs v2.1.287+; fires events through the hooks with no session or network
```

`tests/classify`, `config`, `providers`, `routing`, `families`, `codex`, `stats`, `child` and `ui` cover the pure logic in `hooks/lib/`. `tests/mod.test.ts` drives the hooks end to end: a simple prompt is answered by a child with the gateway in its environment and the brief on stdin, a critical prompt never starts one, a failed child falls back to the main model, a missing key means observe-only, a child session disables the mod, and `/route off` and `/route kimi` behave. `tests/compliance.test.ts` checks what reaches `$.process.run`: the literal program and flags, a refused model id, the two fixed update commands, and a Palgu key that is not one plain token.

## Layout

```
mixture-of-models-claude-mod/
├── .claude-plugin/
│   ├── plugin.json         # the plugin manifest
│   └── marketplace.json    # lets `claude plugin install` find it in this repo
├── docs/adr/               # architecture decisions (0001: child-process delegation, 0002: families and Codex, 0003: gateway providers)
├── scripts/test-pure.mjs   # runs the pure tests under Node
├── hooks/
│   ├── hooks.json          # points at register.js
│   ├── register.js         # the 12 hook registrations; the only file that touches the mods API ($)
│   └── lib/                # pure, unit-tested
│       ├── config.js       # defaults and the model-config.json overlay
│       ├── providers.js    # Palgu, OpenRouter, LiteLLM, generic: detection, child auth, catalogues
│       ├── classify.js     # Maggy's pre-routing rules, classifier prompt, Ollama wire format
│       ├── routing.js      # tier → model, /route grammar, summary line
│       ├── families.js     # <family>/<member>, <family>/auto, which runner serves a route
│       ├── codex.js        # codex exec argv, env, readiness, JSONL output
│       ├── child.js        # child argv, scoped env and identifying headers, readiness, env-file parsing, the brief and its preamble
│       ├── version.js      # the mod's version, for x-srooter-client
│       ├── vet.js          # discards handbacks, requests that you act, unverified claims, narration, repeats
│       └── stats.js        # per-day counts
└── tests/
```

Mods require every `$` call to live in `register.js` (a `$` passed to another file fails `claude plugin validate`), which is why that file holds more functions than the usual limit.

## Why a child process

See [ADR 0001](docs/adr/0001-child-process-delegation.md). In short: a mod can rename a request's model but not change where it goes, and routing the subscription token through a proxy was rejected. A child process with its own environment is the clean split.

## Mapping from Maggy

| Maggy | Here |
| :- | :- |
| `hooks/route-task-hook` (UserPromptSubmit, qwen3 classifier, continuation guard, cache) | `prompt.submit` + `lib/classify.js`, `$.http.fetch` to Ollama, `$.store` cache |
| "You MUST delegate — run ~/bin/glm" injected into context | `turn.step` runs the child and returns its answer; Claude is never asked to delegate |
| `~/bin/claude-<provider>` launchers from `model_routing.py write-launcher` | the mod scopes `ANTHROPIC_BASE_URL` and the key to the child's environment itself |
| `hooks/usage-summary-hook` (Stop) | `turn.complete` returns the summary line |
| `/model-config` followed model | `primary` in `model-config.json` drives the `coding` tier |
| `palgu` gateway | the child's endpoint; the main session never sees it |

Tested with Claude Code 2.1.274 for `claude plugin validate` only; types used are from the 2.1.277 declarations. Check `.claude-plugin/types/` after the first load on a newer build, in particular whether `$.process.spawn` is available to stream the child's output.
