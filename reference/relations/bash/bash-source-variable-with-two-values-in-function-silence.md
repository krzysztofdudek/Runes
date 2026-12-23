---
id: bash-source-variable-with-two-values-in-function-silence
language: bash
category: trap
expectation: silence
cites: "review of the design of shell scripts 2026-12-22, a function"
---

## Rule

When the top level gives a name several values, a function does not know which one holds at the time of the call.

## Files

```bash path=app/a.sh
D=$(dirname "$0")
f() { . "$D/x.sh"; }
f
D=$D/..
f
```

```bash path=app/x.sh owner=lib
```

```bash path=x.sh owner=top
```

## Expect

- silence
- app/a.sh:2 answers absent unfollowed
