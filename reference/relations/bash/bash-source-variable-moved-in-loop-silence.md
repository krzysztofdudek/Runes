---
id: bash-source-variable-moved-in-loop-silence
language: bash
category: trap
expectation: silence
cites: "review of the design of shell scripts 2026-12-22, a loop"
---

## Rule

A name that a loop gives a value is unknown from the start of the loop: the second round reads what the first one left.

## Files

```bash path=app/a.sh
D=$(dirname "$0")
for i in 1 2; do . "$D/x.sh"; D=$D/..; done
```

```bash path=app/x.sh owner=lib
```

```bash path=x.sh owner=top
```

## Expect

- silence
- app/a.sh:2 answers absent unfollowed
