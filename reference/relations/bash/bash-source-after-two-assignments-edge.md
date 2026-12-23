---
id: bash-source-after-two-assignments-edge
language: bash
category: trap
expectation: edge
cites: "ruby-build and pyenv"
---

## Rule

A line of assignments ends at its end; the next line is a command of its own.

## Files

```bash path=app/a.sh
a=1 b=2
. "${0%/*}/../lib/x.sh"
```

```bash path=lib/x.sh
```

## Expect

- app/a.sh:2 -> node:lib
- app/a.sh:2 answers resolved lib/x.sh
