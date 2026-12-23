---
id: bash-cd-variable-with-folder-edge
language: bash
category: trap
expectation: edge
cites: "the design of shell scripts 2026-12-22, cd to a variable and a folder"
---

## Rule

The folder written after the variable belongs to the path that follows.

## Files

```bash path=app/a.sh
cd "$TOP/tests"
. ./y.sh
```

```bash path=app/y.sh owner=lib
```

```bash path=pkg/tests/y.sh
```

## Expect

- app/a.sh:2 -> node:tests
- app/a.sh:2 answers resolved pkg/tests/y.sh
