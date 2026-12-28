# tools/llm — provider-agnostic LLM adapter

Copy into `supabase/functions/_shared/llm/` (or wherever your server code lives). ⊥ import from here.

| File | What it is |
|---|---|
| `types.ts` | The **own** interface: `LLMProvider`, `LLMRequest`, `LLMResult`, `LLMToolCall`, `LLMError` |
| `openrouter.ts` | `OpenRouterAdapter`: many vendors' models with one key. Stands alone (⊥ needs `peticion.ts`) |
| `claude.ts` | `ClaudeAdapter`: Anthropic direct, Messages API |
| `gemini.ts` | `GeminiAdapter`: Google direct, Interactions API |
| `grok.ts` | `GrokAdapter`: xAI direct, Responses API |
| `peticion.ts` | The shared POST of the three direct ones: cancel, network, non-JSON body, key redaction |
| `http.ts` | `LLMError` → HTTP status + user-facing message |
| `*.test.ts` | One per adapter. They go to `tests/unit/llm/`, ⊥ next to the adapter — see the header of `openrouter.test.ts` |

Copy `types.ts` + `http.ts` + the adapters the app uses, each with its test, + `peticion.ts` if any is direct.

Doc: `llm-adapter.md` (`guarnold-hub/base-proyectos/docs/guides/llm-adapter.md`).

**Copy the test too.** It ships here for a reason: it's the only thing that catches a second
provider quietly leaking its own shape through the layer.

## The four providers

| | `openrouter` | `claude` | `gemini` | `grok` |
|---|---|---|---|---|
| Model id | with a slash (`vendor/model`) | ⊥ slash | ⊥ slash | ⊥ slash |
| `temperature` | sent | omitted (400) | omitted (⊥ exists) | sent |
| `maxTokens` | sent | sent; 16000 by default (the API demands one) | sent | sent; reasoning ⊥ counts |
| `estado` to push back | — | signed blocks | signed steps | encrypted reasoning + items |
| If `estado` is lost | — | error | error | 🔴 200 with worse answers |
| Stored by the provider | `sinRecopilacion` | up to the account | `store: false` | `store: false` + `include` |

State on 2026-12-28: `guarnote` runs OpenRouter, has Claude and Gemini in a branch ⊥ merged yet, and
**⊥ has Grok yet**. `grok.ts` was written here from xAI's docs and tested only with a
simulated `fetch`: the first app that uses it ! run the model test (guide, §Models loaded from the app)
with a real key and correct what is marked «sin confirmar» in the file.

⚠️ Grok, `store: false`: xAI ⊥ keeps the response for later retrieval, but its 30-day audit copy stays. Only
Zero Data Retention removes it, and the owner of the key turns it on in xAI's console, for the whole team.
Before sending personal data, say so to the user.

## The rule that makes it worth anything

**Nothing provider-shaped crosses the boundary.** ⊥ `choices[0].message.content`, ⊥ a raw
response object, ⊥ a provider's error class. If it does, you ⊥ abstract anything — you moved the
coupling one file over and added a layer.

The test that proves it is one line:

```ts
expect(resultado).not.toHaveProperty('choices')
```

## What it actually normalizes

Providers agree on "send messages, get text". They differ on **three things**, and those are
the ones worth a layer:

1. **Tool-call arguments.** OpenRouter and Grok send a **JSON string**; Claude and Gemini, an object.
   Here they always arrive parsed, and `toolCalls` is always an array — never `undefined`, so the
   caller ⊥ has to ask.
2. **Errors.** HTTP codes → `rate_limit | no_credits | auth | model_not_found | unsupported |
   no_private_provider | bad_request | provider_error | network | malformed_response | canceled`, each with
   `retryable`.
3. **Reasoning that has to come back.** In a tool loop, Claude and Gemini reject the next request
   if their signed reasoning blocks ⊥ return untouched; Grok accepts it and answers worse.
   `LLMResult.estado` is opaque: push it back on the assistant message as `estado`, ⊥ read it.
   Another provider ignores it.

OpenRouter answers 200 as soon as the vendor accepts: a later failure comes inside, as `error` (alone or in the
choice), and is classified like its HTTP twin. A 402 with `openrouter_in_flight_budget` is `rate_limit`: it clears
by waiting. Without `maxTokens` OpenRouter reserves its own cap per request, which makes that 402 likelier.

A refusal by the provider's filter ⊥ is an error: `finishReason: 'content_filter'` with empty `content`.

## Private data: `sinRecopilacion`

`complete({ …, sinRecopilacion: true })` makes OpenRouter route only to providers that ⊥ collect what
is sent (`provider.data_collection: 'deny'`). If the model has none, `LLMError`
`no_private_provider` — ⊥ `model_not_found`: the id is fine. Use it for anything about third parties.
Direct providers (Gemini, Claude, Grok) ignore it: there it depends on the user's account.

## Wiring it: key resolution stays OUT

```ts
const proveedor = new OpenRouterAdapter(apiKey)   // ← the caller resolved the key
const { content, toolCalls } = await proveedor.complete({ model, messages, tools })
```

The adapter ⊥ read env vars and ⊥ touch the DB. Reasons: BYOK means the key may come from the
user's row; and a module that reads `Deno.env` at import time ⊥ be tested from vitest.

⚠️ **⊥ URL imports in these files.** `import … from "https://esm.sh/…"` makes them Deno-only ∴
untestable from a Node test runner. That is how a codebase ends up with three LLM integrations and
zero tests.

Keys per person, models loaded from the app and the model test: `llm-adapter.md` in the hub.

## Adding a provider

1. Read its **current official docs** first, ⊥ memory: endpoint, tool calls, images, what state ! return,
   retention, usage, error bodies. What the docs ⊥ say → «sin confirmar» in a comment.
2. `<name>.ts`: `class XAdapter implements LLMProvider`, POST via `pedirJson`. `nombre` is also the
   `proveedor` of its `estado`.
3. Its test, from `grok.test.ts`: exact body and headers, tool round trip with `estado` identical, another
   provider's `estado` ignored, cut-off answer without tool calls, every error kind, key ⊥ in messages.
   Break the adapter on purpose and see it go red.
4. The app: add it to its provider list, its key column and the `check` of the models table.

## Streaming

Deliberately **⊥ implemented**. The contract is documented in `types.ts`: whatever streaming
returns, it ! end as the same `LLMResult`, or every caller grows two code paths and the
abstraction breaks exactly where it's needed most.

⊥ implement it until something streams: an unexercised `stream()` is worse than none — it looks
available.
