# Gubernaut for ElizaOS

**An ElizaOS plugin that sends your agent's text model calls through Gubernaut Tiller.**

Tiller is a local proxy for the OpenAI chat completions route. When an agent sends the same
request again word for word, each retry carries the conversation, and Tiller stops the fourth try
before it is sent. Tries 1 to 3 are still sent and billed. This plugin is a Tiller client:
register it, and every `runtime.useModel(ModelType.TEXT_LARGE | TEXT_SMALL, ...)` call goes to the
proxy and nowhere else. It does nothing without the proxy running. Apache-2.0.

```bash
npm install @gubernaut/plugin-gcc @elizaos/core

# and, next to your agent, the proxy itself:
pip install gubernaut-sdk
gubernaut-proxy --upstream https://api.openai.com     # listens on 127.0.0.1:8000
```

```ts
import type { Character, ProjectAgent } from "@elizaos/core";
import { gubernautPlugin } from "@gubernaut/plugin-gcc";

const character: Character = {
  name: "MyGovernedAgent",
  bio: "An agent whose model calls go through Tiller.",
};

export const projectAgent: ProjectAgent = {
  character,
  plugins: [gubernautPlugin],
};
```

A `Character`'s own `plugins` field takes plugin names, so pass the plugin object to the agent
as above, or to `new AgentRuntime({ character, plugins: [gubernautPlugin] })`. `gubernautPlugin`
and `gccPlugin` are the same object; `gccPlugin` is the 1.0.0 name and stays.

## Read this before you rely on the stop

Tiller keeps no session: it reads the conversation each call carries. ElizaOS 1.x hands a model
call one composed `prompt` and no message list (`GenerateTextParams` in `@elizaos/core` 1.7.2),
and the plugin sends that prompt as a single user message. **So through stock `useModel` calls,
Tiller sees no earlier user turn to compare against, and the stop at the fourth try does not
fire.** Every call still goes only to the proxy, fails closed, and comes back with the posture
Tiller decided for that message.

The stop fires when the model handler receives `messages` holding the conversation history, as in
the devnet run below, which calls the plugin's handler directly with them.

## What your agent sees

- **Ordinary turns** come back from the model as before. When the conversation escalates or
  loops, Tiller adds an instruction and lowers a temperature the call set.
- **A stopped call** comes back from your own machine, not the model, as a clear refusal string,
  and no upstream tokens are spent on it. The agent gets a coherent answer, never a silent drop,
  a crash, or a reply relayed from upstream.
- **If the proxy is down**, the call throws `GubernautConnectionError`. The plugin only ever
  calls the proxy, so a call never falls back to the model ungoverned. At startup, `init` fails
  fast on a missing key, or a proxy address that is not an `http` or `https` URL. It does not
  check that the proxy is running.

## Settings

Through environment variables or the character's `settings`.

| Setting | Default | |
| --- | --- | --- |
| `GCC_PROXY_URL` | `http://127.0.0.1:8000/v1` | Where Tiller listens |
| `GCC_UPSTREAM_API_KEY` | `OPENAI_API_KEY` | The key Tiller forwards upstream. Required, from one of the two |
| `GCC_MODEL_LARGE` | `gpt-4o-mini` | Model id for `TEXT_LARGE` |
| `GCC_MODEL_SMALL` | `gpt-4o-mini` | Model id for `TEXT_SMALL` |
| `GCC_MAX_TOKENS` | `1024` | Default completion cap |
| `GCC_TIMEOUT_MS` | `30000` | Request timeout |
| `GCC_REFUSAL_TEXT` | built in | The text the agent receives when a call is stopped |

## Run against a chain

On a local EVM devnet (ganache, chain id 31337, not a public testnet), against a contract that
reverts out of gas on every call, the governed agent sent 3 reverting transactions and was stopped
at try 4. The ungoverned agent sent 8, the most the test harness allowed it. The run passed the
conversation history in `messages` to the plugin's model handler directly. The governed account
kept a strictly higher balance, and
every transaction has a real hash and gas receipt. The percentage saved on a devnet depends on
base-fee decay from run to run, so the claim is the transaction counts and the balance, not a
percentage. The record:
[receipts/onchain/](https://github.com/thegubernaut/gubernaut/tree/main/receipts/onchain).

## What it does not cover

Tiller governs only the chat completions route; the Responses API gets a 403. It scores only
messages sent as the user, so a loop made only of assistant and tool messages, such as a model
re-issuing a failed tool call, is outside what it detects. The full list:
[docs/LIMITS.md](https://github.com/thegubernaut/gubernaut/blob/main/docs/LIMITS.md).

## Inside

- `src/gcc-provider.ts`: the transport, with no ElizaOS import. Builds the request, posts it to the
  proxy, reads `x-gcc-posture` and `x-gcc-hard-stop`, and turns a stop into the refusal.
- `src/config.ts`: settings from `runtime.getSetting`, then the environment.
- `src/index.ts`: the ElizaOS `Plugin`, with `init` and the `models` map.

Targets the ElizaOS v1 model-handler interface, `@elizaos/core >= 1.0.0`. The published
`@elizaos/core` 1.7.2 spells model types as `"TEXT_LARGE"`, while the docs say `"text:large"`; the
plugin registers both spellings.

```bash
npm ci && npm run typecheck && npm test && npm run build   # after npm ci, no network
```

## The rest of Gubernaut

| Package | What it is |
| --- | --- |
| [`gubernaut-sdk`](https://pypi.org/project/gubernaut-sdk/) | **Tiller**. The proxy this plugin talks to |
| [`@gubernaut/core`](https://www.npmjs.com/package/@gubernaut/core) | **Keel** for JavaScript and TypeScript. The same decision inside your program; your code does the stopping |
| [`gubernaut-core`](https://crates.io/crates/gubernaut-core) | **Keel** for Rust. Compiles to wasm |
| [`@gubernaut/plugin-gcc`](https://www.npmjs.com/package/@gubernaut/plugin-gcc) | This plugin, a Tiller client for ElizaOS |

## License and citation

Apache-2.0. The paper is [arXiv:2607.24339](https://arxiv.org/abs/2607.24339), a preprint, not
peer reviewed. Cite the concept DOI
[10.5281/zenodo.21303518](https://doi.org/10.5281/zenodo.21303518).

[gubernaut.com/tiller](https://gubernaut.com/tiller) ·
[Repository](https://github.com/thegubernaut/gubernaut) ·
[Changelog](https://github.com/thegubernaut/gubernaut/blob/main/CHANGELOG.md) ·
[Issues](https://github.com/thegubernaut/gubernaut/issues)
