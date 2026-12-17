# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.37.3] - 2026-12-17

### Changed
- `mom` now needs Palgu's agent 0.1.133, so every session hands the whole conversation to the next agent when you switch (`/runner`, `/route once`): a summary, the recent turns and the files changed, redacted; `/runner handoff` shows what is sent. Coding turns go to Palgu first, then Codex, Kimi and Claude Code.

## [0.37.2] - 2026-12-17

### Added
- **`mom` is now one CLI for all your coding agents.** Run `mom` (or `mom route`) to open a single session that routes each turn by its kind: critical work to your own Claude Code (on your Claude login, with your skills, plugins and slash commands), coding to Codex, and the rest to Palgu, which reaches DeepSeek, MiniMax, GLM and other models through its gateway. Context carries across switches; `/route why` explains a choice and `/route once <runner>` pins one turn. It needs the Palgu CLI with agent 0.1.132 or newer (`palgu update`). `mom help` lists the other commands.

## [0.37.1] - 2026-12-17

### Fixed
- GPT routes no longer fail with a 403 and hand the turn back to Claude when Palgu moves to a newer GPT version. The `gpt` family now pins the stable names `gpt-6-sol` and `gpt-6-astra`, which Palgu points at the newest version itself (on 2026-12-17 `gpt-6.2-sol` was retired and `gpt-6-astra` served `gpt-6.3-astra`). A saved route or pin that names `gpt-6.2-sol`, `gpt-6.2-astra` or `gpt-6.3-astra` is sent under its stable name.

## [0.37.0] - 2026-12-17

### Added
- `palgu` and `palgu/flow` routes hand a turn to the Palgu CLI, Palgu's own coding agent ([ADR 0006](docs/adr/0006-palgu-cli-child.md)). `/route palgu` answers each turn with `palgu -p`, vetted and tagged like the Codex and Claude children. `/route palgu/flow` starts the work as a Palgu Flow in the background and answers at once with the Flow's id; when the Flow ends, a toast says whether it finished (with its PR), failed or paused, and how to resume it. Both are off by default and can also be named for the coding tier in `router.routes`, never for critical turns unless you pin them. They use the mod's Palgu sign-in, passed to the child in its environment only, and need `palgu` 0.1.57 or newer (`router.palgu.minVersion`); without it the main model answers.

## [0.36.4] - 2026-11-25

### Fixed
- An edit to `~/.claude/model-config.json` now applies at the next prompt. The mod read it only at session start, and `/reload-plugins` does not start the session again, so a route you added (say coding → `gpt/sol`) did nothing, and its band button did not appear, until Claude Code restarted.
- The GPT family on Palgu uses the ids Palgu serves now: `gpt-6.2-sol`, `gpt-6.2-astra`, and `gpt-6-luna` (still the small, fast GPT). `gpt-6-sol` and `gpt-6-astra` are retired names Palgu maps to the 6.2 models (gateway PR #2909), and an old route or pin naming them runs, and is counted, as the 6.2 model.

## [0.36.3] - 2026-11-24

### Fixed
- DeepSeek is in the band in every session again. Palgu's model list now names it `deepseek-v4-pro` (it serves requests under that name), while the mod's built-in list said `deepseek-pro`; the band keeps only models Palgu lists, so DeepSeek appeared in a session that had not read Palgu's list yet and vanished in one that had. The mod now uses `deepseek-v4-pro`, and an old `deepseek-pro` route or pin runs under that name (Palgu accepts both and serves `deepseek-v4-pro`).
- The band keeps a family's button when Palgu serves the family under another name, or while its usual model is down: the button then stands for the served model most like it (`glm-5.3` down → `glm-5.3-flash`). A family with nothing served still drops out.

## [0.36.2] - 2026-11-24

### Added
- `/route stats reset` starts the model counts, the decision log (stats pane), the savings totals and the subagent counts again from now, so counts taken before the attribution fix in 0.36.1 can be dropped. The route, pin, failure memory and settings stay.

## [0.36.1] - 2026-11-23

### Fixed
- A turn whose child failed (or whose answer was discarded) and that the main model then answered is now counted under the main session's model, not the routed one, in the per-day counts (`/route usage`, the route line's "today") and the decision log (the stats pane). Before, every such turn counted as "off Claude", so the off-Claude share and the gateway rows were overstated; counts already stored keep the old attribution. The log keeps the routed model as `routed`.
- The savings line no longer hides a real saving as `(0%)`. Main-session turns carry the whole session's context and can dwarf the routed ones, so it now gives both shares: `saved ~$2.76 on 34 routed turns (82% of their Claude price) · 0.2% of all spend ($1,643.12) vs all claude-opus-5-5, at API prices`. Under 1% the share has one decimal.
- The stats pane's tabs use the hotkeys `m`, `k`, `s` and `r`. Their old digits 1-4 clashed with the band above the prompt, where a bare digit in an empty prompt presses a band button: pressing 2 for "kinds" pinned glm instead.

## [0.36.0] - 2026-11-23

