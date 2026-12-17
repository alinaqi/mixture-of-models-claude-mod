# Privacy policy

**English** · [简体中文](docs/i18n/zh-CN/PRIVACY.md) · [日本語](docs/i18n/ja/PRIVACY.md) · [Deutsch](docs/i18n/de/PRIVACY.md) · [Français](docs/i18n/fr/PRIVACY.md) · [العربية](docs/i18n/ar/PRIVACY.md)

mixture-of-models is a Claude Code plugin that runs entirely on your machine. There is no server operated by the author, no account, and no telemetry.

## What the plugin sends, and to whom

- **To Palgu at `https://api.palgu.ai`**, only when you run `/palgu`: for `/palgu login`, the client name `mixture-of-models`, a device name (`Claude Code on <your HOSTNAME>`), the plugin's version and a random install id, then the sign-in code Palgu issued; for `/palgu status`, your gateway key, to ask Palgu whose it is, and only when your configured gateway is Palgu. The key Palgu returns is saved by Claude Code in its secure storage, through `claude plugin configure --values-stdin`, never on a command line.
- **To Palgu at `https://api.palgu.ai/v1/pricing/quote`**, after a routed turn and only when your configured gateway is Palgu: the model id and the turn's four token counts, with your gateway key, so Palgu can price the turn for the savings estimate. No prompt or answer text.
- **To GitHub (`raw.githubusercontent.com`)**, at session start at most every 12 hours and when you run `/route update`: a plain GET for the plugin's published manifest, to read the latest version. Nothing about you or your work is sent.
- **To a local Ollama at `http://localhost:11434`**, if one is running: the text of each prompt you submit, together with a scoring rubric, so the prompt can be scored 1-10. Nothing leaves your machine for this. The same goes for the first 2,000 characters of a built-in subagent's task, when the mod picks its model (to Ollama, or when it does not answer, to Anthropic as below).
- **To Anthropic, through Claude Code's own API client and your own account**, when no Ollama answers: the same prompt text and rubric, for the same score. This is the same channel Claude Code already uses for your session.
- **To the gateway you configure** (`gateway_url`: for example Palgu at `https://api.palgu.ai/anthropic`, OpenRouter at `https://openrouter.ai/api`, or a LiteLLM proxy you run), through a child Claude Code process authenticated with the `gateway_key` you provide (as `x-api-key` for Palgu and generic gateways, as an `Authorization: Bearer` token for OpenRouter and LiteLLM): for routed turns only, your prompt plus a short brief of the last few exchanges of your session (text only, truncated), and whatever that child's own agent loop sends while it works. The gateway's handling of that data is governed by the gateway operator's policy, not by this plugin. Each of the child's requests also carries two headers that identify it to the gateway: `x-srooter-client: mixture-of-models/<version>` (the plugin's name and version) and `x-srooter-project: <folder name>` (the last segment of the session's working directory, lowercased and reduced to `a-z 0-9 . _ -`). They hold no path, no prompt text and no other content, and are sent only to the configured gateway, and only when it is Palgu or a generic Anthropic-compatible gateway: OpenRouter and LiteLLM do not get them. If no gateway is configured, nothing is sent and the plugin is observe-only. A child with a routed model also sends `x-srooter-pin: <model>` (the model to serve) and `x-palgu-fallback: auto` (lets the gateway use an equivalent model when that one is overloaded); they hold no content either.

- **To Anthropic, on your own Claude login**, only for routes that name a Claude family member (`claude/sonnet`, `claude/auto`, …): a child Claude Code process sends the same brief, and whatever its agent loop sends while it works, through the same account your main session uses.
- **To Codex's endpoint**, only for `codex` routes: a child `codex exec` process reads the same brief (your prompt plus the truncated recent exchanges), can read files in the session's working directory (a git repository, unless you set `codex.allowOutsideGit`) inside a read-only sandbox with no network, and can edit files there only if you approve a command it was refused for that turn, or set `codex.sandbox` to `workspace-write` yourself, and sends what its agent loop needs to either your gateway's `/v1/responses` endpoint (with `codex.auth: "palgu"`, the default, using your `gateway_key`, passed to it in its environment only; on OpenRouter that is `https://openrouter.ai/api/v1/responses`, on LiteLLM your proxy's `/v1/responses`) or OpenAI (with `codex.auth: "chatgpt"`, on your own Codex login, under OpenAI's policy). Codex may keep its own session files under `~/.codex`, as it does when you run it yourself; the plugin never reads or writes that folder.
- **To Palgu through the `palgu` CLI**, only for `palgu` and `palgu/flow` routes you pinned or configured (off by default): a child `palgu -p` process reads the same brief (your prompt plus the truncated recent exchanges) on its command line, or `palgu flow run` reads your prompt, and Palgu's agent then works in the session's folder under Palgu's own permission policy and sends what its agent loop needs to Palgu, with the mod's Palgu key passed in its environment only. A Flow keeps its run state in `.srooter/flows/<id>/` in the project, as when you run it yourself.

The plugin sends nothing to any other party, and nothing to the author.

## What the plugin stores

In Claude Code's plugin store on your machine: a random install id used for Palgu sign-in, your `/route` setting, running savings totals (token-priced dollar amounts and turn counts), per-day counts of which model answered, the last verdict, per-kind failure counts, and a log of the last 200 routing decisions (day, model, kind, tier, score, which classifier answered, child duration and exit code). No prompt text, answers or credentials are stored by the plugin. Your gateway key is stored by Claude Code in its secure storage as a sensitive plugin option. It also keeps per-day counts of the models your subagents ran on.

## What the plugin reads

`~/.claude/model-config.json` (routing settings, no credentials) and the environment variables `HOME`, `HOSTNAME` (for the Palgu device name), `MAGGY_ROUTER_CHILD` and `ANTHROPIC_CUSTOM_HEADERS` (only so that custom headers you set yourself are kept in the child's requests to the gateway). On `/palgu continue` it reads the session's id and folder, to copy a `palgu --continue-claude=<id>` command (and with `--open`, to start it in a macOS Terminal tab through `osascript`); it sends nothing itself. Palgu then reads that session's transcript under its own policy.

## Children

The plugin is not intended for use by anyone under 18.

## Contact

Open an issue at https://github.com/alinaqi/mixture-of-models-claude-mod/issues.
