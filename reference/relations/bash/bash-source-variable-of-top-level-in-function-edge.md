---
id: bash-source-variable-of-top-level-in-function-edge
language: bash
category: nested
expectation: edge
cites: "the design of shell scripts 2026-12-22, variables in a function"
---

## Rule

A function reads the value the top level gives a name once, also when the line that gives it stands below the function.

## Files

```bash path=app/a.sh
f() { . "$D/../lib/x.sh"; }
D=$(dirname "$0")
f
```

```bash path=lib/x.sh
```

```bash path=two/lib/x.sh owner=two
```

## Expect

- app/a.sh:1 -> node:lib
- app/a.sh:1 answers resolved lib/x.sh
