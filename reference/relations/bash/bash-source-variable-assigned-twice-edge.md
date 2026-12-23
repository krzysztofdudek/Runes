---
id: bash-source-variable-assigned-twice-edge
language: bash
category: trap
expectation: edge
cites: "research on shell semantics 2026-12-22, a variable with two values; the design of shell scripts, one file in the project"
---

## Rule

After a test the value of `D` is unknown. The path still ends in a folder and a name, and one file of the project ends in them.

## Files

```bash path=app/a.sh
D=$(dirname "$0")
[ -n "$X" ] && D=/opt
. "$D/../lib/x.sh"
```

```bash path=lib/x.sh
```

## Expect

- app/a.sh:3 -> node:lib
- app/a.sh:3 answers resolved lib/x.sh