### Added
- Subagents run on a cheaper Claude model when their task allows. Before a built-in `general-purpose` subagent starts, the mod scores its task like a prompt (the first 2,000 characters, same classifier): simple runs on Haiku, coding on Sonnet, critical keeps the main session's model. Explore runs on Haiku. Only ever a cheaper model than the parent's, never a gateway model (a subagent runs on the main session's own connection). Left alone: a subagent whose model was already chosen, a plugin's or your own agent (its definition may set a model), forks, teammates and workflow agents. The transcript says `subagent general-purpose on haiku · simple 2/10`; `/route off` turns it off; `router.subagents` (per agent type: `auto`, a tier or `off`) and `router.subagentModels` configure it. `router.subagents`, read by nothing until now, takes this meaning.
- `/route usage [today|week|month|all]`: the models that answered your turns over the period (default the last 7 days), most used first with shares and bars, the share off Claude, the models your subagents ran on, and the savings.

## [0.35.0] - 2026-11-23

### Added
- `/palgu continue [--open]` hands this exact Claude Code session to Palgu with its full context. It copies `cd <folder> && palgu --continue-claude=<session id>` to your clipboard; Palgu reads the transcript itself (goal, files touched, commands, open tasks) and redacts credentials. `--open` starts it in a new macOS Terminal tab. The mod sends nothing itself, and a session id it cannot vouch for is refused, never replaced by the newest session in the folder.
- `mom palgu codex [--open]` does the same for Codex (`palgu --continue-codex=<id>`), from the session its mom hook last saw (only the id and folder are kept). In a terminal it starts Palgu right there; elsewhere it copies the command. `--session <id>` names another.

### Changed
- A child that gives up instead of answering is caught: an apology that gives up ("I'm sorry, but I don't have permission…", "…I encountered an error"), work handed back to you ("could you please review…", "once that's done, we can continue") and a report about "the user" to someone else are discarded as `gave up` or `talks about the user`.
- A discarded child answer now tries the next equivalent model before the main model takes the turn, as an overload does: `child: glm-5.3 failed (gave up) → served by deepseek-pro`. A `HANDBACK` and a request that you act (a refused command any model would meet) still go straight to the main model.

## [0.34.2] - 2026-11-23

### Fixed
- `/route <word>` with a word that names no model, tier, family or command (`/route upgrade`) no longer pins a model that does not exist, which failed every routed turn. It sets routing to auto and says so: `no model, tier or command named upgrade; routing set to auto (/route models lists the models)`. A prefix of a known model still pins it.

## [0.34.1] - 2026-11-22

### Changed
- A prompt too long for the routed model now moves to the healthy models whose context window, as Palgu's `/v1/models/health` reports it (`context_window`), is larger than the failed model's, largest first. The guessed default list is gone: `router.child.longContext` is empty by default and, when you set it, still wins. Without Palgu and without that setting, such a prompt goes to the main model.
- A fallback Palgu made itself is shown. The gateway child now runs with `--output-format stream-json --verbose`, whose assistant messages carry the model Palgu says actually served. When that differs from the pinned one, the route line says `child: kimi-k3.1-pro → served by deepseek-pro (gateway fallback)`, and the turn is counted and priced as the model that served it.

## [0.34.0] - 2026-11-21

### Changed
- A failed routed child no longer hands the turn straight to the main model. The main model takes it only after every equivalent model has failed:
  - On Palgu the child sends `x-palgu-fallback: auto` with its pin, so on an overload the gateway first walks the pinned model's own fallback chain (its fallback list, then its class). A pin alone had no chain, so one 429 ended the child.
  - If the child still fails with an overload (429, 5xx, a timeout, a connection error, no answer), the mod runs the turn again on the next equivalent model: the same class first (from Palgu's live list), then the other healthy models, up to `router.child.fallbacks` (default 3; 0 turns it off). Without Palgu's live list it walks the gateway's catalogue.
  - A prompt too long for the model moves only to a larger-window model (`router.child.longContext`, default `gemini-3.8-flash`, `gpt-6-sol`). A bad request (400, 401, 403, 404, 422) is not retried on other models.
  - The route line and log say what happened: `child: deepseek-pro failed (429) → served by glm-5.3`, or `all equivalents failed: deepseek-pro (429), glm-5.3 (529), …; main model takes this turn`.
- Palgu's live model list keeps each model's class, which orders the equivalents.

## [0.33.1] - 2026-11-16

### Fixed
- The heartbeat continued answers that ended waiting on work running elsewhere ("Waiting for the translator to finish; then I'll merge it.", "Once it reports back I'll commit."): they announce the next step, so they read as a stop, but continuing them could only make the model wait again. On 2026-11-16 that sent four needless continue prompts in one session. An answer whose last 300 characters say it is waiting for, or will act once, a subagent, background job, merge, build, check or similar finishes is no longer continued, whatever Palgu's or the local classifier's verdict. Applies to the Claude Code mod and to `mom` (Codex, Cursor, Antigravity, Copilot).

## [0.33.0] - 2026-11-16

### Added
- A new release is announced. At session start, in the background, the mod reads the published version from GitHub (at most every 12 hours, waiting at most 5 s; a failed check is not remembered). When it is newer, a toast says so once per version (`mixture-of-models 0.33.0 is out (you have 0.32.1): run /route update, then /reload-plugins.`) and the band keeps `· 0.33.0 available: /route update` until it is installed, then `· 0.33.0 installed: /reload-plugins`.

### Changed
- `/route update` says to run `/reload-plugins` to load the new version instead of restarting Claude Code.
- The privacy and network sections say GitHub is also asked at session start.

## [0.32.1] - 2026-11-16

### Changed
- The band above the prompt puts the status on its own line and the buttons on the line below. Side by side, a narrow terminal squeezed the status into a column a few words wide.
- The band's status is shorter: `last: glm-5.3 · coding 5/10 code`, or `last: claude-opus-5 · main session (session command)` for a turn kept on the main session. The classifier's name stays in the route line.
- The line under each answer says where the turn ran before why, and says it once: `route: claude-opus-4-8 · main session · session command · 17.8M in / 79.7k out · cache 99%` instead of `· main via session command · … · main session`. Token counts over a million show in millions.
- Today's count in that line is one figure, `today: 115 turns, 32 off Claude (28%)`, instead of every model used today; `/route stats` still has the per-model breakdown.

## [0.32.0] - 2026-11-16

### Added
- The user docs in five more languages: 简体中文, 日本語, Deutsch, Français and العربية (`docs/i18n/<lang>/`). README, INSTALL, GUIDELINES, GETTING_STARTED, PRIVACY, UNINSTALL and the six integration guides, 60 files. Every page has a language switcher at the top (also added to the English originals) and says that the English version is authoritative. Commands, code, model ids and text the software prints stay in English; links point to the translation in the same language where one exists, otherwise to the English file; Arabic pages render right to left. Checked by script: same code blocks and table rows as the English source, every relative link and anchor resolves.
- `AGENTS.md`: keep the translations in step when a translated doc changes.

## [0.31.2] - 2026-11-16

### Changed
- `GUIDELINES.md` no longer presents pinning as part of normal use. Rule 1 is now "Let it decide. Don't pick models": the router picks, and a wrong route is fixed in the routing (strategy, thresholds, `routes.kinds`), not with a pin. The model-choice table is gone; a short "Overriding the router (rarely needed)" section lists the only reasons to pin (trying a model, comparing models, contract or data rules, debugging), how to pin in each agent and how to undo it.

### Added
- Rough savings, subscription only vs Mixture of Models, in `GUIDELINES.md` and the README: in our own around-the-clock agent use, a Claude Max 20x weekly limit ran out in about 3 days on Claude alone and lasted the full 7 days with Mixture of Models (more than half the Claude load routed away).

## [0.31.1] - 2026-11-16

### Added
- `GUIDELINES.md`: best practices for using Mixture of Models in Claude Code, OpenCode, Codex, Cursor, Antigravity, GitHub Copilot CLI and Aider/Continue/Goose: ten rules for every agent (leave routing on `auto`, one task per prompt, key words first for memory recall, memory only where you may upload, keep critical work and secrets off cheap models), which model to pin for what, per-agent tips, using several agents on one project, and a table of symptoms and fixes. Linked from the README, INSTALL.md and AGENTS.md; `INSTALL.md` and `GUIDELINES.md` now ship in the npm package.

## [0.31.0] - 2026-11-16

Mixture of Models in GitHub Copilot CLI ([ADR 0005](docs/adr/0005-other-coding-agents.md), [integrations/copilot](integrations/copilot/README.md)).

### Added
- The Copilot CLI plugin (`integrations/copilot`: `plugin.json`, `hooks.json`, `.mcp.json`, skill `mixture-of-models`), installed with `copilot plugin install alinaqi/mixture-of-models-claude-mod:integrations/copilot`. `agentStop` continues a turn that stopped mid-task (`decision: "block"`), reading the answer from the session's `events.jsonl`; `sessionStart` indexes memory-on folders and tells the agent memory is on; the `mom mcp` tools (memory search, delegation to Palgu, model list).
- The transcript reader also reads Copilot's `events.jsonl` (`assistant.message` `data.content`), only under `~/.copilot` (or `$COPILOT_HOME`).

### Fixed
- `mom mcp` searched the wrong folder's memory under Copilot, which starts a plugin's MCP server in the plugin's folder; it now uses `COPILOT_SESSION_CWD`.

### Verified live (Copilot CLI 1.0.112)
- With the plugin loaded, a mid-task answer was continued and the agent went on with the work; `palgu_memory_search` returned this repository's Palgu memory. Repository hooks in `.github/hooks/` did not run under `copilot -p` in an untrusted folder; plugin hooks did.

## [0.30.1] - 2026-11-16

### Added
- `INSTALL.md`: setup written for a coding agent to follow, for Claude Code, Codex, Cursor, OpenCode, Antigravity, Aider, Continue and Goose. Each step has the command, a check that it worked, and what to ask the user (sign-in approval, consent before Palgu memory uploads source), plus troubleshooting. The README opens with "point your agent at INSTALL.md", and its "Other coding agents" section lists the install command per agent, including `agy plugin install "$(npm root -g)/mixture-of-models-claude-mod/integrations/antigravity"`. AGENTS.md sends an agent asked to install, not to develop, to INSTALL.md.

## [0.30.0] - 2026-11-16

### Added
- `/palgu status` and `mom status` say what your org spent of its Palgu budget this period, from `GET /me/org-settings` with the mod's key: "budget: $205.27 of $4,500.00 this month (5%)", "spent: … (no limit set)" without a limit, and "· over budget" past it. A single account's prepaid balance (the sign-up and plan credit) is not readable with the mod's key yet; it is requested from Palgu (srooter #2686).

### Fixed
- `mom memory status` told you to run `/palgu memory on`, the Claude Code command; it now says `mom memory on`.

## [0.29.0] - 2026-11-16

Mixture of Models in Google's Antigravity CLI ([ADR 0005](docs/adr/0005-other-coding-agents.md), [integrations/antigravity](integrations/antigravity/README.md)).

### Added
- The Antigravity plugin (`integrations/antigravity`: `plugin.json`, `hooks.json`, `mcp_config.json`, `rules/AGENTS.md`), installed with `agy plugin install` from the folder `npm install -g` puts on disk. `PreInvocation` on a turn's first model call adds Palgu memory as an `ephemeralMessage`; `Stop` continues a turn that stopped mid-task (`decision: "continue"`); `SessionStart` indexes memory-on folders; the `mom mcp` tools (memory search, delegation to Palgu models, model list) with an always-on rule.
- `mom hook <tool> [event]`: the event's name from the command line, for a tool whose hook input may not carry it.
- The heartbeat reads the answer from the tool's transcript when its stop event has none (Antigravity's JSONL, `PLANNER_RESPONSE` steps; at most the last 256 KB).

### Verified live (agy 1.0.7, Gemini API key)
- The memory block reached the model as the turn's first step, a mid-task answer was continued once with Palgu's verdict and the next answer was left alone, and session start indexed the folder. `agy plugin validate --strict` reports only that `mom` is not on this machine's PATH.
- Antigravity's input differs from its docs: it carries `hookEventName` and `cwd`, the continue flag is `continuationActive`, and an answered turn stops with `NO_TOOL_CALL`, not `model_stop`.

## [0.28.0] - 2026-11-16

Mixture of Models in OpenCode, with the same features as the Claude Code mod ([ADR 0005](docs/adr/0005-other-coding-agents.md), [integrations/opencode](integrations/opencode/README.md)).

### Added
- The OpenCode plugin (`integrations/opencode/plugin.js`, V1 server plugin API, OpenCode 1.19+):
  - Routing. Each prompt sent to `palgu/auto` goes to Palgu's router (`auto`), unless one of these applies: a `/route <model>` pin, or, when the plugin options set `critical` or `routes`, the mod's rules and its local Ollama classifier put the prompt in a tier that has a model. The plugin sets the model on the user message (`chat.message`) and sends `x-srooter-pin`, `x-srooter-client: mixture-of-models-opencode/<version>` and `x-srooter-project` on each request (`chat.headers`). A Palgu model you pick yourself is kept. OpenCode's title and summary requests are never pinned.
  - Palgu memory recall is added to each message's system text in folders with memory on. Consent is the same as `mom memory on` and is shared with Codex.
  - The heartbeat. On `session.idle`, a turn that stopped mid-task gets the continue prompt (`client.session.promptAsync`), at most 3 times per prompt, decided by Palgu's verdict or the local classifier. The plugin's own continue prompt does not reset the budget. A verdict that arrives after your next prompt is dropped.
  - Indexing in the background on `session.created`.
  - `/route [auto|<model>|status]` and `/palgu memory|heartbeat|status`, registered through the `config` hook and handled in `command.execute.before`, with a TUI toast. If you already have a command with the same name, yours is kept and the plugin leaves it alone.
  - Every hook fails open. With `MOM_DEBUG=1`, a log records the routing decisions without keys or prompts.
- `mom setup opencode [--write]` prints Palgu as an Anthropic-compatible OpenCode provider (`auto` plus the models Palgu serves now), sets `palgu/auto` as the default model, and adds the plugin entry, or merges all of that into `opencode.json` after backing the file up. Every other key, provider and plugin option is kept. The key is never written: `{env:PALGU_API_KEY}`, or the plugin adds mom's key on requests to Palgu.
- `package.json` `exports`: `./opencode` and `./server` (the entry OpenCode reads from a package) both point to the plugin.

### Changed
- `mom hook` and the OpenCode plugin share one state step (`step` in `integrations/cli/lib/session.js`): run a handler, then merge its result into the state file.

### Verified live
- On OpenCode 1.19.5 (`opencode serve` and `opencode run`, with a temporary config pointing at Palgu):
  - A "use claude …" prompt went to Palgu pinned to the configured critical model, and Palgu reported `x-palgu-served-model: deepseek-pro`.
  - Unpinned prompts went out as `auto`.
  - After `/route gemini-3.8`, the next prompt was served by `gemini-3.8-flash`.
  - The recalled memory block for this repository reached the model's system text.
  - "Let me check the tests next." was continued once, and after that turn's complete answer the heartbeat let it stop.
  - The session start ran `palgu memory index .`.
  - The key was sent only by the plugin, with an empty `apiKey`.

## [0.27.1] - 2026-11-16

### Added
- Setup guide for Aider, Continue and Goose (`integrations/gateway`): Palgu's OpenAI-compatible endpoint with `model: auto`, so Palgu picks the model per request. Aider 0.86.2 checked live through Palgu.

### Fixed
- Codex: pinning a model. Palgu pins the model a request names only when `x-srooter-pin` is present, and refuses `model: "auto"` with that header (403 `pin 'auto' not allowed by policy`); a model without the header is routed as usual. The guide and the skill said `MOM_PIN=<model> codex -p palgu`, which sends `auto` with the header; it is now `MOM_PIN=<model> codex -p palgu -m <model>`.

## [0.27.0] - 2026-11-16

Mixture of Models in Cursor ([ADR 0005](docs/adr/0005-other-coding-agents.md)).

### Added
- `mom mcp [tool]`: a zero-dependency MCP server on stdio (JSON-RPC 2.0; `initialize`, `ping`, `tools/list`, `tools/call`, and the client's roots), tool-neutral so other agents can use it too. Its tools are `palgu_memory_search {query, folder?}`, which recalls from the project's Palgu memory where `mom memory on` was run; `palgu_delegate {prompt, model?}`, which runs a self-contained subtask on Palgu (`POST /v1/chat/completions`, `model: "auto"` or a pin through `x-srooter-pin`, 120 s at most); and `palgu_models`, which lists the models Palgu serves now. Without a key, each tool answers with how to sign in and makes no call.
- The Cursor plugin (`integrations/cursor`, marketplace in `.cursor-plugin/marketplace.json`). `beforeSubmitPrompt` records the prompt. `afterAgentResponse` keeps the answer, because Cursor's `stop` does not carry it. `stop` continues a turn that stopped mid-task with `followup_message`, at most 3 times per prompt (`loop_limit: 3` too), and never a turn that was aborted or failed. `sessionStart` indexes memory-on folders and tells the agent that memory is on. A rule says when to search memory and what to delegate (low-risk, self-contained work, never security-sensitive work or secrets).
- `mom setup cursor [--write]` prints or merges mom's entries into the project's `.cursor/hooks.json` and `.cursor/mcp.json`. It keeps other hooks and servers, saves a `.bak` of a file it changes, and refuses a file that is not JSON.

### Changed
- The heartbeat recognizes its own continue when a tool sends it back as a prompt (Cursor's `followup_message`), so the continue keeps the person's prompt and the budget.

## [0.26.0] - 2026-11-16

Mixture of Models outside Claude Code, starting with Codex ([ADR 0005](docs/adr/0005-other-coding-agents.md)).

### Added
- `mom`, a zero-dependency Node CLI installed with `npm install -g github:alinaqi/mixture-of-models-claude-mod`. It reuses the mod's recall, heartbeat, memory-consent and Palgu sign-in code (`hooks/lib`): `mom login`, `logout`, `status`, `token`, `memory on|off|status` (per project folder, shared by every agent), `heartbeat palgu|local|off`, `setup codex [--write]` and `hook <tool>`. The key is kept in `~/.config/mixture-of-models/credentials.json` (0600) or read from `PALGU_API_KEY`; state in `state.json` next to it.
- The Codex plugin (`integrations/codex`, marketplace in `.agents/plugins/marketplace.json`): `UserPromptSubmit` recalls Palgu memory as `additionalContext`, `Stop` continues a turn that stopped mid-task (`decision: "block"`, at most 3 per prompt, Palgu's verdict or the local classifier), `SessionStart` indexes memory-on folders in the background. Every hook fails open. A skill tells Codex the `mom` commands.
- `mom setup codex --write` writes `~/.codex/palgu.config.toml`: `codex -p palgu` sends every request to Palgu with `model = "auto"` so Palgu picks the model, the key from `mom token` (never in Codex's config), `x-srooter-client`, and `x-srooter-pin` / `x-srooter-project` from `MOM_PIN` / `MOM_PROJECT`.
- Checked live on Codex 0.163.0 with the plugin installed from the marketplace: the heartbeat continued a mid-task answer three times and then let it stop; under `-p palgu` every request went to Palgu as `auto`, and the recalled memory block reached the model.

## [0.25.0] - 2026-11-13

Palgu memory reaches every model, not only Palgu's index.

### Added
- Palgu memory recall (#24, srooter S7 `memory:read`): in a project where you ran `/palgu memory on`, each prompt of yours (four words or more, not a slash command) is searched in the project's Palgu memory (`GET /v1/cortex/search`, with the mod's key, at most 3 s). Up to 8 one-line pointers (recorded intent and ADRs first, then docs and code symbols with their files; at most 2,000 characters) go beside the prompt for the main session, as context the model reads after the prompt (the system prompt and its cache are untouched), and into the brief of a routed child before its task, so Claude, Palgu models and Codex all see the same memory. A failed or slow search adds nothing. The project's Palgu name comes from `palgu memory status`, read at session start and after the first index. Keys minted before srooter #2504 lack `memory:read`: run `/palgu login` again.

## [0.24.0] - 2026-11-10

Palgu parity in Claude Code: the heartbeat and Palgu memory come to the mod, and Codex pins its model on Palgu.

### Added
- The heartbeat (#25): when the main session ends a turn mid-task (it announced an action and stopped, or, when you asked for changes ("fix it", "can you fix it?", "fix it and explain"; not "show me a patch" or "how would you change this?"), described edits it never made), the mod continues it with one prompt of its own, at most 3 times per prompt of yours (`router.heartbeatMax`). On Palgu, Palgu's `POST /anthropic/heartbeat` decides, with the mod's own key and only the answer's last 600 characters; otherwise, or when Palgu does not answer, the same classifier runs locally. A stop is never blocked by an error, and a verdict that arrives after your next prompt is dropped. Each session has its own heartbeat id, so Palgu's budget is never shared between sessions. `router.heartbeat`: `palgu` (default), `local` or `off`. Turns a child answered are not checked: the child's answer is already vetted for narration. If Palgu's old Stop hook is still in your `~/.claude/settings.json`, remove it (`palgu heartbeat-hook off`) so a stop is not continued twice.
- Palgu memory (#24): `/palgu memory on` turns it on for the project folder you are in (each project needs its own), and indexes that project into Palgu's code memory with `palgu memory index .` in the background at session start (at most every 10 minutes per project; `palgu` pushes nothing when nothing changed). It runs through the `palgu` CLI and its own sign-in, because the mod's key has no memory scope yet; the mod passes it no key. Off by default, because indexing uploads the project's source. `/palgu status` and `/palgu memory` say whether the project is indexed and how fresh it is.

### Fixed
- A Codex route on Palgu ran on whatever Palgu picked (a `codex/<model>` turn ran as glm-5.3). The Codex child now sends `x-srooter-pin` with its model, as the Claude child does (#21).

### Changed
- The fallback classifier (when Ollama does not answer) is `claude-haiku-5-5`, a tenth of Haiku 4.5's price.
- Removed the `bench/__pycache__` files committed by mistake.

## [0.23.0] - 2026-11-07

The model list follows Palgu: what it serves now, not what the release shipped with.

### Added
- On Palgu, the mod reads `GET https://api.palgu.ai/v1/models/health` with its own key at session start (in the background), after `/palgu login`, and on `/route models`. Models Palgu serves become pinnable by name or prefix (`/route grok` pins `grok-4.7`) with no new release; models Palgu reports unhealthy are left out. Claude models, Palgu's internal and image models, and bare aliases such as `deepseek` are never listed.
- `/route models`: the models Palgu serves now, and which are down.
- The last list read is kept in the mod's store, so a session that cannot reach Palgu starts from it; with none, the built-in list is used as before. Other gateways keep the built-in list, and their key never goes to Palgu.

### Changed
- The band keeps one button per family the mod knows (GLM, DeepSeek, Gemini, MiniMax, GPT, Kimi, Mercury), now only for families Palgu serves; new model families are pinned with `/route <model>` rather than adding buttons.

## [0.22.0] - 2026-11-03

Directory compliance: plain capability calls, fixed hosts and commands, user_config credentials, README security section.

### Changed
- Every capability call in the hooks module is a plain `$.noun.method(...)`, and `$` is passed only, whole, to top-level functions of `hooks/register.js`. The `/palgu`, savings pricing, strategy loading and `/route update` code that took `$` in their own files (`hooks/palgu.js`, `hooks/savings.js`, `hooks/strategy.js`, `hooks/update.js`) now lives in `register.js`; their pure parts stay in `hooks/lib/`.
- Each network request is written with its fixed `https://` URL and a literal options object at the call: `https://api.palgu.ai/auth/device/code`, `/auth/token`, `/me` and `/v1/pricing/quote`, and the GitHub manifest URL for `/route update`.
- Each `$.process.run` call writes its program and fixed flags as literal text. The dynamic values are checked first: a routed model id must be one plain id, every other argument a plain string with no NUL. A value that fails the check never starts a process; the route line says `child answer discarded (argument refused)` and the main model answers that turn.
- `/palgu login` uses or saves a minted key only when it is one plain token. Anything else stops the sign-in with "Palgu answered without a usable key".
- Credentials: the only key the plugin uses is the sensitive `gateway_key` plugin setting (`user_config`), as before. Nothing reads a key from the environment or a file. If you already entered your key in plugin settings, or signed in with `/palgu login`, there is nothing to do. Otherwise enter it with `/plugin configure mixture-of-models@mixture-of-models-claude-mod`. Tests and the gateway-providers ADR use placeholder keys only.
- Docs: install steps download first and run after review, npm installs name a version, and key examples use `<your key>` placeholders. The two longest patterns in `hooks/lib/vet.js` are built from short parts, and the README badges use reference links.

### Added
- README: a "Security and data use" section listing every host contacted, what is sent and when, every program run and its arguments, the hooks, the commands and skill added, and how the key is kept.
- `tests/compliance.test.ts`: the literal argv, a refused model id, the two fixed update commands and a refused Palgu key, through the real hooks.

## [0.21.0] - 2026-10-29

### Added
- Mercury 3 on Palgu again: Palgu serves `mercury-3` now, so `/route mercury` pins it and the band has a button for it. It is an option; no default route uses it.

### Fixed
- A routed turn on a busy provider failed in seconds instead of minutes. When Moonshot was overloaded, Palgu answered Kimi with `429`, and the child (Claude Code) retried each request ten times with backoff: about two to three minutes before the turn fell back to Claude. That was the "empty response after about two minutes" from 0.20.0, not a broken model. The child now retries at most twice (`router.child.maxRetries`, default 2). Kimi K3.1 Pro and its highspeed variant pass on Palgu again; research and review stay on DeepSeek, which was as reliable and faster in the same test.

## [0.20.0] - 2026-10-29

### Added
- MiniMax and GPT-6 families. On Palgu: `minimax/m3` (`minimax-m3`), `minimax/m2.5`, and `gpt/sol`, `gpt/luna`, `gpt/astra` (`gpt-6-*`); on OpenRouter: `minimax/minimax-m3`, `minimax/minimax-m3.1-flash` and `openai/gpt-6-*`. `gpt/auto` takes Luna for simple turns, Sol for coding and Astra for critical. `/route minimax` and `/route gpt` pin them, and the band has a button for each. They are options; no default route uses them.

### Fixed
- Routed turns on Palgu ran on whatever model Palgu chose, not the one routed: Palgu routes by intent unless a request pins its model, and the child never did (unpinned, it served every model as Gemini). The child now sends `x-srooter-pin: <model>` to Palgu, so `deepseek`, `gpt`, `minimax` and the rest run as named, and the route line and savings name the model that ran.
- DeepSeek on Palgu: Palgu takes it as `deepseek-pro` and refuses `deepseek-v4-pro` as a pin. The catalogue uses `deepseek-pro`, and a saved `deepseek-v4-pro` pin or route runs as `deepseek-pro`.
- Research and review now go to DeepSeek by default, and the `cost` and `speed` strategies no longer use Kimi: Palgu answers Kimi K3.1 Pro and its highspeed variant with an empty response after about two minutes, so those turns failed slowly and fell back to Claude. Kimi stays pinnable.
- Palgu does not serve `mercury-3`, so a turn routed to it on Palgu failed and fell back to the main model, slowly. It is gone from the Palgu catalogue and band; on OpenRouter `mercury/3` stays. The `speed` strategy now sends simple turns to Gemini 3.8 Flash.
- The band's number keys stop at 9: a tenth button and beyond is pressed by click or Tab.

## [0.19.0] - 2026-10-29

### Added
- `/route update`: checks the version published on GitHub and, when it is newer, runs `claude plugin marketplace update` and `claude plugin update` for you, then says to restart Claude Code. Up to date, it runs nothing; if GitHub is unreachable or an update step fails, it says so and gives the commands to run by hand. The help pane lists it.

## [0.18.0] - 2026-10-29

### Added
- Routing strategies. What the classifier scores, where the tiers split and which model each tier and kind takes is now a strategy: one markdown file with JSON frontmatter (`name`, `description`, `score`, `thresholds`, `routes`) and a rubric body, like a skill. Built in: `complexity` (the default, unchanged), `cost`, `speed` and `quality`. `/route strategies` lists them, `/route strategy <name>` switches (remembered across sessions), `router.strategy` sets one in `model-config.json`, and the band reads `auto (<name>)`.
- Your own strategies in `~/.claude/mixture-of-models/strategies/<name>.md`; a file named like a built-in replaces it, a broken one is skipped with a log line, and `/route strategy` re-reads the folder without a restart.
- The plugin ships a `routing-strategy` skill: Claude asks what you want to optimise and writes the strategy file.
- `/route status` and the help pane name the active strategy.

## [0.17.1] - 2026-10-29

### Fixed
- `/palgu login` links to `https://www.palgu.ai/connect?code=…`. It showed the gateway's own web host, which could be `www.srooter.ai`.

## [0.17.0] - 2026-10-29

### Added
- Help on the band: `0: help` comes first, before `1: auto`. It opens a pane (also `/route help`) that says what the mod does, where it stands now (auto, pinned or off, and that the choice is remembered across sessions; which gateway, or how to connect one; what routing has saved), what each band button and command does, and how to connect Palgu, OpenRouter or LiteLLM. It changes no setting.

## [0.16.0] - 2026-10-29

### Added
- OpenRouter and LiteLLM as first-class gateways, next to Palgu. A new plugin option, `gateway_provider` (`auto`, `palgu`, `openrouter`, `litellm`, `anthropic-compatible`; also `router.provider`), says what the gateway is; `auto` detects Palgu (`*.palgu.ai`) and OpenRouter (`openrouter.ai`) from `gateway_url`, and any other host stays a generic Anthropic-compatible gateway, as before.
- OpenRouter (`gateway_url: https://openrouter.ai/api`): the child sends your OpenRouter key as `Authorization: Bearer` (`ANTHROPIC_AUTH_TOKEN`), and the families map to OpenRouter slugs: `glm/5.3` → `z-ai/glm-5.3`, `kimi/pro` → `moonshotai/kimi-k3.1-pro`, `deepseek/v4-pro` → `deepseek/deepseek-v4-pro`, `mercury/3` → `inception/mercury-3`, `gemini/3.8-flash` → `google/gemini-3.8-flash`. Default routes, `/route <prefix>`, `primary` and the band's buttons follow. A slug a family lists (`z-ai/glm-5.3`) works as a route too.
- LiteLLM (`gateway_provider: litellm`, `gateway_url` your proxy, for example `http://localhost:4000`): the master or virtual key goes as `Authorization: Bearer`; the default model names stay Palgu's, so name your proxy's `model_name`s the same or set `router.routes` and `router.families`.
- Codex routes on OpenRouter and LiteLLM: Codex gets an `openrouter` or `litellm` provider on `<gateway_url>/v1` (Responses API), the key in `OPENROUTER_API_KEY` or `LITELLM_API_KEY`, in its environment only. Name the model there (`codex/openai/gpt-5.6-terra`).
- `router.child.auth` (`x-api-key` or `bearer`) for a generic gateway that wants a bearer token.
- README: "OpenRouter" and "LiteLLM" setup with the exact `/plugin configure` values; PRIVACY and the Network table name the new endpoints.

### Security
- The gateway child now puts its key in exactly one of `ANTHROPIC_API_KEY` and `ANTHROPIC_AUTH_TOKEN` and sets the other to empty. The child inherits your shell's environment and Claude Code sends both when both are set (checked against Claude Code 2.1.312 with a header-logging server): before, an `ANTHROPIC_AUTH_TOKEN` exported in your shell went to the gateway as a bearer token next to the gateway key.
- The `x-srooter-client` and `x-srooter-project` headers go only to Palgu and generic gateways, not to OpenRouter or LiteLLM.

### Changed
- `/palgu login` also saves `gateway_provider: palgu`, so a provider chosen earlier for another gateway does not stick to Palgu.

## [0.15.0] - 2026-10-29

### Added
- How much routing saves. Every routed turn is priced at your session's Claude model and at what it actually cost (Palgu's own `/v1/pricing/quote`, the new `router.prices` table, or a Claude member's rate), and main-session turns count toward the all-Claude total. The line under a routed answer shows `· saved ~$0.39`, `/route status` shows the running total (`saved ~$12.40 (61%) vs all claude-opus-5-5, at API prices`), and the `/route stats` pane shows it on the models tab. Claude prices are the API list prices, including 1-hour cache writes, so on a subscription it is the API-equivalent saving; a turn the mod cannot price claims nothing and is counted as unpriced.
- `router.prices`: $ per million tokens for gateway models.
- The child's token usage is now read from its JSON result.

## [0.14.0] - 2026-10-29

### Added
- `/palgu login`: sign up or sign in to Palgu from the terminal. It starts Palgu's device sign-in as the client `mixture-of-models`, shows a link and a code to approve in the browser (new users can sign up there), polls in the background, and once approved saves the key Palgu minted for this computer with `claude plugin configure --values-stdin` (the key on stdin, never argv). Routed turns use it at once, with no restart. Needs the Palgu gateway release that accepts the `mixture-of-models` client; until then it says sign-in could not start and how to paste a key instead.
- `/palgu status` asks Palgu's `/me` who the key belongs to and the org's plan; `/palgu upgrade` gives the plans and billing page.
- README: a "Get Palgu's models in one command" quick start near the top. README and PRIVACY list the new calls to `https://api.palgu.ai` and the install id kept in the plugin store.

## [0.13.1] - 2026-10-29

### Security
- A Claude child can no longer read secret files. The gateway child runs `--bare`, which skips your hooks, so a hook guarding `.env` did not run there and the child could read it and send it to the gateway model. Every Claude child now gets `--disallowedTools` with Claude Code permission deny rules, which `--bare` keeps, for `.env`, `.env.*`, `*.pem`, `*.key`, `id_rsa*`, `id_ed25519*` and `secrets/**`. They come after `child.args`, so custom args cannot drop them.

### Added
- `router.child.deny` adds your own deny rules to that list.
- The README says next to the install steps that hooks do not run in the gateway child, and how to turn on auto-update for the marketplace.

## [0.13.0] - 2026-10-29

### Added
- `gemini-3.8-flash`, the Palgu gateway's vision and video model, can be named in `routes`, `routes.kinds` or a pin; `/route gemini` pins it and `gemini/3.8-flash` names it as a family member. Like `mercury-3` it is an option, not a default route.

### Changed
- The band above the prompt shows a button for every gateway family (`glm`, `kimi`, `deepseek`, `mercury`, `gemini`), not only the ones your routes name, so every model you can pin can be picked there. Routed families come first.

## [0.12.1] - 2026-10-28

### Security
- A Codex child no longer runs commands or edits files without your approval. It now runs in Codex's `read-only` sandbox with `approval_policy="never"` explicit, so it can read the project but not change it or use the network. Before, `--sandbox workspace-write` let a routed Codex turn edit files and run any command in your project unasked, unlike the Claude child, which asks you about every refused command.
- When Codex is refused a command it needs, you are asked, with the same dialog as the Claude child, naming the commands. "Allow and continue" resumes the same Codex thread for that turn with edits in the project allowed (still no network); "Deny" leaves it read-only, and the answer and the route line (`· sandbox read-only · refused: <command>`) say what did not run. `codex exec --json` does not report refusals itself, so Codex is told to name them, and refused escalations it logs are counted.
- Codex no longer runs outside a git repository unless you set `router.codex.allowOutsideGit: true`; the route line says so when it refuses.

### Changed
- New `router.codex.sandbox` (`read-only` by default; `workspace-write` or `danger-full-access` are opt-ins that let Codex run commands without asking) and `router.codex.allowOutsideGit`. `router.codex.args` now adds flags instead of replacing the sandbox, and any sandbox or approval flag in it (for example the old example's `--sandbox workspace-write`) is ignored with a log line: set `router.codex.sandbox` instead.
- The route line for a Codex turn shows its sandbox, for example `· sandbox read-only` or `· sandbox workspace-write (approved)`.

## [0.12.0] - 2026-10-28

### Added
- Model families. A route, kind route or pin can be `<family>/<member>` or `<family>/auto`: `claude/sonnet`, `claude/auto`, `kimi/highspeed`, `kimi/auto`, `glm/5.3`, `codex/gpt-5.6-terra`. `auto` scores the prompt as before and picks the member for its tier from the family's `auto` map (Claude: simple → `claude-haiku-5-5`, coding → `claude-sonnet-5-5`, critical → `claude-opus-5-5`; Kimi: simple → `kimi-k3.1-pro-highspeed`, else `kimi-k3.1-pro`), never leaving the family. `claude-fable-5-1` is opt-in for 10/10 critical turns with `"criticalPlus": "fable"`. Members and maps are overridable per family in `router.families`.
- Claude members run on your own Claude login: a headless `claude -p --model <id>` child without `--bare` and with no gateway, so `/route claude/sonnet` works with no gateway configured. A member that is the session's own model stays in the main session.
- Codex as a child. `codex`, `codex/<model>` and `codex/auto` routes, and `/route codex`, answer the turn with `codex exec`, with the same brief, timeout, vetting, failure memory and route line as the Claude child. By default it uses your Palgu gateway's `/v1/responses` with your gateway key (in its environment only, never on the command line); `"codex": { "auth": "chatgpt" }` uses your own Codex login. A missing `codex` binary is reported with the install command and the main model answers.
- `/route status` shows the mode, the current family and member, and every family with its members. The route line names the family and member, for example `claude-sonnet-5-5 (claude/auto → sonnet)`, and the reply tag says where the child ran.

### Changed
- `/route` refuses an unknown family or member and lists the valid ones, instead of pinning a model the gateway cannot serve.
- The stats pane's "off Claude" count no longer counts turns that a Claude-member child answered.
- A tier routed to a Claude member (`"critical": "claude/opus"`) is mandatory Claude: `routes.kinds` does not move it to a gateway model. Bare `"claude"` and plain model ids behave exactly as before.

## [0.11.0] - 2026-10-28

### Added
- The child Claude Code identifies itself to the Palgu gateway, so its traffic shows as Mixture-of-Models, per project, on the dashboard's project activity instead of generic API. Every child request carries `x-srooter-client: mixture-of-models/<version>` and `x-srooter-project: <the session folder's name>` (slugged like the gateway's project detection: lowercase, `[a-z0-9._-]`, at most 64 characters). They are set through the child's `ANTHROPIC_CUSTOM_HEADERS`, only when a gateway is configured, so they go to that gateway alone. No path, prompt or other content is in them.

### Changed
- Custom headers you set in `ANTHROPIC_CUSTOM_HEADERS` reach the child too: yours come first and are never dropped, and a `x-srooter-client` or `x-srooter-project` you set yourself wins over the mod's. The mod now reads that environment variable.
- `npm run changelog` also fails when `package.json` or `hooks/lib/version.js` disagrees with the version in `plugin.json`.

## [0.10.0] - 2026-10-28

### Changed
- Research and review turns, and `primary: "kimi"`, now go to `kimi-k3.1-pro`, the successor of `kimi-k3`. A saved `/route kimi-k3` pin expands to `kimi-k3.1-pro`.

### Added
- `mercury-3` (Inception's Mercury 3: fast, 1M-token context, tool calling) can be named in `routes`, `routes.kinds` or a pin, and `/route mercury` pins it. It is not a default route: that waits for a measured speed and quality check on routed turns.
- `/route <prefix>` also expands to the Palgu gateway models no route names: `glm-5.3`, `kimi-k3.1-pro`, `kimi-k3.1-pro-highspeed`, `deepseek-v4-pro` and `mercury-3`.

## [0.9.0] - 2026-10-11

### Fixed
- Turns that only the main session can serve were routed to a child: teammate messages (`<teammate-message>`, `idle_notification`), background task notifications (`<task-notification>`, `[SYSTEM NOTIFICATION`), and short operator commands such as "approve git pull --ff-only", "continue", "merge it", "check the sub agents" or "what's the status". The child could not see the conversation, teammates or tools, so it narrated or invented an answer, and re-posted the same long verdict on every idle notification. These turns, and security or verdict turns, now always stay on the main session, even with a `/route` pin (`via notification`, `via session command`, `via security or verdict`).
- Child answers that fabricated results are no longer shown as done. An answer is discarded, and the main model takes the turn, when it replies `HANDBACK`, says it is blocked or tells you to approve or run commands yourself, claims a change or a session fact (a PR number, "N commits behind", "no runs exist") without having called a single tool, is mostly narration of intent, or repeats an earlier answer. The route line says `child answer discarded (<reason>)` and it counts as a child failure for that kind.

### Changed
- Every child brief opens with a preamble: no access to the main session, never invent statuses, IDs, PR numbers or results, never ask the user to approve or run anything, reply `HANDBACK` when the task needs session state.
- After a denied permission relay, the child's "I need approval" explanation is no longer the answer; the main model takes the turn.

## [0.8.0] - 2026-10-11

### Added
- Permission relay. A headless child cannot ask you anything, so a command its permission mode refused used to come back as prose ("I need approval to run git pull --ff-only") with no prompt in Claude Code. Now the child reports the refusal, the mod asks you in Claude Code's question dialog naming the exact command, and "Allow and continue" resumes the same child session with only that command allowed, so it carries on where it stopped. "Deny", or nobody to answer, keeps the child's own explanation as the answer. `child.relayRounds` (default 2) caps the rounds per turn.

### Changed
- The child runs with `--output-format json` so its session id and permission refusals can be read; its answer text is unchanged.
- README: removed the early-status notice.

## [0.7.1] - 2026-10-10

### Fixed
- A session could lose its thread of work: after a child-answered turn, "continue" and other short follow-ups were routed to a new child that had no memory of the work, so it started over, and coding-level follow-ups during a main-session task were routed away too. Now any follow-up after a child turn returns to the main session, and while the main session is mid-task (its last answer used tools) coding-level work stays with it (`via mid-task guard`). Lookups and new self-contained tasks still route.

### Changed
- The child's brief carries 12 exchanges of up to 1,200 characters each (was 6 of 600).
- CI fails when `CHANGELOG.md` has no section for the version in `plugin.json` (`npm run changelog`); README links the changelog.

## [0.7.0] - 2026-10-10

### Added
- `/route stats` opens a pane, "Mixture of models", with four tabs on hotkeys 1-4: **models** (a bar per model with its share of turns and the headline "N of M turns off Claude", plus child runs, failures and average time), **kinds** (each kind and which models took it), **scores** (a 1-10 histogram coloured by tier with the cut-offs marked), **recent** (the last decisions with score, kind, model, where they ran and the classifier used). Esc closes it.
- A bounded decision log (last 200 turns) in the plugin store feeds the pane. It holds day, model, kind, tier, score, classifier source, child duration and exit code, never prompt text.

### Changed
- Docs: GETTING_STARTED has the Claude Code upgrade commands and the `ANTHROPIC_API_KEY` caution; README has the in-session install line, the `--values-stdin` form and a pointer to `config.example.json`.

## [0.6.0] - 2026-10-09

### Added
- A second classification axis, **task kind** (`code | research | review | docs | data | multimodal`), from the same classifier call. `routes.kinds` maps kind to model below the critical tier; by default research and review go to Kimi.
- A difficulty clause in the rubric: deep reasoning scores at least 7, so hard-but-safe work stays on Claude.
- Borderline sampling: a score on the coding cut-off or one above gets a second sample and the higher wins.
- Failure memory: every two child failures for a kind lower that kind's coding cut-off by one. `/route reset` clears it.

### Changed
- The `analysis` tier and the prefix rule are gone; the kind axis covers it.
- The band and the route line show the kind next to the score.
- README: the Programs section states which program runs and why, and that no shell, bundled script or launcher is run.
- CI validates without `--strict`, since the runner's Claude Code build may not know `privacyPolicyUrl` yet.

## [0.5.2] - 2026-10-09

### Changed
- The program the mod runs is the fixed text `claude` at the `$.process.run` call; the `child.command` launcher setting is gone, so the directory's scan can see which program runs.
- README opens the disclosure section with plain sentences naming each call, what it sends and where.

### Added
- `PRIVACY.md` and `privacyPolicyUrl` in the manifest.

## [0.5.1] - 2026-10-09

### Changed
- The gateway key comes only from the plugin's `gateway_key` option. The opt-in env-file read (`child.keyFile`) is gone, as the directory's validation asked.
- The Ollama address is fixed in the code (`http://localhost:11434/api/chat`); `ollama.base` is no longer a setting.
- README: the disclosure section now lists every hook and what it does, every host contacted, the exact child command, the files and variables read, and what is stored.

### Added
- A listing icon for the plugin.
- The gateway in docs, examples and tests is [palgu](https://www.palgu.ai) (`https://api.palgu.ai/anthropic`), srooter's successor; the same key works.

## [0.5.0] - 2026-10-09

### Changed
- The gateway URL and key are asked for through the plugin's `userConfig` (`gateway_url`, `gateway_key` masked and kept in secure storage) and reach the mod as `register(on, options)`. Reading a key from an env file is now opt-in: set `router.child.keyFile` in model-config to name one. Nothing on the machine is read for credentials by default.
- README gains a disclosure section listing everything the plugin runs, reads, sends and stores.

## [0.4.0] - 2026-10-09

### Added
- README: install block with the Claude Code version wall, a precise one-paragraph framing (turn-level delegation), and an early-status notice.

### Changed
- Classification is now Maggy's **blast score**: the classifier rates 1-10 against a rubric where length, the number of services named or pasted API keys do not raise the score, and `router.thresholds` (default `simple ≤ 3`, `coding ≤ 7`, above is `critical`) maps the score to a tier. The previous four-label classifier sent long integration tasks to the main session.
- `primary: claude` in model-config no longer pulls the `coding` tier onto Claude; it only keeps `critical` there. Set `routes.coding` to `"claude"` explicitly if you want the old behaviour.
- The route line and the band show the score, e.g. `coding 6/10 via claude-haiku-4-5`.
- Prompts that start with review, summarise, explain, compare, research, describe, "what does" or "how does" go to the `analysis` tier by rule.
- The cached fallback is the last score (`last-score`) instead of the last label.

## [0.3.1] - 2026-10-08

### Fixed
- `prompt.submit` has a fail-open `.catch` handler, as `claude plugin validate --strict` on 2.1.294 asks for gating hooks.
- Hook tests registered the classifier stub twice in two cases; `stubSession` now takes the label.
- Contributor instructions moved from `CLAUDE.md` to `AGENTS.md`: a `CLAUDE.md` at a plugin root is flagged by strict validation.

### Verified
- On Claude Code 2.1.294: all 55 tests pass under `claude plugin test`; a headless session on a claude.ai subscription with the mod loaded answered a simple prompt from the child through srooter with no parent model call.

## [0.3.0] - 2026-10-08

### Changed
- The child runs `--bare` by default: no inherited hooks or plugins, API-key auth only. A live test showed an inherited UserPromptSubmit hook polluting the child's answer. `--add-dir <cwd>` is always passed so the project's `CLAUDE.md` still loads.
- srooter's Anthropic endpoint is `https://api.srooter.ai/anthropic` (the www host is the website); docs, example config and tests corrected.

### Noted
- A gateway that routes by intent (srooter) may answer with a different model than the one requested; the tag and route line name the requested route.

## [0.2.0] - 2026-10-08

### Added
- A band above the prompt: the current mode and last decision, with digit-hotkey buttons `auto · glm · kimi · claude · off` that pin a route without a command. Config `router.ui.band`.
- A provenance tag above replies that came from a child (`⇢ glm-5.3 · child on gateway`). `router.ui.tags` is `routed` (default), `all` (main-session replies get `⇢ claude-opus-5 · main session` too) or `off`.
- `summaryLine` now ends every turn's line with where it ran: `child 42s` or `main session`.

### Changed
- The route line under an answer appears on every turn, main-session turns included, so Claude and gateway work are both visible. Today's counts list every model used.
- `/route` reports through the same text as the band.
- CI skips the hook tests when the installed Claude Code has no `plugin test` subcommand instead of failing the run.

## [0.1.0] - 2026-10-08

### Added
- Prompt classification into `simple | coding | analysis | critical`: local Ollama first, `claude-haiku-4-5` via `$.model.classify` as fallback, then the last cached label.
- Maggy's pre-routing rules: `use claude` and execution-intent phrases force `critical`; continuation phrases and short prompts mid-task keep the current route.
- Child-process delegation: a routed turn is answered by a headless `claude -p` child whose environment alone carries the gateway URL and key. The main session is never renamed or re-pointed.
- Automatic fallback to the main model when the child fails or prints nothing.
- `/route` command: show, `auto`, `off`, pin a tier, or pin a model (`glm`, `kimi`, a full id). Pins persist in the plugin store.
- Spinner suffix and a summary line under routed answers with per-day counts.
- Configuration through Maggy's `~/.claude/model-config.json` under a `router` block.
- Pure-function test suite runnable under Node (`npm test`) and hook-level tests for `claude plugin test`.
- ADR 0001 recording the child-process decision.
