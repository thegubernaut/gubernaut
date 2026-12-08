# Gubernaut Tiller

**Your agent stopped making progress. The bill did not.**

Gubernaut Tiller is a local proxy for the OpenAI chat completions route. When an agent sends the
same request again word for word, each retry carries the conversation, so the same user message
piles up in it. Tiller reads that conversation and stops the fourth try, before that call is sent.
Tries 1 to 3 are still sent and billed. The stopped call comes back from your own machine as an
ordinary completion, and no upstream tokens are spent on it.

It installs as `gubernaut-sdk`, on Python 3.10 or newer. Deterministic, self-hosted, Apache-2.0.

![The no-key demo in a terminal. With nothing watching, all 25 tries of the same request reach a stand-in model. Through Tiller, 3 reach it and the 4th is stopped.](https://raw.githubusercontent.com/thegubernaut/gubernaut/main/.github/assets/stop-demo.gif)

## Start it

```bash
pip install gubernaut-sdk
gubernaut-proxy --upstream https://api.openai.com     # listens on 127.0.0.1:8000
```

Then change one line in your code, the address your client sends its calls to:

```python
from openai import OpenAI

client = OpenAI(base_url="http://localhost:8000/v1")
```

Your API key stays where it was. The client's `Authorization` header is forwarded as sent and
never stored.

## See the stop first, with no API key

```bash
git clone https://github.com/thegubernaut/gubernaut && cd gubernaut
pip install gubernaut-sdk
python examples/hard_stop_demo.py
```

The demo sends the same request 25 times to a stand-in model that counts every request that
reaches it. With nothing in front, all 25 reach it. Through Tiller, three do, and the fourth is
stopped. It runs the real proxy on a local port; the model is a stand-in, so nothing costs money.

## What it decides, before each call

Tiller scores each message sent as the user into three numbers: intensity, valence and
repetition. The controller reads those three numbers and nothing else, never the text, and holds
one of three postures:

| Posture | What happens to the call |
| --- | --- |
| `DEFAULT` | Sent on with no instruction. A temperature you sent above 1.0 is lowered to 1.0. Ordinary traffic stays here |
| `INHIBIT` | The user's messages have turned intense and negative. Sent with an instruction to answer calmly, and a temperature you sent is lowered to 0.3 |
| `REGROUND` | The user's messages repeat. Sent with an instruction to break the loop, temperature lowered to 0.3. When this holds for two turns in a row with repetition at 0.80 or above, the call is stopped and never sent |

On a request repeated word for word, the instruction is added at try 3 and the stop comes at
try 4. Whether a model follows the instruction is not claimed; the stop does not depend on it.

The same messages always give the same decision. The proxy keeps no session: it rebuilds state
from the conversation in each request, so every decision can be replayed.

### How to tell a call was stopped

- The response header `x-gcc-hard-stop` is `true`, and `usage` is all zeros.
- The reply starts with `[GCC]`. End your loop on that prefix or on the header.
- Every governed response carries `x-gcc-posture`: `DEFAULT`, `INHIBIT` or `REGROUND`.
- On a streamed call (`stream: true`) the stop still comes back as one JSON completion, not a
  stream, so check the header before reading chunks.

## From Python, in one call

```python
from openai import OpenAI
from gubernaut_sdk import launch_proxy

proxy = launch_proxy(upstream="https://api.openai.com")
client = OpenAI(base_url=proxy.base_url)   # every chat completions call is now governed

resp = client.chat.completions.with_raw_response.create(
    model="gpt-4o-mini",
    messages=[{"role": "user", "content": "hello"}],
)
print(resp.http_response.headers.get("x-gcc-posture"))   # DEFAULT | INHIBIT | REGROUND

proxy.stop()
```

- `launch_proxy()` binds a free port unless you pass `port=`. Read `proxy.base_url`, do not
  assume 8000.
- Reading headers needs `with_raw_response`. A plain `create()` returns a parsed object with no
  headers.
- Set `base_url` on the client object. The old module attribute `openai.api_base` is ignored by
  current SDKs, so a client set up that way goes straight upstream, ungoverned, with no error.

Framework helpers return the keyword arguments for each client. With Tiller running on its
default port:

```python
from langchain_openai import ChatOpenAI
from gubernaut_sdk import langchain_kwargs, preflight

preflight("http://localhost:8000/v1")   # raises GubernautConnectionError unless Tiller answers there
llm = ChatOpenAI(**langchain_kwargs("gpt-4o-mini", base_url="http://localhost:8000/v1"))
```

`openai_kwargs` and `llamaindex_kwargs` do the same for those clients.

Working examples for the OpenAI SDK, LangChain, LlamaIndex, AutoGen and ElizaOS:
[examples/](https://github.com/thegubernaut/gubernaut/tree/main/examples).

## What it governs, and what it does not

- **One route.** `POST /v1/chat/completions` is governed, streaming included. `/v1/models` and
  `/v1/embeddings` pass through. Any other route, such as the Responses API
  (`client.responses.create`), gets a `403 route_not_governed` by default and is never forwarded
  ungoverned.
- **Messages sent as the user.** Assistant and tool messages are not scored, so a loop made only
  of those, such as a model re-issuing a failed tool call, is outside what it detects.
- **No session.** Tiller reads the conversation each call carries and remembers nothing between
  calls. A client that sends only the latest message, or resends one identical body with no
  history, is never stopped.
- **People repeat too.** A person who types the same short reply four times in a row, such as
  "continue", is stopped like a loop. `--no-hard-stop` keeps the postures without the stop.
- **Not injection-proof.** The controller takes numbers and never reads text; that is a design
  property, not yet adversarially tested. The sensor that produces the numbers does read text.
  No jailbreak success rate exists, because none was measured.
- **It fails closed.** A call it cannot govern is not sent. If the proxy is down, your client
  gets a connection error instead of reaching the model.

The full list: [docs/LIMITS.md](https://github.com/thegubernaut/gubernaut/blob/main/docs/LIMITS.md).

## Configuration

| Flag | Environment variable | Default | |
| --- | --- | --- | --- |
| `--upstream` | `GCC_UPSTREAM_BASE` | `https://api.openai.com` | Where governed calls go |
| `--host`, `--port` | `GCC_HOST`, `GCC_PORT` | `127.0.0.1`, `8000` | Where Tiller listens |
| `--no-hard-stop` | `GCC_HARD_STOP_ENABLED=false` | stop on | Keep the postures, never stop a call |
| `--allow-ungoverned-routes` | `GCC_ALLOW_UNGOVERNED_ROUTES=true` | off | Forward other `/v1/*` routes, and bodies it cannot read, with no decision. Those calls are not governed |

`gcc-proxy` is the same command under its original name. The defaults are the configuration the
engineering receipts were measured with; change the thresholds and those receipts no longer
describe your deployment. Every setting:
[docs/configuration.md](https://github.com/thegubernaut/gubernaut/blob/main/docs/configuration.md).

## What it measured

In a pre-registered benchmark of July 2026, run through the proxy on a request repeated word for
word, Tiller saved 79.8% to 95.9% of the loop's bill across seven setups in four model families,
both sides making the same number of attempts. The totals per model are in
[receipts/](https://github.com/thegubernaut/gubernaut/tree/main/receipts); the per-try files
behind them were not kept.

## The rest of Gubernaut

| Package | What it is |
| --- | --- |
| [`gubernaut-sdk`](https://pypi.org/project/gubernaut-sdk/) | **Tiller**, this package. A proxy that stops the call itself |
| [`@gubernaut/core`](https://www.npmjs.com/package/@gubernaut/core) | **Keel** for JavaScript and TypeScript. The same decision inside your program; your code does the stopping |
| [`gubernaut-core`](https://crates.io/crates/gubernaut-core) | **Keel** for Rust. Compiles to wasm |
| [`@gubernaut/plugin-gcc`](https://www.npmjs.com/package/@gubernaut/plugin-gcc) | An ElizaOS plugin that sends an agent's model calls through Tiller |

## Check it yourself

```bash
git clone https://github.com/thegubernaut/gubernaut && cd gubernaut/packages/python
pip install -e ".[dev]" && python -m pytest tests -q
```

The suite includes a loop that must be stopped at try 4. To rerun the record on your machine with
no API key: [docs/REPRODUCE.md](https://github.com/thegubernaut/gubernaut/blob/main/docs/REPRODUCE.md).
A result that disagrees is the most useful kind:
[open a reproduction report](https://github.com/thegubernaut/gubernaut/issues/new?template=reproduction.yml).

## License and citation

Apache-2.0. Free and self-hosted: no account to make, and nothing is sent back.
The paper is [arXiv:2607.24339](https://arxiv.org/abs/2607.24339), a preprint, not peer reviewed.
Cite the concept DOI [10.5281/zenodo.21303518](https://doi.org/10.5281/zenodo.21303518).

[gubernaut.com/tiller](https://gubernaut.com/tiller) ·
[Docs](https://github.com/thegubernaut/gubernaut/tree/main/docs) ·
[Changelog](https://github.com/thegubernaut/gubernaut/blob/main/CHANGELOG.md) ·
[Issues](https://github.com/thegubernaut/gubernaut/issues)
