---
id: bash-cd-in-loop-silence
language: bash
category: trap
expectation: silence
cites: "review of the design of shell scripts 2026-12-22, cd in a loop"
---

## Rule

A loop that moves the folder leaves it unknown from its start: the second round starts elsewhere.

## Files

```bash path=app/a.sh
for i in 1 2; do . ./y.sh; cd ..; done
```

```bash path=app/y.sh owner=lib
```

## Expect

- silence
- app/a.sh:1 answers absent unfollowed
