---
id: bash-cd-in-subshell-keeps-directory-edge
language: bash
category: trap
expectation: edge
cites: "POSIX.1-2024 Shell Command Language 2.9.4.1, grouping commands"
---

## Rule

A `cd` inside round brackets is gone after them.

## Files

```bash path=app/a.sh
(cd "$WORK"; make)
. ../lib/x.sh
```

```bash path=lib/x.sh
```

## Expect

- app/a.sh:2 -> node:lib
- app/a.sh:2 answers resolved lib/x.sh
