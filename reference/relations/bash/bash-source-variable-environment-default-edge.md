---
id: bash-source-variable-environment-default-edge
language: bash
category: trap
expectation: edge
cites: "POSIX.1-2024 Shell Command Language 2.6.2, use default values"
---

## Rule

The environment can give `D` another value, so the start is unknown, and one file of the project ends in `lib/x.sh`.

## Files

```bash path=app/a.sh
D=${D:-$(dirname "$0")}
. "$D/../lib/x.sh"
```

```bash path=lib/x.sh
```

## Expect

- app/a.sh:2 -> node:lib
- app/a.sh:2 answers resolved lib/x.sh
