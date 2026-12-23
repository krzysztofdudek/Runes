---
id: bash-dot-relative-from-root-edge
language: bash
category: import
expectation: edge
cites: "Super-Linter test/lib, run from the root"
---

## Rule

A script run from the root reads a path from the root; the text does not say so, and one file of the project ends in `lib/x.sh`.

## Files

```bash path=app/t/a.sh
source lib/x.sh
```

```bash path=lib/x.sh
```

## Expect

- app/t/a.sh:1 -> node:lib
- app/t/a.sh:1 answers resolved lib/x.sh
