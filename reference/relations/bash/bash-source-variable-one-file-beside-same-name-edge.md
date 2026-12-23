---
id: bash-source-variable-one-file-beside-same-name-edge
language: bash
category: trap
expectation: edge
cites: "research on shell semantics 2026-12-22, the whole ending counts"
---

## Rule

The folder and the name are compared together, so a file of the same name in another folder is no candidate.

## Files

```bash path=app/a.sh
. "$ROOT/lib/x.sh"
```

```bash path=lib/x.sh
```

```bash path=tools/x.sh
```

## Expect

- app/a.sh:1 -> node:lib
- app/a.sh:1 answers resolved lib/x.sh
