# pi-oracle

Second-opinion model extension for pi.

## Install

```bash
pi install npm:@ravshansbox/pi-oracle
```

Add `-l` to install it in project settings.

## Usage

Pi loads the extension from `./index.ts` and registers an `oracle` tool and an `/oracle` command.

### Oracle tool

The LLM can call `oracle` with a prompt containing its question. Set `includeContext: true` to also share recent conversation history; it defaults to `false`.

There is no built-in Oracle model. Run `/oracle` after an answer from the provider you want to pair, then select an Oracle model. The tool reuses that choice across models from that provider. If there is no pairing for your current provider, the saved Oracle model is unavailable, or it is the same as your current model, use `/oracle` to choose a different model. The tool never picks a fallback.

The current thinking level is clamped to the Oracle model's capabilities. With `includeContext: false`, only the tool prompt is sent to the other provider. With it enabled, recent conversation text, tool calls, and tool results are included; hidden thinking, images, and previous Oracle opinions are excluded. Responses are limited to 4,096 output tokens, and nested-call usage is included in pi's session totals.

### Oracle command

After an assistant answers, run:

```text
/oracle
```

Add an optional review instruction after the command:

```text
/oracle what do you think? answer short
```

Oracle opens a searchable picker containing the authenticated models available in pi, excluding the model that produced the latest answer. Type to filter by model ID, provider, or display name. Press `Tab` to cycle through the selected model's supported thinking levels, then press `Enter` to run the review.

The current Pi thinking level is used by default and clamped to the selected model's capabilities. The selected model is remembered per reviewed provider. The next time `/oracle` reviews an answer from that provider, the saved Oracle model is preselected if available.

Oracle honours explicit output constraints from the latest user message and optional command instruction. Requests for a short or brief answer suppress the default detailed sections.

Oracle sends recent conversation text, tool calls, and tool results to the selected model's provider. Hidden thinking is excluded. Images are not forwarded, so image-dependent answers may receive an incomplete review. Nested-call usage appears in the expanded Oracle card but is not included in pi's session totals.

## Configuration

Pairings set by `/oracle` and shared with the `oracle` tool are stored as a map from provider to Oracle model in `<Pi agent directory>/oracle.json` (`~/.pi/agent/oracle.json` by default):

```json
{
  "provider-a": "provider-b/model-b",
  "provider-b": "provider-a/model-a"
}
```

Each provider has its own pairing. Older entries keyed by `provider/model` are ignored; run `/oracle` once per provider to set the new pairing.

## Development

```bash
pnpm install
pnpm run check
```

## Releases

A push to `main` that passes the release checks creates a release, even for docs or CI changes. Features and breaking changes keep their usual version bumps; other changes get a patch release. Rapid pushes can be combined into one release.
