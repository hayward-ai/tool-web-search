# Web Search tool

> Search the web and get back relevant, up-to-date results.

A [Hayward](https://github.com/hayward-ai) tool collection, compiled to a WebAssembly component and distributed through the Hayward tool registry.

- **Build:** JS → `wasm32-wasip2` (esbuild + jco componentize)
- **Manifest:** [`tool.json`](./tool.json) (validated against Hayward's `tool-manifest.schema.json`)

## Exports

- `web_search` — Web search

## Building

```sh
npm install && npm run build
```

The build produces a single `*.wasm` component. [`.github/workflows/build.yml`](./.github/workflows/build.yml) builds it on every push and uploads it as a workflow artifact; on a `v*` tag it also pushes it to `ghcr.io/<owner>/hayward-tools/web-search` as a single-layer OCI artifact.

That publishes the **bytes**, not the collection: nothing can install it until a version is recorded in the Hayward registry, which is manual today (the tag run's summary prints the exact command) and moves to the registry backend later. This repo holds no credential that can write to the registry — the push uses `GITHUB_TOKEN`, which reaches only this repo's own packages.

The WIT interface is committed at [`wit/`](./wit), pinned by sha256 digest in `wkg.lock` and resolved from `ghcr.io/hayward-ai/` via [hayward-ai.github.io](https://hayward-ai.github.io/.well-known/wasm-pkg/registry.json). Nothing is fetched at build time — update it with `wkg fetch --config wasm-pkg.toml` and commit the diff.

## Tests

```sh
npm ci && npm run build
python3 -m unittest discover -s tests -t tests
```

The tests drive this component through
`hayward-mcp`,
which serves this collection over MCP using the *same* wasmtime host the Hayward
worker runs tools under in production — same scope application, same fresh instance
per call. So what passes here is what a deployment gets, not what a test harness
approximates.

The binary comes from the hayward repo. `HAYWARD_MCP=/path/to/hayward-mcp` points at
one explicitly; otherwise a sibling checkout of `hayward` is used. Without either,
the suite skips rather than fails — working on this component shouldn't require
building the worker.

The live-search test skips unless `TAVILY_API_KEY` is set; everything else runs
offline against the unconfigured failure path.

The first run pays a one-off wasm compile (up to a couple of minutes for the larger
components); wasmtime caches it on disk by content hash, so later runs start in
seconds.
