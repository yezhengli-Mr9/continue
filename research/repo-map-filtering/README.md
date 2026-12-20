# Repository-map context filtering experiment

This is fork-only evidence for a small Continue core fix. The upstream branch
contains only the generator correction, four regression tests and directly
related documentation.

## Method

Execute the actual baseline and patched TypeScript repository-map generator.
The baseline is pinned to `5522c6f44ca0ac3528b37244818fbfa39b5af470`.
The generator fix is `855d07ccf095ae7d11ce3dbe8250a8d9de24ce86`.
Final feature head `0e9f0c22494bbc945507ba9d47418321e4ce7f1c` uses ESM
module mocks in the regression tests, matching the core test runtime.
Mock only the IDE/index inputs, paths and nonbinding pruning helper; use real
filesystem streams. Four constructed language inputs (C++, Rust, Java, Python)
each have mixed whole-file/signature, signature-only and whole-file-only
scenarios. The body has 80 deliberately repeated lines. Do not interpret these
inputs as a representative codebase benchmark.

The byte-identical map outputs are measured with real tiktoken 0.14.0 using
`cl100k_base` and `o200k_base`. Neither is asserted to match a particular local
model's tokenizer. The generator budget uses a deliberately nonbinding
character count; this is NOT a tokenizer-budget validation.

| Mixed whole-file regression input | Before tokens | After tokens | Reduction |
|---|---:|---:|---:|
| C++ | 951 | 52 | 94.53% |
| Rust | 955 | 55 | 94.24% |
| Java | 1,027 | 50 | 95.13% |
| Python | 1,017 | 46 | 95.48% |

Both measured encodings yield these values for these constructed strings.
All healthy signature-only maps are unchanged, retained signatures remain,
and every file remains discoverable. When the only signature equals the
whole file, the intended result is a filename-only map: no claim that useful
class fields remain in that case.

## Evidence and limitations

- `maps.json`: all twelve paired actual-source outputs.
- `maps-linux.json`: independently executed Linux Docker outputs.
- `metrics.json`: all 24 real-tokenizer measurements and input/output hashes.
- `windows-tests.txt`: four focused tests pass; baseline was two fail/two pass.
- `experiment.cjs`: actual-source generator harness; baseline pin and invariant
  checks, no copied generator implementation.
- `token_metrics.py`: real token measurements, not approximate character claims.
- `jest.config.cjs`: dependency-light Jest/ts-jest validation configuration.

Windows Node 22.24.0 and Linux Node 22.24.0 run all twelve paired scenarios.
The Linux experiment uses Docker limited to two CPUs/2 GiB, network disabled,
read-only public source and installed test-tool mounts. Outputs match across
platforms. Four Jest regression tests passed on Windows; Linux Jest's custom
resolver could not load the host-mounted transformer, so Linux Jest is **not**
claimed passing. The paired source experiment itself passed on Linux.

This is an index-output regression, not new language support. It does not
measure actual Tree-sitter index generation, live VS Code/JetBrains UI,
end-to-end model quality, tokens of a complete coding session, inference
latency, billing or local-model tokenizer savings. No model or external
inference API received code.

The full core typecheck was attempted but could not run in the dependency-light
environment (missing Jest/Node type definitions and full core dependency tree).
Public npm installs failed due inaccessible dependency artifacts; no TLS or
authentication checks were disabled. Existing local Jest/ts-jest tooling was
used for focused tests. Production integration CI remains required.
Formatting uses the repository's Prettier settings without the unavailable
Tailwind plugin; changed files contain no Tailwind classes.

## Reproduce

Install the public tools declared in `package.json` in this directory and
install tiktoken in a Python environment. Then run from the evidence directory:

```bash
export TYPESCRIPT_PATH="$PWD/node_modules/typescript"
export TEST_TOOLS_ROOT="$PWD/node_modules"
export CONTINUE_CORE_DIR="/path/to/continue/core"
export NODE_OPTIONS="--experimental-vm-modules"
node experiment.cjs /path/to/continue maps.json
python token_metrics.py maps.json metrics.json
node node_modules/jest/bin/jest.js --config jest.config.cjs --runInBand
```

For a Linux source-experiment repeat, mount the evidence at `/research`,
the pinned/fixed public Continue checkout at `/repo` and installed tools at
`/validation/node_modules` in `node:22-bookworm`, with
`TYPESCRIPT_PATH=/validation/node_modules/typescript`, and execute:

```bash
node /research/experiment.cjs /repo /research/maps-linux.json
```

Raw outputs are synthetic authored fixtures, not copied private code or
redistributed third-party code datasets.
